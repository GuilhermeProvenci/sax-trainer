// Uma página de mentira para os testes de tela: o navegador é o happy-dom, o som só anda o relógio e toda gravação "chega".
import assert from 'node:assert/strict';
import { Window } from 'happy-dom';
import { createServer } from 'vite';

export const wait = (ms) => new Promise((done) => setTimeout(done, ms));
export const until = async (ok, what, most = 5000) => { for (const end = Date.now() + most; !ok();) { if (Date.now() > end) assert.fail(`não aconteceu: ${what}`); await wait(10); } };

const param = () => new Proxy({ value: 0 }, { get: (t, k) => (k in t ? t[k] : () => {}), set: (t, k, v) => { t[k] = v; return true; } });
export const heard = [];          // a hora em que cada som foi marcado
const node = () => { const own = {}; return new Proxy(own, { get: (t, k) => { if (k in t) return t[k]; if (k === 'connect') return (to) => to; if (k === 'start') return (at) => heard.push(at); if (['disconnect', 'stop', 'addEventListener', 'setPeriodicWave'].includes(k)) return () => {}; if (typeof k === 'symbol' || k === 'then') return undefined; return (t[k] = param()); }, set: (t, k, v) => { t[k] = v; return true; } }); };
const buffer = (n = 44100) => ({ duration: n / 44100, length: n, sampleRate: 44100, numberOfChannels: 1, getChannelData: () => new Float32Array(n), copyToChannel() {} });
class Audio {
  constructor() { return new Proxy(this, { get: (t, k) => (k in t ? t[k] : /^create/.test(String(k)) ? node : undefined) }); }
  sampleRate = 44100; state = 'running'; outputLatency = 0; destination = node(); audioWorklet = { addModule: async () => {} };
  get currentTime() { return performance.now() / 1000; }
  async resume() {}
  async decodeAudioData() { return buffer(); }
  createBuffer(_, n) { return buffer(n); }
}

// net.slow: quanto uma gravação demora a chegar, em ms
export async function openPage(html = '<div id="app"></div>') {
  const window = new Window({ url: 'http://localhost/', width: 1440, height: 900 }), net = { slow: 0 };
  const names = ['document', 'localStorage', 'location', 'HTMLElement', 'Element', 'Node', 'Event', 'MouseEvent', 'KeyboardEvent', 'PointerEvent', 'Image', 'DOMParser', 'XMLSerializer', 'getComputedStyle', 'ResizeObserver', 'IntersectionObserver', 'addEventListener', 'removeEventListener', 'matchMedia', 'innerWidth', 'innerHeight', 'devicePixelRatio'];
  globalThis.window = window;
  for (const name of names) globalThis[name] = typeof window[name] === 'function' && !/^[A-Z]/.test(name) ? window[name].bind(window) : window[name];
  globalThis.Option = window.Option = function (text = '', value = text, _, selected = false) { const o = window.document.createElement('option'); o.textContent = text; o.value = value; o.selected = selected; return o; };
  globalThis.confirm = window.confirm = () => true;
  globalThis.requestAnimationFrame = window.requestAnimationFrame = (run) => setTimeout(() => run(performance.now()), 10);
  globalThis.cancelAnimationFrame = window.cancelAnimationFrame = (id) => clearTimeout(id);
  globalThis.AudioContext = window.AudioContext = Audio;
  globalThis.fetch = async (url) => { if (net.slow) await wait(net.slow); const u = String(url); return { ok: !u.includes('minhas-partituras') && !u.includes('/partituras/'), headers: new Headers(), body: null, json: async () => ({ notas: new Proxy({}, { get: () => ({ l52a: 1, s52a: 1, b1: 1 }) }) }), arrayBuffer: async () => new ArrayBuffer(8), text: async () => '', url }; };
  window.document.body.innerHTML = html;
  const vite = await createServer({ configFile: false, root: new URL('..', import.meta.url).pathname.replace(/^\/(\w:)/, '$1'), server: { middlewareMode: true, ws: false, watch: null }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] }, oxc: { jsx: { runtime: 'automatic', importSource: 'react' } } });
  const { document } = window, all = (q) => [...document.querySelectorAll(q)];
  return {
    window, net, all, load: (path) => vite.ssrLoadModule(`/${path}`), close: () => vite.close(),
    $: (id) => document.getElementById(id),
    text: (id) => document.getElementById(id).textContent,
    button: (q, text) => all(`${q} button`).find((b) => b.textContent.includes(text)),
    pressed: (q) => all(`${q} button`).filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.textContent),
  };
}
