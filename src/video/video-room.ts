// A tela "Gerar vídeo": prévia, escolhas e gravação.
import { create } from 'zustand';
import { flushSync } from 'react-dom';
import { CASTS, FORMATS, LAYOUTS, FPS, prepare, drawFrame, fadeOut, record, recordingType } from './video.ts';
import { kitCameras, duoCameras, KIT_CAMERAS, DUO_CAMERAS, guitarCameras, GUITAR_CAMERAS } from './film-kit.ts';

const clockText = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const TAIL = 1.9;             // segundos de eco depois da última nota
const CAMERAS = { cinema: ['Como o promocional', 'Troca de plano: sax, mãos, rubis e campana'], calm: ['Sax inteiro', 'Uma volta lenta, sem cortes'], hands: ['Mãos', 'De perto, para ver a digitação'], detail: ['Detalhes', 'Rubis, campana e chaves bem de perto'] };
// quem aparece -> as câmeras dele e onde a escolhida fica guardada
const VIEWS = { sax: ['camera', CAMERAS], drums: ['kitCamera', KIT_CAMERAS], guitar: ['guitarCamera', GUITAR_CAMERAS], duo: ['duoCamera', DUO_CAMERAS] };

export interface VideoCard { id: string; name: string; about?: string; hidden?: boolean; disabled?: boolean }
// O que a tela mostra. O filme e a barra de andamento mudam a cada quadro: vão direto no desenho (film).
export const useVideo = create(() => ({
  state: 'closed',                // closed, idle, preview, record, done
  title: '',
  from: 1, to: 1, count: 1,
  casts: [] as VideoCard[], cast: 'sax', chooseCast: false,
  layouts: [] as VideoCard[], formats: [] as VideoCard[], cameras: [] as VideoCard[],
  layout: 'both', format: 'wide', camera: 'cinema', every: 4, height: 1080, names: false, staff: 'sax',
  canRecord: true,
  time: '',
  say: { text: '', kind: '' },
  ready: null as { url: string; name: string; label: string } | null,
}));
const { setState: show } = useVideo;
export const film: { canvas: HTMLCanvasElement | null; bar: HTMLElement | null; result: HTMLVideoElement | null; record: HTMLButtonElement | null } = { canvas: null, bar: null, result: null, record: null };

export class VideoRoom {
  site: any;
  state: string;
  canvas: HTMLCanvasElement;
  ink: any;
  fill: (id: any, options: any) => void;
  cast: any;
  count: any;
  hidden: boolean;
  bars: { from: any; to: number; };
  shown: any;
  warmed: any;
  film: any;
  cameras: any;
  last: any;
  frame: number;
  sheet: { panel: boolean; bars: any[]; w: number; h: number; from: any; to: any; };
  kit: any;
  guitar: any;
  views: any;
  seating: any;
  url: string;
  job: any;
  beat: number;
  still: any;
  length: number;
  dirty: number;
  clock: any;
  began: number;
  drawn: any;
  turn: any;
  cut: (value?: any) => void;
  declare playing: any;
  tape: { extension: string; stop: () => Promise<unknown>; };

