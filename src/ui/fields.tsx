// Campos de formulário que o site repete.
import { useEffect, useLayoutEffect, useRef, type ComponentProps, type ReactNode } from 'react';

// Caixa de marcar. row e hide valem para a linha toda, não só para a caixinha.
export const Tick = ({ on, onToggle, children, title, row, hide, ...input }: { on: boolean; onToggle: (on: boolean) => void; children: ReactNode; row?: string; hide?: boolean } & Omit<ComponentProps<'input'>, 'onToggle' | 'children'>) => (
  <label className="check" id={row} title={title} hidden={hide}><input {...input} type="checkbox" checked={on} onChange={(event) => onToggle(event.currentTarget.checked)} /> {children}</label>
);

// Um campo digitado só vale quando a pessoa termina; se não servir, volta o de antes.
export function Field({ value, onCommit, ...rest }: { value: number | string; onCommit: (value: string) => void } & Omit<ComponentProps<'input'>, 'value'>) {
  const input = useRef<HTMLInputElement>(null), latest = useRef({ value, onCommit });
  useLayoutEffect(() => { latest.current = { value, onCommit }; });
  useLayoutEffect(() => { input.current!.value = String(value); }, [value]);
  useEffect(() => {
    const el = input.current!;
    const done = () => { latest.current.onCommit(el.value); queueMicrotask(() => { el.value = String(latest.current.value); }); };
    el.addEventListener('change', done);
    return () => el.removeEventListener('change', done);
  }, []);
  return <input {...rest} ref={input} />;
}
export const NumberField = ({ onCommit, ...rest }: Omit<ComponentProps<typeof Field>, 'onCommit' | 'type'> & { onCommit: (value: number) => void }) => <Field inputMode="numeric" {...rest} type="number" onCommit={(text) => onCommit(Number(text))} />;

export interface Pick { value: string | number; text: string; more?: string; badge?: string; on: boolean }
// Seletor com detalhe: fechado, mostra só o principal; o resto fica na lista aberta. O navegador copia a opção
// escolhida para dentro de <selectedcontent>, que por isso é refeito inteiro quando a lista muda.
export function RichSelect({ options, onPick, ...rest }: { options: readonly Pick[]; onPick: (value: string) => void } & Omit<ComponentProps<'select'>, 'onChange'>) {
  const select = useRef<HTMLSelectElement>(null);
  useLayoutEffect(() => {
    const face = document.createElement('button');
    face.append(document.createElement('selectedcontent'));
    select.current!.replaceChildren(face, ...options.map(({ value, text, more, badge, on }) => {
      const option = new Option('', String(value), false, on);
      const label = document.createElement('span');
      label.textContent = text;
      option.append(label);
      for (const [detail, kind] of [[more, ''], [badge, 'original']]) {
        if (!detail) continue;
        const small = document.createElement('small');
        small.textContent = detail;
        small.className = kind!;
        option.append(' ', small);
      }
      return option;
    }));
  }, [options]);
  return <select {...rest} ref={select} onChange={(event) => { const el = event.currentTarget; onPick(el.value); el.blur(); }} />;
}

export interface Named { id: string; name: string }
export const Options = ({ list }: { list: readonly Named[] }) => <>{list.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}</>;
