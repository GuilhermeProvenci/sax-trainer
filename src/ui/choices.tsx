import type { ComponentChildren, CSSProperties } from 'preact';

export interface Choice<Id extends string | number> {
  id: Id;
  label?: ComponentChildren;
  drawing?: string;              // em vez do nome, um desenho já pronto em SVG
  hint?: string;                 // aparece ao parar o mouse
  spoken?: string;               // para quem ouve a tela, quando o botão é só um desenho
  on?: boolean;                  // apertado ou não por conta própria, quando mais de um pode ficar
  className?: string;
  style?: CSSProperties;
  hidden?: boolean;
  disabled?: boolean;
}
export interface ChoicesProps<Id extends string | number> {
  options: readonly Choice<Id>[];
  chosen?: Id | null;
  onPick: (id: Id, button: HTMLButtonElement) => void;
  name?: string;                 // escrito antes dos botões
  mark?: string;                 // guarda o id em data-<mark>, para o estilo e para quem procura o botão
  className?: string;
}

// Botões de escolha: em geral só um fica apertado (vistas, modelos, tipos de acorde, figuras, kits).
export function Choices<Id extends string | number>({ options, chosen, onPick, name, mark, className }: ChoicesProps<Id>) {
  return <>
    {name && <span>{name}</span>}
    {options.map(({ id, label, drawing, hint, spoken, on = id === chosen, className: own, style, hidden, disabled }) => (
      <button
        key={id}
        type="button"
        {...(mark ? { [`data-${mark}`]: id } : {})}
        class={own ?? className}
        title={hint}
        aria-label={spoken}
        aria-pressed={on ? 'true' : 'false'}
        style={style}
        hidden={hidden}
        disabled={disabled}
        onClick={(event) => onPick(id, event.currentTarget)}
        {...(drawing ? { dangerouslySetInnerHTML: { __html: drawing } } : { children: label })}
      />
    ))}
  </>;
}

// O rosto de um botão grande: um desenho (feito no CSS), o nome e uma linha sobre ele.
export const cardFace = (name: string, about?: string, icon?: string) => <>
  {icon && <i class={icon} />}
  <b>{name}</b>
  {about && <small>{about}</small>}
</>;
// Uma foto com o nome embaixo.
export const pictured = (photo: string, name: string) => <><img loading="lazy" src={photo} alt="" width={84} height={112} />{name}</>;
