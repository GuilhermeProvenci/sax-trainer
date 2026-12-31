export interface Key { id: string; label: string; hint?: string }

// Botões que fazem algo na hora e não ficam apertados: as notas de escrever.
export const Keys = ({ keys, onPick }: { keys: readonly Key[]; onPick: (id: string) => void }) => <>
  {keys.map(({ id, label, hint }) => <button key={id} type="button" data-letter={id} title={hint} onClick={() => onPick(id)}>{label}</button>)}
</>;
