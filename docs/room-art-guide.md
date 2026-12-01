# Guia de arte do quarto: sprites e protótipo 3D

## Revisão via MCP — 8 de outubro de 2026

Blender aberto pela interface e MCP interativo conectado. A extensão já estava instalada com autostart em `localhost:9876`; depois de iniciar o aplicativo, a conexão respondeu. Não foi necessário instalar outra extensão nem alterar permissões/configurações. O arquivo aberto e salvo é `output/room-3d-prototype/cozy-room-refined.blend`.

Revisão preserva o protótipo aprovado em `cozy-room-approved.blend` e `glb-approved/`. Seis folhas esféricas foram substituídas por lâminas curvas e pontudas com volume fino e casca de contorno; a cadeira foi alinhada em (-0,15; -1,15; 0) e girada 180° para enfrentar a mesa. O script `refine.py` registra a operação feita pelo MCP, a partir do arquivo inicial; não executar `build.py` sobre a sessão interativa. O manifesto agora transporta posição/rotação da cena para a prévia, sem incorporar essas transformações aos GLBs individuais.

Conferido no render Blender e na prévia WebGL: 17.864 triângulos, 37 draw calls, 1.104.732 bytes nos GLBs; cor escolhida preservada e livro voltando ao repouso na mesa em y=0,9798. Gato continua PNG 2D. Desempenho em dispositivo ainda não medido.

## Referências e escopo

A captura original define os objetos. O loft anexado na conversa define a única direção de acabamento, adaptada para cozy minimalista claro. Não importar móveis, interface ou adornos de outras referências. As imagens fonte estão em `output/sprites-v2/source/`; os sprites exportados em `output/sprites-v2/png/`. Paredes e piso foram incluídos na revisão v2. O gato permanece exclusivamente sprite 2D, inclusive numa futura cena 3D.

## Ficha antes de gerar

Registrar função, 2–3 traços de identidade, largura/profundidade/altura em tiles, quantidade e posição das peças, materiais, contatos e pivô. Base: tile 64 × 32 px, unidade vertical 32 px, margem final 8 px. Luz fixa no alto à esquerda da tela. Contorno marrom escuro fechado e contínuo, curvas suaves, linhas internas apenas em junções reais. Poucos tons por material; sem textura miúda, brilho plástico, halo ou gradiente decorativo.

Quarto 6 × 6 tiles; paredes H 3,2; estante 1,6 × 0,6 × 2,6; mesa 1,8 × 1 × 1,2; cadeira 0,75 × 0,8 × 1,55; luminária 0,65 × 0,65 × 2,5; planta 0,5 × 0,5 × 0,75; tapete 3 × 2,4 × 0,02; quadro 0,65 × 0,06 × 0,85; livro deitado 0,35 × 0,25 × 0,06; almofada 1 × 0,8 × 0,12; gato sleep 0,75 × 0,6 × 0,3.

## Geração raster

1. Usar imagegen com a imagem de referência e a ficha. Pedir PNG com `transparent_background: true`. Nunca trocar para fundo branco para facilitar a geração.
2. Primeiro aprovar mesa e cadeira juntas; depois expandir a família. Gerar quatro rotações reais, sem espelhar. Para livros, separar poses em pé/deitado. Para gato, uma folha por estado, mesma escala, base e pivô; sleep propõe 4 quadros de 400 ms por orientação.
3. Inspecionar a arte. Corrigir quantidade de nichos, anatomia, curvas ou proporções no desenho, não com distorção, filtros ou traço global mais grosso.
4. Conferir o canal alpha do arquivo, não a prévia da ferramenta: pixels RGB coloridos com alpha zero são invisíveis. Exigir RGBA, fundo alpha zero nos cantos e espaços vazios internos. A prévia da ferramenta pode mostrar RGB invisível como halo.
5. Salvar fontes no projeto. Recortar por célula e medir a silhueta com alpha ≥ 128 para ignorar ruído quase invisível; expandir o recorte 2 px fonte. Preservar os pixels e alpha originais, sem máscara por cor branca. Reduzir uma única vez com Lanczos, usando escala uniforme. A fonte precisa ter pelo menos 2× a resolução final.
6. Registrar arquivo, vista/pose/quadro, dimensões finais, footprint, altura, pivô e duração em manifesto. Pivô de chão é o centro geométrico de apoio; quadro usa âncora de parede; piso e paredes usam canto posterior compartilhado. Pivôs v2 ainda são estimativas a conferir.
7. Montar os PNGs reais numa cena no tamanho final, em fundos claro e escuro. Conferir contatos, escala, família, materiais e quatro vistas. Testar animação em reprodução e no dispositivo antes de declarar aprovação.

Reprodução da exportação: executar `output/sprites-v2/export.py` com Python e Pillow. `preview.html` deve ser servido por HTTP. As folhas brancas em `output/sprites-references/` são antigas e não servem para integração.

### Limitações conhecidas da v2

Alpha foi verificado e 59 PNGs foram exportados. Projeção exata, correspondência entre vistas e animação do gato ainda não estão certificadas. A mesa raster diverge da altura da ficha; não usar a sua caixa recortada como autoridade dimensional para o 3D. Reconstituir o volume pelas medidas explícitas.

## Reconstrução 3D econômica

Não extrudar o PNG inteiro nem gerar malha automática com textura da captura. Reconstruir tampo, pernas, prateleiras, vaso e demais peças com geometria simples conforme as fichas. Uma unidade horizontal equivale a um tile; uma unidade de altura da ficha equivale a √(2/3) unidades Blender. Câmera ortográfica a 45° de azimute e 30° de elevação reproduz o contrato 2:1 e H = T/2.

O protótipo fica separado em `output/room-3d-prototype/`. Não substituir os GLBs usados pelo app antes de comparar aparência e desempenho num dispositivo. Construir num novo arquivo/cena; preservar projetos abertos e assets anteriores.

