// A parte da bateria nos Ajustes: kits prontos por categoria, a montagem em 3D, o jeito de tocar
// e o som de cada peça. O que a pessoa muda fica no navegador.
import { SLOTS, KNOBS, FX, PRESETS, GROUPS, makeKit } from './drum-kit.ts';
import { COUNTS, SIZES, FINISHES, stageFor } from './drum-layout.ts';
import { FOOT_MODES } from './drum-motion.ts';
import { create } from 'zustand';
import type { RangeProps } from '../ui/range.tsx';
import type { StepperProps } from '../ui/stepper.tsx';
import type { KitPiece, PresetGroup } from './kit-views.tsx';

// O que os Ajustes da bateria mostram; null: ninguém abriu a bateria ainda.
export interface KitPage {
  presets: PresetGroup[];
  chosen: string | null;
  changed: boolean;
  own: boolean;                    // o escolhido é da pessoa: dá para apagar
  counts: StepperProps[];
  size: string;
  finish: string;
  foot: string;
  pieces: KitPiece[];
  fx: RangeProps[];
  act: { choose(id: string): void; size(id: string): void; finish(id: string): void; foot(id: string): void; undo(): void; keep(): void; remove(): void };
}
export const useKit = create<{ page: KitPage | null }>(() => ({ page: null }));

const STORE = 'sax-trainer.drumkit.v1';
const AUTO = 'auto';           // cada batida com o seu: o rock pesado, o resto natural

export function createDrumPlugin({ kit, audition, onFoot = () => {} }) {
  let saved = { chosen: AUTO, own: [], edit: null, foot: 'nao' };
  try { saved = { ...saved, ...JSON.parse(localStorage.getItem(STORE)) }; } catch { /* começa do zero */ }
  const keep = () => { try { localStorage.setItem(STORE, JSON.stringify(saved)); } catch { /* sem espaço */ } };
  let heavy: boolean | string = false;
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

  const words = (knob, value) => (knob.id === 'tune' || knob.id === 'low' || knob.id === 'punch'
    ? `${value > 0 ? '+' : ''}${value}` : `${Math.round(value * 100)}%`);

  // um botão de regular: value é o que está valendo, change recebe o novo
  const slider = (knob, value, change, onRest?: () => void) => ({ label: knob.label, min: knob.min, max: knob.max, step: knob.step, value, words: words(knob, value), onSlide: change, onRest });

  // mexeu em qualquer coisa: vira um ajuste próprio até salvar ou escolher outro kit
  function tweak(change) {
    saved.edit = current();
    change(saved.edit);
    keep();
    apply();
    show();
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
  function presets(): PresetGroup[] {
    const pieces = ({ stage }) => `${stage.kicks > 1 ? 'Dois bumbos' : 'Um bumbo'}, ${stage.toms + stage.floors} tambores`;
    return [
      { kits: [{ id: AUTO, name: 'Automático', about: `Cada música com o seu kit. Agora: ${automatic().label}` }] },
      { name: 'Meus kits', kits: saved.own.map((o) => ({ id: o.id, name: o.name, about: pieces(makeKit(o.kit)) })) },
      ...Object.entries(GROUPS).map(([group, name]) => ({ name, kits: Object.entries(PRESETS).filter(([, p]) => p.group === group).map(([id, p]) => ({ id, name: p.label, about: p.about })) })),
    ];
  }

  // ---------------------------------------------------------------- na tela
  function show() {
    const set = current(), { stage } = set;
    useKit.setState({ page: {
      presets: presets(),
      chosen: saved.edit ? null : saved.chosen,
      changed: !!saved.edit,
      own: !saved.edit && saved.own.some((o) => o.id === saved.chosen),
      counts: COUNTS.map(({ id, label, min, max }) => ({ id, label, min, max, value: stage[id], onStep: (by) => tweak((k) => { k.stage[id] += by; }) })),
      size: stage.size,
      finish: stage.finish,
      foot: saved.foot,
      pieces: SLOTS.map((slot) => {
        const piece = set.pieces[slot.id], hear = () => audition(slot.letters[0]);
        return {
          id: slot.id,
          label: slot.label,
          sound: piece.sound,
          sounds: Object.entries(slot.sounds).map(([id, { label }]) => ({ id, label })),
          knobs: KNOBS.map((knob) => slider(knob, piece[knob.id], (v) => tweak((k) => { k.pieces[slot.id][knob.id] = v; }), hear)),
          onHear: hear,
          onSound(id) { tweak((k) => { k.pieces[slot.id].sound = id; }); hear(); },
        };
      }),
      fx: FX.map((knob) => slider(knob, set.fx[knob.id], (v) => tweak((k) => { k.fx[knob.id] = v; }))),
      act,
    } });
  }

  const act: KitPage['act'] = {
    choose,
    size: (id) => tweak((k) => { k.stage.size = id; }),
    finish: (id) => tweak((k) => { k.stage.finish = id; }),
    foot(id) { saved.foot = id; keep(); onFoot(); show(); },
    undo() { saved.edit = null; keep(); apply(); show(); },
    keep() {
      const name = prompt('Nome do kit', `Meu kit ${saved.own.length + 1}`)?.trim();
      if (!name) return;
      const id = `kit-${Date.now().toString(36)}`;
      saved.own.push({ id, name, kit: current() });
      saved.chosen = id;
      saved.edit = null;
      keep();
      show();
    },
    remove() {
      const mine = saved.own.find((o) => o.id === saved.chosen);
      if (!mine || !confirm(`Apagar o kit “${mine.name}”?`)) return;
      saved.own = saved.own.filter((o) => o !== mine);
      choose(AUTO);
    },
  };

  return {
    // a batida na tela mudou: no automático, o kit acompanha
    context(isHeavy, needs) {
      heavy = isHeavy;
      used = needs ?? used;
      apply();
      if (useKit.getState().page) show();
    },
    show,
    get footHat() { return saved.foot; },
  };
}
