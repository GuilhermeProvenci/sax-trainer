// A cena 3D: sax, mãos, câmera e luz. Só desenha quando algo muda, para não
// ocupar a placa de vídeo com a página parada.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { KEYS } from './fingering.js';
import { KeyMapper } from './keymapper.js';
import { SaxMechanism } from './sax-mechanism.js';
import { HandPlacement } from './hand-placement.js';
import { FingerPicker } from './finger-picker.js';
import { FingerLabels } from './finger-labels.js';
import { ArmFade } from './arm-fade.js';

const MODEL_URL = './assets/sax-mechanism.glb';
// One file per arm, named after the player's side (bones L_* / R_*).
const ARM_ASSETS = [
  ['L', './assets/braco-esquerdo.glb'],
  ['R', './assets/braco-direito.glb'],
];

// De onde olhar e para onde, em unidades do modelo; `tall`: altura visível.
const VIEWS = {
  whole: { from: [0.08, 0.18, 1], at: null, tall: 470 },
  left: { from: [0.62, 0.05, 0.78], at: [6, 25, 0], tall: 190 },
  right: { from: [-0.05, 0.08, 1], at: [4, -128, 8], tall: 180 },
  thumbs: { from: [-1, 0.12, -0.4], at: [-6, -20, 0], tall: 300 },
};

// Sem WebGL o resto da página continua funcionando: diagrama, pauta e som.
const OFFLINE = {
  placement: null, setKeys() {}, setHands() {}, setLabelsVisible() {}, look() {}, wake() {}, toggleDebug() {}, turnHand: () => '',
};