Contornos: casca invertida fina com faces traseiras, material escuro e backface culling. Não usar Freestyle ou pós-processamento exclusivo de Blender como se fosse exportável ao app. A casca acrescenta geometria e draw calls; medir esse custo. Bordas internas só em peças que realmente se encontram. Material de contorno não deve participar de colisões nem ser recolorido junto da madeira/capa.

Materiais com nomes estáveis: `cozy_wood`, `cozy_fabric`, `cozy_leaf`, `cozy_ceramic`, `book_cover`, `book_spine`, `book_pages`, `cozy_outline`. Livro mantém capa/lombada/páginas separáveis. Recolorir uma cópia do material por livro, compartilhando a geometria. A prévia extrai uma cor predominante de imagem local por amostra 32 × 32 e agrupamento RGB, ignorando pixels transparentes, quase brancos e quase pretos. Essa heurística não compreende a composição da capa. Aplicação da capa completa como textura UV e integração da extração no app continuam pendentes.

Exportar GLB por objeto com origem no chão/apoio, geometria transformada, materiais simples e extras de footprint/colisor. Manifesto registra triângulos incluindo contorno, tamanho em bytes, materiais e dimensões. Não transportar câmeras, luzes ou física Blender para cada GLB.

## Interações e física

Drag e rotação pertencem ao runtime, não ao arquivo GLB. Usar colisores simples separados da malha visual. Móveis ficam estáticos; livros podem receber gravidade limitada, amortecimento e repouso. Atualizar somente enquanto algo estiver em movimento, com passo de tempo limitado. Não adicionar engine física ao app antes de provar necessidade.

A simulação Blender serve para ensaio e não é exportada como física interativa glTF. Na prévia web, demonstrar livro que cai sobre mesa/chão e troca de cor de capa/lombada. Gato usa PNG transparente sobreposto/billboard 2D; nunca criar anatomia ou malha volumétrica de gato. Separar esse custo e transparência na avaliação.

## Aceite

Conferir quatro vistas do mesmo modelo, render de comparação, contornos em escala móvel, colisores, troca de cor sem alterar páginas/contorno, quedas sem atravessar mesa/chão, contagem de triângulos e draw calls. GLB exportado e render Blender não comprovam alta performance no Expo. Só declarar desempenho após perfil em dispositivo, com livros repetidos e gato 2D. O MCP interativo não conectou e o Mac estava bloqueado; o protótipo foi gerado com Blender 5.2.2 instalado, em background, sem sobrescrever assets existentes. O fallback CLI do MCP também falhou por não encontrar `blender` no PATH; o caminho completo do aplicativo resolveu a execução direta, não a conexão MCP.

Ensaio atual: 12 GLBs, 18.728 triângulos incluindo cascas, 37 primitivas/draw calls na prévia e 1.148.428 bytes somados. GLBs inspecionados: sem cubo padrão, câmeras ou modelo de gato; material de casca com culling. Testados no navegador: troca manual de cor, extração de referência local, arraste e repouso do livro na mesa em y=0,9798 e no chão em y=0. Estes são resultados do protótipo, não garantias de performance móvel ou aprovação final da estética.


## Contornos das bases — 2026-10-10

Revisão `cozy-room-outlined.blend`, derivada da cena refinada preservada. Os 12 GLBs receberam linhas contínuas nas bordas inferiores e apoios, incluindo os quatro pés de mesa e cadeira. A linha dos pés fica acima do tapete para permanecer visível. Os contornos são geometria integrada à malha de outline existente, usando o mesmo material escuro; não dependem de pós-processamento. Escala, posições e colisores permanecem iguais. Gatinho continua como sprite 2D.

Reprodução: abrir `cozy-room-refined.blend` e executar `output/room-3d-prototype/base-outlines.py` pelo MCP em uma chamada seguinte ao carregamento. A cena e os GLBs são exportados; render transparente em `base-outlines-render.png`. Verificados: 12 GLBs válidos, 22.328 triângulos e 37 primitivas de material, sem novas chamadas por objeto. Tamanho agregado: 1.185.448 bytes. Conferência visual no render do Blender concluída; integração no app ainda não realizada.

## Integração no app — 2026-10-10

O ambiente usa os GLBs em `output/room-3d-prototype/glb/` pela cena `CozyRoom3DScene`, com `expo-gl` e Three.js. Piso e paredes escalam para os tamanhos 8, 10 e 12; móveis continuam instâncias do layout v2. Luminária usa luz pontual e partículas animadas, pausadas quando a tela está inativa ou o aparelho pede redução de movimento. O gato continua PNG 2D.

O quadro `quadro.glb` recebe uma superfície UV própria para foto da galeria ou capa de livro concluído. A mesa e as estantes também usam o modelo UV `livro.glb` para capas, com fallback pela cor cadastrada. Nenhum modelo adicional de moldura é necessário para essas duas funções. O bucket atual de fotos e os vínculos de conteúdo existentes são mantidos.

Não há um GLB de janela entre os assets entregues. Por enquanto a janela é montada com geometrias simples e recebe a paleta configurada; ela poderá ser trocada por `janela.glb` sem alterar o formato de layout. Para substituição direta, exportar um modelo 2 × 0,08 × 1,96 tiles, origem no centro inferior, eixo Y para cima, frente no +Z e materiais nomeados `cozy_wood`, `cozy_glass`, `cozy_mullion` e `cozy_outline`.

A luminária, os livros nas superfícies UV e as fotos/capas em molduras ainda precisam de conferência visual e de gestos no Expo Go em aparelho iOS e Android. O bundle e o typecheck local não comprovam comportamento nativo nem desempenho.

## Integração no app — 2026-10-10

