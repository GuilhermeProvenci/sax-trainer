// A cena 3D: sax, mãos, câmera e luz. Só desenha quando algo muda, para não
// ocupar a placa de vídeo com a página parada.
import type { Listener } from '../core/types.ts';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { KEYS } from './fingering.ts';
import { KeyMapper } from './keymapper.ts';
import { SaxMechanism } from './sax-mechanism.ts';
import { HandPlacement } from '../hands/hand-placement.ts';
import { FingerPicker } from './finger-picker.ts';
import { FingerLabels } from './finger-labels.ts';
import { ArmFade } from '../hands/arm-fade.ts';
import { Exploder } from './explode.ts';
import { RayTree } from './ray-tree.ts';
import { Zoom } from '../core/zoom.ts';
import { assetUrl } from '../core/assets.ts';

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
  apart: { from: [0.42, 0.14, 0.9], at: [-6, 20, 10], tall: 650 }, // aberto em peças
};

// Sem WebGL o resto da página continua funcionando: diagrama, pauta e som.
const OFFLINE = {
  film: async () => null,
  placement: null, setKeys() {}, setHands() {}, setLabelsVisible() {}, look() {}, wake() {}, toggleDebug() {}, turnHand: () => '',
  parts: { open() {}, spread() {}, focus() {}, glow() {} },
};

