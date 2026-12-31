// Guitarra 3D: a cena, a câmera e o relógio do que as mãos fazem. A guitarra, as cordas e as mãos moram em
// guitar-rig.ts; o som é o da banda (band.ts). Aqui só se diz em que hora da música se está.
import type { Vec3 } from '../core/types.ts';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { studio } from '../audio/audio.ts';
import { createGuitarRig } from './guitar-rig.ts';
import { pressAt } from './fretboard.ts';
import { assetUrl } from '../core/assets.ts';

export const VIEWS = { frente: 'De frente', olhos: 'De quem toca', esquerda: 'Mão esquerda', direita: 'Mão direita' };
const LEAD = 0.18;                      // s entre pedir uma posição e a palheta tocar: é o tempo de a mão chegar

// Os braços se desfazem antes do corte do ombro; em "Só as mãos", logo depois do punho.
function createFade() {
  const sides = {};
  const fade = { value: 0 };
  return {
    fade,
    add(side, root, shoulder) {
      const uniforms = sides[side] = { armFade: fade, armWrist: { value: new THREE.Vector3() }, armElbow: { value: new THREE.Vector3(0, -1, 0) }, armShoulder: { value: shoulder } };
      const seen = new Set();
      root.traverse((o: any) => {
        if (!o.isMesh || seen.has(o.material)) return;
        seen.add(o.material);
        o.material.transparent = true;
        o.material.alphaToCoverage = true;
        o.material.onBeforeCompile = (shader) => {
          Object.assign(shader.uniforms, uniforms);
          shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vArm;')
            .replace('#include <project_vertex>', '#include <project_vertex>\nvArm = (modelMatrix * vec4(transformed, 1.0)).xyz;');
          shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vArm;\nuniform float armFade;\nuniform vec3 armWrist, armElbow, armShoulder;')
            .replace('#include <opaque_fragment>', `#include <opaque_fragment>
  float armFar = dot(vArm - armWrist, normalize(armElbow - armWrist));
  float armKeep = (1.0 - armFade * smoothstep(0.03, 0.1, armFar)) * smoothstep(0.07, 0.17, distance(vArm, armShoulder));
  if (armKeep < 1.0) {
    float armGrain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    armKeep = sqrt(armKeep) + (armGrain - 0.5) * 0.25 * step(0.0001, armKeep);
    if (armKeep < 0.12) discard;
    gl_FragColor.a *= min(armKeep, 1.0);
  }`);
        };
      });
    },
    place(side, wrist, elbow) { sides[side].armWrist.value.copy(wrist); sides[side].armElbow.value.copy(elbow); },
  };
}