Branch `codex/nookly-skia-room`, atualmente no checkout `/Users/lopesjean/Projects/my-book-room`. O componente `cozy-room-3d-scene.tsx` usa os 12 GLBs com contornos; a cena Skia mantém apenas gatinho, seleção e atmosfera. O editor existente mantém posicionamento, rotação, acabamentos, paletas e persistência. A aparência em edição agora usa o rascunho, e arrastar agrupa o histórico em uma única operação. A janela procedural foi habilitada, mantendo a personalização existente. Livros usam capa/cor da biblioteca e apoio local da mesa/estante, sem somar duas vezes a altura da mesa. Fotos dos quadros mantêm o carregamento local/remoto existente.

Câmera ortográfica a 30 graus, projeção horizontal 2:1 e altura projetada de mundo `sqrt(3/8) * tile`, compartilhada pelo gatinho e efeitos. Alturas do modelo seguem `sqrt(2/3)` por tile vertical. Luz principal fixa de cima-esquerda, preenchimento hemisférico e luz quente local da luminária. Intensidades alternam com dia/noite sem substituir a paleta salva da parede.

Verificações: TypeScript, lint, oito testes isométricos e exportação iOS/Android passaram. Cena visível no iPhone 17 Pro simulado, registrada em `docs/evidence/cozy-3d-integration-ios.jpg`. Os taps de iluminação/personalização enviados pelo MCP não produziram mudança observável; portanto a validação completa dessas interações continua pendente. Performance em aparelho físico e física de queda dos livros não foram validadas ou implementadas nesta integração.

## Correção de fidelidade — 2026-10-10

A integração usava uma sala 8×8 com móveis da referência 6×6, dando proporções diferentes. O novo padrão e a ação existente de restaurar disposição agora usam a sala 6×6 e as posições aprovadas: mesa, cadeira voltada para mesa, luminária, estante, planta sobre mesa, tapete, quadro e almofada. O gato 2D ocupa a frente sem colidir com a almofada. Tamanhos 8/10/12 e layouts salvos continuam disponíveis. Quadros com fotos e livros são preservados pela restauração. Para uma sala já personalizada, restaurar a disposição no editor é uma escolha explícita; não substituímos o layout salvo automaticamente.

Cores de materiais definidas pelo app são convertidas de sRGB para linear uma única vez antes da saída sRGB. A iluminação diurna usa preenchimento 1.15 e luz principal .85; a noturna mantém preenchimento .3 e luz principal .12, com a luz quente da luminária. O piso e móveis não recebem escala desigual no padrão 6×6. As coordenadas de posicionamento não são arredondadas novamente ao salvar, evitando deslocamentos da composição; snap permanece no gesto de edição.

TypeScript, lint e nove testes isométricos passaram, incluindo preservação de coordenadas no salvamento. O simulador inicialmente continuou mostrando a sessão antiga; não usar a captura anterior como comprovação visual desta correção.

## Gatinho e leitura de luz — 2026-10-10

Gatinho pode ser selecionado, arrastado e posicionado pelo editor. Removidos o bloqueio no estado, a ocultação da ferramenta de posição e a imposição de canto ao salvar. Ao ampliar a sala sua posição é mantida; ao reduzir, só é limitada aos bounds. Colisões com móveis continuam sendo rejeitadas. Teste cobre movimento, salvamento e rejeição de sobreposição.

Removidas partículas Three e o loop de renderização contínuo associado, evitando duas camadas de poeira sobrepostas. A atmosfera Skia usa cinco partículas com raio .008 tile e opacidade noturna .16; halo e cone foram reduzidos. Preenchimento .68 à noite e .85 de dia; luz principal .28/.55; luz local .85/.12. Atenuação noturna do material limitada a .88 para evitar multiplicar material escuro por iluminação escura. Piso segue a paleta selecionada também à noite. Instrução de gesto diurna com texto escuro para não desaparecer sobre o piso claro.

TypeScript, lint e dez testes isométricos passaram. Estes ajustes de design ainda precisam de conferência visual no build atualizado; valores de iluminação são calibração inicial, não prova de fidelidade visual em aparelho.

## Redução e noite — 2026-10-10

Reduzir a sala agora traz móveis de fora do piso para os bounds e procura a posição livre mais próxima, sem alterar dimensões ou descartar peças. Tapete e decoração da mesa são acomodados após móveis sólidos. Uma sala efetivamente lotada ainda pode recusar redução; a mensagem explica essa condição. Dez testes passaram, incluindo redução 12→6 com mesa na borda e preservação de todas as peças.

Recuperadas da branch main as cores noturnas de preenchimento `#5C554D`, luz secundária `#A89B88` e solo `#34303C`. Intensidades noturnas .65/.85 e luminária quente `#FFA64D` com intensidade 1.4 nesta implementação Three. Retirada a atenuação mínima excessivamente clara (.88→.7). Não são parâmetros visualmente certificados: modelos, materiais e renderizador diferem da versão main.

A centralização considera o deslocamento vertical entre o centro do piso e o centro do volume da sala (`.8 * tile`), evitando o corte superior no encaixe inicial. Zoom e pan manuais continuam livres. TypeScript, lint e dez testes passaram; confirmação visual em aparelho continua necessária.

## Materiais originais e livros — 2026-10-10

A pedido, todos os modelos GLB (inclusive piso, paredes e tapete) usam seus materiais originais, sem sobrescrita por paleta ou acabamento salvo. Contornos permanecem no material do Blender. Removidos controles de acabamento/cor do editor 3D; a rota antiga de paletas retorna ao ambiente. Dados antigos permanecem armazenados, mas não recolorem os GLBs. Gatinho mantém suas variantes 2D; livros mantêm capa/cor de referência e quadros mantêm imagens. Janela procedural usa madeira coerente com os modelos.

