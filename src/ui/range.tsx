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

// Controle deslizante com o valor escrito ao lado do nome.
export function Range({ label, value, min, max, step, words, onSlide, onRest }: RangeProps) {
  return (
    <label class="range">
      <span>{label} <output>{words}</output></span>
      <input type="range" min={min} max={max} step={step} value={value} onInput={(event) => onSlide(Number(event.currentTarget.value))} onChange={onRest} />
    </label>
  );
}
export const Ranges = ({ list }: { list: readonly RangeProps[] }) => <>{list.map((props) => <Range key={props.label} {...props} />)}</>;