export function createGuitar({ viewport, onLoading, onError }) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch (error) {
    console.error(error);
    onError?.('O navegador não abriu o 3D.');
    return OFFLINE;
  }
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const canvas = renderer.domElement;
  canvas.hidden = true;
  canvas.setAttribute('aria-label', 'Guitarra 3D');
  viewport.appendChild(canvas);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer), room = new RoomEnvironment();
  scene.environment = pmrem.fromScene(room, 0.04).texture;
  scene.environmentIntensity = 0.8;
  room.dispose?.();
  pmrem.dispose();
  scene.add(new THREE.HemisphereLight(0xf2f5ff, 0x1a2040, 0.6));
  const sun = new THREE.DirectionalLight(0xfff1dd, 2.6);
  sun.position.set(-0.7, 2.6, 2.1);
  sun.target.position.set(0.15, 1.15, 0.15);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0003;
  sun.shadow.normalBias = 0.0012;
  Object.assign(sun.shadow.camera, { left: -0.75, right: 0.75, top: 0.6, bottom: -0.6, near: 0.5, far: 4.5 });
  const cool = new THREE.DirectionalLight(0x9fc0ff, 0.8), warm = new THREE.DirectionalLight(0xffd9a8, 1);
  cool.position.set(2.4, 1.6, 1.6);
  warm.position.set(0.4, 2.4, -2.6);
  scene.add(sun, sun.target, cool, warm);

  const camera = new THREE.PerspectiveCamera(34, 1, 0.02, 20);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.rotateSpeed = 0.75;
  controls.zoomSpeed = 0.8;
  controls.minDistance = 0.14;
  controls.maxDistance = 3.5;
  let userMoved = false;
  controls.addEventListener('start', () => { userMoved = true; });

  // ---------------------------------------------------------------- guitarra e mãos
  let rig = null, disposed = false, visible = false, hands = 'on';
  const fade = createFade();
  const waiting = [];                    // quem pediu algo antes de a guitarra chegar
  let workers = [];                      // duas ou três mãos à obra: as poses ficam prontas antes da música
  const load = (name) => new GLTFLoader().loadAsync(assetUrl(name));
  // as guitarras já trazidas ficam guardadas: voltar para uma delas é na hora
  let model = 'classica', worn = null;
  const bodies = new Map();
  function bring(id) {
    if (!bodies.has(id)) {
      const got = Promise.all([load(`guitarras/${id}.glb`), fetch(assetUrl(`guitarras/${id}.json`)).then((r) => { if (!r.ok) throw new Error(`${id}.json: ${r.status}`); return r.json(); })]).then(([{ scene: body }, data]) => {
        body.traverse((o: any) => {
          if (!o.isMesh) return;
          o.castShadow = o.receiveShadow = true;
          if (o.material.map) o.material.map.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
        });
        return { scene: body, data };
      });
      got.catch(() => bodies.delete(id));
      bodies.set(id, got);
    }
    return bodies.get(id);
  }
  async function setModel(id) {
    model = id;
    if (!worn || worn === id) return;
    try {
      const { scene: body, data } = await bring(id);
      if (model !== id || disposed) return;
      rig.dress(body, data.strings);
      worn = id;
    } catch (error) {
      console.error('guitarra: o modelo não carregou', error);
      onError?.('Esse modelo de guitarra não carregou. Confira a internet e escolha de novo.');
    }
  }
  const ready = Promise.resolve().then(async () => {
    onLoading?.('Trazendo a guitarra…');
    const first = model, [{ scene: guitar, data }, L, R] = await Promise.all([bring(first), load('braco-esquerdo.glb'), load('braco-direito.glb')]);
    if (disposed) return false;
    workers = Array.from({ length: Math.max(1, Math.min(3, (navigator.hardwareConcurrency || 4) - 2)) }, () => {
      const worker = new Worker(new URL('./guitar-worker.ts', import.meta.url), { type: 'module' });
      worker.addEventListener('message', ({ data: { key, ...pose } }) => rig?.learn(key, pose));
      worker.addEventListener('error', (event) => { console.error('guitarra: as poses da mão pararam', event.message); onError?.('A mão esquerda parou. Recarregue a página.'); });
      return worker;
    });
    rig = createGuitarRig({ guitar, data, arms: { L: L.scene, R: R.scene }, ask: (queue) => workers.forEach((worker, k) => worker.postMessage({ queue: queue.filter((_, i) => i % workers.length === k) })) });
    for (const worker of workers) worker.postMessage(rig.numbers);
    for (const [side, arm] of [['L', L.scene], ['R', R.scene]] as const) fade.add(side, arm, new THREE.Vector3(...rig.bodies[side].shoulder).applyMatrix4(rig.space));
    for (const mesh of rig.hands.meshes()) { mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; }
    scene.add(rig.group);
    rig.setPart(null);
    look(hands);
    worn = first;
    if (model !== first) setModel(model);
    for (const run of waiting.splice(0)) run();
    onLoading?.(null);
    return true;
  }).catch((error) => {
    console.error('guitarra: não carregou', error);
    onLoading?.(null);
    onError?.('A guitarra não carregou. Recarregue a página.');
    return false;
  });

  // ---------------------------------------------------------------- relógio
  // A hora da música, em segundos, sai do relógio do som que se ouve; parada, fica em `still`.
  const audio = () => studio().ctx;
  const heard = () => { const ctx = audio(); return ctx.currentTime - (ctx.outputLatency || 0); };
  let origin = null, still = 0, version = 0;
  const now = () => (origin == null ? still : heard() - origin);

  // part: de arrangeFrets(); at(tempo) -> segundos; when: hora do áudio em que se está em `seconds`
  function play({ part, at, seconds, when }) {
    version++;
    const run = () => { rig.setPart(part, at); rig.wanted(seconds); };
    if (rig) run(); else waiting.push(run);
    origin = when - seconds;
  }
  function stop() {
    if (origin == null) return;
    still = now();
    origin = null;
    version++;
  }
  // A mão vai até uma posição e, se houver `played`, a palheta toca. ring: por quanto tempo as cordas soam.
  // Devolve a hora do áudio em que a palheta toca, para o som sair junto.
  async function reach(grip, played = [], { down = true, ring = 2.5 } = {}) {
    if (!rig) return null;
    const mine = ++version, held = rig.gripNow(now());
    const event = { start: LEAD, down, grip: 1, played: played.map((p) => ({ ...p, note: { loud: 0.75, ...p.note, start: LEAD, beats: ring } })), notes: [] };
    const part = {
      events: played.length ? [event] : [],
      grips: [{ fingers: held.fingers, home: held.home, start: LEAD - 0.32, end: LEAD, events: [{ start: LEAD - 0.32 }] }, { fingers: grip.fingers, home: grip.home, start: LEAD, end: 1e6, events: [event] }],
    };
    if (!rig.has(grip)) {                 // pose nova: um instante até ficar pronta
      still = now();
      origin = null;
      workers[0].postMessage({ queue: [{ key: rig.gripKey(grip), grip: { fingers: grip.fingers, home: grip.home } }] });
      for (let i = 0; i < 40 && !rig.has(grip); i++) await new Promise((r) => { setTimeout(r, 15); });
      if (mine !== version) return null;
    }
    rig.setPart(part, (t) => t);
    const when = audio().currentTime + LEAD + 0.01;
    origin = when - LEAD;
    return when;
  }
  // espera as posições dos próximos segundos, sem segurar a música por muito tempo
  async function warm_(seconds = 2, most = 900) {
    if (!await ready) return;
    const grips = () => rig.times?.grips.filter((g) => g.t >= now() - 1 && g.t < now() + seconds) ?? [];
    for (const end = performance.now() + most; performance.now() < end && grips().some((g) => !rig.has(g));) await new Promise((r) => { setTimeout(r, 25); });
  }

  // ---------------------------------------------------------------- câmera
  let view = 'frente';
  const spot = new THREE.Vector3(), moved = new THREE.Vector3(), follow = new THREE.Vector3();
  let following = false;
  const world = (x, y, z, to = new THREE.Vector3()) => to.set(x, y, z).applyMatrix4(rig.space);
  const HAND = { esquerda: { from: [0.02, 0.03, 0.4], wide: 0.24, tall: 0.2 }, direita: { from: [0.16, 0.2, 0.3], wide: 0.2, tall: 0.17 } };
  // onde a câmera de perto mira: o meio dos dedos, sobre as cordas
  function handSpot(hand, to) {
    if (view === 'direita') return world(0.004, -0.505, 0.015, to);
    const grip = rig.gripNow(now()), frets = grip.fingers.map((f) => pressAt(f.fret)), middle = frets.length ? frets.reduce((a, b) => a + b, 0) / frets.length : grip.home ?? 0.12;
    return world(0.008, -middle, 0.01, to);
  }
  function aim() {
    const tilt = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)), aspect = Math.max(0.4, camera.aspect);
    const reachOf = (wide, tall) => Math.max(tall / 2, wide / 2 / aspect) / tilt;
    following = view in HAND && !!rig;
    if (following) {
      const { from, wide, tall } = HAND[view];
      handSpot(view, follow);
      const way = new THREE.Vector3(...from).normalize().transformDirection(rig.space);
      controls.target.copy(follow);
      camera.position.copy(way).multiplyScalar(reachOf(wide, tall)).add(follow);
    } else if (view === 'olhos') {
      controls.target.set(0.17, 1.13, 0.2);
      camera.position.set(0.02, 1.6, -0.02).sub(controls.target).setLength(Math.max(0.5, reachOf(0.66, 0.3))).add(controls.target);
    } else {
      controls.target.set(0.17, 1.15, 0.12);
      camera.position.set(0.06, 0.1, 1).normalize().multiplyScalar(reachOf(1.16, 0.62)).add(controls.target);
    }
    controls.update();
  }
  function look(next) {
    hands = next;
    if (!rig) return;
    for (const mesh of rig.hands.meshes()) { mesh.visible = hands !== 'off'; mesh.castShadow = hands === 'on'; }
  }

  let last = 0;
  function tick(time) {
    const dt = Math.min(0.1, (time - last) / 1000);
    last = time;
    if (!visible || disposed || !rig) return;
    const at = now(), { left, right } = rig.update(at, origin == null);
    for (const [side, wrist] of [['L', left], ['R', right]]) {
      const hand = rig.hands.hands.get(side);
      if (wrist && hand?.elbow) fade.place(side, world(...wrist.pos as Vec3, moved), hand.elbow);
    }
    const goal = hands === 'dim' ? 1 : 0, step = dt / 0.45;
    fade.fade.value += Math.max(-step, Math.min(step, goal - fade.fade.value));
    if (following) {                      // a câmera anda com a mão, devagar, e guarda o ângulo da pessoa
      handSpot(view, spot);
      moved.copy(spot).sub(follow).multiplyScalar(1 - Math.exp(-dt * 3.2));
      follow.add(moved);
      camera.position.add(moved);
      controls.target.add(moved);
    }
    controls.update();
    renderer.render(scene, camera);
  }
  renderer.setAnimationLoop(tick);

  // ---------------------------------------------------------------- clique nas cordas
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), face = new THREE.Plane(), hit = new THREE.Vector3();
  let onTouch = null, down = null, hoverAt = 0;
  function spotUnder(x, y) {
    const rect = canvas.getBoundingClientRect();
    if (!rig || !rect.width) return null;
    ndc.set(((x - rect.left) / rect.width) * 2 - 1, -((y - rect.top) / rect.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    face.setFromNormalAndCoplanarPoint(moved.set(0, 0, 1).transformDirection(rig.space), world(0, 0, 0.003, hit));
    return ray.ray.intersectPlane(face, hit) ? rig.spotAt(hit) : null;
  }
  const on = {
    pointerdown: (e) => { if (e.button === 0) down = { x: e.clientX, y: e.clientY, id: e.pointerId }; },
    pointerup: (e) => {
      const from = down;
      down = null;
      if (!from || from.id !== e.pointerId || Math.hypot(e.clientX - from.x, e.clientY - from.y) > 6) return;
      const found = spotUnder(e.clientX, e.clientY);
      if (found) onTouch?.(found);
    },
    pointermove: (e) => {
      if (e.buttons) { canvas.style.cursor = ''; return; }
      if (performance.now() - hoverAt < 70) return;
      hoverAt = performance.now();
      canvas.style.cursor = spotUnder(e.clientX, e.clientY) ? 'pointer' : 'grab';
    },
    pointerleave: () => { canvas.style.cursor = ''; },
    pointercancel: () => { down = null; },
  };
  for (const [type, run] of Object.entries(on)) canvas.addEventListener(type, run);

  function resize() {
    const w = viewport.clientWidth, h = viewport.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    if (!userMoved) aim();
  }
  const watcher = new ResizeObserver(() => { if (visible) resize(); });
  watcher.observe(viewport);
  waiting.push(aim);

  return {
    el: canvas, ready, resize, play, stop, reach, warm: warm_,
    onTouch(run) { onTouch = run; },
    get view() { return view; },
    setView(next) { view = next in VIEWS ? next : 'frente'; userMoved = false; aim(); },
    setHands: look,
    setModel,
    setVisible(on_) { visible = !!on_; canvas.hidden = !on_; if (visible) resize(); },
    get group() { return rig?.group ?? null; },
    pose(dt) {
      if (!visible || disposed || !rig) return;
      const at = now(), { left, right } = rig.update(at, origin == null);
      for (const [side, wrist] of [['L', left], ['R', right]]) {
        const hand = rig.hands.hands.get(side);
        if (wrist && hand?.elbow) fade.place(side, world(...wrist.pos as Vec3, moved), hand.elbow);
      }
      const goal = hands === 'dim' ? 1 : 0, step = dt / 0.45;
      fade.fade.value += Math.max(-step, Math.min(step, goal - fade.fade.value));
      if (following) {
        handSpot(view, spot);
        moved.copy(spot).sub(follow).multiplyScalar(1 - Math.exp(-dt * 3.2));
        follow.add(moved);
      }
    },
    debug: () => ({ model: worn, loaded: !!rig, now: now(), running: origin != null, poses: rig?.poses.size ?? 0, missing: rig?.missing ?? 0, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles }),
    dispose() {
      disposed = true;
      renderer.setAnimationLoop(null);
      watcher.disconnect();
      for (const worker of workers) worker.terminate();
      for (const [type, run] of Object.entries(on)) canvas.removeEventListener(type, run);
      renderer.dispose();
      canvas.remove();
    },
  };
}
const OFFLINE = {
  el: null, ready: Promise.resolve(false), resize() {}, play() {}, stop() {}, reach: async () => null, warm: async () => {}, onTouch() {}, view: 'frente',
  setView() {}, setHands() {}, setModel() {}, setVisible() {}, debug: () => ({ offline: true }), dispose() {},
};