Miniatura da estante trocada de `bookcase-180.png` para a vista frontal `bookcase-0.png`. Livros em pé giram no eixo Z (largura .35 vira altura), com escala uniforme 1.25: altura .4375 e apoio .21875 acima da prateleira. Até oito lombadas por nível, espaçadas .15 em quatro níveis. Livros sobre a mesa usam escala uniforme 1.15 e posições frontais -.5/0/.5, evitando a planta. Iluminação noturna global reduzida .65/.85→.38/.38; luz quente local preservada.

TypeScript, lint e dez testes isométricos passaram antes da limpeza da rota antiga; verificações estáticas repetidas após essa limpeza. Proporções de livro e fidelidade de iluminação ainda precisam de validação visual no build atualizado.


### Planta e livros da mesa
- Planta sobre o tampo em escala uniforme 0,55; removível e adicionável pelo editor, com movimento limitado à mesa e grade de 0,1 tile no arraste. Remover não recria a planta ao salvar.
- Primeiro livro da mesa aberto, com dois blocos de páginas creme. Até dois livros adicionais ficam fechados, empilhados ao lado. Escala uniforme 1 para livros da mesa.
- Livros usam apenas a cor principal da capa nos materiais, sem carregar imagem de capa; quadros continuam aceitando imagens.


### Referência noturna de produção e enquadramento
- Noite: ambiente 0,16, luz direcional 0,12; luminária quente #FFA64D com intensidade 3,4, alcance 8,5 e decaimento 1. Materiais originais preservados; o contraste vem da luz local, não de recoloração dos objetos. Fundo usa darkTheme.bg da produção.
- Enquadramento inicial 25% mais próximo em navegação; editor mantém visão completa para posicionamento.
- Altura das paredes = tamanho da sala × 3,5/7,4, seguindo a proporção da sala de produção; cálculo de enquadramento usa a mesma altura.


### Correção de cortes e luz
- Área GL horizontal ampliada para duas larguras de tela, centrada; raycast compensado. Evita expor a borda do canvas ao deslocar a sala.
- Removidos cone, halo e mancha de luz 2D; iluminação vem das superfícies 3D. Luminária usa #FFE4BC, intensidade e alcance preservados para reduzir alteração cromática.
- Botões seguem superfícies e bordas do tema noturno. Enquadramento de navegação 1,4×; livros da mesa 1,6×, incluindo separação vertical da pilha.


### Expansão real da sala (substitui a altura proporcional anterior)
- Sala maior amplia apenas a área horizontal. Altura das paredes permanece igual à sala base 6×6.
- Câmera usa a escala da sala base 6×6 em todos os tamanhos; não reajusta zoom para acomodar automaticamente o quarto maior. Objetos preservam tamanho em tela. Explorar a área adicional pelo deslocamento e zoom manual.


### Luminária incandescente e juntas da cadeira
- Luz #FFCF8F, posição central na cúpula (2,23 × unidade vertical). Mantidos intensidade 3,4 e alcance 8,5.
- Material cozy_fabric da luminária tem emissão #FFD99B: 0,65 à noite, 0,18 de dia, zero desligada. Sem novas geometrias, texturas ou luzes para esse efeito.
- chair-seams.py adiciona dois contornos nos encontros dos suportes com o assento, incorporados à malha de contorno existente: +96 triângulos, nenhum material/primitive adicional. Total de modelos: 22.424 triângulos.


### Navegação e gato
- Luz incandescente #FFBC70. Navegação inicial 1,5×; arraste limitado à extensão projetada da sala.
- Dois dedos permitem pinça e rotação horizontal simultâneas, limitada a aproximadamente ±42° para manter o interior visível, sem alterar elevação da câmera. Projeção 2D e inversão do arraste acompanham o ângulo.
- Gato 2D usa o atlas original em alta resolução, sem ampliar máscaras de 64px. Noite reduz brilho da arte; variantes cinza/preta preservam contornos do atlas.
- Primeira almofada acompanha o gato; se ausente nos dados salvos, a cena fornece uma almofada sob ele.


### Correção dos gestos e resolução do Three
- Callbacks de gestos rodam na thread UI: não chamar funções JS importadas neles. Altura projetada das paredes é calculada antes e capturada como número.
- Ângulo dos limites usa shared value para não recriar gestos a cada quadro da rotação.
- Metro resolve imports three/examples/jsm sem extensão acrescentando .js, mantendo a versão instalada e evitando alterações em node_modules. Reiniciar Metro após alterar sua configuração.


### Sono do gato sem troca de poses
- Removida alternância temporal dos quadros. Cada orientação usa sua primeira pose fixa do atlas, incluindo deslocamento da linha correta no atlas.
- Respiração: ciclo de 4,8 segundos, variação vertical de ±1,5%, ancorada na base. Não muda posição no mundo nem recorte.
- Três letras z sobem e desaparecem com fases espaçadas. Animações pausam no editor, app inativo e com redução de movimento. Sem timer de renderização React ou atualização da cena 3D por quadro.


### Compartilhamento sem alterar a sala
- Captura usa enquadramento quadrado completo, sem rotação ou deslocamento de navegação. Overrides de tema e enquadramento sempre restaurados em finally.
- Capturas serializadas para não sobrepor overrides; cache não é invalidado por tema temporário. Prévia quadrada evita a sala minúscula dentro de uma captura vertical.
- Removida dica permanente de navegação; recentralizar usa ícone scan-outline.


### Captura explícita da camada GL
- Não redimensionar o GLView durante a captura. Manter o framebuffer estável e alterar apenas câmera/enquadramento.
- Capturar a cena 3D com GLView.takeSnapshotAsync (PNG, flip vertical), exibir temporariamente essa imagem atrás da camada Skia e aguardar onLoad antes de captureRef.
- Falha na camada GL impede gerar uma prévia incompleta; cleanup sempre remove imagem temporária e restaura tema/enquadramento.


### Composição única na captura
- Quando o PNG GL está carregado para compor a prévia, ocultar o GLView vivo por opacity=0, sem desmontar o contexto. Evita captura duplicada/invertida da superfície nativa sob as áreas transparentes do PNG.
- View da captura recorta no quadrado e fornece fundo do tema. Cleanup remove PNG e restaura visibilidade do GLView.


