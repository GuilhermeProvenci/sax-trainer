// Luz e lente de cinema para os vídeos: a mesma cena do site, com caixas de luz num quarto
// escuro, fundo azul e brilho. Só é carregado quando se abre a tela de vídeo.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const DUST = 260;
const seed = (i, k) => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };

export function createFilm({ renderer, scene, scale, handsRoot }) {
  const cam = new THREE.PerspectiveCamera(30, 16 / 9, 0.01, 30);

  // o ouro só mostra o que reflete: principal quente, contraluz fria, teto, e o azul por baixo
  const room = new THREE.Scene();
  room.background = new THREE.Color(0x05070f);
  const box = (color, power, size, at) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(...size), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide }));
    m.position.set(...at);
    m.lookAt(0, 0, 0);
    room.add(m);
  };
  box(0xffe2b0, 15, [2.2, 7], [5, 2, 3]);
  box(0x7fa4ff, 9, [1.2, 8], [-6, 1, -2]);
  box(0xffffff, 10, [6, 1], [0, 6, 1]);
  box(0xffb45e, 5, [1, 5], [-3, -1, 6]);
  box(0x3450b0, 2.2, [9, 3], [0, -5, 2]);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const light = pmrem.fromScene(room, 0.015);
  pmrem.dispose();
  room.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });

  const set = new THREE.Group();
  const key = new THREE.DirectionalLight(0xffe0b0, 1.5);
  const rim = new THREE.DirectionalLight(0x86a8ff, 2.2);
  rim.position.set(-3, 2, -3);
  set.add(key, rim);
  set.visible = false;
  scene.add(set);

  // fundo: um foco de luz na pelúcia azul
  const bg = document.createElement('canvas');
  const backdrop = new THREE.CanvasTexture(bg);
  backdrop.colorSpace = THREE.SRGBColorSpace;
  let painted = '';
  function paint({ bgx = 0.5, bgy = 0.45, bgr = 1.2, bgk = 0.85 }, w, h) {
    const id = [bgx, bgy, bgr, bgk, w, h].join();
    if (id === painted) return;
    painted = id;
    const height = Math.round((384 * h) / w);
    if (bg.height !== height || bg.width !== 384) { bg.width = 384; bg.height = height; backdrop.dispose(); }
    const c = bg.getContext('2d');
    c.fillStyle = '#04060f';
    c.fillRect(0, 0, bg.width, bg.height);
    const g = c.createRadialGradient(bgx * bg.width, bgy * bg.height, 0, bgx * bg.width, bgy * bg.height, bgr * Math.min(bg.height, bg.width));
    g.addColorStop(0, `rgba(58,84,176,${bgk})`);
    g.addColorStop(0.35, `rgba(32,50,124,${bgk * 0.72})`);
    g.addColorStop(0.7, `rgba(14,22,62,${bgk * 0.5})`);
    g.addColorStop(1, 'rgba(4,6,15,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, bg.width, bg.height);
    backdrop.needsUpdate = true;
  }

  const dot = document.createElement('canvas');
  dot.width = dot.height = 32;
  { const c = dot.getContext('2d'); const g = c.createRadialGradient(16, 16, 0, 16, 16, 16); g.addColorStop(0, '#fff'); g.addColorStop(1, 'transparent'); c.fillStyle = g; c.fillRect(0, 0, 32, 32); }
  const specks = new THREE.BufferGeometry();
  specks.setAttribute('position', new THREE.BufferAttribute(new Float32Array(DUST * 3), 3));
  const dust = new THREE.Points(specks, new THREE.PointsMaterial({ map: new THREE.CanvasTexture(dot), size: 0.0034, color: 0xffd9a0, transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending }));
  dust.frustumCulled = false;
  set.add(dust);

  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType, samples: 4 }));
  composer.setPixelRatio(1);
  composer.addPass(new RenderPass(scene, cam));
  const bloom = new UnrealBloomPass(new THREE.Vector2(8, 8), 0.38, 0.7, 0.82);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  const at = new THREE.Vector3();
  let size = '';
  return {
    // shot: { at, az, el, dist (unidades do modelo), envY, shift, macro, … }; t: segundos do filme
    render(shot, w, h, t) {
      if (size !== `${w}x${h}`) {
        size = `${w}x${h}`;
        renderer.setPixelRatio(1);
        renderer.setSize(w, h, false);
        composer.setSize(w, h);
        // o brilho é borrado mesmo: metade dos pontos basta
        bloom.setSize(w / 2, h / 2);
      }
      const kept = { env: scene.environment, power: scene.environmentIntensity, turn: scene.environmentRotation.y, back: scene.background, hands: handsRoot.visible };
      const lights = scene.children.filter((o) => o.isLight && o.visible);
      for (const l of lights) l.visible = false;
      set.visible = true;
      scene.environment = light.texture;
      scene.environmentIntensity = 1;
      scene.environmentRotation.y = shot.envY ?? 0;
      scene.background = backdrop;
      if (shot.macro) handsRoot.visible = false;
      paint(shot, w, h);

      const az = (shot.az * Math.PI) / 180;
      const el = (shot.el * Math.PI) / 180;
      const d = shot.dist * scale;
      at.set(...shot.at).multiplyScalar(scale);
      cam.aspect = w / h;
      cam.near = Math.max(0.004, d * 0.05);
      cam.far = d + 6;
      if (shot.shift) cam.setViewOffset(w, h, shot.shift[0] * w, shot.shift[1] * h, w, h); else cam.clearViewOffset();
      cam.updateProjectionMatrix();
      cam.position.set(at.x + d * Math.sin(az) * Math.cos(el), at.y + d * Math.sin(el), at.z + d * Math.cos(az) * Math.cos(el));
      cam.lookAt(at);
      key.position.set(Math.sin(az + 0.7) * 2, 1.6, Math.cos(az + 0.7) * 2);
      const p = specks.attributes.position;
      for (let i = 0; i < DUST; i++) {
        p.setXYZ(i, at.x + (((seed(i, 1) + t * 0.006 * (seed(i, 4) - 0.3) + 9) % 1) - 0.5) * 1.1, at.y + (((seed(i, 2) + t * 0.008 * (seed(i, 5) + 0.2)) % 1) - 0.5) * 0.8, at.z + (seed(i, 3) - 0.5) * 1.1);
      }
      p.needsUpdate = true;
      try { composer.render(); } finally {
        set.visible = false;
        for (const l of lights) l.visible = true;
        scene.environment = kept.env;
        scene.environmentIntensity = kept.power;
        scene.environmentRotation.y = kept.turn;
        scene.background = kept.back;
        handsRoot.visible = kept.hands;
      }
      return renderer.domElement;
    },
    dispose() {
      scene.remove(set);
      composer.dispose();
      bloom.dispose();
      light.dispose();
      backdrop.dispose();
      specks.dispose();
      dust.material.map.dispose();
      dust.material.dispose();
    },
  };
}

