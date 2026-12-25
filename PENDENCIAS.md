# Pendências

## Gerar o vídeo sem esperar, junto com uma reestruturação do código (pedido em 25/12/2026)

Hoje o vídeo é gravado enquanto a música toca: leva o tempo da música e a aba precisa ficar aberta.
O pedido é poder gerar de forma assíncrona, e isso vem junto com uma reestruturação do código.

- Vídeo: desenhar quadro a quadro fora do tempo real (`drawFrame` já recebe o instante; falta
  codificar com `VideoEncoder`) e montar o som com `OfflineAudioContext` (hoje `src/audio.js` tem
  um contexto só, global).
- Código: `src/main.js` passou de 2.900 linhas. Separar por tela (Músicas, Partitura, Praticar,
  Ajustes) e tirar o estado de dentro dele.

## Mais opções no vídeo (pedido em 25/12/2026)

- Letra da música na tela.
- Outras opções de aparência e de câmera, a escolher.

## Feito

- 23/12/2026: interior da campana (forro liso gerado por `tools/build_mechanism.py`, classe `Bore`)
  e apoio do polegar esquerdo.
