# Sprites-fonte do Ambiente

Estas folhas são a fonte visual da coleção Skia do Nookly. O gerador corta cada vista, remove o fundo branco, registra um pivô comum e exporta PNGs transparentes, máscaras de material e seleção, versão noturna e sombra. O aplicativo usa esses PNGs diretamente; piso, paredes, conteúdo e iluminação continuam desenhados no Skia.

O gerador está em [`scripts/generate-isometric-room.mjs`](../../scripts/generate-isometric-room.mjs), e o manifesto consumido pelo app fica em `assets/isometric-room/manifest.json`. Para regenerar os arquivos depois de editar estas folhas, execute `npm run assets:room`.

As folhas de móveis usam uma grade 2×2 de vistas. A de livros usa duas linhas por quatro rotações; a de gatos usa quatro linhas de orientação e quatro quadros de descanso. A arte do gato não inclui caminha nem comportamento: continua em repouso no canto reservado e só anima a respiração. Três pelagens são aplicadas por paleta de material.

As medidas abaixo descrevem a intenção das imagens-fonte. O manifesto de runtime registra as dimensões em pixels, pivôs e footprints que o renderer usa após o enquadramento e a redução Lanczos.

## Proveniência e conferência

Os textos de geração gravados em `manifest.json` descrevem a origem das folhas; o contrato atual de câmera, escala, material e interação está em [`docs/isometric-room.md`](../../docs/isometric-room.md). As imagens-fonte têm fundo quase branco e são recortadas em tempo de build. A aplicação usa as quatro células fornecidas para cada orientação, sem espelhamento.

Os assets de runtime e seus pivôs estão em `assets/isometric-room/manifest.json`. As vistas importadas aparecem em [`docs/evidence/sprite-directions.png`](../../docs/evidence/sprite-directions.png), e as orientações e quadros do gato em [`docs/evidence/cat-directions.png`](../../docs/evidence/cat-directions.png). A cena atual no Expo Go está em [`docs/evidence/expogo-iphone-17-pro.png`](../../docs/evidence/expogo-iphone-17-pro.png).

## Itens

### mesa

Mesa de leitura madeira mel, footprint 1.8x1 tile, altura 1.2. Um tampo espessura .1, quatro pernas quadradas .12 recuadas nos cantos, sem outros objetos.

![mesa](mesa-reference-v1.png)

### cadeira

Cadeira madeira mel com assento e encosto creme, footprint .75x.8, altura 1.55, assento altura .65. Quatro pernas, dois suportes traseiros, um encosto arredondado, sem braços.

![cadeira](cadeira-reference-v1.png)

### luminaria

Luminária de chão, footprint .65x.65, altura 2.5. Base quadrada arredondada madeira clara, haste central fina vertical, suporte interno, cúpula cônica tecido creme com pequeno detalhe terracota. Apagada.

![luminaria](luminaria-reference-v1.png)

### planta

Planta compacta em vaso cerâmica creme, footprint .5x.5, altura .75. Um vaso arredondado com boca elíptica, terra marrom e seis folhas largas pontudas verde sálvia, sem nervuras.

![planta](planta-reference-v1.png)

### tapete

Tapete retangular cantos discretamente arredondados, footprint 3x2.4 altura .02. Tecido malva acinzentado e única borda areia largura .08. Plano sem franjas.

![tapete](tapete-reference-v1.png)

### estante

Estante aberta madeira mel clara, footprint 1.5x.55 altura 3. Duas laterais, topo, base, três prateleiras internas formando exatamente quatro nichos iguais, painel traseiro fechado, espessura .08. Vazia.

![estante](estante-reference-v1.png)

### quadro

Quadro vertical de parede largura .65 espessura .06 altura .85 tile. Moldura fina madeira mel, imagem creme com duas formas abstratas terracota e verde sálvia. Traseira painel simples fechado.

![quadro](quadro-reference-v1.png)

### livro

Livro fechado capa verde sálvia, páginas creme, duas capas e lombada. Medidas .35x.25x.06 tile. Folha com duas linhas de quatro vistas: primeira linha livro deitado, segunda linha mesmo livro em pé. Sem texto.

![livro](livro-reference-v1.png)

### almofada

Almofada azul acinzentado fosco footprint 1x.8 altura .12. Corpo macio baixo abaulado cantos arredondados, uma costura periférica discreta, sem botões.

![almofada](almofada-reference-v1.png)

### gato

Gato creme com poucos acentos caramelo dormindo enrolado, footprint .75x.6 altura .3. Cabeça junto às patas dianteiras, duas orelhas, quatro patas parcialmente ocultas, cauda envolvendo corpo, olhos fechados. Folha de animação 4 linhas correspondendo quatro orientações e 4 colunas quadros respiração muito sutil; 400ms cada, pivô fixo, sem almofada.

![gato](gato-reference-v1.png)
