// A tela "Gerar vídeo": prévia, escolhas e gravação.
import { FORMATS, LAYOUTS, FPS, prepare, drawFrame, fadeOut, record, recordingType } from './video.js';

const $ = (id) => document.getElementById(id);
const clockText = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const TAIL = 1.9;             // segundos de eco depois da última nota
const CAMERAS = { cinema: ['Como o promocional', 'Troca de plano: sax, mãos, rubis e campana'], calm: ['Sax inteiro', 'Uma volta lenta, sem cortes'], hands: ['Mãos', 'De perto, para ver a digitação'], detail: ['Detalhes', 'Rubis, campana e chaves bem de perto'] };

export class VideoRoom {
  // site: { stage, music(from, to) -> dados da partitura, bars(), play({ from, to, onClock }) -> Promise,
  //         stop(), sound() -> MediaStream, prefs, save(prefs), title() }
  constructor(site) {
    this.site = site;
    this.state = 'closed';      // closed, idle, preview, record, done
    this.canvas = $('video-canvas');
    this.ink = this.canvas.getContext('2d', { alpha: false });
    const pick = (id, options, key) => {
      $(id).append(...Object.entries(options).map(([value, o]) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.value = value;
        const [name, about] = Array.isArray(o) ? o : [o.name, o.about];
        button.append(Object.assign(document.createElement('b'), { textContent: name }));
        if (about) button.append(Object.assign(document.createElement('small'), { textContent: about }));
        if (id === 'video-layouts' || id === 'video-formats') button.prepend(Object.assign(document.createElement('i'), { className: `is-${value}` }));
        return button;
      }));
      $(id).addEventListener('click', (event) => { const button = event.target.closest('button'); if (button) this.choose({ [key]: button.dataset.value }); });
    };
    pick('video-layouts', LAYOUTS, 'layout');
    pick('video-formats', FORMATS, 'format');
    pick('video-cameras', CAMERAS, 'camera');
    $('video-every').addEventListener('change', ({ target }) => this.choose({ every: Number(target.value) }));
    $('video-height').addEventListener('change', ({ target }) => this.choose({ height: Number(target.value) }));
    $('video-names').addEventListener('change', ({ target }) => this.choose({ names: target.checked }));
    for (const id of ['video-from', 'video-to']) $(id).addEventListener('change', () => { this.range(Number($('video-from').value) - 1, Number($('video-to').value) - 1); this.refresh(); });
    $('video-whole').addEventListener('click', () => { this.range(0, this.count - 1); this.refresh(); });
    $('video-close').addEventListener('click', () => this.close());
    $('video-preview').addEventListener('click', () => (this.state === 'preview' ? this.halt() : this.run(false)));
    $('video-record').addEventListener('click', () => (this.state === 'record' ? this.halt() : this.run(true)));
    $('video-again').addEventListener('click', () => this.discard());
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.state === 'record') { this.hidden = true; this.halt(); } });
  }

  get open() { return this.state !== 'closed'; }

  range(from, to) {
    const last = this.count - 1;
    from = Math.min(Math.max(0, from || 0), last);
    this.bars = { from, to: Math.min(Math.max(from, Number.isFinite(to) ? to : last), last) };
    $('video-from').max = $('video-to').max = this.count;
    $('video-from').value = this.bars.from + 1;
    $('video-to').value = this.bars.to + 1;
  }

  async show(bars = null) {
    this.state = 'idle';
    this.hidden = false;
    $('video').hidden = false;
    $('video-title').textContent = this.site.title();
    this.count = this.site.bars();
    this.range(bars?.from ?? 0, bars?.to ?? this.count - 1);
    this.discard();
    this.say('Abrindo o estúdio…');
    this.film ??= await this.site.stage.film().catch((error) => { console.error(error); return null; });
    if (!this.open) { this.film?.close(); this.film = null; return; }
    this.cameras ??= (await import('./film.js').catch(() => null))?.CAMERAS ?? { cinema: { shots: null }, calm: { shots: null }, hands: { shots: null }, detail: { shots: null } };
    if (!this.film) this.say('O sax em 3D não está disponível agora. Dá para gravar só a partitura.', 'bad'); else this.say();
    this.last = performance.now();
    this.loop();
    this.refresh();
    $('video-record').focus();
  }

  close() {
    if (!this.open) return;
    this.halt();
    this.state = 'closed';
    cancelAnimationFrame(this.frame);
    this.film?.close();
    this.film = null;
    this.sheet = null;
    this.discard();
    $('video').hidden = true;
  }

  get choice() {
    const c = { layout: 'both', format: 'wide', camera: 'cinema', every: 4, height: 1080, names: false, ...this.site.prefs() };
    return this.film || !this.open ? c : { ...c, layout: 'score' };
  }

  choose(change) {
    if (this.state === 'record') return;
    this.site.save({ ...this.site.prefs(), ...change });
    this.refresh();
  }

  say(text = '', kind = '') { $('video-say').textContent = text; $('video-say').className = kind; }

  // Refaz a partitura do vídeo e a prévia parada. Só a última mudança vale.
  async refresh() {
    if (this.state === 'preview') this.halt();
    if (this.url) { this.discard(); this.say(); }
    const mine = this.job = (this.job ?? 0) + 1;
    const c = this.choice;
    for (const [id, key] of [['video-layouts', 'layout'], ['video-formats', 'format'], ['video-cameras', 'camera']]) for (const b of $(id).children) b.setAttribute('aria-pressed', String(b.dataset.value === c[key]));
    for (const b of $('video-layouts').children) b.disabled = !this.film && b.dataset.value !== 'score';
    $('video-every').value = c.every;
    $('video-height').value = c.height;
    $('video-names').checked = c.names;
    $('video-every-row').hidden = c.layout !== 'turns';
    $('video-camera-row').hidden = c.layout === 'score';
    $('video-names-row').hidden = c.layout === 'sax';
    const type = recordingType();
    $('video-record').disabled = !type;
    if (!type) this.say('Este navegador não grava vídeo. Use o Chrome ou o Edge.', 'bad');
    try {
      const music = this.site.music(this.bars.from, this.bars.to);
      this.beat = music.beat / 1000;
      const sheet = await prepare(music, c);
      if (mine !== this.job || !this.open) return;
      this.sheet = sheet;
      [this.canvas.width, this.canvas.height] = [sheet.w, sheet.h];
      this.canvas.parentElement.style.setProperty('--ratio', sheet.w / sheet.h);
      this.still = sheet.from + Math.min((sheet.to - sheet.from) * 0.35, 6 / this.beat);
      this.length = (sheet.to - sheet.from) * this.beat + 0.9 + TAIL;
      $('video-time').textContent = `${clockText(this.length)}, ${sheet.w} × ${sheet.h}`;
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
      this.film?.pose(dt);
      const c = this.choice;
      const seconds = this.beat;
      const t = going ? (this.clock ? this.clock.begin + (this.state === 'record' ? this.clock.raw() : this.clock.elapsed()) / this.clock.beat : sheet.from - 0.01) : this.still;
      const passed = going ? (now - this.began) / 1000 : 9;
      try {
        drawFrame(this.ink, sheet, { layout: c.layout, camera: this.cameras[c.camera] ?? this.cameras.cinema, every: c.every, film: this.film, t: Math.min(t, sheet.to), clock: passed, seconds });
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
        $('video-bar').style.scale = `${Math.min(1, passed / this.length)} 1`;
        $('video-time').textContent = `${clockText(Math.min(passed, this.length))} de ${clockText(this.length)}`;
      }
    };
    cancelAnimationFrame(this.frame);
    this.frame = requestAnimationFrame(step);
  }

  buttons() {
    const { state } = this;
    $('video').dataset.state = state;
    $('video-preview').textContent = state === 'preview' ? 'Parar' : 'Ver prévia';
    $('video-preview').disabled = state === 'record';
    $('video-record').textContent = state === 'record' ? 'Parar e guardar' : 'Gravar vídeo';
    $('video-options').inert = state === 'record';
  }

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
      const done = new Promise((r) => { this.cut = r; });
      const played = this.site.play({ ...this.bars, onClock: (clock) => {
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
    const film = $('video-result');
    film.src = this.url;
    $('video-save').href = this.url;
    $('video-save').download = name;
    $('video-save').textContent = `Baixar ${extension.toUpperCase()} (${(blob.size / 1e6).toFixed(1).replace('.', ',')} MB)`;
    $('video').classList.add('ready');
    const rate = this.drawn / took;
    this.say(this.hidden ? 'A aba ficou escondida e a gravação parou ali.' : rate < 20 ? `Pronto, mas esta placa desenhou só ${Math.round(rate)} quadros por segundo. Em 720p fica mais liso.` : 'Pronto. Assista e baixe.', rate < 20 || this.hidden ? 'bad' : '');
  }

  discard() {
    $('video-result').removeAttribute('src');
    $('video-result').load();
    if (this.url) URL.revokeObjectURL(this.url);
    this.url = null;
    $('video').classList.remove('ready');
    $('video-bar').style.scale = '0 1';
    this.dirty = 3;
    if (this.open) this.buttons();
  }
}
