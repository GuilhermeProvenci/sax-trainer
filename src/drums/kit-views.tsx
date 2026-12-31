import { Fragment } from 'react';
import { Choices, cardFace, type Choice } from '../ui/choices.tsx';
import { Range, type RangeProps } from '../ui/range.tsx';
import { Stepper, type StepperProps } from '../ui/stepper.tsx';

// As partes da bateria nos Ajustes. O que cada uma mostra e faz vem de drum-plugin.ts.

export interface PresetGroup { name?: string; kits: readonly { id: string; name: string; about: string }[] }

// Kits prontos: o automático sozinho em cima, os outros por categoria.
export function KitPresets({ groups, chosen, onPick }: { groups: readonly PresetGroup[]; chosen: string | null; onPick: (id: string) => void }) {
  return <>{groups.filter(({ kits }) => kits.length).map(({ name, kits }) => <Fragment key={name ?? ''}>
    {name && <h3>{name}</h3>}
    <div className={name ? 'choices' : 'choices one'}>
      <Choices className="kit-card" chosen={chosen} onPick={onPick} options={kits.map((kit): Choice<string> => ({ id: kit.id, label: cardFace(kit.name, kit.about) }))} />
    </div>
  </Fragment>)}</>;
}

export const KitCounts = ({ list }: { list: readonly StepperProps[] }) => <>{list.map((props) => <Stepper key={props.id} {...props} />)}</>;

export interface KitPiece {
  id: string;
  label: string;
  sound: string;
  sounds: readonly { id: string; label: string }[];
  knobs: readonly RangeProps[];
  onHear: () => void;
  onSound: (id: string) => void;
}

// O som de cada peça: ouvir, escolher outro e regular.
export const KitPieces = ({ list }: { list: readonly KitPiece[] }) => <>
  {list.map(({ id, label, sound, sounds, knobs, onHear, onSound }) => (
    <section key={id}>
      <button type="button" className="kit-hit" title={`Ouvir: ${label}`} onClick={onHear}>{label}</button>
      <select aria-label={`Som: ${label}`} value={sound} onChange={(event) => onSound(event.currentTarget.value)}>
        {sounds.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
      </select>
      {knobs.map((knob) => <Range key={knob.label} {...knob} />)}
    </section>
  ))}
</>;
