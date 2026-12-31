export interface StepperProps {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  onStep: (by: 1 | -1) => void;
}

// Menos, a conta e mais.
export function Stepper({ id, label, value, min, max, onStep }: StepperProps) {
  return (
    <div className="stepper" data-count={id}>
      <span>{label}</span>
      <button type="button" aria-label={`Menos: ${label}`} disabled={value <= min} onClick={() => onStep(-1)}>−</button>
      <output>{value}</output>
      <button type="button" aria-label={`Mais: ${label}`} disabled={value >= max} onClick={() => onStep(1)}>+</button>
    </div>
  );
}