  // site: { stage, music(from, to) -> dados da partitura, bars(), play({ from, to, onClock }) -> Promise,
  //         stop(), sound() -> MediaStream, prefs, save(prefs), title(), casts() -> quem pode aparecer,
  //         kit() -> Promise da bateria emprestada (drums.ts, film), closed() }
  constructor(site) {
    this.site = site;
    this.state = 'closed';      // closed, idle, preview, record, done
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.state === 'record') { this.hidden = true; this.halt(); } });
  }

  get open() { return this.state !== 'closed'; }

  range(from, to) {
    const last = this.count - 1;
    from = Math.min(Math.max(0, from || 0), last);
    this.bars = { from, to: Math.min(Math.max(from, Number.isFinite(to) ? to : last), last) };
    show({ count: this.count, from: this.bars.from + 1, to: this.bars.to + 1 });
  }

  // do compasso ao compasso, como a pessoa escreve
  cutTo(from: number, to: number) { this.range(from - 1, to - 1); this.refresh(); }
  whole() { this.range(0, this.count - 1); this.refresh(); }
  flipPreview() { if (this.state === 'preview') this.halt(); else this.run(false); }
  flipRecord() { if (this.state === 'record') this.halt(); else this.run(true); }

  // cast: quem aparece ao abrir
  async show(bars = null, cast = 'sax') {
    this.state = 'idle';
    this.cast = cast;
    this.shown = this.warmed = null;
    this.hidden = false;
    this.canvas = film.canvas;
    this.ink ??= this.canvas.getContext('2d', { alpha: false });
    flushSync(() => show({ state: 'idle', title: this.site.title() }));
    this.count = this.site.bars();
    this.range(bars?.from ?? 0, bars?.to ?? this.count - 1);
    this.discard();
    this.say('Abrindo o estúdio…');
    this.film ??= await this.site.stage.film().catch((error) => { console.error(error); return null; });
    if (!this.open) { this.film?.close(); this.film = null; return; }
    this.cameras ??= (await import('./film.ts').catch(() => null))?.CAMERAS ?? { cinema: { shots: null }, calm: { shots: null }, hands: { shots: null }, detail: { shots: null } };
    if (!this.film) this.say('O 3D não está disponível agora. Dá para gravar só a partitura.', 'bad'); else this.say();
    this.last = performance.now();
    this.loop();
    this.refresh();
    film.record?.focus();
  }

  close() {
    if (!this.open) return;
    this.halt();
    this.state = 'closed';
    cancelAnimationFrame(this.frame);
    this.giveBack();
    this.film?.close();
    this.film = null;
    this.sheet = null;
    this.discard();
    show({ state: 'closed' });
    this.site.closed?.();
  }

  // a bateria volta para a tela dela
  giveBack() {
    this.film?.kit(null);
    this.film?.guitar(null);
    this.kit?.close();
    this.kit = null;
    this.guitar?.dispose?.();
    this.guitar = null;
    this.views = null;
  }

  // Traz a bateria para a cena. Diz se deu.
  async seat() {
    if (!this.film) return true;
    if (this.cast === 'sax') return true;
    if (this.cast === 'guitar') {
      if (this.guitar) return true;
      this.say('Montando a guitarra…');
      this.seating ??= this.site.guitar().catch((error) => { console.error(error); return null; }).finally(() => { this.seating = null; });
      const g = await this.seating;
      if (!this.open || !this.film) { g?.dispose?.(); return false; }
      if (g && !this.guitar) { this.guitar = g; this.film.guitar(g.group); }
      this.say(g ? '' : 'A guitarra não carregou. Recarregue a página para tentar de novo.', g ? '' : 'bad');
      return !!g;
    }
    if (this.cast === 'drums' || !this.kit) return true;
    this.say('Montando a bateria…');
    this.seating ??= this.site.kit().catch((error) => { console.error(error); return null; }).finally(() => { this.seating = null; });
    const kit = await this.seating;
    if (!this.open || !this.film) { kit?.close(); return false; }
    if (kit && !this.kit) { this.kit = kit; this.film.kit(kit.group); }
    this.say(kit ? '' : 'A bateria não carregou. Recarregue a página para tentar de novo.', kit ? '' : 'bad');
    return !!kit;
  }

  // as câmeras de quem aparece; as da bateria seguem a montagem dela
  get camera() {
    const c = this.choice, [key] = VIEWS[this.cast];
    if (this.cast === 'sax' || (!this.kit && !this.guitar)) return this.cameras[c.camera ?? c.guitarCamera] ?? this.cameras.cinema;
    if (this.cast === 'guitar') return this.cameras[c.guitarCamera] ?? this.cameras.cinema;
    const { layout } = this.kit;
    if (this.views?.layout !== layout || this.views.cast !== this.cast) this.views = { layout, cast: this.cast, all: this.cast === 'duo' ? duoCameras(layout, this.cameras) : kitCameras(layout) };
    return this.views.all[c[key]] ?? this.views.all.cinema;
  }

  // Um quadro de cada tipo antes de valer: a placa prepara os materiais agora, e não no meio da gravação.
  warm() {
    const id = `${this.cast} ${this.choice.height} ${this.choice.format}`;
    if (!this.kit && !this.guitar && this.cast !== 'sax' && this.cast !== 'duo') return;
    if (this.warmed === id) return;
    this.warmed = id;
    for (const see of this.cast === 'duo' ? ['sax', 'kit', 'both'] : this.cast === 'guitar' ? ['guitar'] : ['kit']) this.film.render({ at: [0, 0, 0], meters: true, az: 0, el: 5, dist: 4, see }, this.sheet.w, this.sheet.h, 0);
  }

  get choice() {
    const c = { layout: 'both', format: 'wide', camera: 'cinema', kitCamera: 'cinema', guitarCamera: 'cinema', duoCamera: 'cinema', staff: 'sax', every: 4, height: 1080, names: false, ...this.site.prefs() };
    if (this.cast !== 'duo') c.staff = this.cast;
    return this.film || !this.open ? c : { ...c, layout: 'score' };
  }

  choose(change) {
    if (this.state === 'record') return;
    if (change.cast) this.cast = change.cast; else this.site.save({ ...this.site.prefs(), ...change });
    this.refresh();
  }

  say(text = '', kind = '') { show({ say: { text, kind } }); }

  // Refaz a partitura do vídeo e a prévia parada. Só a última mudança vale.
  async refresh() {
    if (this.state === 'preview') this.halt();
    if (this.url) { this.discard(); this.say(); }
    const mine = this.job = (this.job ?? 0) + 1;
    const c = this.choice, { cast } = this, [key, cameras] = VIEWS[cast];
    const casts = this.site.casts();
    const cards = (options: Record<string, any>, more: (id: string) => object = () => ({})): VideoCard[] => Object.entries(options).map(([id, o]) => { const [name, about] = Array.isArray(o) ? o : [o.name, o.about]; return { id, name, about, ...more(id) }; });
    const { both, alone } = CASTS[cast];
    show({
      cast, chooseCast: casts.length > 1,
      casts: cards(CASTS, (id) => ({ hidden: !casts.includes(id) })),
      layouts: cards({ ...LAYOUTS, both: { ...LAYOUTS.both, name: both }, sax: { ...LAYOUTS.sax, name: alone } }, (id) => ({ disabled: !this.film && id !== 'score' })),
      formats: cards(FORMATS),
      cameras: cards(cameras),
      layout: c.layout, format: c.format, camera: c[key], every: c.every, height: c.height, names: c.names, staff: c.staff,
    });
    const type = recordingType();
    show({ canRecord: !!type });
    if (!type) this.say('Este navegador não grava vídeo. Use o Chrome ou o Edge.', 'bad');
    try {
      const seated = await this.seat();
      if (mine !== this.job || !this.open) return;
      if (!seated && casts.includes('sax')) { this.cast = 'sax'; this.refresh(); return; }
      const music = this.site.music(this.bars.from, this.bars.to, cast);
      this.beat = music.beat / 1000;
      const sheet = await prepare(music, c);
      if (mine !== this.job || !this.open) return;
      this.sheet = sheet;
      [this.canvas.width, this.canvas.height] = [sheet.w, sheet.h];
      this.canvas.parentElement.style.setProperty('--ratio', String(sheet.w / sheet.h));
      this.still = sheet.from + Math.min((sheet.to - sheet.from) * 0.35, 6 / this.beat);
      this.length = (sheet.to - sheet.from) * this.beat + 0.9 + TAIL;
      show({ time: `${clockText(this.length)}, ${sheet.w} × ${sheet.h}` });
      this.warm();
      this.dirty = 3;
    } catch (error) {
      console.error(error);
      if (mine === this.job) this.say('Não consegui desenhar esta partitura para o vídeo.', 'bad');
    }
  }

  loop() {
    const step = (now) => {
      this.frame = requestAnimationFrame(step);
      // 30 quadros por segundo bastam: desenhar mais só esquenta a placa
      if (now - this.last < 1000 / FPS - 4) return;
      const dt = Math.min((now - this.last) / 1000, 0.1);
      this.last = now;
      const { sheet } = this;
      if (!sheet) return;
      const going = this.state === 'preview' || this.state === 'record';
      if (!going && !this.dirty) return;
      if (this.dirty) this.dirty--;
      if (this.cast !== 'drums' && this.cast !== 'guitar') this.film?.pose(dt);
      this.kit?.pose(this.state === 'record');
      this.guitar?.pose(this.state === 'record');
      const c = this.choice;
      const seconds = this.beat;
      const t = going ? (this.clock ? this.clock.begin + (this.state === 'record' ? this.clock.raw() : this.clock.elapsed()) / this.clock.beat : sheet.from - 0.01) : this.still;
      const passed = going ? (now - this.began) / 1000 : 9;
      try {
        drawFrame(this.ink, sheet, { layout: c.layout, camera: this.camera, every: c.every, film: this.film, t: Math.min(t, sheet.to), clock: passed, seconds });
        if (going && t > sheet.to) fadeOut(this.ink, sheet.w, sheet.h, ((t - sheet.to) * seconds - 0.5) / (TAIL - 0.7));
      } catch (error) {
        console.error(error);
        this.say('O desenho do vídeo falhou.', 'bad');
        this.halt();
        this.sheet = null;
        return;
      }
      this.drawn = (this.drawn ?? 0) + 1;
      if (going) {
        if (film.bar) film.bar.style.scale = `${Math.min(1, passed / this.length)} 1`;
        const time = `${clockText(Math.min(passed, this.length))} de ${clockText(this.length)}`;
        if (useVideo.getState().time !== time) show({ time });
      }
    };
    cancelAnimationFrame(this.frame);
    this.frame = requestAnimationFrame(step);
  }

  buttons() { show({ state: this.state }); }

  // Toca o trecho do começo ao fim; gravando ou só para ver.
  async run(recording) {
    if (!this.sheet || !this.open) return;
    if (this.state !== 'idle') this.halt();
    this.discard();
    const turn = this.turn = (this.turn ?? 0) + 1;
    this.state = recording ? 'record' : 'preview';
    this.hidden = false;
    this.clock = null;
    this.drawn = 0;
    this.buttons();
    this.say(recording ? 'Gravando. Deixe esta aba aberta até o fim.' : '');
    let tape = null;
    try {
      const sound = await this.site.sound();
      if (turn !== this.turn) return;
      this.began = performance.now();
      const done = new Promise<any>((r) => { this.cut = r; });
      const played = this.site.play({ ...this.bars, cast: this.cast, onClock: (clock) => {
        this.clock = clock;
        this.began = performance.now();
        if (recording) tape = this.tape = record(this.canvas, sound, this.choice);
      } });
      await Promise.race([played, done]);
      if (turn === this.turn && this.clock) await Promise.race([new Promise((r) => { setTimeout(r, TAIL * 1000); }), done]);
      const took = (performance.now() - this.began) / 1000;
      if (tape) {
        const blob = await tape.stop();
        if (this.open) this.finish(blob, tape.extension, took);
      }
    } catch (error) {
      console.error(error);
      this.say('A gravação parou com um erro. Tente em 720p.', 'bad');
    } finally {
      this.tape = null;
      if (turn === this.turn) {
        this.state = this.open ? 'idle' : 'closed';
        this.clock = null;
        this.dirty = 3;
        if (this.open) this.buttons();
      }
    }
  }

  halt() {
    if (this.state !== 'preview' && this.state !== 'record') return;
    this.site.stop();
    this.cut?.();
    this.turn++;
    this.state = 'idle';
    this.clock = null;
    this.dirty = 3;
    this.buttons();
  }

  finish(blob, extension, took) {
    this.url = URL.createObjectURL(blob);
    const name = `${this.site.title().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'partitura'}.${extension}`;
    show({ ready: { url: this.url, name, label: `Baixar ${extension.toUpperCase()} (${(blob.size / 1e6).toFixed(1).replace('.', ',')} MB)` } });
    const rate = this.drawn / took;
    this.say(this.hidden ? 'A aba ficou escondida e a gravação parou ali.' : rate < 20 ? `Pronto, mas esta placa desenhou só ${Math.round(rate)} quadros por segundo. Em 720p fica mais liso.` : 'Pronto. Assista e baixe.', rate < 20 || this.hidden ? 'bad' : '');
  }

  discard() {
    show({ ready: null });
    if (this.url) URL.revokeObjectURL(this.url);
    this.url = null;
    if (film.bar) film.bar.style.scale = '0 1';
    this.dirty = 3;
    if (this.open) this.buttons();
  }
}
