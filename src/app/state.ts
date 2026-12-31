// O que muda enquanto se usa o site e mais de uma tela precisa saber. Quem escreve aqui avisa a tela depois.
import { load } from './storage.ts';

export const state = {
  stats: load('sax-trainer.progress.v1', {}),
  tuned: load('sax-trainer.tuning.v1', { notes: {}, date: '' }),   // nota escrita (midi) -> cents
  mode: 'explore',
  note: null,              // nota mostrada
  shown: null,             // digitação que o app está mostrando (null: quem manda são as teclas)
  run: null,               // exercício ou música em andamento
  listening: false,
  songClock: null,         // ouvindo uma música: em que tempo dela está a hora t do áudio
  take: null,              // tocando no tempo: { judge, clock, note, lap, … }
  working: false,          // um mecanismo está se mexendo sozinho
  ear: null,               // microfone ligado: { note: a que está soando, used, tracker, close }
  measuring: null,         // medindo a afinação do sax: { i, holder, notes }
  job: 0,                  // muda a cada ação: cancela o que estava tocando sozinho
  settle: 0,
  touchedAt: 0,            // última vez que uma tecla desceu ou subiu
  expanded: false,         // a partitura ocupa a tela
  loop: null,              // { song, from, to }: compassos que se repetem
  drums: null,             // cena 3D da bateria (modo Bateria)
  drumDesk: null,          // o que se toca e escreve no modo Bateria
  drumPlugin: null,
  guitar: null,            // cena 3D da guitarra (modo Guitarra)
  guitarDesk: null,
  guitarShown: null,       // a parte aberta nela: o modelo pode combinar com o som
  marking: null,           // escolhendo o trecho: { first } depois do primeiro clique
  picked: null,            // trecho marcado na mesa: { a, b }, as notas da primeira à última
  idea: null,              // o painel de gerar compasso aberto
  editing: false,          // consertando as notas lidas de um PDF
  desk: false,             // na tela Partitura: a mesma música, na mesa de escrever
  peek: false,             // com ela expandida, o sax aparece ao lado
  writing: false,
  written: -1,             // a que acabou de ser escrita: a próxima vem depois, mesmo se for pausa
  tempoFor: null,          // a música para a qual o andamento foi escolhido
  // de que se faz o vídeo aberto: { id e voice da bateria, drum (drum-desk.js, filmed), company: quem acompanha, se
  // veio da Bateria, alone: é uma batida sem música, back: o que devolver ao fechar }
  reel: null,
  fileAlone: undefined,    // o instrumento de um MusicXML que não diz qual é
  adding: null,             // a partitura que vai ganhar outra parte
};