// onPart(id): clicaram numa peça do sax aberto; nameOf(id): o nome dela
export function createStage({ viewport, onLoading, onError, onHands, onPart = () => {}, nameOf = () => null }: { viewport: any; onLoading?: Listener; onError?: Listener; onHands?: Listener; onPart?: Listener; nameOf?: (id: any) => string | null }) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch (error) {
    console.error(error);
    onError('O navegador não abriu o 3D. Ative a aceleração de hardware e recarregue. O diagrama e a pauta funcionam sem ele.');
    return OFFLINE;
  }
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  // O corpo e o forro cobrem a tela inteira e quase sempre estão atrás de algo:
  // desenhados por último, a placa pula os pontos já tapados.
  renderer.setOpaqueSort((a, b) => a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder
    || (a.object.userData.late ?? 0) - (b.object.userData.late ?? 0) || a.material.id - b.material.id || a.z - b.z || a.id - b.id);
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
  controls.minDistance = 0.01;
  controls.maxDistance = 3;

  scene.add(new THREE.HemisphereLight(0xf2f5ff, 0x1a2450, 1.2));
  const keyLight = new THREE.DirectionalLight(0xfff2dd, 2.6);
  keyLight.position.set(3, 4, 2);
  scene.add(keyLight);
  const rim = new THREE.DirectionalLight(0x8fb4ff, 1.35);
  rim.position.set(-4, 1, -3);
  scene.add(rim);

  const labels = new FingerLabels(viewport);
  const partLabels = new FingerLabels(viewport);
  let picker = null;

  // ------------------------------------------------------------ redesenho
  let awakeUntil = 0;
  let lastFrame = 0;
  let seenKeys = null;
  const wake = (ms = 1500) => { awakeUntil = Math.max(awakeUntil, performance.now() + ms); };
  // As mãos são a conta mais cara do quadro. Refaz a pose só enquanto ela pode
  // mudar; girar e aproximar a câmera não mexem nela.
  let poseUntil = 0;
  let poseWait = 0;
  const POSE_STEP = 1 / 72;     // e basta esta frequência, mesmo em tela mais rápida
  const stir = () => { poseUntil = performance.now() + 2600; wake(2600); };
  for (const type of ['pointerdown', 'pointerup', 'wheel']) window.addEventListener(type, () => wake(), { passive: true, capture: true });
  for (const type of ['keydown', 'keyup', 'input', 'click']) window.addEventListener(type, stir, { passive: true, capture: true });
  controls.addEventListener('change', () => wake(300));

  // Se a placa não acompanha o movimento, desenha com menos pontos até parar.
  const full = () => Math.min(window.devicePixelRatio, 2);
  const COARSEST = 0.5;
  let filming = null;           // a tela de vídeo, enquanto usa a cena
  let share = 1;                // fração da nitidez em uso
  let bearable = 1;             // a que esta placa aguentou da última vez
  let slow = 0;
  let quick = 0;
  let drawnAt = 0;
  function sharpen(value) {
    if (value === share) return;
    share = value;
    renderer.setPixelRatio(full() * share);
  }
  function pace(now) {
    const gap = now - drawnAt;
    drawnAt = now;
    if (gap > 200) { slow = quick = 0; return; }    // estava parado
    if (gap > 24) { slow += 1; quick = 0; } else { slow = Math.max(0, slow - 0.25); quick += 1; }
    if (slow >= 4 && share > COARSEST) {
      bearable = Math.max(COARSEST, share * 0.75);
      slow = 0;
      sharpen(bearable);
    } else if (quick > 90 && bearable < 1) {
      bearable = Math.min(1, bearable / 0.75);
      quick = 0;
    }
  }

  const extent = { w: 0, h: 0 };
  function fit() {
    const { clientWidth: w, clientHeight: h } = viewport;
    if (!w || !h || filming) return;
    Object.assign(extent, { w, h });
    renderer.setPixelRatio(full() * share);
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

  const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let exploder = null;
  let opened = false;           // no modo Mecanismos
  let away = false;             // e, ao sair dele, até a última peça voltar ao lugar
  let amount = 1;               // o quanto o sax está aberto
  let chosen = null;            // mecanismo em destaque
  let apart = false;            // e se está desmontado
  let lit = [];
  let hovered = null;
  let wantHands = true;
  let measured = true;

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
    if (opened) glow(lit);
    stir();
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
    if (!opened) frame(VIEWS[name], instant);
  }

  function frame({ from, at, tall }, instant = false) {
    if (!model.root) return;
    const target = at ? new THREE.Vector3(...at).multiplyScalar(model.scale) : model.center.clone();
    const distance = (tall * model.scale) / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) / Math.min(1, camera.aspect / 0.75);
    const position = target.clone().addScaledVector(new THREE.Vector3(...from).normalize(), distance);
    zoom.setHome(target, distance);
    if (instant || calm()) {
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

  // ------------------------------------------------------------ sax em peças
  const vector = (list) => new THREE.Vector3(...list);

  function movePieces(dt) {
    if (exploder.step(dt)) { wake(200); return; }
    if (opened) return;
    // montado: as mãos voltam
    away = false;
    handsRoot.visible = wantHands;
    if (!measured) { measured = true; placement.rebuild(); }
    stir();
  }

  // Um pouco de lado, para ver as camadas se separarem.
  function sideOf(ids) {
    const out = ids.reduce((sum, id) => sum.add(exploder.units.get(id).out), new THREE.Vector3());
    out.y = 0;
    if (out.lengthSq() < 0.01) return vector([0.3, 0.2, 1]);
    out.normalize();
    const across = new THREE.Vector3(-out.z, 0, out.x);
    if (across.z < 0 || (Math.abs(across.z) < 0.01 && across.x < 0)) across.negate();
    return out.multiplyScalar(0.55).addScaledVector(across, 0.8).setY(0.28);
  }

  function frameChosen() {
    const box = exploder.reach(chosen);
    const size = box.getSize(new THREE.Vector3());
    const from = chosen.from ? vector(chosen.from) : sideOf(chosen.parts);
    // cabe no espaço livre entre a lista e o cartão, que não fica bem no meio da tela
    const { clientWidth: w, clientHeight: h } = viewport;
    const [list, card] = w > 900 ? [300, 384] : [0, 0];
    const right = new THREE.Vector3(from.z, 0, -from.x).normalize();
    const wide = Math.abs(size.x * right.x) + Math.abs(size.z * right.z);
    const tall = THREE.MathUtils.clamp(Math.max(size.y * 1.2, (wide * 1.15 * h) / Math.max(240, w - list - card)) + 36, 130, 640);
    const at = box.getCenter(new THREE.Vector3()).addScaledVector(right, ((card - list) / 2 / h) * tall);
    frame({ from: from.toArray(), at: at.toArray(), tall });
  }

  function glow(meshes) {
    lit = meshes;
    mapper?.glow(meshes);
    wake(300);
  }

  const parts = {
    // entra e sai do modo; ao sair, o sax se monta antes de as mãos voltarem
    open(on) {
      if (on === opened) return;
      opened = on;
      chosen = null;
      hovered = null;
      if (!exploder) return;
      glow([]);
      if (on) {
        away = true;
        handsRoot.visible = false;
        exploder.spread(amount, calm() ? 0 : 1.1);
        frame(VIEWS.apart);
      } else {
        exploder.spread(0, calm() ? 0 : 0.7, 0.2);
        frame(VIEWS[view]);
      }
      wake();
    },
    // 0..1, seguindo o controle da página
    spread(value) {
      amount = value;
      if (!opened || !exploder) return;
      const back = !!chosen;
      chosen = null;
      exploder.spread(amount, calm() ? 0 : back ? 0.8 : 0.18, 0);
      if (back) frame(VIEWS.apart);
      wake();
    },
    // um mecanismo de mechanisms.ts; null volta ao sax aberto
    focus(mechanism, takenApart = false) {
      if (!opened || !exploder) return;
      glow([]);
      hovered = null;
      if (!mechanism) {
        chosen = null;
        exploder.spread(amount, calm() ? 0 : 0.8, 0.2);
        frame(VIEWS.apart);
        return;
      }
      const fresh = chosen !== mechanism;
      chosen = mechanism;
      apart = takenApart;
      exploder.focus(mechanism, apart, calm() ? 0 : 0.8);
      if (fresh) frameChosen();
      wake();
    },
    // acende um tipo de pedaço da peça escolhida
    glow(kind) { if (exploder && chosen) glow(kind ? exploder.meshes([...chosen.parts, ...chosen.with], kind) : []); },
  };

  // Nomes por cima do sax: dos pedaços da peça desmontada, ou da peça sob o mouse.
  function partNames() {
    if (!away || !opened) return [];
    const middle = new THREE.Vector3();
    if (chosen) {
      if (!apart || exploder.units.get(chosen.parts[0]).apart.value < 0.6) return [];
      const found = exploder.pieces([...chosen.parts, ...chosen.with]);
      const across = (p) => middle.copy(p).project(camera).x;
      const mean = found.reduce((sum, { point }) => sum + across(point), 0) / found.length;
      return found.map(({ kind, point }) => ({ id: `piece-${kind}`, text: nameOf(kind), point, way: across(point) < mean ? -1 : 1 }));
    }
    if (!hovered) return [];
    const point = exploder.box([hovered]).getCenter(middle.clone()).applyMatrix4(model.root.matrixWorld);
    return [{ id: `part-${nameOf(hovered)}`, text: nameOf(hovered), point, way: 1 }];
  }

  const ray = new THREE.Raycaster();
  const inverse = new THREE.Matrix4();
  const local = new THREE.Ray();
  let solids = [];
  const trees = new Map();
  const treeOf = ({ geometry }) => {
    if (!trees.has(geometry)) trees.set(geometry, new RayTree(geometry));
    return trees.get(geometry);
  };
  // Monta as árvores nas folgas, para o primeiro clique não esperar.
  function plantTrees(waiting = [...solids]) {
    const idle = window.requestIdleCallback ?? ((f: (deadline: Pick<IdleDeadline, 'timeRemaining'>) => void) => setTimeout(() => {
      const end = performance.now() + 8;
      f({ timeRemaining: () => end - performance.now() });
    }, 30));
    idle((deadline) => {
      do { const mesh = waiting.pop(); if (mesh) treeOf(mesh); } while (waiting.length && deadline.timeRemaining() > 4);
      if (waiting.length) plantTrees(waiting);
    });
  }

  // A malha mais próxima sob um ponto da tela, entre as aceitas.
  function meshUnder(x, y, accept: (mesh: any) => boolean = () => true) {
    const { left, top, width, height } = renderer.domElement.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((x - left) / width) * 2 - 1, 1 - ((y - top) / height) * 2), camera);
    let found = null;
    let distance = Infinity;
    for (const mesh of solids) {
      if (!mesh.visible || !accept(mesh)) continue;
      local.copy(ray.ray).applyMatrix4(inverse.copy(mesh.matrixWorld).invert());
      // a escala é uniforme: a direção local tem outro tamanho, e a distância acompanha
      const scale = mesh.matrixWorld.getMaxScaleOnAxis();
      const far = treeOf(mesh).hit(local.origin, local.direction, distance / scale) * scale;
      if (far < distance) { distance = far; found = mesh; }
    }
    return found && { mesh: found, point: ray.ray.at(distance, new THREE.Vector3()) };
  }

  // Fora do sax vale o plano do alvo, de frente para a câmera.
  const beyond = new THREE.Plane();
  const zoom = new Zoom({
    camera,
    controls,
    pick: (x, y) => meshUnder(x, y)?.point
      ?? ray.ray.intersectPlane(beyond.setFromNormalAndCoplanarPoint(camera.getWorldDirection(new THREE.Vector3()), controls.target), new THREE.Vector3()),
  });
  viewport.addEventListener('wheel', (event) => {
    if (event.target !== renderer.domElement || !controls.enabled) return;
    event.preventDefault();
    event.stopPropagation();    // o OrbitControls não aproxima por cima
    flight = null;
    zoom.wheel(event);
  }, { capture: true, passive: false });
  // Os eixos têm poucos pixels de largura: se o ponto exato erra, vale o que está perto.
  function partAt(event) {
    for (const reach of [0, 6, 13]) {
      for (let i = 0; i < (reach ? 8 : 1); i++) {
        const id = partUnder(event.clientX + reach * Math.cos(i * Math.PI / 4), event.clientY + reach * Math.sin(i * Math.PI / 4));
        if (id) return id;
      }
    }
    return null;
  }

  function partUnder(x, y) {
    // pela sombra do corpo se alcança o que está atrás
    return meshUnder(x, y, ({ userData: { unit } }) => unit
      && !(chosen && !exploder.isSolid(unit) && ['BODY', 'HOLES', 'POSTS', 'GUARDS'].includes(unit)))?.mesh.userData.unit ?? null;
  }

  let down = null;
  let seeking = false;
  renderer.domElement.addEventListener('pointerdown', (event) => { down = event.isPrimary ? [event.clientX, event.clientY] : null; });
  renderer.domElement.addEventListener('pointerup', (event) => {
    if (!opened || !exploder || !down || Math.hypot(event.clientX - down[0], event.clientY - down[1]) > 6) { down = null; return; }
    down = null;
    const id = partAt(event);
    if (id) onPart(id);
  });
  renderer.domElement.addEventListener('pointermove', (event) => {
    if (!opened || !exploder || chosen || seeking || zoom.left || event.buttons || event.pointerType === 'touch') return;
    seeking = true;       // uma busca por quadro
    requestAnimationFrame(() => {
      seeking = false;
      if (opened && !chosen) hover(partAt(event));
    });
  });
  renderer.domElement.addEventListener('pointerleave', () => { if (hovered) hover(null); });
  function hover(id) {
    if (id === hovered) return;
    hovered = id;
    renderer.domElement.style.cursor = id ? 'pointer' : '';
    const name = nameOf(id);
    glow(id ? [...exploder.units.keys()].filter((other) => nameOf(other) === name).flatMap((other) => exploder.meshes([other])) : []);
  }

  // ------------------------------------------------------------ carga
  new GLTFLoader().load(MODEL_URL, async (gltf) => {
    const root = gltf.scene;
    // normalize: longest dimension -> 0.7 m (a real alto sax is ~70 cm)
    const size = new THREE.Box3().setFromObject(root).getSize(new THREE.Vector3());
    model.scale = 0.7 / Math.max(size.x, size.y, size.z);
    root.scale.setScalar(model.scale);
    root.updateMatrixWorld(true);
    root.traverse((o: any) => {
      if (!o.isMesh) return;
      solids.push(o);
      if (o.userData.oneSided) o.userData.late = 2;
      else if (/^(alto sax|Tudel|valves_)/.test(o.userData.sourceName ?? '')) o.userData.late = 1;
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
    exploder = new Exploder(root, mechanism.assemblies, (mesh) => mapper._meshMaterial(mesh));
    look(view, true);
    if (opened) { opened = false; parts.open(true); }
    onLoading(null);
    plantTrees();

    try {
      const res = await fetch(assetUrl('key-parts.json'));
      if (res.ok) keyParts = await res.json();
    } catch (error) { console.error('key-parts.json:', error); }
    mapper.setKeyParts(keyParts);
    picker = new FingerPicker({
      renderer, camera, scene,
      dom: document.getElementById('finger-picker'),
      saxRoot: root,
      onChange: (points) => { placement.setRestPoints(points); stir(); },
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
      if (away) measured = false;     // mediu as chaves fora do lugar
      onHands(++arms === 2 ? 'Os dois braços estão carregados.' : `Braço ${label} carregado.`);
      stir();
    }, undefined, (error) => {
      onHands(`O braço ${label} não carregou.`);
      console.error(`braço ${label}:`, error);
    });
  }

  renderer.setAnimationLoop((now) => {
    const dt = Math.min((now - lastFrame) / 1000, 0.1);
    lastFrame = now;
    if (filming) return;          // quem desenha agora é a tela de vídeo
    if (mechanism && mechanism.activeKeys !== seenKeys) { seenKeys = mechanism.activeKeys; stir(); }
    if (performance.now() > awakeUntil) {
      if (share === 1) return;
      sharpen(1);               // parou: um último quadro com toda a nitidez
      renderer.render(scene, camera);
      return;
    }
    pace(now);
    if (zoom.step(dt, calm())) { wake(200); sharpen(bearable); }
    if (flight) fly(dt);
    if (fade.step(dt)) wake(200);
    const posing = performance.now() < poseUntil;
    if (posing) mechanism?.update(dt);
    poseWait += dt;
    if (away) movePieces(dt);
    else if (posing && poseWait >= POSE_STEP && (handsRoot.visible || labels.visible)) {
      placement.update(1 - Math.exp(-Math.min(poseWait, 0.1) * 13));
      poseWait = 0;
    }
    controls.update();
    picker?.syncVisible();
    renderer.render(scene, camera);
    partLabels.draw(partNames(), camera, extent.w, extent.h, chosen ? 384 : 20);
    labels.draw(away ? [] : placement.pressing(), camera, extent.w, extent.h);
  });

  window.__sax = { THREE, scene, camera, renderer, controls, placement, zoom, wake: stir };

  let debug = false;
  return {
    // Filmar: { render(plano, w, h, t), pose(dt), close() }, ou null se o sax ainda não carregou.
    async film() {
      if (!model.root || !mechanism) return null;
      const { createFilm } = await import('../video/film.ts');
      if (opened || filming) return null;
      const film = createFilm({ renderer, scene, scale: model.scale, handsRoot });
      filming = film;
      return {
        render: film.render,
        kit: film.kit,
        pose(dt) {
          mechanism.update(dt);
          fade.step(dt);
          if (handsRoot.visible) placement.update(1 - Math.exp(-dt * 13));
        },
        close() {
          if (filming !== film) return;
          filming = null;
          film.dispose();
          share = 1;
          fit();
          stir();
        },
      };
    },
    placement,
    parts,
    wake: stir,
    look,
    // keys: o que está apertado; light: o que acende (a digitação pedida, por exemplo)
    setKeys(keys, light = keys) {
      pressed = new Set(keys);
      highlighted = new Set(light);
      apply();
    },
    // 'on': braços inteiros; 'dim': só as mãos, os braços se apagam; 'off': sem mãos
    setHands(look) {
      const instant = !handsRoot.visible || calm();
      wantHands = look !== 'off';
      handsRoot.visible = wantHands && !away;
      if (look !== 'off') fade.set(look === 'dim', instant);
      stir();
    },
    setLabelsVisible(visible) { labels.setVisible(visible); stir(); },
    toggleDebug() { debug = !debug; placement.setDebug(scene, debug); stir(); },
    // gira a mão entre as 4 orientações possíveis
    turnHand(side) {
      const variants = placement.tune.variant ??= { L: 0, R: 0 };
      variants[side] = (variants[side] + 1) % 4;
      placement.rebuild();
      stir();
      return ['normal', 'girada 180°', 'espelhada', 'indicador embaixo'][variants[side]];
    },
  };
}
