# Decorações literárias e apoios

O catálogo local contém 12 modelos resgatáveis e dois móveis gratuitos. GLBs e prévias são estáticos e empacotados pelo Metro; o Supabase mantém os mesmos 14 IDs e metadados em `room_decor_catalog` (leitura pública, escrita administrativa).

## Créditos

Cada modelo literário custa 1 crédito compatível com seu gênero ou Universal. `getStickerRedemptionPlan` calcula pagamentos de ambos os catálogos. `stickerRedemptions` continua sendo o único registro de gastos: `targetType: 'decoration'` diferencia decorações e `packId` guarda o ID do modelo, preservando os registros antigos de stickers. Nenhum contador de saldo adicional foi criado.

O resgate é permanente, independente do rascunho da sala. Várias instâncias podem usar um modelo adquirido. Cancelar o editor não devolve o crédito; remover a peça guarda sua instância sem perder o acesso. Estado, editor e normalização rejeitam modelos não conquistados.

## Superfícies

O layout versão 3 permite `surface: 'support'`, `supportId` e `supportSurfaceId`. Posição e rotação são locais ao apoio, em coordenadas Y-up do runtime. O cálculo mundial aplica a rotação e a escala do móvel, altura do apoio e elevação sobre tapetes. Não há hierarquia de móveis empilhados.

`roomSupportSurfaces` centraliza limites, altura e vão livre. `support-measurements.json`, em `output/literary-decor`, registra as faces horizontais medidas dos GLBs atuais. Mesas, mesa lateral, estante baixa, estantes existentes e pedestal têm áreas utilizáveis. Nichos e divisórias são identificados separadamente; o topo do Observatório usa apenas a área plana central acima do remate.

O arraste destaca as superfícies compatíveis e escolhe o encaixe válido mais próximo do apoio projetado do objeto, com desempate pela maior altura. “Colocar em…” lista móveis e níveis, indicando ausência de espaço. O encaixe automático também tenta uma rotação de 90° para objetos alongados.

Mover ou girar o móvel mantém os vínculos. Trocar o modelo só é permitido quando todos os objetos ainda cabem; remover o móvel pede confirmação e retira também seus objetos. As operações participam do histórico do editor.

A distribuição visual de livros usa os intervalos livres de cada prateleira, descontando a largura das decorações. Livros sem espaço visual permanecem na biblioteca. Os livros da mesa também evitam as decorações colocadas no tampo.

## Migração e sync

Plantas antigas da mesa migram para `supportId` da mesa principal, compensando a escala anterior. A normalização é idempotente e descarta vínculos órfãos. Resgates e aplicações viajam no snapshot existente, com as mesmas revisões e resolução de conflitos.

A migração `20261122000300_room_decor_supports.sql` cadastra os 14 modelos e estende o trigger existente para rejeitar snapshots anteriores à versão 3 depois que a conta sincronizar o novo formato. Aplicada no projeto Supabase vinculado; leitura anônima verificada com 12 modelos pagos e dois gratuitos. Uma migração antiga de séries, pendente e fora deste escopo, não foi incluída na aplicação.

## Assets e validação

Os móveis gratuitos ficam em `output/literary-decor/free-supports`; `build-supports.py` reproduz sua construção via Blender. Os modelos literários e suas quatro vistas permanecem nas pastas das coleções aprovadas. A integração carrega GLBs decorativos sob demanda e reutiliza o cache existente.

Testes cobrem catálogo, pagamento compartilhado, resgate único, saldo insuficiente, compatibilidade, posse, migração, restauração, isolamento de conta, áreas ocupadas, nichos, vínculos, rotação, remoção e desfazer. Desempenho em aparelho físico precisa de validação; checagens locais e simulador não substituem esse resultado.

## Revisão de arte — 24/11/2026

Os 12 colecionáveis e os dois apoios receberam cascas de contorno exportáveis, usando o material `cozy_outline` dos móveis padrão. Espessuras por escala: 0,006–0,008 nos objetos pequenos, 0,012 no pedestal e 0,014 nos móveis gratuitos. As malhas de origem foram preservadas; a revisão está em `output/literary-decor/literary-cozy.blend`, reproduzida pelo MCP interativo com `refine-cozy.py`. `cozy-manifest.json` registra as medidas e as espessuras. As quatro vistas e as prévias individuais foram renderizadas novamente com transparência.

`20261124000200_room_decor_cozy_bounds.sql` atualiza somente os limites dos 14 modelos. Aplicada no Supabase; leitura pública confirmou equivalência com os limites locais. Os nichos e tampos mantêm as dimensões físicas originais. Os testes carregam os GLBs reais, comparam medidas e verificam material de contorno com culling.

O editor tem um botão próprio “Colecionáveis”, separado de “Adicionar”. O catálogo cruza filtros de gênero e utilidade (Mesa e prateleira, Parede, Chão e Apoios), mantendo os agrupamentos por coleção e o fluxo de resgate. O pedestal aparece em Apoios; os dois móveis gratuitos continuam em Adicionar → Apoios. Filtros sem resultados oferecem “Limpar filtros”. Tudo usa o catálogo local, inclusive offline. Desempenho em aparelho físico continua pendente.

Validação desta revisão: 279 testes passaram e um foi ignorado; TypeScript, lint dos arquivos alterados e `git diff --check` passaram. O simulador carregou a prévia transparente atualizada após reiniciar o app; o estado sem crédito manteve o resgate desabilitado. Nenhum crédito foi gasto na validação.

Validação da navegação: botão Colecionáveis e catálogo Adicionar separados, filtros combinados, estado vazio, limpeza dos filtros e pedestal em Apoios conferidos no simulador. Revisão visual em Dia/Noite e fonte accessibility-large, restaurada para large após o teste. 279 testes passaram, um ignorado; TypeScript e lint sem erros. Sem novo build nativo, publicação ou gasto de créditos.

Em 25/11, a lista de itens foi refinada para a mesma grade dos catálogos de móveis: duas colunas, prévia acima do nome, custo compacto e ícone de bloqueio/conquista. Com fonte ampliada, a grade usa uma coluna. Filtros, agrupamentos e detalhes continuam no mesmo fluxo. TypeScript, lint e diff verificados; comparação visual no simulador.
