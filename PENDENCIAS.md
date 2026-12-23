# Pendências

## Interior da campana do sax (pedido em 23/12/2026, para depois)

Olhando de frente para dentro da campana, aparecem lá no fundo peças do lado de
fora: copos, chaminés e hastes atravessam a parede interna, e dá para ver a
superfície do corpo por dentro.

O que fazer: a parte interna deve mostrar só o tubo liso, sem pedaço nenhum de
fora, **sem estragar o que já está pronto** (mecânica, rubis, animações, dedos).

Por onde começar: o modelo é gerado por `tools/build_mechanism.py` a partir de
`assets/sax-parts.glb`. Mexer no script e gerar de novo, nunca à mão no GLB.
Depois rodar `tools/test_linkage.mjs` e `tools/test_animations.mjs` e olhar por
dentro da campana, de vários ângulos.
