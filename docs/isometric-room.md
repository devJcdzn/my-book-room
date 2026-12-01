# Ambiente isométrico do Nookly

## Fonte e contrato visual

Os PNGs de [`output/sprites-v2`](../output/sprites-v2/) são a fonte principal dos móveis, livros e gato. Cada vista usa o PNG correspondente do manifesto, sem espelhamento, warp ou nova redução; o adaptador só alinha pivôs e acrescenta margem transparente para manter a escala entre rotações. O gerador cria máscaras de material, contorno, seleção, sombra e paleta noturna. A janela permanece da coleção anterior porque ainda não há uma vista equivalente em v2. Piso e paredes são desenhados em Skia para que os tamanhos de sala expandam sem esticar uma imagem fixa.

O gerador [`scripts/generate-isometric-room.mjs`](../scripts/generate-isometric-room.mjs) consome `manifest.json`, alinha as vistas pelo pivô sem redimensionar, preserva os PNGs RGBA e cria máscaras de material e seleção, contorno separado, sombra e variante noturna. Cada direção usa seu arquivo correspondente da folha, sem espelhamento ou rotação por transformação.

O contrato das artes v2 usa tile-fonte de `64x32 px`, unidade vertical de `32 px`, margem transparente mínima de `8 px`, escala uniforme no app e pivô no plano de apoio. A janela antiga mantém `192 px/tile`; o manifesto informa a escala de cada fonte para ambas ocuparem o mesmo espaço lógico. A projeção do quarto é ortográfica 2:1. A luz dos sprites permanece no alto à esquerda; acabamentos noturnos alteram os materiais e mantêm o contorno.

## Coleção importada

| Família | Footprint | Altura | Uso no ambiente |
| --- | ---: | ---: | --- |
| Mesa | 1,8×1 | 1,2 | Livros atuais e planta de mesa a 50% |
| Cadeira | 0,75×0,8 | 1,55 | Assento de leitura |
| Estante | 1,5×0,55 | 3 | Até 16 livros por instância |
| Luminária | 0,65×0,65 | 2,5 | Toque liga ou desliga o foco e partículas |
| Planta | 0,5×0,5 | 0,75 | Decoração de piso ou mesa |
| Tapete | 3×2,4 | 0,02 | Camada sob os móveis |
| Quadro | 0,65×0,06 | 0,85 | Imagem ou vínculo com livro na parede |
| Almofada | 1×0,8 | 0,12 | Item de decoração adicionado pelo editor |
| Janela | Mantida da coleção anterior | Mantida | Quatro orientações e apoio de parede |
| Gato | 0,75×0,6 | 0,6 | Repouso no canto reservado; somente animação de descanso |
| Livro deitado / em pé | 0,35×0,25 / 0,25×0,06 | 0,06 / 0,35 | Capas na mesa e lombadas na estante |

Há 36 orientações-base de mobiliário e decoração: quatro para cada uma das oito famílias fornecidas, mais as quatro vistas existentes da janela. Os livros adicionam oito orientações. O gato usa 16 células da folha (quatro ângulos × quatro quadros) e as três pelagens atuais são aplicadas pelos canais de material. O loop dura quatro segundos e mantém tamanho, pivô e linha de apoio.

[`assets/isometric-room/manifest.json`](../assets/isometric-room/manifest.json) é a autoridade de runtime para arquivos, dimensões finais, pivôs, footprints, materiais, sockets, ângulos e animação. [`src/components/room/isometric-room-assets.ts`](../src/components/room/isometric-room-assets.ts) mantém `require` estáticos para o Metro. A regeneração cria também miniaturas e previews dia/noite de 8×8, 10×10 e 12×12.

## Seed e dados

A seed permanece `RoomLayout` v2, com 11 instâncias: mesa central, cadeira à frente e à esquerda, estante ao fundo à direita, luminária atrás da mesa, tapete e planta de mesa agrupados com a área de leitura, planta de piso à direita, gato no canto frontal reservado, janela na parede esquerda e quadros nas paredes esquerda e do fundo. Novos quartos começam com paredes azul-marinho e piso claro, seguindo a prévia v2. A almofada está disponível no catálogo do editor. O gerador e `createDefaultRoomLayout` mantêm a mesma composição. Quartos existentes mantêm IDs, posições, livros, fotos e acabamentos; `Restaurar` continua uma operação no draft, com desfazer e cancelamento.

A distribuição de livros é estável por instância de estante e reserva até 16 posições em cada uma. Livros em leitura continuam na mesa; excedentes continuam acessíveis pela biblioteca. Redimensionar expande piso e paredes sem mover móveis; reduzir bloqueia quando um item sairia dos limites. A área do gato é reservada e não aceita móveis.

## Interações

- Tocar em uma capa da mesa ou lombada da estante abre o progresso daquele livro. Tocar na mesa também abre o livro mais recente; tocar na estante escolhe um livro da biblioteca.
- Tocar na luminária alterna seu estado e liga a emissão local com foco no chão e partículas douradas. O efeito pausa fora da tela, durante a edição e com redução de movimento.
- Capas de livros e fotos são desenhadas dentro das superfícies projetadas. Molduras vinculadas a livros preservam a navegação de progresso.
- No editor, tocar seleciona a área opaca; arrastar move em passos de meio tile, dois dedos controlam a câmera, e rotação, duplicação, remoção, cores, aparência, desfazer, refazer, salvar, cancelar e tamanhos de sala continuam acessíveis.
- Compartilhar captura o canvas sem controles e invalida a imagem quando sala, conteúdo ou aparência mudam.
- O gato permanece no canto frontal direito e anima apenas o descanso; não anda, explora nem interage com móveis.

## Validação desta etapa

A geração é determinística por `npm run assets:room`. Os testes de layout cobrem migração, projeção, expansão, seed e restauração; os testes de manifesto verificam vistas, dimensões, margens, pivôs, máscaras, loop do gato e previews. `npm run typecheck`, `npm run lint` e a exportação iOS/Android são validações locais. Simulador, aparelho físico e medição de desempenho só são declarados após uma execução registrada nesses ambientes.

A coleção `sprites-v2` foi carregada sem erro de renderização no Expo Go 57.0.9 sobre o simulador iPhone 17 Pro: [captura atual](evidence/expogo-iphone-17-pro-sprites-v2.png). Essa instalação manteve suas paletas já salvas; novos estados usam o azul-marinho e o piso claro do pacote v2. As quatro vistas estão em [sprite-directions.png](evidence/sprite-directions.png), as orientações e pelagens do gato em [cat-directions.png](evidence/cat-directions.png), e o ciclo-base em [cat-idle-loop.png](evidence/cat-idle-loop.png). Aparelho físico, gestos completos e meta de 60 fps seguem sem medição.