### Captura pelo framebuffer e composição Skia (substitui captura da hierarquia nativa)
- Ler framebuffer imediatamente após renderer.render e antes de endFrameEXP; apresentar o frame somente no finally.
- Decodificar PNG GL no Skia e compor no mesmo Canvas que desenha o gato. Exportar makeImageSnapshotAsync diretamente para PNG em cache, sem captureRef/NativeImage.
- Evita depender de captura de superfícies nativas e de imagens transparentes em camadas separadas.


### Orientação e tema explícito da captura
- Snapshot GL usa flip=false: o arquivo capturado já é orientado para composição Skia; inverter novamente deslocava a sala para fora do recorte.
- snapshot recebe o tema pedido e aplica updateScene explicitamente antes de renderizar/ler o frame; não depende apenas de um atraso para efeitos React.


### Sono visível em todas as variantes
- Ao recuperar foco, reativar animações conforme AppState; antes elas permaneciam paradas após sair/voltar à tela.
- Atlas mantém pose fixa por orientação para todas as pelagens; expansão respiratória de 0–2,5% ancorada na base, ciclo de 4,8s, executada na UI sem timer React.
- Zzz desenhados como três glifos vetoriais arredondados, sem dependência de fonte de sistema, com contraste noturno aumentado e subida/desvanecimento espaçados.


### Refinamento da respiração e dos zzz
- Respiração de 0–4% na vertical, mantendo a base fixa e o ciclo de 4,8s.
- Zzz menores, com traços curvos e tamanhos graduais; origem acima da cabeça de cada orientação do atlas, subida curta e oscilação lateral suave. Mantém desenho vetorial e animação na UI.


### Revisão de contatos dos modelos no Blender
- Executar outline-junctions.py na cena aprovada para alinhar contornos dos pés da mesa/cadeira e fechar a junção do abajur.
- Executar asset-contact-audit.py para revisar coordenadas dos 13 assets, corrigir as junções frontais da estante, afinar o contorno do livro fechado e exportar livro-aberto.glb. O livro aberto usa geometria própria, sem sobrepor duas cópias fechadas.
- Scripts preservam as alterações anteriores por propriedades de versão e atualizam manifest.json e o blend. A auditoria geométrica não substitui a inspeção visual no app em dia/noite e diferentes ângulos.
- Quadros e janelas mantêm molduras contínuas no renderer, sem linhas de divisão entre barras. Validar contatos sobre tapete e piso ao mover objetos.

## Expansão do catálogo — primeira coleção
- Mantém a cena cozy atual como referência de traço e projeção. Novas paletas reutilizam a geometria de paredes e piso; não duplicar modelos apenas para mudar a cor.
- Estante de nichos: footprint 1,6 × 0,6 tiles, altura 2,6, fundo fechado, quatro níveis de apoio nas mesmas alturas da estante aprovada, duas divisórias alternadas. Madeira clara, contorno marrom #3C2B22. Origem central no plano do piso, frente -Y no Blender; exportação Y-up.
- Sem textura raster sobre os modelos, reflexos decorativos ou subdivisão pesada. Três primitivas de material nesta estante: madeira, fundo sálvia e contorno. Referência raster orienta a silhueta; não é textura de runtime.
- PNG de catálogo: câmera ortográfica 30°/45°, transparente, mesma margem; geometria reaproveitada entre todas as vistas.

### Coleção Botânica integrada
- Referência: `output/room-collections/botanic-reference.png`. Cena e modelo editáveis: `botanic-collection.blend`; geração: `build-botanic.py`; GLB e miniatura: `botanic-bookcase.glb` e `.png`.
- Estante: 1.120 triângulos, 71.352 bytes e 3 primitivas (madeira, fundo sálvia e contorno). Contatos frontais das prateleiras incorporados à malha de contorno. Sem texturas ou câmeras no GLB.
- Paredes Sálvia Botânica e piso Madeira Botânica reutilizam o shell atual com cores de material. Mantidos os modelos anteriores e os mesmos limites físicos. O modelo novo carrega sob demanda quando selecionado; não participa do carregamento inicial da coleção original.
- Editor: Sala e cores → Coleções para as paletas; Estante → Aparência para escolher Original ou Botânica. São escolhas independentes, permitindo misturar coleções. modelId botanic-bookcase é preservado ao salvar.
- Preview Blender `botanic-room.png` verifica escala junto à coleção atual; não corresponde a screenshot do app. Testes locais e render Blender não comprovam aparência ou performance em aparelho físico.

### Extensão Botânica — ficha dos móveis
- Mesa: 1,8 × 1 tile, altura 1,2; tampo de madeira clara com cantos suaves e quatro pés quadrados. Apoio dos livros permanece em 1,2 unidades verticais.
- Cadeira: 0,75 × 0,8, altura 1,55; pés de madeira clara, assento e encosto sálvia. Mesmos apoios e limites da original.
- Luminária: footprint 0,65 × 0,65, altura 2,5; base circular, haste de madeira e cúpula sálvia clara. Luz continua na posição aprovada, sem acrescentar fonte.
- Tapete: 3 × 2,4, altura 0,026; retângulo de cantos suaves, centro sálvia e borda creme. Almofada: 1 × 0,8, altura 0,12; cantos suaves, sálvia com base creme. Escala final da almofada permanece 0,7.
- Mesma geometria entre vistas, pivô no plano do piso e contorno #3C2B22. Sem textura estampada ou detalhes que desapareçam no tamanho móvel.