export function createStage({ viewport, onLoading, onError, onHands }) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  } catch (error) {
    console.error(error);
    onError('O navegador não abriu o 3D. Ative a aceleração de hardware e recarregue. O diagrama e a pauta funcionam sem ele.');
    return OFFLINE;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  viewport.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  // Metals need an environment to reflect; without one, gold looks nearly black.
  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  const roomEnvironment = new RoomEnvironment();
  scene.environment = pmremGenerator.fromScene(roomEnvironment).texture;
  scene.environmentIntensity = 0.9;
  roomEnvironment.dispose();
  pmremGenerator.dispose();

  const camera = new THREE.PerspectiveCamera(38, 1, 0.001, 1000);
  camera.position.set(2.2, 1.2, 2.2);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;

  scene.add(new THREE.HemisphereLight(0xf2f5ff, 0x1a2450, 1.2));
  const keyLight = new THREE.DirectionalLight(0xfff2dd, 2.6);
  keyLight.position.set(3, 4, 2);
  scene.add(keyLight);
  const rim = new THREE.DirectionalLight(0x8fb4ff, 1.35);
  rim.position.set(-4, 1, -3);
  scene.add(rim);

  const labels = new FingerLabels(viewport);
  let picker = null;

  // ------------------------------------------------------------ redesenho
  let awakeUntil = 0;
  let lastFrame = 0;
  let seenKeys = null;
  const wake = (ms = 1500) => { awakeUntil = Math.max(awakeUntil, performance.now() + ms); };
  for (const type of ['pointerdown', 'pointerup', 'wheel', 'keydown', 'keyup', 'input', 'click']) {
    window.addEventListener(type, () => wake(), { passive: true, capture: true });
  }
  controls.addEventListener('change', () => wake(300));

  function fit() {
    const { clientWidth: w, clientHeight: h } = viewport;
    if (!w || !h) return;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    wake(300);
  }
  new ResizeObserver(fit).observe(viewport);
  fit();

  // ------------------------------------------------------------ estado
  const model = { root: null, scale: 1, center: new THREE.Vector3() };
  let mechanism = null;
  let mapper = null;
  let keyParts = {};
  let pressed = new Set();
  let highlighted = new Set();
  let flight = null;
  let view = 'whole';

  const handsRoot = new THREE.Group();
  scene.add(handsRoot);
  const fade = new ArmFade();
  const placement = new HandPlacement({
    handsRoot,
    contacts: keyContactPoint,
    keysMeta: KEYS,
    saxBody: () => model.root,
  });

  function apply() {
    mechanism?.setKeys(pressed);
    placement.setActive(pressed);
    mapper?.setActiveKeys(highlighted);
    wake();
  }

  function keyContactPoint(logicalKey) {
    const wanted = (keyParts[logicalKey] ?? []).map((name) => String(name).toLowerCase());
    if (!mapper || !wanted.length) return null;
    const centers = mapper.parts
      .filter((part) => wanted.includes(mapper._nameOf(part).toLowerCase()))
      .map((part) => new THREE.Box3().setFromObject(part).getCenter(new THREE.Vector3()));
    if (!centers.length) return null;
    const target = centers.reduce((sum, center) => sum.add(center), new THREE.Vector3())
      .multiplyScalar(1 / centers.length);
    const outward = target.clone().sub(model.center);
    outward.y = 0;
    if (outward.lengthSq() > 1e-8) target.addScaledVector(outward.normalize(), 0.002);
    return target;
  }

  // ------------------------------------------------------------ câmera
  function look(name, instant = false) {
    view = name;
    if (!model.root) return;
    const { from, at, tall } = VIEWS[name];
    const target = at ? new THREE.Vector3(...at).multiplyScalar(model.scale) : model.center.clone();
    const distance = (tall * model.scale) / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) / Math.min(1, camera.aspect / 0.75);
    const position = target.clone().addScaledVector(new THREE.Vector3(...from).normalize(), distance);
    if (instant || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      controls.target.copy(target);
      camera.position.copy(position);
      controls.update();
    } else {
      flight = { t: 0, fromTarget: controls.target.clone(), fromOffset: camera.position.clone().sub(controls.target), target, offset: position.sub(target) };
    }
    wake();
  }
  controls.addEventListener('start', () => { flight = null; });

  function fly(dt) {
    flight.t = Math.min(1, flight.t + dt / 0.7);
    const e = flight.t * flight.t * (3 - 2 * flight.t);
    controls.target.lerpVectors(flight.fromTarget, flight.target, e);
    // gira em volta do sax em vez de atravessá-lo
    const length = THREE.MathUtils.lerp(flight.fromOffset.length(), flight.offset.length(), e);
    const turn = new THREE.Quaternion().slerp(
      new THREE.Quaternion().setFromUnitVectors(flight.fromOffset.clone().normalize(), flight.offset.clone().normalize()), e);
    camera.position.copy(controls.target).add(flight.fromOffset.clone().normalize().applyQuaternion(turn).multiplyScalar(length));
    if (flight.t === 1) flight = null;
    wake(200);
  }

  // ------------------------------------------------------------ carga
  new GLTFLoader().load(MODEL_URL, async (gltf) => {
    const root = gltf.scene;
    // normalize: longest dimension -> 0.7 m (a real alto sax is ~70 cm)
    const size = new THREE.Box3().setFromObject(root).getSize(new THREE.Vector3());
    model.scale = 0.7 / Math.max(size.x, size.y, size.z);
    root.scale.setScalar(model.scale);
    root.updateMatrixWorld(true);
    root.traverse((o) => {
      if (!o.isMesh) return;
      // The mouthpiece is hollow; render its inner faces too. The bore lining only faces inwards.
      if (o.userData.oneSided) return;
      for (const material of [o.material].flat()) material.side = THREE.DoubleSide;
    });
    scene.add(root);
    model.root = root;
    new THREE.Box3().setFromObject(root).getCenter(model.center);
    handsRoot.position.copy(model.center);
    fade.around(root.position);
    camera.near = 0.0035;
    camera.far = 35;
    camera.updateProjectionMatrix();

    mechanism = new SaxMechanism(root);
    mapper = new KeyMapper({ renderer, scene, camera, controls, dom: document.getElementById('mapper') });
    mapper.attach(root);
    look(view, true);
    onLoading(null);

    try {
      const res = await fetch('./assets/key-parts.json');
      if (res.ok) keyParts = await res.json();
    } catch (error) { console.error('key-parts.json:', error); }
    mapper.setKeyParts(keyParts);
    picker = new FingerPicker({
      renderer, camera, scene,
      dom: document.getElementById('finger-picker'),
      saxRoot: root,
      onChange: (points) => { placement.setRestPoints(points); wake(); },
    });
    apply();
    Object.assign(window.__sax, { root, mechanism, mapper, picker });
  }, (event) => onLoading(event.loaded), (error) => {
    console.error(error);
    onError('Não consegui carregar o sax. Confira se o servidor está rodando e recarregue a página.');
  });

  let arms = 0;
  for (const [side, url] of ARM_ASSETS) {
    const label = side === 'L' ? 'esquerdo' : 'direito';
    new GLTFLoader().load(url, (gltf) => {
      handsRoot.add(gltf.scene);
      handsRoot.updateMatrixWorld(true);
      placement.register(side, gltf.scene);
      fade.add(gltf.scene);
      onHands(++arms === 2 ? 'Os dois braços estão carregados.' : `Braço ${label} carregado.`);
      wake();
    }, undefined, (error) => {
      onHands(`O braço ${label} não carregou.`);
      console.error(`braço ${label}:`, error);
    });
  }

  renderer.setAnimationLoop((now) => {
    const dt = Math.min((now - lastFrame) / 1000, 0.1);
    lastFrame = now;
    if (mechanism && mechanism.activeKeys !== seenKeys) { seenKeys = mechanism.activeKeys; wake(); }
    if (performance.now() > awakeUntil) return;
    if (flight) fly(dt);
    if (fade.step(dt)) wake(200);
    mechanism?.update(dt);
    if (handsRoot.visible || labels.visible) placement.update(1 - Math.exp(-dt * 13));
    controls.update();
    picker?.syncVisible();
    renderer.render(scene, camera);
    labels.draw(placement.pressing(), camera, viewport.clientWidth, viewport.clientHeight);
  });

  window.__sax = { THREE, scene, camera, renderer, controls, placement, wake };

  let debug = false;
  return {
    placement,
    wake,
    look,
    // keys: o que está apertado; light: o que acende (a digitação pedida, por exemplo)
    setKeys(keys, light = keys) {
      pressed = new Set(keys);
      highlighted = new Set(light);
      apply();
    },
    // 'on': braços inteiros; 'dim': só as mãos, os braços se apagam; 'off': sem mãos
    setHands(look) {
      const instant = !handsRoot.visible || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      handsRoot.visible = look !== 'off';
      if (look !== 'off') fade.set(look === 'dim', instant);
      wake();
    },
    setLabelsVisible(visible) { labels.setVisible(visible); wake(); },
    toggleDebug() { debug = !debug; placement.setDebug(scene, debug); wake(); },
    // gira a mão entre as 4 orientações possíveis
    turnHand(side) {
      const variants = placement.tune.variant ??= { L: 0, R: 0 };
      variants[side] = (variants[side] + 1) % 4;
      placement.rebuild();
      wake();
      return ['normal', 'girada 180°', 'espelhada', 'indicador embaixo'][variants[side]];
    },
  };
}
