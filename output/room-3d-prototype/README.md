# Ensaio 3D dos sprites

Revisão atual: `cozy-room-refined.blend`, aberta e ajustada pelo MCP interativo. Planta com seis folhas curvas/pontudas; cadeira voltada à mesa e alinhada ao assento. GLBs atualizados: 17.864 triângulos, 37 primitivas/draw calls, 1.104.732 bytes. As métricas mais abaixo descrevem a versão inicial.

Original aprovado preservado em `cozy-room-approved.blend` e `glb-approved/`. `refine.py` reproduz a revisão a partir do arquivo inicial aberto, sem resetar a sessão. `refined-render.png` e `refined-preview.jpg` registram a conferência. MCP agora conectado, extensão existente com autostart em localhost:9876. A prévia lê as posições e rotações do manifesto. Cor e repouso do livro retestados na revisão.

Fonte do processo: `../../docs/room-art-guide.md`.

`cozy-room.blend` é um arquivo independente, com 12 objetos reconstruídos pelas fichas dos sprites, cena ortográfica e ensaio de colisores. `glb/` contém um GLB por item. O gato não tem malha nem GLB: a prévia usa o PNG 2D com posição projetada na tela.

Regerar com:

```sh
/Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python output/room-3d-prototype/build.py
```

O script trabalha somente no processo isolado de factory-startup e nos arquivos deste diretório. Não executá-lo no console de um projeto aberto sem adaptar a inicialização.

Servir a raiz do repositório e abrir `/output/room-3d-prototype/preview.html`. A prévia usa Three.js e GLTFLoader já instalados no projeto. Permite arrastar e girar móveis/livro, recolorir capa/lombada, extrair uma cor predominante de imagem local e soltar o livro. Física limitada a livro contra plano da mesa/chão; não resolve colisões gerais entre móveis nem simula uma engine completa. Arrastar a mesa não carrega automaticamente a planta nem o livro.

## Verificado

- 12 GLBs, 18.728 triângulos incluindo contornos, 37 primitivas, 1.148.428 bytes no conjunto.
- GLBs sem cubo padrão/câmeras, casca com backface culling, capas/lombadas/páginas com materiais separados.
- Prévia WebGL renderizada com 37 draw calls, sem loop contínuo em repouso.
- Troca manual de cor e extração local testadas; imagem de ensaio `livro.png` resultou em `#788d5c`.
- Arraste do livro e queda com repouso: mesa y=0,9798; chão y=0; movimento encerrado.
- Gatinho permanece imagem 2D sobreposta.

## Ainda pendente

Comparação visual de quatro orientações, refinamento das folhas/curvas e peso dos contornos, colisores completos, capa UV, integração Expo e perfil de desempenho em dispositivo. O orçamento de geometria é pequeno o suficiente para um ensaio, mas 37 draw calls e cascas com overdraw precisam ser medidos no aparelho antes de afirmar alta performance. O app existente não foi alterado.

MCP interativo indisponível nesta execução; modelagem feita pelo Blender instalado em background. `comparison.png` é o render Blender sem gato. `preview-tested.jpg` registra a prévia com gato 2D.


## Contornos das bases — 2026-10-10

Revisão `cozy-room-outlined.blend`, derivada da cena refinada preservada. Os 12 GLBs receberam linhas contínuas nas bordas inferiores e apoios, incluindo os quatro pés de mesa e cadeira. A linha dos pés fica acima do tapete para permanecer visível. Os contornos são geometria integrada à malha de outline existente, usando o mesmo material escuro; não dependem de pós-processamento. Escala, posições e colisores permanecem iguais. Gatinho continua como sprite 2D.

Reprodução: abrir `cozy-room-refined.blend` e executar `output/room-3d-prototype/base-outlines.py` pelo MCP em uma chamada seguinte ao carregamento. A cena e os GLBs são exportados; render transparente em `base-outlines-render.png`. Verificados: 12 GLBs válidos, 22.328 triângulos e 37 primitivas de material, sem novas chamadas por objeto. Tamanho agregado: 1.185.448 bytes. Conferência visual no render do Blender concluída; integração no app ainda não realizada.
