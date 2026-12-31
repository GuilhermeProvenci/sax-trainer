export interface Check {
  id: string;
  label: string;
  on: boolean;
  disabled?: boolean;
}

// Lista de caixas de marcar: cada uma liga e desliga sozinha.
export const Checks = ({ list, onChange }: { list: readonly Check[]; onChange: (id: string, on: boolean) => void }) => <>
  {list.map(({ id, label, on, disabled }) => (
    <label key={id} className="check"><input type="checkbox" checked={on} disabled={disabled} onChange={(event) => onChange(id, event.currentTarget.checked)} />{label}</label>
  ))}
</>;
