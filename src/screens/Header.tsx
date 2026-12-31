// O nome do site, os modos e os botões do topo.
import { useEffect, useRef } from 'react';
import { goTo } from '../app/buttons.ts';
import { toggleEar } from '../app/sax-ear.ts';
import { HANDS, handsLook, lookFrom, nextHands, openSettings, showLabels } from '../app/settings.ts';
import { useSite } from '../app/site.ts';
import { state } from '../app/state.ts';
import { prefs } from '../app/storage.ts';

const MODES = [['explore', 'Explorar'], ['practice', 'Praticar'], ['songs', 'Músicas'], ['write', 'Partitura'], ['mechanisms', 'Mecanismos'], ['tuner', 'Afinador'], ['drums', 'Bateria'], ['guitar', 'Guitarra']] as const;

export function Header() {
  const { mode, look, ear, hands, labels, settings } = useSite(() => ({
    mode: state.desk ? 'write' : state.mode, look: state.look, ear: !!state.ear, hands: HANDS[handsLook()], labels: prefs.labels, settings: state.settings,
  }));
  return (
    <header>
      <h1>Sax Trainer</h1>
      <nav id="modes" aria-label="Modo">
        {MODES.map(([id, name]) => <button key={id} data-mode={id} aria-pressed={mode === id} onClick={() => goTo(id)}>{name}</button>)}
      </nav>
      <div className="tools">
        <label className="select">
          <span>Vista</span>
          <select id="view" value={look} onChange={(event) => { lookFrom(event.currentTarget.value); event.currentTarget.blur(); }}>
            <option value="whole">Sax inteiro</option>
            <option value="left">Mão esquerda</option>
            <option value="right">Mão direita</option>
            <option value="thumbs">Polegares</option>
          </select>
        </label>
        <button id="ear" className="quiet" aria-pressed={ear} title="Reconhecer pelo microfone as notas que você toca no sax" onClick={() => void toggleEar()}>Ouvir meu sax</button>
        <button id="hands-toggle" className="quiet" aria-pressed={hands.pressed} title={hands.title} onClick={nextHands}>{hands.name}</button>
        <button id="labels-toggle" className="quiet" aria-pressed={labels} title="Mostrar ou esconder o nome dos dedos que apertam a nota" onClick={() => showLabels(!labels)}>Nomes dos dedos</button>
        <SettingsButton open={settings} />
      </div>
    </header>
  );
}

// Fechados os Ajustes, o foco volta para cá.
function SettingsButton({ open }: { open: boolean }) {
  const button = useRef<HTMLButtonElement>(null), was = useRef(open);
  useEffect(() => { if (was.current && !open) button.current?.focus({ preventScroll: true }); was.current = open; }, [open]);
  return <button ref={button} id="settings-open" className="quiet" aria-expanded={open} aria-controls="settings" onClick={() => openSettings(!open)}>Ajustes</button>;
}