### Móveis Botânica e cores por peça — integração
- Cadeira, mesa, luminária, tapete e almofada têm GLBs próprios, criados por `build-botanic-furniture.py`. Mantêm footprints/altura e pontos de apoio da coleção aprovada. Contornos de pés integrados à malha; encontro haste/base da luminária tem anel de contorno.
- Estante + cinco móveis: 5.712 triângulos e aproximadamente 346 KB de GLBs. Sem imagens de textura, câmeras, luzes ou modelos estranhos nos arquivos. Miniaturas de catálogo em 256 px, reduzidas uma vez dos renders 512 px.
- `room-collection-assets.ts` concentra os requires estáticos do catálogo. Renderer carrega somente variantes selecionadas e reutiliza suas geometrias. Original/Botânica pode ser escolhido independentemente em cada peça, na etapa Aparência.
- Paredes/pisos: círculos de cor sem nomes visíveis, com seleção e nomes acessíveis. Janela e quadro: seis cores de acabamento, persistidas em RoomPiece.color; mudam madeira/caixilho/moldura, preservando vidro, contornos e conteúdo da foto. Cores inválidas são descartadas ao normalizar.
- Prévia Blender: `botanic-complete-room.png`. Essa conferência de escala não é validação nativa. TypeScript, ESLint, 19 testes isométricos e exportação iOS devem passar; aparência e FPS no dispositivo continuam pendentes.

### Biblioteca — ficha da primeira etapa
- Autoridade visual: família cozy aprovada; Biblioteca usa nogueira, pergaminho e vinho suave. Esta etapa adiciona paletas de paredes/piso e três tapetes, sem prometer móveis novos ainda não modelados.
- Redondo: 2,4 × 2,4 tiles. Oval: 3 × 2,2. Passadeira cápsula: 3,2 × 1,2. Altura dos três: 0,026, pivô central no apoio do piso. Contorno marrom #3C2B22, centro vinho #92616B, borda pergaminho #D8C6A0.
- Curvas de 64 segmentos; superfície única com anéis de cor em geometria, sem sobreposição de placas nem textura. Espessura de traço 0,018 tile e faixa creme 0,055. Exportar GLB Y-up e PNG 512 → 256 px, câmera ortográfica a 30°/45°.
- Botânica: preservar as cores sálvia/madeira/creme escolhidas. Somente reduzir luminância do tecido sálvia em 12% e do fundo da estante em 18%, sem alterar matiz, paredes, piso ou intensidade de iluminação. Ajuste local para distinguir tecido e madeira.

### Biblioteca integrada e contraste Botânica
- `build-library-rugs.py` cria os três tapetes, exporta os assets e aplica a revisão de contraste Botânica de maneira idempotente. `library-manifest.json` registra formatos e dimensões; coleção editável em `library-collection.blend`.
- Biblioteca: 512 triângulos por tapete, cerca de 21 KB por GLB, três primitivas de material, nenhum arquivo de textura. Cores de paredes/piso em Sala e cores → Coleções; formatos em Tapete → Aparência. Misturar com móveis atuais é permitido; novos móveis Biblioteca não fazem parte desta etapa.
- Bounds de posicionamento usam dimensões próprias; teste de apoio considera elipse ou cápsula, em vez de tratar todos como tapetes retangulares. Não adiciona geometrias de colisão nem processamento por frame.
- Contraste Botânica mantém matiz/material original, ajustando somente luminância local dos tecidos e fundo. GLBs afetados e miniaturas atualizados. Nenhuma alteração na iluminação, paredes ou piso da coleção.
- Conferidos renders `library-room.png` e `botanic-complete-room.png` no Blender. TypeScript, lint e 20 testes isométricos passaram. A exportação iOS verifica inclusão dos assets; visual e performance física permanecem pendentes.

### Catálogo de tapetes por formato e tema
- 12 combinações: Retangulares, Circulares, Ovais e Passadeiras × Original, Botânica e Biblioteca. IDs antigos isometric-rug/botanic-rug/library-*-rug continuam válidos.
- UI: Tapete → Aparência mostra categorias de formato e três temas com miniaturas. Ao selecionar outra peça ou desfazer uma mudança, o formato do modelo selecionado orienta o filtro, sem um efeito de estado adicional.
- Tema muda somente os materiais da instância. Formatos curvos reutilizam os três GLBs Biblioteca; Biblioteca retangular reutiliza a geometria Botânica. Nenhum GLB novo necessário. Geometria permanece compartilhada e carregada sob demanda; materiais de cada peça são independentes.
- RUG_VARIANTS em room-layout.ts define a matriz de formatos/temas, dimensões e persistência. A mudança de formato passa pela validação de espaço existente; apoio no tapete considera o formato.
- render-rug-variants.py gera miniaturas no Blender, sem alterar os materiais dos modelos fonte. Manifesto em rug-variants-manifest.json; renders 512 px reduzidos uma vez para 256. rug-catalogue.png é uma prancha de comparação dos renders, não screenshot da interface nativa.
- TypeScript, ESLint e 22 testes isométricos verificam persistência das 12 combinações, footprints e dimensões/alpha das miniaturas. Exportação iOS valida os requires; navegação e visual no aparelho permanecem pendentes.

