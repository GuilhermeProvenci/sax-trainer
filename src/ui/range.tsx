import { useEffect, useRef, type ComponentProps } from 'react';

export interface RangeProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  words: string;                        // o valor como a pessoa lê: "45%", "12 cm"
  onSlide: (value: number) => void;     // enquanto arrasta; quem recebe desenha de novo com o valor novo
  onRest?: () => void;                  // quando solta
}

type SliderProps = Omit<ComponentProps<'input'>, 'onChange' | 'type' | 'ref'> & Pick<RangeProps, 'onSlide' | 'onRest'>;

// Só o controle. O React avisa a cada passo; quem soltou, só o navegador diz.
export function Slider({ onSlide, onRest, ...rest }: SliderProps) {
  const input = useRef<HTMLInputElement>(null), latest = useRef(onRest);
  useEffect(() => { latest.current = onRest; });
  useEffect(() => {
    const el = input.current, done = () => latest.current?.();
    el?.addEventListener('change', done);
    return () => el?.removeEventListener('change', done);
  }, []);
  return <input {...rest} ref={input} type="range" onChange={(event) => onSlide(Number(event.currentTarget.value))} />;
}

// Controle deslizante com o valor escrito ao lado do nome.
export function Range({ label, value, min, max, step, words, onSlide, onRest }: RangeProps) {
  return (
    <label className="range">
      <span>{label} <output>{words}</output></span>
      <Slider min={min} max={max} step={step} value={value} onSlide={onSlide} onRest={onRest} />
    </label>
  );
}
export const Ranges = ({ list }: { list: readonly RangeProps[] }) => <>{list.map((props) => <Range key={props.label} {...props} />)}</>;
