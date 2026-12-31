// A parte da bateria nos Ajustes: kits prontos por categoria, a montagem em 3D, o jeito de tocar
// e o som de cada peça. O que a pessoa muda fica no navegador.
import { SLOTS, KNOBS, FX, PRESETS, GROUPS, makeKit } from './drum-kit.ts';
import { COUNTS, SIZES, FINISHES, stageFor } from './drum-layout.ts';
import { FOOT_MODES } from './drum-motion.ts';
import { $ } from '../core/dom.ts';

const STORE = 'sax-trainer.drumkit.v1';
const AUTO = 'auto';           // cada batida com o seu: o rock pesado, o resto natural

export function createDrumPlugin({ kit, audition, onFoot = () => {} }) {
    let saved = { chosen: AUTO, own: [], edit: null, foot: 'nao' };
  try { saved = { ...saved, ...JSON.parse(localStorage.getItem(STORE)) }; } catch { /* começa do zero */ }
  const keep = () => { try { localStorage.setItem(STORE, JSON.stringify(saved)); } catch { /* sem espaço */ } };
  let heavy = false;
  let used = { letters: new Set(), twoFeet: false };       // o que a partitura na tela pede

  const preset = (id) => PRESETS[id]?.kit ?? saved.own.find((o) => o.id === id)?.kit;
  const automatic = () => PRESETS[heavy === 'metal' ? 'metal' : heavy ? 'pesado' : 'natural'];
  // o que está em cena: o ajuste não salvo, o kit escolhido ou o da batida, com as peças que ela pede
  function current() {
    const chosen = saved.edit ?? preset(saved.chosen);
    if (chosen) return makeKit(chosen);
    const { kit: base } = automatic();
    return makeKit({ ...base, stage: stageFor(base.stage, used.letters, used.twoFeet) });
  }
  function apply() {
    const now = current();
    kit.setSound?.(now);
    kit.setStage?.(now.stage);
  }

  const element = (tag, props = {}, children = []) => {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children);
    return node;
  };
  const button = (props, children, click) => { const b = element('button', props, children); b.addEventListener('click', click); return b; };
  const text = (knob, value) => (knob.id === 'tune' || knob.id === 'low' || knob.id === 'punch'
    ? `${value > 0 ? '+' : ''}${value}` : `${Math.round(value * 100)}%`);

  function slider(knob, value, change) {
    const output = element('output', { textContent: text(knob, value) });
    const input = element('input', { type: 'range', min: knob.min, max: knob.max, step: knob.step });
    input.value = value;
    input.addEventListener('input', () => { output.textContent = text(knob, Number(input.value)); change(Number(input.value)); });
    return element('label', { className: 'range' }, [element('span', {}, [`${knob.label} `, output]), input]);
  }

  // mexeu em qualquer coisa: vira um ajuste próprio até salvar ou escolher outro kit
  function tweak(change) {
    saved.edit = current();
    change(saved.edit);
    keep();
    apply();
    shelf();
  }
  function choose(id) {
    saved.chosen = id;
    saved.edit = null;
    keep();
    apply();
    show();
    kit.demo?.();
  }

  // ---------------------------------------------------------------- kits prontos
  function shelf() {
    const card = (id, label, about) => {
      const b = button({ className: 'kit-card' }, [element('b', { textContent: label }), element('small', { textContent: about })], () => choose(id));
      b.setAttribute('aria-pressed', String(!saved.edit && saved.chosen === id));
      return b;
    };
    const group = (label, cards) => (cards.length ? [element('h3', { textContent: label }), element('div', { className: 'choices' }, cards)] : []);
    const pieces = ({ stage }) => `${stage.kicks > 1 ? 'Dois bumbos' : 'Um bumbo'}, ${stage.toms + stage.floors} tambores`;
    $('kit-presets').replaceChildren(
      element('div', { className: 'choices one' }, [card(AUTO, 'Automático', `Cada música com o seu kit. Agora: ${automatic().label}`)]),
      ...group('Meus kits', saved.own.map((o) => card(o.id, o.name, pieces(makeKit(o.kit))))),
      ...Object.entries(GROUPS).flatMap(([id, label]) => group(label, Object.entries(PRESETS).filter(([, p]) => p.group === id).map(([key, p]) => card(key, p.label, p.about)))),
    );
    $('kit-changed').hidden = !saved.edit;
    $('kit-delete').hidden = !!saved.edit || !saved.own.some((o) => o.id === saved.chosen);
  }

  // ---------------------------------------------------------------- montagem
  function builder() {
    const { stage } = current();
    $('kit-counts').replaceChildren(...COUNTS.map(({ id, label, min, max }) => {
      const step = (by, sign, name) => {
        const b = button({ textContent: sign, ariaLabel: `${name}: ${label}`, disabled: stage[id] + by < min || stage[id] + by > max }, [], () => {
          tweak((k) => { k.stage[id] += by; });
          builder();
          $('kit-counts').querySelector(`[data-count="${id}"] button:${by < 0 ? 'first' : 'last'}-of-type`)?.focus();
        });
        return b;
      };
      const row = element('div', { className: 'stepper' }, [element('span', { textContent: label }), step(-1, '−', 'Menos'), element('output', { textContent: stage[id] }), step(1, '+', 'Mais')]);
      row.dataset.count = id;
      return row;
    }));
    $('kit-size').replaceChildren(...Object.entries(SIZES).map(([id, label]) => new Option(label, id)));
    $('kit-size').value = stage.size;
    $('kit-finish').replaceChildren(...Object.entries(FINISHES).map(([id, [label, color]]) => {
      const b = button({ title: label, ariaLabel: label }, [], () => { tweak((k) => { k.stage.finish = id; }); builder(); });
      b.style.setProperty('--shell', `#${color.toString(16).padStart(6, '0')}`);
      b.setAttribute('aria-pressed', String(stage.finish === id));
      return b;
    }));
  }

  // ---------------------------------------------------------------- som de cada peça
  function sounds() {
    const now = current();
    $('kit-pieces').replaceChildren(...SLOTS.map((slot) => {
      const set = now.pieces[slot.id];
      const listen = button({ className: 'kit-hit', textContent: slot.label, title: `Ouvir: ${slot.label}` }, [], () => audition(slot.letters[0]));
      const sound = element('select', { ariaLabel: `Som: ${slot.label}` }, Object.entries(slot.sounds).map(([id, { label }]) => new Option(label, id)));
      sound.value = set.sound;
      sound.addEventListener('change', () => { tweak((k) => { k.pieces[slot.id].sound = sound.value; }); audition(slot.letters[0]); });
      const knobs = KNOBS.map((knob) => {
        const row = slider(knob, set[knob.id], (v) => tweak((k) => { k.pieces[slot.id][knob.id] = v; }));
        row.addEventListener('change', () => audition(slot.letters[0]));
        return row;
      });
      return element('section', {}, [listen, sound, ...knobs]);
    }));
    $('kit-fx').replaceChildren(...FX.map((knob) => slider(knob, now.fx[knob.id], (v) => tweak((k) => { k.fx[knob.id] = v; }))));
  }

  function show() {
    shelf();
    builder();
    sounds();
  }

  $('kit-size').addEventListener('change', ({ target }) => tweak((k) => { k.stage.size = (target as HTMLInputElement).value; }));
  $('kit-foot').replaceChildren(...Object.entries(FOOT_MODES).map(([id, label]) => new Option(label, id)));
  $('kit-foot').value = saved.foot;
  $('kit-foot').addEventListener('change', ({ target }) => { saved.foot = (target as HTMLInputElement).value; keep(); onFoot(); });
  $('kit-undo').addEventListener('click', () => { saved.edit = null; keep(); apply(); show(); });
  $('kit-save').addEventListener('click', () => {
    const name = prompt('Nome do kit', `Meu kit ${saved.own.length + 1}`)?.trim();
    if (!name) return;
    const id = `kit-${Date.now().toString(36)}`;
    saved.own.push({ id, name, kit: current() });
    saved.chosen = id;
    saved.edit = null;
    keep();
    shelf();
  });
  $('kit-delete').addEventListener('click', () => {
    const mine = saved.own.find((o) => o.id === saved.chosen);
    if (!mine || !confirm(`Apagar o kit “${mine.name}”?`)) return;
    saved.own = saved.own.filter((o) => o !== mine);
    choose(AUTO);
  });

  return {
    // a batida na tela mudou: no automático, o kit acompanha
    context(isHeavy, needs) {
      heavy = isHeavy;
      used = needs ?? used;
      apply();
      if (!$('settings').hidden) show();
    },
    show,
    get footHat() { return saved.foot; },
  };
}
