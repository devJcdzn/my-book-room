# Decorações literárias — expansão 3D

Nove objetos produzidos no Blender conectado, em três cenas próprias. O piloto Estudo encantado permanece no arquivo original; `literary-expansion.blend` inclui as cenas anteriores preservadas e uma comparação com os três GLBs aprovados.

## Fichas e arquivos

| Coleção / objeto | Dimensões (tiles: largura × profundidade × altura) | Apoio / pivô | Triângulos | GLB |
| --- | --- | --- | ---: | ---: |
| Maré mitológica — Ânfora com faixa geométrica | 0.32 × 0.24 × 0.41 | Mesa ou prateleira / base | 4,640 | 181 KiB |
| Maré mitológica — Concha espiral sobre apoio | 0.31 × 0.20 × 0.31 | Mesa ou prateleira / base | 5,140 | 219 KiB |
| Maré mitológica — Pedestal de pedra canelado | 0.52 × 0.52 × 0.88 | Chão / base | 12,120 | 706 KiB |
| Arquivo de mistérios — Lupa sobre envelopes | 0.36 × 0.30 × 0.09 | Mesa ou prateleira / base | 5,136 | 279 KiB |
| Arquivo de mistérios — Relógio de bolso em suporte | 0.32 × 0.16 × 0.29 | Mesa ou prateleira / base | 8,456 | 435 KiB |
| Arquivo de mistérios — Quadro com mapa abstrato | 0.65 × 0.08 × 0.85 | Parede / centro traseiro | 5,776 | 286 KiB |
| Terror de papel — Livro com teia em relevo | 0.30 × 0.40 × 0.12 | Mesa ou prateleira / base | 2,048 | 120 KiB |
| Terror de papel — Abóbora cerâmica | 0.23 × 0.23 × 0.26 | Mesa ou prateleira / base | 5,776 | 246 KiB |
| Terror de papel — Árvore seca em vaso | 0.57 × 0.34 × 1.18 | Chão / base | 7,520 | 419 KiB |

## Contrato visual

Referência direta: piloto Estudo encantado aprovado. Materiais foscos sem texturas externas, contorno invertido em geometria de 0,002 unidades, câmera ortográfica a 30° de elevação, luz superior esquerda e unidade vertical √(2/3). Cada item tem quatro vistas reais, sem espelhamento. As pranchas individuais normalizam o enquadramento para legibilidade; a composição sobre a mesa e `expansion-overview.png` mostram a escala relativa.

- Maré mitológica: terracota, creme e pedra. Ânfora com duas alças e faixa geométrica; concha espiral sobre suporte; pedestal baixo com caneluras.
- Arquivo de mistérios: papel creme, madeira e latão fosco. Lupa com lente opaca sobre dois envelopes; relógio de bolso aberto em suporte; quadro com ruas abstratas e três marcações.
- Terror de papel: capa ameixa, cerâmica ocre e vaso verde. Livro com teia em relevo; abóbora de gomos com face simples; árvore seca com galhos grossos e poucos ramos.

## Créditos futuros

Um crédito compatível por objeto: Fantasia em Maré mitológica, Mistério em Arquivo de mistérios e Terror em Terror de papel. Universal também poderá pagar. A regra está apenas nos manifestos; nenhuma alteração no app, banco, sync ou saldo.

## Validação

Os nove GLBs foram reimportados em cena de verificação: erro dimensional zero, nenhum objeto de câmera/luz exportado. Oito objetos têm apoio em Z=0; o quadro usa centro traseiro e frente em −Y. As quatro vistas e as composições com a mesa aprovada foram inspecionadas visualmente.

Entregas por coleção: três GLBs, doze PNGs individuais, `four-views.jpg`, `collection-preview.png` e `manifest.json`. O script `build-expansion.py` reproduz o lote em novas cenas, preservando cenas anteriores; executá-lo somente se desejar outra cópia.

Arte entregue para revisão. Legibilidade, posicionamento interativo e desempenho em dispositivo ainda precisam de validação na integração.
