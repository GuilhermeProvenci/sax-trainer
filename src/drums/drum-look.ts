// Cores e texturas da bateria 3D. As texturas são desenhadas aqui mesmo, sem baixar imagem.
import * as THREE from 'three';
import { FINISHES } from './drum-layout.ts';

const { PI, sin, cos, random } = Math;

function canvas(w, h, draw, { color = true, repeat = false } = {}) {
  if (typeof document === 'undefined') return null;
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}
const pixels = (w, h, at) => (g) => {
  const image = g.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) image.data.set([...at(x, y), 255], (y * w + x) * 4);
  g.putImageData(image, 0, 0);
};

// purpurina: cada floco reflete para um lado
const flakes = () => canvas(256, 256, pixels(256, 256, () => { const a = random() * 2 * PI, r = random() ** 2 * 118; return [128 + r * cos(a), 128 + r * sin(a), 225]; }), { color: false, repeat: true });
const grain = () => canvas(512, 256, (g, w, h) => {
  g.fillStyle = '#fff'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 260; i++) {
    const y = random() * h, wave = random() * 5;
    g.strokeStyle = `rgba(60,28,8,${0.04 + random() * 0.14})`; g.lineWidth = 0.5 + random() * 1.8;
    g.beginPath();
    for (let x = 0; x <= w; x += 16) g.lineTo(x, y + sin((x / w) * 2 * PI + i) * wave);
    g.stroke();
  }
}, { repeat: true });
// sulcos do torno e o martelado: a coordenada v vai do furo à borda e volta por baixo
const lathed = () => {
  const ring = Array.from({ length: 1024 }, () => random());
  return canvas(8, 1024, pixels(8, 1024, (x, y) => { const v = 205 + ring[y] * 50 - (y % 41 < 2 ? 40 : 0); return [v, v, v]; }), { color: false });
};
const worn = () => canvas(4, 256, (g, w, h) => { const s = g.createLinearGradient(0, h, 0, 0); s.addColorStop(0, '#cfc9bd'); s.addColorStop(0.2, '#dcd7cb'); s.addColorStop(0.45, '#f1ede4'); s.addColorStop(1, '#f4f1ea'); g.fillStyle = s; g.fillRect(0, 0, w, h); });

// pele da frente do bumbo: rubi entre baquetas cruzadas, desenho deste site
const front = () => canvas(1024, 1024, (g) => {
  g.fillStyle = '#0b0b0f'; g.fillRect(0, 0, 1024, 1024);
  g.translate(512, 512);
  const glow = g.createRadialGradient(0, 0, 40, 0, 0, 500);
  glow.addColorStop(0, 'rgba(150,14,44,.55)'); glow.addColorStop(0.6, 'rgba(60,6,20,.25)'); glow.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = glow; g.fillRect(-512, -512, 1024, 1024);
  g.strokeStyle = '#d9b25f';
  for (const [r, w] of [[440, 7], [422, 2]]) { g.lineWidth = w; g.beginPath(); g.arc(0, 0, r, 0, 2 * PI); g.stroke(); }
  for (let i = 0; i < 48; i++) { g.save(); g.rotate((i * 2 * PI) / 48); g.fillStyle = '#d9b25f'; g.beginPath(); const l = i % 4 ? 12 : 26; g.moveTo(-4, -412); g.lineTo(0, -412 + l); g.lineTo(4, -412); g.fill(); g.restore(); }
  for (const s of [-1, 1]) {                   // baquetas
    g.save(); g.rotate(s * 0.72);
    const wood = g.createLinearGradient(-14, 0, 14, 0); wood.addColorStop(0, '#8b6636'); wood.addColorStop(0.45, '#f0d6a4'); wood.addColorStop(1, '#7a5629');
    g.fillStyle = wood; g.beginPath(); g.moveTo(-14, 350); g.lineTo(-13, -190); g.quadraticCurveTo(-7, -300, -6, -318); g.lineTo(6, -318); g.quadraticCurveTo(7, -300, 13, -190); g.lineTo(14, 350); g.closePath(); g.fill();
    g.beginPath(); g.ellipse(0, -336, 11, 22, 0, 0, 2 * PI); g.fill(); g.restore();
  }
  // rubi lapidado
  const outer = Array.from({ length: 8 }, (_, i) => [cos((i + 0.5) * PI / 4) * 158, sin((i + 0.5) * PI / 4) * 158]), inner = outer.map(([x, y]) => [x * 0.55, y * 0.55]);
  g.shadowColor = '#ff3b63'; g.shadowBlur = 46; g.fillStyle = '#7d0a22'; g.beginPath(); outer.forEach((p) => g.lineTo(...p)); g.fill(); g.shadowBlur = 0;
  outer.forEach((p, i) => { const q = outer[(i + 1) % 8]; g.fillStyle = ['#ff7d98', '#e0234f', '#a80f35', '#8b0b2a', '#5f0519', '#8b0b2a', '#c4163f', '#f2486d'][(i + 5) % 8]; g.beginPath(); g.moveTo(...p); g.lineTo(...q); g.lineTo(...inner[(i + 1) % 8]); g.lineTo(...inner[i]); g.closePath(); g.fill(); });
  const face = g.createLinearGradient(-80, -80, 80, 80); face.addColorStop(0, '#ffb1c0'); face.addColorStop(0.35, '#ee2f5a'); face.addColorStop(1, '#8b0b2a');
  g.fillStyle = face; g.beginPath(); inner.forEach((p) => g.lineTo(...p)); g.fill();
  g.strokeStyle = '#e8c877'; g.lineWidth = 7; g.beginPath(); outer.forEach((p) => g.lineTo(...p)); g.closePath(); g.stroke();
});

