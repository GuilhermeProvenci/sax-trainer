// A página inteira. Cada parte dela é um componente desta pasta.
import { memo } from 'react';
import { isSheet, playable } from '../app/screen.ts';
import { useSite } from '../app/site.ts';
import { state } from '../app/state.ts';
import { placed } from '../core/places.ts';
import { useAppClass } from './app-class.ts';
import { Header } from './Header.tsx';
import { SidePanel } from './SidePanel.tsx';
import { TunerPage } from './TunerPage.tsx';
import { Desk } from './Desk.tsx';
import { DrumScreen } from './DrumScreen.tsx';
import { GuitarScreen } from './GuitarScreen.tsx';
import { PieceCard } from './PieceCard.tsx';
import { ScoreBar } from './ScoreBar.tsx';
import { TakeResult } from './TakeResult.tsx';
import { BandWindow } from './BandWindow.tsx';
import { GroupWindow } from './GroupWindow.tsx';
import { AddScore } from './AddScore.tsx';
import { PdfWindow } from './PdfWindow.tsx';
import { Settings } from './Settings.tsx';
import { VideoRoom } from './VideoRoom.tsx';

export function App() {
  const mode = useSite(() => state.mode);
  return <div id="app" ref={placed.app} data-mode={mode}><Page /></div>;
}

const Page = memo(function Page() {
  return (
    <>
      <div id="viewport" ref={placed.viewport} />
      <Loading />
      <StateClasses />
      <Header />
      <SidePanel />
      <TunerPage />
      <Desk />
      <section id="chart" aria-label="Diagrama de digitação" ref={placed.chart} />
      <DrumScreen />
      <GuitarScreen />
      <PieceCard />
      <ScoreBar />
      <div id="score" ref={placed.score} />
      <TakeResult />
      <BandWindow />
      <GroupWindow />
      <AddScore />
      <PdfWindow />
      <Settings />
      <VideoRoom />
    </>
  );
});

function Loading() {
  const text = useSite(() => state.loading);
  return text == null ? null : <p id="loading" role="status">{text}</p>;
}

// O que muda a página toda de lugar: o site.css lê estas classes em #app.
function StateClasses() {
  const on = useSite(() => ({
    sheet: isSheet(), silent: state.mode === 'songs' && !playable(), expanded: state.unfolded, peek: state.peeked, desk: state.desk,
    editing: state.editing, writing: state.writing, running: !!state.run, measuring: !!state.measure,
  }));
  useAppClass('is-sheet', on.sheet);
  useAppClass('silent', on.silent);
  useAppClass('expanded', on.expanded);
  useAppClass('peek', on.peek);
  useAppClass('desk', on.desk);
  useAppClass('editing', on.editing);
  useAppClass('writing-now', on.writing);
  useAppClass('running', on.running);
  useAppClass('measuring', on.measuring);
  return null;
}