// ---- planos do vídeo promocional, em unidades do modelo. a -> b ao longo do plano.
const plan = (a, b) => ({ a, b: { ...a, ...b } });
const RUBIES = plan({ at: [6, 14, 15], az: 62, el: 4, dist: 150, envY: 2.2, bgk: 0.5, macro: true }, { at: [6, 80, 15], az: 76, el: 2, dist: 138, envY: 4.3 });
const BELL = plan({ at: [66, -5, 0], az: 48, el: 42, dist: 250, envY: 4.4, bgk: 0.6, macro: true }, { at: [62, 0, 0], az: 82, el: 28, dist: 225, envY: 6.4 });
const MOUTH = plan({ at: [-62, 185, 0], az: -62, el: 14, dist: 230, envY: 1.6, bgk: 0.6, macro: true }, { at: [-36, 172, 0], az: -26, el: 8, dist: 250, envY: 3.2 });
const LOW = plan({ at: [10, -170, 12], az: 24, el: -6, dist: 190, envY: 0, bgk: 0.5, macro: true }, { at: [16, -120, 12], az: -8, el: 4, dist: 200, envY: 1.7 });
const HERO = plan({ at: [0, -4, 0], az: 34, el: 3, dist: 900, envY: 0, whole: true }, { az: 12, el: 5, dist: 830, envY: 2.6 });
const BACK = plan({ at: [0, 0, 0], az: -36, el: 2, dist: 840, envY: 2, whole: true }, { az: -10, el: 5, dist: 880, envY: 3.4 });
const LEFT = plan({ at: [12, 22, 0], az: 64, el: 8, dist: 340, envY: 2.2 }, { at: [8, 30, 0], az: 40, el: 5, dist: 300, envY: 3.2 });
const RIGHT = plan({ at: [0, -112, 8], az: -22, el: 12, dist: 350, envY: 6.4 }, { at: [6, -116, 8], az: 12, el: 8, dist: 310, envY: 7.4 });
const BOTH = plan({ at: [0, -50, 0], az: -34, el: 6, dist: 640, envY: 1 }, { at: [0, -46, 0], az: -8, el: 4, dist: 600, envY: 2.4 });
export const CAMERAS = {
  cinema: { shots: [HERO, LEFT, BOTH, RUBIES, RIGHT, BACK, BELL, LEFT, HERO, LOW, BOTH, MOUTH, RIGHT] },
  calm: { shots: null },
  hands: { shots: [LEFT, RIGHT, BOTH] },
  detail: { shots: [RUBIES, BELL, LOW, MOUTH] },
};
