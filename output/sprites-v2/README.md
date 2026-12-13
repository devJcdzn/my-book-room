# Sprites v2

59 PNGs RGBA recortados e reduzidos uma vez com Lanczos. Fontes geradas pela ferramenta imagegen em `source/`; exportação reproduzível em `export.py`. Nenhuma máscara por cor branca: o alpha vem da ferramenta de imagem e é preservado.

Todos os 13 arquivos fonte passam verificação de canal alpha, fundo transparente nos quatro cantos e resolução suficiente para exportação em 2×. Estante regenerada mais larga: 1,6 × 0,6 × 2,6 tiles, vazia, quatro nichos e três prateleiras internas. Piso 6 × 6 tiles; paredes com comprimento 6 e altura 3,2. Rodapés incorporados.

`manifest.json` registra arquivo, vista/quadro, dimensões, footprint, altura, escala uniforme, recorte e pivô. Tile 64 x 32 px, unidade vertical 32 px, margem 8 px. Pivôs são estimativas geométricas; o gerador alinha as vistas numa tela transparente estável, sem redimensionar os PNGs. A composição inicial foi conferida no app, mas a precisão geométrica de cada vista ainda exige revisão. As imagens de IA podem divergir da projeção ideal, entre rotações e na espessura do traço. A transparência verificada não prova essas propriedades. A prévia calcula o plano de apoio da mesa pela silhueta exportada; sua altura projetada ainda diverge da ficha de 1,2 tiles. A geração não está certificada como geometricamente exata.

Abra `preview.html` por um servidor HTTP para conferir cena e fundos claro/escuro. A prévia usa os PNGs efetivos e a mesma escala para todos os objetos. Não é validação no app ou dispositivo. A coleção está integrada em `assets/isometric-room`; `npm run assets:room` adapta os objetos, livros e gato para o renderizador Skia. A animação sleep exportada em 4 quadros por orientação, 400 ms, é organizada em loop de quatro segundos no app; a respiração ainda depende de revisão visual.

Paredes e piso foram incluídos nesta revisão do pacote de arte, mas a cena expansível do app continua desenhando essas superfícies em Skia. As folhas brancas em `../sprites-references/` são referências antigas e não devem ser usadas como sprites finais.