### Biblioteca — móveis clássicos minimalistas
- Mesa 1,8 × 1, altura 1,2: tampo chanfrado, saia e quatro pés com colares discretos. Mantém a altura de apoio de livros e planta.
- Cadeira 0,75 × 0,8, altura 1,55: estrutura nogueira, assento/encosto de linho e quatro pés apoiados. Estante 1,6 × 0,6, altura 2,61: cornija, pilastras simplificadas e prateleiras compatíveis com os livros existentes; sem ornamentos finos.
- Abajur: base circular em degraus, haste de latão e cúpula retrô de linho; altura 2,57. Almofada 1 × 0,8, altura 0,12, acabamento linho/nogueira; mantém escala final 0,7.
- Janela 1,4 × 0,15, altura 1,2: aro contínuo, peitoril e quatro painéis. Acabamento editável preserva vidro e contorno. Pivô na base e mesma convenção de parede da janela original; sem escala adicional do modelo procedural.
- Botânica: abajur revisado com base fina circular, haste de madeira e cúpula linho com duas inclinações suaves. Identidade pela forma e pelo material; sem tecido verde obrigatório.
- Contornos integrados #3C2B22, materiais sem texturas, exportação GLB Y-up. Câmera e margens seguem a coleção aprovada. Renders 512 → 256 px; script build-library-furniture.py e manifesto library-furniture-manifest.json.
- Seis modelos Biblioteca somam 6.320 triângulos e aproximadamente 393 KB; carregamento somente das variantes selecionadas, geometria compartilhada entre instâncias. Nenhuma câmera, luz ou textura nos GLBs. Aparência permite escolher Original/Botânica/Biblioteca quando disponíveis; IDs sobrevivem ao salvamento.
- Prancha library-furniture-catalogue.png e prévia library-complete-room.png são renders Blender, não validação no iPhone. Aparência física e FPS permanecem pendentes.

### Revisão de chanfros e assentos — ficha
- Mesa Biblioteca: manter 1,8 × 1 e altura de apoio 1,2; tampo único com quatro cantos cortados, bisel contínuo estreito e saia recuada. Sem colares sobrepostos nos pés. Chanfros separados do contorno, sem linhas nas mudanças de plano.
- Poltrona Biblioteca: 0,92 × 0,92, altura 1,45; assento e encosto acolchoados, braços largos contínuos e quatro pés curtos de nogueira. Pivô no chão; limites de posicionamento passam a corresponder à nova largura.
- Cadeira Botânica: manter 0,75 × 0,8 e altura 1,55; madeira clara, assento sálvia e encosto curvo com três lâminas largas, formas leves de varanda/jardim. Sem detalhes finos de trama ou novas texturas.
- Luminárias e almofadas aprovadas preservam sua geometria. Todas as alterações continuam em GLB leve e miniaturas 512 → 256; rotações usam a mesma malha, sem sprites novos.
- Revisão exportada: mesa 1.080 triângulos / 68 KB; poltrona 2.104 / 132 KB; cadeira Botânica 2.536 / 159 KB. Materiais sem texturas e carregamento sob demanda preservados. Chanfro da mesa diminuiu a geometria em relação à primeira versão.
- Limites library-seat atualizados para 0,92 × 0,92 e altura 1,45; escolha persiste com o mesmo ID e é identificada como Poltrona no editor. Tests cobrem espaço ocupado, rejeição de sobreposição e salvamento da posição.
- 24 testes isométricos, TypeScript e ESLint passaram. Prancha seating-refinement.png e previews das salas conferidos no Blender; visual/performance física permanecem pendentes.

### Mesa Biblioteca — referência dórica
- Manter tampo único 1,8 × 1 e apoio em 1,2. Quatro pés com fuste circular levemente afunilado, equino discreto e ábaco quadrado sob a saia; base pequena de madeira. Referência clássica simplificada, sem caneluras finas nem volutas que desapareçam no tamanho móvel.
- Contorno integrado e material nogueira existentes; perfil torneado em 16 segmentos, sem texturas novas. Alterar apenas library-desk; assentos, luminárias e almofadas aprovados preservados.
- Export final: 2.488 triângulos e 118.496 bytes para a mesa, sem imagens de textura. Miniatura 256 px; prévia da sala atualizada. Os 24 testes isométricos e a exportação iOS passaram; validação visual e de performance no aparelho permanece pendente.

### Mesas com identidade e janela Botânica — ficha
- Biblioteca: manter 1,8 × 1 e apoio em 1,2; duas gavetas rasas com frente recuada, puxadores pequenos de latão e saia frontal recortada com arco amplo. Preservar os pés dóricos e espaço central para a poltrona; gavetas são geometria decorativa fixa.
- Botânica: manter 1,8 × 1 e apoio em 1,2; tampo de cinco réguas largas de madeira clara, dois cavaletes com travessas baixas e estrutura leve. Sem usar a cor como único identificador nem adicionar texturas.
- Janela Botânica: painel único de vidro fosco claro de 1,4 × 1,2, profundidade máxima 0,15, contorno contínuo e quatro fixações discretas. Sem caixilho grosso/divisórias. Leitura de vidro por material e reflexo discreto em geometria; material opaco estilizado evita ordenação transparente e não abre um buraco na parede.
- Pivôs, rotação de parede e acabamento editável seguem as variantes atuais. Exportação GLB Y-up e miniaturas 512 → 256 px; nenhum efeito novo por frame.
- Export final desta revisão: mesa Biblioteca 2.832 triângulos / 141 KB, mesa Botânica 2.064 / 131 KB, janela Botânica 732 / 50 KB. Gavetas e fixações são malha estática; geometria compartilhada e carregamento por variante mantidos. Nova janela aparece automaticamente em Aparência com Original e Biblioteca e preserva acabamento/posição após salvar.
- Prancha desks-and-glass-window.png e previews das duas salas atualizados no Blender. Posição válida de parede usa WALL_INSET existente; não altera a lógica global de posicionamento.

### Estante Biblioteca — encontros contínuos
- Revisão localizada: substituir laterais/pilastras e colares sobrepostos por duas laterais inteiras de perfil clássico contínuo. Capitéis e bases permanecem dentro da projeção da cornija/plinto; prateleiras recuadas param antes das laterais.
- Manter footprint 1,6 × 0,6, altura 2,6 e os quatro níveis de apoio existentes. Malha sem faces coincidentes na frente, sem colares atravessando contornos e sem alterar cor ou lógica de livros.
- Modelo revisado: 704 triângulos (antes 1.408), GLB 48.028 bytes (antes 96.196), sem texturas ou componentes extras no app. Base da própria estante apoia o nível inferior, eliminando a placa coplanar redundante. Mantidos ID, dimensões, níveis de livros e escolha salva.
- Miniatura e preview da sala atualizados e conferidos no Blender; 25 testes isométricos passaram. Conferência visual no iPhone continua pendente.

