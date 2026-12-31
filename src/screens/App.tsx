// A página inteira. Cada parte dela é um componente desta pasta.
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
  return (
    <div id="app" data-mode="explore">
      <div id="viewport" />
      <p id="loading" role="status">Carregando o sax</p>
      <Header />
      <SidePanel />
      <TunerPage />
      <Desk />
      <section id="chart" aria-label="Diagrama de digitação" />
      <DrumScreen />
      <GuitarScreen />
      <PieceCard />
      <ScoreBar />
      <div id="score" />
      <TakeResult />
      <BandWindow />
      <GroupWindow />
      <AddScore />
      <PdfWindow />
      <Settings />
      <VideoRoom />
    </div>
  );
}
