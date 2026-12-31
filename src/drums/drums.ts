// Bateria 3D: a cena, a câmera, o som e a sequência do que se toca. A bateria em si é montada em
// drum-rig.ts, com o número de peças que a pessoa escolher; aqui ela só recebe os gestos na hora.
import type { Vec3 } from '../core/types.ts';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { studio, unlockAudio } from '../audio/audio.ts';
import { loadBand, drumTake } from '../audio/band.ts';
import { DRUM_BPM, HAND } from '../music/grooves.ts';
import { banksOf, makeKit } from './drum-kit.ts';
import { createDrumSound } from './drum-sound.ts';
import { STAGE, lettersOf } from './drum-layout.ts';
import { createLook } from './drum-look.ts';
import { createRig } from './drum-rig.ts';
import { splitFeet } from './drum-motion.ts';

const AHEAD = 1.6;              // s de batidas agendadas à frente no relógio do áudio (como a banda)
const LOOK = 80;                // ms entre os enchimentos da fila do ritmo
const TOUCH = 0.045;            // s entre o clique e a baqueta encostar
// de onde se olha: para onde (alvo) e de que lado; a distância depende do tamanho do kit
export const VIEWS = { banco: 'Do banco', frente: 'De frente', pes: 'Os pedais' };

export function createDrums({ viewport, onLoading, onError }) {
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
  canvas.setAttribute('aria-label', 'Bateria 3D');
  viewport.appendChild(canvas);

  // ---------------------------------------------------------------- cena
  const scene = new THREE.Scene();

  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const envTexture = pmrem.fromScene(room, 0.04).texture;
  scene.environment = envTexture;
  scene.environmentIntensity = 0.85;
  room.dispose?.();
  pmrem.dispose();

  const camera = new THREE.PerspectiveCamera(40, 1, 0.05, 60);

  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.rotateSpeed = 0.75;
  controls.zoomSpeed = 0.8;
  controls.minDistance = 0.45;
  controls.maxDistance = 9;
  controls.minPolarAngle = 0.12;
  controls.maxPolarAngle = Math.PI * 0.495;
  let userMovedCamera = false;
  controls.addEventListener('start', () => { userMovedCamera = true; });


  scene.add(new THREE.HemisphereLight(0xf2f5ff, 0x1a2040, 0.6));
  const keyLight = new THREE.DirectionalLight(0xfff1dd, 2.8);
  keyLight.position.set(2.2, 4.2, -2.4);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.bias = -0.0004;
  keyLight.shadow.normalBias = 0.012;
  Object.assign(keyLight.shadow.camera, { left: -2.3, right: 2.3, top: 2.3, bottom: -2.3, near: 1, far: 9 });
  scene.add(keyLight);
  const fillLight = new THREE.DirectionalLight(0x9fc0ff, 0.8);
  fillLight.position.set(-2.8, 1.8, -1.4);
  scene.add(fillLight);
  const backLight = new THREE.DirectionalLight(0xffd9a8, 1.1);
  backLight.position.set(0, 2.6, 3.6);
  scene.add(backLight);

  // a sombra no chão em volta do tapete
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(9, 9), new THREE.ShadowMaterial({ opacity: 0.35 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.004;
  floor.receiveShadow = true;
  scene.add(floor);

  // ---------------------------------------------------------------- a bateria
  const look = createLook();
  const rig = createRig(look.materials);
  scene.add(rig.group);
  let stage = null;               // a montagem que está em cena
  let wanted = STAGE;
  let building = 0;
  let onStage = null;
  let disposed = false;
  let visible = false;
  let lent = false;               // a bateria está na cena do vídeo (film)

  const shapeOf = ({ finish, ...counts }) => JSON.stringify(counts);
  function setStage(next) {
    wanted = { ...STAGE, ...next };
    if (stage && shapeOf(stage) === shapeOf(wanted)) {
      if (stage.finish !== wanted.finish) look.setFinish(wanted.finish);
      stage = wanted;
      return;
    }
    if (building) return;                       // a que está na fila já monta com o pedido mais novo
    onLoading?.('Montando a bateria…');
    building = setTimeout(() => {
      building = 0;
      if (disposed) return;
      try {
        rig.build(wanted);
        look.setFinish(wanted.finish);
        stage = wanted;
        for (const gesture of pendingVisual) rig.plan(gesture);      // no meio da música, segue
        if (pattern) pattern.notes = withFeet(pattern.written);
        if (!userMovedCamera) aimCamera();
        onLoading?.(null);
        onStage?.();
      } catch (error) {
        console.error('bateria: falha ao montar', error);
        onLoading?.(null);
        onError?.('Não deu para montar esta bateria. Escolha outra montagem.');
      }
    }, 20);
  }
  const letters = () => (rig.layout ? lettersOf(rig.layout) : new Set('bchafrkxpgtm'));

  // ---------------------------------------------------------------- áudio
  // Mesmo contexto, mesmas gravações e mesmo rodízio de takes da banda do "Ouvir junto".
  let audio = null;              // { ctx, sound }
  let heavy = false;             // a batida na tela é das pesadas? quem escolhe o timbre é o painel
  let needs = null;
  let partLevel = 1;             // volume da bateria que toca sozinha; os toques da pessoa não mudam
  let soundKit = null;
  let soundContext = null;
  let audioReady = null;
  let pattern = null;            // { name, notes, total, bpm, pulse, idx, cycleStart, timer, sources }
  let patternBpm = DRUM_BPM.rock;
  const pendingVisual = [];      // toques já agendados no áudio, esperando a hora de aparecer, em ordem
  let lastHit = null;
  let lastScheduled = null;
  let scheduledCount = 0;
  let tickCount = 0;
  let drawnCount = 0;
  const liveSources = new Set<any>(); // toques avulsos (para parar no dispose)

  function ensureAudio() {
    if (audioReady) return audioReady;
    audioReady = (async () => {
      try {
        const { ctx, out: master, reverb } = studio();
        unlockAudio().catch(() => {});   // retomar dentro do gesto; o relógio do áudio cuida do resto
        await loadBand(banksOf(soundKit ?? makeKit()));
        if (ctx.state === 'suspended') ctx.resume().catch(() => {});
        if (!audio) {
          audio = { ctx, sound: createDrumSound({ ctx, out: master, reverb, take: drumTake }) };
          setSound(soundKit ?? makeKit());
          audio.sound.setPart(partLevel);
          rig.reset();             // daqui em diante o relógio é o do som
          pendingVisual.length = 0;
        }
        return true;
      } catch (err) {
        console.warn('bateria: áudio indisponível', err);
        audioReady = null;
        return false;
      }
    })();
    return audioReady;
  }

  // Um toque: gravação, timbre e efeitos ficam em drum-sound.ts.
  function fire(piece, when, gain, { loud, track = null, until, foot }: { loud?: number; track?: any; until?: number; foot?: string | null } = {}) {
    const sources = track?.sources ?? liveSources;
    const shot = audio?.sound.fire(piece, when, gain, { loud, until, foot, part: !!track, onEnd: (done) => sources.delete(done) });
    if (!shot) return null;
    sources.add(shot);
    scheduledCount++;
    lastScheduled = { piece, take: shot.take, at: Math.round(shot.when * 1000) };
    return shot;
  }

  function setSound(next) {
    soundKit = next;
    if (!audio) return;
    audio.sound.setKit(next);
    loadBand(banksOf(next)).catch((err) => console.warn('bateria: faltou parte do kit', err));
  }

  const onFirstGesture = () => { ensureAudio(); };
  document.addEventListener('pointerdown', onFirstGesture, { capture: true, passive: true });
  document.addEventListener('keydown', onFirstGesture, { capture: true, passive: true });
  // o mesmo relógio do som que se ouve
  const clock = () => (audio ? audio.ctx.currentTime - (audio.ctx.outputLatency || 0) : performance.now() / 1000);

  // ---------------------------------------------------------------- batidas e ritmos
  const withFeet = (notes) => splitFeet(notes, 60 / patternBpm, wanted.kicks > 1);
  function fillPattern() {
    if (!pattern || !audio) return;
    const { ctx } = audio;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    const horizon = ctx.currentTime + AHEAD;
    let guard = 0;
    while (pattern && guard++ < 512) {
      if (pattern.idx >= pattern.notes.length) {
        if (pattern.once || !pattern.notes.length) {
          if (pattern.once && ctx.currentTime > pattern.cycleStart + pattern.total * pattern.pulse + 0.3) pattern.onEnd?.();
          break;
        }
        pattern.idx = 0;
        pattern.cycleStart += pattern.total * pattern.pulse;
      }
      const note = pattern.notes[pattern.idx];
      const when = pattern.cycleStart + note.t * pattern.pulse;
      if (when > horizon) break;
      pattern.idx++;
      if (when < ctx.currentTime - 0.06) continue; // atrasou (aba escondida): não toca fora do tempo
      // mesmo peso da banda: acento 1, normal 0.75, chimbal fora do tempo 0.65
      const offbeat = (note.piece === 'h' || note.piece === 'r') && Math.abs(note.t - Math.round(note.t)) > 1e-6;
      // ninguém bate igual duas vezes: a força varia um pouco e a caixa senta atrás do tempo
      const gain = 0.6 * note.loud * (offbeat ? 0.65 : 1) * (0.93 + Math.random() * 0.14);
      const late = note.piece === 'c' && note.t % 2 === 1 ? 0.008 : Math.random() * 0.004;
      const closes = note.piece === 'a' && pattern.notes.slice(pattern.idx).find((n) => 'hf'.includes(n.piece) && n.t > note.t);
      const until = note.piece === 'a' ? when + (Math.min(closes ? closes.t : note.t + 1, note.t + 1) - note.t) * pattern.pulse : Infinity;
      fire(note.piece, when + late, gain, { loud: note.loud, track: pattern, until, foot: note.foot });
      // a mão e o pé precisam saber antes: levantam e chegam na hora
      const gesture = { when, letter: note.piece, side: note.side, place: note.place, foot: note.foot, power: note.loud, until: until < Infinity ? until : undefined };
      pendingVisual.push(gesture);
      rig.plan(gesture);
    }
  }

  // spec: { name, notes, total, bpm, when (relógio do áudio), from (tempo), once, onEnd }
  function playPattern(spec) {
    stopPattern();
    if (!audio) return false;
    patternBpm = spec.bpm > 0 ? spec.bpm : patternBpm;
    const pulse = 60 / patternBpm;
    const from = spec.from ?? 0;
    const next = spec.notes.findIndex((n) => n.t >= from - 1e-6);
    pattern = {
      ...spec,
      written: spec.notes,
      notes: withFeet(spec.notes),
      bpm: patternBpm,
      pulse,
      idx: next < 0 ? spec.notes.length : next,
      cycleStart: (spec.when ?? audio.ctx.currentTime + 0.12) - from * pulse,
      sources: new Set(),
      timer: setInterval(fillPattern, LOOK),
    };
    fillPattern();
    return true;
  }

  // as notas mudaram: segue do mesmo lugar
  function update({ notes, total }) {
    if (!pattern) return;
    pattern.written = notes;
    pattern.notes = withFeet(notes);
    pattern.total = total;
    setTempo(pattern.bpm);
  }

  // cancela o que começaria depois de `from` (o que já está soando termina naturalmente)
  function cancelUpcoming(from) {
    if (!pattern || !audio) return;
    for (const shot of [...pattern.sources]) {
      if (shot.when > from) {
        try { shot.src.stop(); } catch { /* já parou */ }
        pattern.sources.delete(shot);
      }
    }
    for (let i = pendingVisual.length - 1; i >= 0; i--) {
      if (pendingVisual[i].when > from) pendingVisual.splice(i, 1);
    }
    rig.cancel(from);
  }

  // at: hora do áudio em que ele sai (0: já)
  function stopPattern(at = 0) {
    if (!pattern) {
      pendingVisual.length = 0;
      return;
    }
    clearInterval(pattern.timer);
    cancelUpcoming(audio ? Math.max(at, audio.ctx.currentTime) : 0);
    pattern = null;
    if (!audio) pendingVisual.length = 0;
  }

  // troca o andamento sem parar: mantém a posição na levada e reagenda o que falta
  function setTempo(bpm) {
    if (!(bpm > 0)) return;
    patternBpm = bpm;
    if (!pattern || !audio) return;
    const { ctx } = audio;
    const now = ctx.currentTime;
    const heard = now - (ctx.outputLatency || 0);
    const total = pattern.total;
    const pos = (heard - pattern.cycleStart) / pattern.pulse;
    const wrapped = pos < 0 ? 0 : ((pos % total) + total) % total;
    cancelUpcoming(now);
    pattern.bpm = bpm;
    pattern.pulse = 60 / bpm;
    pattern.notes = withFeet(pattern.written);      // mais depressa, o bumbo passa a pedir os dois pés
    pattern.cycleStart = now + 0.04 - wrapped * pattern.pulse;
    let idx = pattern.notes.findIndex((n) => n.t >= wrapped - 1e-6);
    if (idx < 0 && pattern.once) idx = pattern.notes.length;
    else if (idx < 0) {
      idx = 0;
      pattern.cycleStart += total * pattern.pulse;
    }
    pattern.idx = idx;
    fillPattern();
  }

  function drainVisual(now) {
    while (pendingVisual.length && pendingVisual[0].when <= now) {
      const gesture = pendingVisual.shift();
      if (now - gesture.when > 0.4) continue;    // atrasou demais: pula o desenho
      rig.strike(gesture, now);
      lastHit = gesture;
      drawnCount++;
    }
  }

  // Um toque avulso: o som sai já, a baqueta (ou o pé) chega logo em seguida.
  function hit(letter, side = null) {
    const hand = 'bf'.includes(letter) ? null : side ?? HAND[letter] ?? 'R';
    const pressed = performance.now(), when = clock() + TOUCH;
    const gesture = { when, letter, side: hand, foot: letter === 'b' ? side ?? 'R' : null, power: 0.8, until: letter === 'a' ? when + 1.2 : undefined };
    const at = pendingVisual.findIndex((g) => g.when > when);
    pendingVisual.splice(at < 0 ? pendingVisual.length : at, 0, gesture);
    rig.plan(gesture);
    audition(letter, pressed, gesture.foot);
  }
  function audition(letter, pressed = performance.now(), foot = null) {
    const play = () => fire(letter, audio.ctx.currentTime + 0.008, 0.6 * 0.9, { loud: 1, foot });
    if (audio) play();
    else ensureAudio().then((ok) => { if (ok && audio && performance.now() - pressed < 800) play(); });
  }

  // Um compasso curto para ouvir o kit que se acabou de escolher; se já há música, ela mesma mostra.
  const DEMO: [number, ...string[]][] = [[0, 'b', 'p'], [0.5, 'h'], [1, 'c', 'h'], [1.5, 'h'], [1.75, 'b'], [2, 't'], [2.25, 't'], [2.5, 'm'], [2.75, 'g'], [3, 'b', 'p']];
  let demos = 0;
  async function demo() {
    const mine = ++demos;
    if (!await ensureAudio() || !await loadBand(banksOf(soundKit)).then(() => true, () => false)) return;
    if (pattern || !visible || mine !== demos) return;
    for (const shot of liveSources) if (shot.when > audio.ctx.currentTime) { try { shot.src.stop(); } catch { /* já parou */ } }
    const start = audio.ctx.currentTime + 0.25;
    rig.cancel(audio.ctx.currentTime);
    pendingVisual.length = 0;
    for (const [at, ...group] of DEMO) for (const letter of group) {
      const when = start + at * 0.5;
      const gesture = { when, letter, side: letter === 'b' ? null : HAND[letter], foot: letter === 'b' ? 'R' : null, power: 0.75 };
      pendingVisual.push(gesture);
      rig.plan(gesture);
      fire(letter, when, 0.6 * 0.75, { loud: 0.75 });
    }
  }

  // ---------------------------------------------------------------- câmera
  let view = 'banco';
  const TILT = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  function aimCamera() {
    const reach = rig.layout?.reach ?? 1.2, aspect = Math.max(0.4, camera.aspect);
    const [target, from, wide, tall] = ({
      frente: [[0, 0.6, 0.05], [0.16, 0.24, -1], reach * 0.95, 0.7],
      banco: [[0, 0.55, -0.02], [0, 0.72, 1], reach * 0.92, 0.66],
      pes: [[wanted.kicks > 1 ? -0.02 : 0, 0.16, 0.2], [0.55, 0.42, 1], 0.5, 0.28],
    } as Record<string, [Vec3, Vec3, number, number]>)[view];
    const far = Math.max(tall, wide / aspect) / TILT + (view === 'pes' ? 0.1 : 0.35);
    controls.target.set(...target);
    camera.position.set(...from).normalize().multiplyScalar(far).add(controls.target);
    controls.update();
  }

  function tick() {
    if (!visible || disposed || lent) return;
    tickCount++;
    const now = clock();
    drainVisual(now);
    rig.update(now);
    controls.update();
    renderer.render(scene, camera);
  }
  renderer.setAnimationLoop(tick);

  // ---------------------------------------------------------------- clique nas peças
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  function pickAt(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height || !rig.targets.length) return null;
    ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const found = raycaster.intersectObjects(rig.targets, false)[0];
    if (!found) return null;
    const { letter, side } = found.object.userData;
    return { letter, side: side ?? (found.point.x < -0.05 ? 'L' : 'R') };
  }


  let downInfo = null;
  let hoverAt = 0;
  const onPointerDown = (e) => {
    if (e.button !== 0) return;
    downInfo = { x: e.clientX, y: e.clientY, id: e.pointerId };
  };
  const onPointerUp = (e) => {
    if (!downInfo || e.pointerId !== downInfo.id) { downInfo = null; return; }
    const moved = Math.hypot(e.clientX - downInfo.x, e.clientY - downInfo.y);
    downInfo = null;
    if (moved > 6) return;
    const picked = pickAt(e.clientX, e.clientY);
    if (picked) hit(picked.letter, picked.side);
  };
  const onPointerMove = (e) => {
    if (e.buttons) { canvas.style.cursor = ''; return; }
    const now = performance.now();
    if (now - hoverAt < 70) return;
    hoverAt = now;
    canvas.style.cursor = pickAt(e.clientX, e.clientY) ? 'pointer' : 'grab';
  };
  const onPointerLeave = () => { canvas.style.cursor = ''; };
  const onPointerCancel = () => { downInfo = null; };
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerleave', onPointerLeave);
  canvas.addEventListener('pointercancel', onPointerCancel);

  // ---------------------------------------------------------------- redimensionamento
  function resize() {
    const w = viewport.clientWidth;
    const h = viewport.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    if (!userMovedCamera) aimCamera();
  }
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(viewport);
  resize();
  setStage(STAGE);

  return {
    el: canvas,
    resize,
    hit,
    audition: (letter) => audition(letter),
    ready: ensureAudio,
    setStage,
    // Montada, com o som e o timbre dela carregados.
    async settled() {
      const ready = await ensureAudio();
      if (ready) await loadBand(banksOf(soundKit)).catch(() => {});
      while (building && !disposed) await new Promise((r) => { setTimeout(r, 30); });
      return ready;
    },
    // Empresta a bateria para a cena do vídeo: { group, layout, pose(raw), close() }.
    // raw: grava-se antes de o som sair pela caixa, então o desenho também não espera.
    film() {
      if (lent) return null;
      lent = true;
      return {
        group: rig.group,
        get layout() { return rig.layout; },
        pose(raw) {
          const now = raw && audio ? audio.ctx.currentTime : clock();
          drainVisual(now);
          rig.update(now);
        },
        close() {
          if (!lent) return;
          lent = false;
          rig.group.visible = true;
          rig.group.position.set(0, 0, 0);
          rig.group.rotation.y = 0;
          scene.add(rig.group);
        },
      };
    },
    get stage() { return wanted; },
    get letters() { return letters(); },
    onStage(callback) { onStage = callback; },
    get view() { return view; },
    setView(next) { view = next in VIEWS ? next : 'banco'; userMovedCamera = false; aimCamera(); },
    // on: se a batida é pesada; used: as peças que ela pede
    setHeavy: (on, used) => { heavy = on; needs = used; soundContext?.(heavy, needs); },
    setSound,
    setPart(level) { partLevel = level; audio?.sound.setPart(level); },
    setSoundContext: (callback) => { soundContext = callback; soundContext?.(heavy, needs); },
    demo,
    playPattern,
    update,
    stopPattern,
    setTempo,
    // em que tempo da música está a hora `t` do áudio
    timeAt: (t) => (pattern ? (t - pattern.cycleStart) / pattern.pulse : null),
    position() {
      if (!pattern || !audio) return null;
      const heard = audio.ctx.currentTime - (audio.ctx.outputLatency || 0);
      const position = (heard - pattern.cycleStart) / pattern.pulse;
      if (position < 0) return null;
      return ((position % pattern.total) + pattern.total) % pattern.total;
    },
    setVisible(on) {
      visible = !!on;
      canvas.hidden = !on;
      if (on) resize();
    },
    debug() {
      const ctx = audio?.ctx;
      return {
        stage, letters: [...letters()].join(''), triangles: renderer.info.render.triangles, calls: renderer.info.render.calls,
        lastHit, audio: { state: ctx?.state ?? 'none', loaded: !!audio, scheduled: scheduledCount, last: lastScheduled, latency: ctx?.outputLatency ?? 0 },
        ticks: tickCount, drawn: drawnCount,
        pattern: pattern && { name: pattern.name, bpm: pattern.bpm, total: pattern.total, notes: pattern.notes.length, next: pattern.idx, queued: pendingVisual.length, live: pattern.sources.size },
      };
    },
    dispose() {
      stopPattern();
      disposed = true;
      renderer.setAnimationLoop(null);
      resizeObserver.disconnect();
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerleave', onPointerLeave);
      canvas.removeEventListener('pointercancel', onPointerCancel);
      document.removeEventListener('pointerdown', onFirstGesture, { capture: true });
      document.removeEventListener('keydown', onFirstGesture, { capture: true });
      for (const shot of liveSources) { try { shot.src.stop(); } catch { /* já parou */ } }
      liveSources.clear();
      pendingVisual.length = 0;
      if (audio) { audio.sound.disconnect(); audio = null; }
      audioReady = null;              // o contexto é compartilhado com o sax e a banda: não fecha
      clearTimeout(building);
      rig.clear();
      look.dispose();
      envTexture.dispose();
      renderer.dispose();
      canvas.remove();
    },
  };
}
const OFFLINE = {
  el: null, resize() {}, hit() {}, audition() {}, playPattern() {}, stopPattern() {}, setTempo() {}, setStage() {}, stage: STAGE, letters: new Set('bchafrkxpgtm'),
  onStage() {}, view: 'banco', setView() {}, setPart() {}, setSound() {}, setHeavy() {}, setSoundContext() {}, demo() {}, settled: async () => false, film: () => null,
  setVisible() {}, ready: async () => false, update() {}, timeAt: () => null, position: () => null, debug() { return { offline: true }; }, dispose() {},
};
