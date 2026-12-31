// Adicionar partitura: buscar na internet, escrever do zero ou abrir um arquivo.
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { adder } from '../app/my-copies.ts';
import { name } from '../app/screen.ts';
import { useSite } from '../app/site.ts';
import { ALTO_TRANSPOSITION } from '../core/notes.ts';
import { MAJOR, METERS, MINOR, useAdder, type AddTab } from '../score/add-score.ts';
import { FoundList } from '../score/score-views.tsx';
import { INSTRUMENTS } from '../score/sheet-parts.ts';
import { Options } from '../ui/fields.tsx';

const TABS = [['find', 'Buscar na internet'], ['new', 'Escrever do zero'], ['file', 'Abrir arquivo']] as const;

export function AddScore() {
  const { open, tab, current } = useAdder();
  const card = useRef<HTMLDivElement>(null);
  useEffect(() => { if (open) card.current?.querySelector<HTMLElement>({ find: '#find', new: '#new-title', file: '#song-open' }[tab])?.focus(); }, [open, tab]);
  return (
    <section
      id="add" role="dialog" aria-modal="true" aria-labelledby="add-title" hidden={!open}
      onClick={(event) => { if (event.target === event.currentTarget) adder.close(); }}
      // aqui as letras escrevem, não tocam o sax
      ref={quiet}
    >
      <div id="add-card" ref={card}>
        <header><h2 id="add-title">Adicionar partitura</h2><button id="add-close" title="Fechar (Esc)" onClick={() => adder.close()}>Fechar</button></header>
        <div id="add-tabs" role="tablist">
          {TABS.map(([id, label]) => <button key={id} role="tab" data-tab={id} aria-selected={id === tab} onClick={() => useAdder.setState({ tab: id as AddTab })}>{label}</button>)}
        </div>
        <Find hidden={tab !== 'find'} />
        <Fresh hidden={tab !== 'new'} current={current} />
        <FromFile hidden={tab !== 'file'} />
      </div>
    </section>
  );
}
// As teclas do sax são ouvidas em window; o React ouviria tarde demais, na raiz da página.
function quiet(el: HTMLElement | null) {
  if (!el) return undefined;
  const keys = (event: KeyboardEvent) => { event.stopPropagation(); if (event.code === 'Escape') adder.close(); };
  el.addEventListener('keydown', keys);
  return () => el.removeEventListener('keydown', keys);
}

const IDEAS = ['Summertime', 'Danny Boy', 'Ave Maria', 'Greensleeves'];
function Find({ hidden }: { hidden: boolean }) {
  const { query, status, list } = useAdder();
  return (
    <div id="add-find" hidden={hidden}>
      <form id="find-form" role="search" onSubmit={(event) => { event.preventDefault(); adder.submit(); }}>
        <input type="search" id="find" placeholder="Nome da música ou do autor" aria-label="Nome da música ou do autor" autoComplete="off" spellCheck={false} value={query} onChange={(event) => adder.type(event.currentTarget.value)} />
      </form>
      <p id="find-ideas" hidden={!!query.trim()}>Por exemplo:{IDEAS.map((idea) => <span key={idea} style={{ display: 'contents' }}> <button type="button" onClick={() => adder.submit(idea)}>{idea}</button></span>)}</p>
      <p id="find-status" className="small" role="status">{status}</p>
      <div id="find-list"><FoundList list={list} onPick={(id) => void adder.take(id)} /></div>
      <p className="small">Acervos abertos: <a href="https://github.com/00sapo/OpenEWLD" target="_blank" rel="noopener">OpenEWLD</a>, <a href="https://github.com/OpenScore/Lieder" target="_blank" rel="noopener">OpenScore Lieder</a>, <a href="https://musetrainer.github.io/library" target="_blank" rel="noopener">MuseTrainer</a> e <a href="https://thesession.org" target="_blank" rel="noopener">TheSession</a>. O site passa a música para o sax alto sozinho.</p>
    </div>
  );
}

const METER_LIST = METERS.map((id) => ({ id, name: id }));
const whole = (text: FormDataEntryValue | null, from: number, to: number, fallback: number) => Math.max(from, Math.min(to, Math.round(Number(text)) || fallback));
function Fresh({ hidden, current }: { hidden: boolean; current: string | null }) {
  const keys = useSite(() => ({
    maior: MAJOR.map((t, i) => ({ id: `${i - 6} maior`, name: `${name(`${t}4`)} maior` })),
    menor: MINOR.map((t, i) => ({ id: `${i - 6} menor`, name: `${name(`${t}4`)} menor` })),
  }));
  const [key, setKey] = useState('0 maior');
  const create = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget, value = (id: string) => (form.querySelector(`#new-${id}`) as HTMLInputElement).value;
    const [sharps, mode] = key.split(' ');
    adder.fresh({ title: value('title').trim() || 'Minha partitura', instrument: value('instrument'), key: Number(sharps), mode: mode!, meter: value('meter'), bpm: whole(value('bpm'), 30, 300, 100), bars: whole(value('bars'), 1, 200, 8) });
  };
  return (
    <form id="add-new" hidden={hidden} onSubmit={create}>
      <label className="wide">Nome<input id="new-title" autoComplete="off" maxLength={80} placeholder="Minha partitura" /></label>
      <label>Escrita para<select id="new-instrument"><Options list={INSTRUMENTS} /></select></label>
      <label>Tom escrito<select id="new-key" value={key} onChange={(event) => setKey(event.currentTarget.value)}><optgroup label="Maiores"><Options list={keys.maior} /></optgroup><optgroup label="Menores"><Options list={keys.menor} /></optgroup></select></label>
      <label>Compasso<select id="new-meter"><Options list={METER_LIST} /></select></label>
      <label>Semínimas por minuto<input type="number" id="new-bpm" min={30} max={300} defaultValue={100} inputMode="numeric" /></label>
      <label>Compassos para começar<input type="number" id="new-bars" min={1} max={200} defaultValue={8} inputMode="numeric" /></label>
      <button className="primary">Criar</button>
      <button type="button" id="new-copy" className="quiet wide" hidden={!current} onClick={() => adder.copy()}>{`Ou editar uma cópia de “${current}”`}</button>
    </form>
  );
}

function FromFile({ hidden }: { hidden: boolean }) {
  const [instrument, setInstrument] = useState(INSTRUMENTS[0]!.id);
  return (
    <div id="add-file" hidden={hidden}>
      <p>PDF: o site lê as notas da página. Funciona melhor com partitura impressa, de uma pauta só. Depois você escolhe as páginas e o instrumento delas.</p>
      <p>MusicXML (.mxl ou .musicxml, que o MuseScore exporta) é exato e traz as outras partes junto.</p>
      <label>Se o MusicXML não disser o instrumento, ele está escrito para<select id="file-instrument" value={instrument} onChange={(event) => setInstrument(event.currentTarget.value)}><Options list={INSTRUMENTS} /></select></label>
      <button id="song-open" className="primary" onClick={() => adder.file(INSTRUMENTS.find((i) => i.id === instrument)?.shift ?? ALTO_TRANSPOSITION)}>Escolher arquivo</button>
      <p className="small">O arquivo não sai deste navegador.</p>
    </div>
  );
}