const carpet = () => canvas(1024, 720, (g, w, h) => {
  g.fillStyle = '#3c0b17'; g.fillRect(0, 0, w, h);
  const frame = (m, color, width) => { g.strokeStyle = color; g.lineWidth = width; g.strokeRect(m, m, w - 2 * m, h - 2 * m); };
  frame(14, '#b58a45', 5); frame(48, '#16204d', 40); frame(74, '#b58a45', 4); frame(92, '#6d1427', 18);
  const flower = (x, y, r, a, b) => { for (let i = 0; i < 8; i++) { g.save(); g.translate(x, y); g.rotate((i * PI) / 4); g.fillStyle = i % 2 ? a : b; g.beginPath(); g.ellipse(0, -r * 0.55, r * 0.2, r * 0.46, 0, 0, 2 * PI); g.fill(); g.restore(); } g.fillStyle = '#d9b25f'; g.beginPath(); g.arc(x, y, r * 0.16, 0, 2 * PI); g.fill(); };
  for (let x = 48; x < w; x += 58) for (const y of [48, h - 48]) flower(x, y, 17, '#b58a45', '#a12440');
  for (let y = 106; y < h - 60; y += 58) for (const x of [48, w - 48]) flower(x, y, 17, '#b58a45', '#a12440');
  for (let i = 0; i < 7; i++) for (let j = 0; j < 4; j++) flower(160 + i * 117 + (j % 2) * 58, 170 + j * 127, 30, '#7d1830', '#1c2860');
  flower(w / 2, h / 2, 150, '#a12440', '#1c2860');
  // trama do tecido
  g.globalAlpha = 0.16;
  for (let y = 0; y < h; y += 3) { g.fillStyle = y % 2 ? '#000' : '#fff'; g.fillRect(0, y, w, 1); }
});

export function createLook() {
  const std = (o) => new THREE.MeshStandardMaterial(o);
  const phys = (o) => new THREE.MeshPhysicalMaterial(o);
  const both = { side: THREE.DoubleSide };
  const spark = flakes(), wood = grain(), rings = lathed();
  spark?.repeat.set(4, 2);
  const plate = (color, roughness) => phys({ color, metalness: 1, roughness, bumpMap: rings, bumpScale: 0.35, roughnessMap: rings, anisotropy: 0.75, anisotropyRotation: PI / 2, ...both });
  const M = {
    casco: phys({ roughness: 0.32, metalness: 0.5, clearcoat: 1, clearcoatRoughness: 0.04, ...both }),
    caixa: phys({ color: 0x33353b, roughness: 0.2, metalness: 1, clearcoat: 0.6, clearcoatRoughness: 0.08, ...both }),
    aro: phys({ color: 0x131216, roughness: 0.3, metalness: 0.2, clearcoat: 1, clearcoatRoughness: 0.06 }),
    pele: std({ color: 0xffffff, map: worn(), roughness: 0.78, metalness: 0, ...both }),
    frente: phys({ color: 0xffffff, map: front(), roughness: 0.42, metalness: 0, clearcoat: 0.5, clearcoatRoughness: 0.2, ...both }),
    cromo: std({ color: 0xeceef3, roughness: 0.13, metalness: 1 }),
    aco: std({ color: 0xa9adb6, roughness: 0.3, metalness: 1 }),
    latao: std({ color: 0xe0ab4c, roughness: 0.22, metalness: 1 }),
    preto: std({ color: 0x141518, roughness: 0.5, metalness: 0.4 }),
    borracha: std({ color: 0x0d0d0f, roughness: 0.92, metalness: 0 }),
    feltro: std({ color: 0xd8d2c4, roughness: 1, metalness: 0 }),
    couro: phys({ color: 0x17151a, roughness: 0.55, metalness: 0, clearcoat: 0.25, clearcoatRoughness: 0.5 }),
    madeira: std({ color: 0xe3c08d, roughness: 0.55, metalness: 0 }),
    prato: plate(0xe2ad4f, 0.3),
    china: plate(0xc98f3a, 0.36),
    tapete: std({ color: 0xffffff, map: carpet(), roughness: 1, metalness: 0 }),
  };
  function setFinish(id) {
    const color = (FINISHES[id] ?? FINISHES.rubi)[1];
    const timber = id === 'madeira' || id === 'vinho';
    M.casco.color.setHex(color);
    M.casco.metalness = timber ? 0 : id === 'perola' ? 0.15 : 0.55;
    M.casco.map = timber ? wood : null;
    M.casco.normalMap = timber ? null : spark;
    M.casco.normalScale.setScalar(id === 'preto' ? 0.35 : 0.55);
    M.casco.needsUpdate = true;
  }
  setFinish('rubi');
  return { materials: M, setFinish, dispose() { for (const m of Object.values(M)) { m.map?.dispose(); m.dispose(); } spark?.dispose(); wood?.dispose(); rings?.dispose(); } };
}
