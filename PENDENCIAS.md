# Pendências

## Gerar o vídeo sem esperar, junto com uma reestruturação do código (pedido em 25/12/2026)

Hoje o vídeo é gravado enquanto a música toca: leva o tempo da música e a aba precisa ficar aberta.
O pedido é poder gerar de forma assíncrona, e isso vem junto com uma reestruturação do código.

- Vídeo: desenhar quadro a quadro fora do tempo real (`drawFrame` já recebe o instante; falta
  codificar com `VideoEncoder`) e montar o som com `OfflineAudioContext` (hoje `src/audio/audio.ts` tem
  um contexto só, global).
- Código: separado por tela, em TypeScript e com componentes (31/12/2026, `docs/ESTRUTURA.md`). Falta baixar as
  pendências de tipo em `tools/type-debt.json` e levar aos componentes o que ainda monta botões à mão (afinador,
  marcador de dedos, adicionar partitura, quadro da banda).

## Mais opções no vídeo (pedido em 25/12/2026)

- Letra da música na tela.
- Outras opções de aparência e de câmera, a escolher.

## Feito

- 23/12/2026: interior da campana (forro liso gerado por `tools/build_mechanism.py`, classe `Bore`)
  e apoio do polegar esquerdo.