### Poltrona e rotação diagonal
- Poltrona Biblioteca: unir a carcaça estofada (base, braços e encosto) no Blender antes do contorno; assento recuado cabe entre os braços sem atravessá-los. Dimensões e pés existentes preservados.
- Peças de piso giram em passos de 45°, persistidos pela mesma função de normalização; quadros/janelas continuam alinhados à parede. Limites de piso usam os cantos rotacionados e pequena folga de 0,025 para manter contornos fora das paredes; tapetes mantêm limite anterior.
- Poltrona final: 2.000 triângulos e 115.664 bytes, menor que a revisão anterior. Prévia library-chair-corner.png confere a geometria em 45° no canto no Blender; não é screenshot nativo.
- Rotação, persistência e limite diagonal cobertos por 26 testes isométricos. Peças antigas tangentes à parede recebem somente o recuo mínimo antes da busca de posição; sem salto automático de meio tile quando esse recuo resolve.

### Contato preciso com paredes e peças
- Medida dos GLBs: a face interna das paredes fica 0,055 tile adiante da origem. Limite usa essa face mais 0,002 tile para profundidade, em vez da antiga margem arbitrária sobre o centro da parede.
- collisionFootprints no manifesto existente guarda polígonos convexos medidos dos vértices de 27 variantes, incluindo o contorno. Piso usa rotação real e escala da almofada; modelos sem medida mantêm fallback de bounds. build-library-furniture.py atualiza o polígono das variantes que exporta.
- update do editor limita arraste, setas e rotação à parede antes de validar. Um movimento grande consome a distância restante e pode deslizar ao longo da parede; posições antigas fora da face interna recebem o menor recuo válido.
- Separação de peças por polígonos convexos, com descarte rápido por caixa antes da checagem de eixos. Sem motor de física, objetos de colisão no render ou cálculo por frame da cena.
- 29 testes isométricos passaram. Teste carrega GLBs reais da poltrona/mesa, transforma cada vértice em oito rotações e confere contato com folga entre 0,0015 e 0,0025 tile. Prévia library-precise-wall-contact.png usa a posição calculada pelo editor em 45°, no Blender. Conferência física no iPhone permanece pendente.

### Coleção Ateliê — ficha aprovada
- Cores: terracota #C08A72, creme #EEE1C9 e madeira mel #C89E68; paredes terracota suave #D6B2A1, piso mel #D7B181. Mesma luz, projeção, traço #3C2B22 e pivôs da família cozy.
- Mesa 1,8 × 1, altura 1,2: cantos suaves, gaveta lateral sob o tampo e pés limpos. Cadeira 0,75 × 0,8, altura 1,55: encosto curvo de madeira, assento creme e quatro pés.
- Estante 1,6 × 0,6, altura 2,6: quatro níveis de livros com divisórias alternadas; nichos assimétricos sem microdetalhes. Distribuição dos livros respeita divisórias, capacidade 28 por estante Ateliê.
- Luminária até 2,5: cúpula arredondada creme, base cerâmica terracota e haste de madeira mel. Janela 1,4 × 0,15, altura 1,2: vidro amplo e aro fino. Moldura base 0,65 × 0,85: aro fino, papel/foto recuado e acabamento editável.
- Almofada base 1 × 0,8, altura 0,12 (escala final 0,7): creme com base terracota. Tapetes retangular 3 × 2,4, circular 2,4 × 2,4, oval 3 × 2,2 e passadeira 3,2 × 1,2: reutilizar geometrias aprovadas, centro terracota e borda creme.
- GLBs sem texturas e carregamento sob demanda, contornos integrados; footprint medido da geometria exportada no mesmo manifesto usado pela colisão. PNG 512 → 256 px e prévia Blender para conferência de proporções, sem prometer validação física.

- Validação local Ateliê: 30 testes da suíte isométrica, TypeScript, lint dos arquivos alterados e exportação Metro iOS. Prévia de conjunto inspecionada no Blender; aparência e FPS no iPhone permanecem pendentes.

### Catálogo de plantas
- Seis modelos compartilhados por todas as coleções: suculenta (0,5 × 0,65), cacto (0,48 × 0,95), zamioculca (0,7 × 1,15), costela-de-adão (1,05 × 1,5), espada-de-são-jorge (0,65 × 1,35) e ficus (0,95 × 2). Medidas em tiles: largura × altura, pivô no chão.
- Vasos cerâmicos areia/terracota, terra marrom, folhas em dois verdes, contorno cozy integrado. Sem texturas, carga sob demanda; mesma projeção e luz da coleção Ateliê.
- Escala por espécie no piso e na mesa, com colisão correspondente: suculenta 1/0,75, cacto 1/0,65, zamioculca 0,9/0,6, costela-de-adão 0,85/0,5, espada-de-são-jorge 0,9/0,5 e ficus 0,9/0,4 (piso/mesa). Plantas de mesa medem entre 0,49 e 0,8 tile de altura, evitando vasos minúsculos. Catálogo único com imagens e nomes das espécies.
- Almofada ausente em layouts antigos passa a ser persistida e editável; menu do gato dá acesso à aparência da almofada. Modelos Original, Botânica, Biblioteca e Ateliê, com cores de tecido editáveis.
- Validação local: 33 testes isométricos incluindo variantes, escala por superfície, colisão real a cada 45°, edição da almofada e undo; TypeScript, lint e exportação iOS passaram. Suíte legada room-layout bloqueada pelo parser Flow do React Native (`Unexpected typeof`); visual e FPS no iPhone pendentes.
- Editor: no máximo uma planta na mesa e uma no piso, limite aplicado também à persistência e adição; botões específicos para cada superfície. Outros objetos usam somente Duplicar, sem Adicionar mais redundante.
