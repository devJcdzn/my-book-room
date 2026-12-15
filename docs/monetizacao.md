# Coleções e Nookly+

## Ponto de retomada · 15/12/2026

- Perfis EAS: `development` começa com tudo liberado e oferece um interruptor local para testar Nookly+ sem novo build; `closed-beta-android` mantém tudo liberado e compras desligadas; `production` bloqueia os recursos Plus sem entitlement e habilita a assinatura. Coleções são gratuitas em todos os perfis (`COLLECTION_IAP_ENABLED=false`).
- Nookly+ implementado localmente — vitrine de três livros, selo com fita no perfil e na comunidade, metas de rotina, temas Edição de Ouro e Ouro escuro e planejamento individual de leitura.
- O plano aceita prazo, páginas ou minutos. Usa sessões cronometradas para estimar tempo, sugere ritmos e redistribui páginas. A linha do tempo semanal aparece no editor, no livro e em Minhas metas. O backup é privado. Validar em aparelhos e sincronização real antes do lançamento.
- Gratuitos — temas Padrão, Noturno, Encadernado e Caderno, meta anual, biblioteca, scanner, diário, sessões, estatísticas atuais, comunidade, sala, sincronização e todas as coleções.
- Ideias para avaliar depois — bibliotecas personalizadas, insights avançados e redescoberta de memórias. Também discutimos lembretes contextuais, múltiplos cantinhos, widgets e retrospectivas especiais. Não há compromisso de lançamento desses itens.

## Histórico da proposta de outubro

As seções abaixo registram a proposta de 11/10/2026. Em caso de divergência, vale o ponto de retomada acima.

## Oferta

- Coleções: compra avulsa, acesso permanente à coleção adquirida, sujeito à validade da compra.
- Nookly+: assinatura mensal ou anual, com as mesmas funcionalidades de análise e retrospectiva.
- Proposta inicial: coleções vendidas separadamente, sem inclusão automática na assinatura.
- Biblioteca, progresso, sessões, diário, busca atual e compartilhamento básico continuam gratuitos.
- Novas coleções pagas não devem retirar os modelos e personalizações já concedidos aos usuários existentes.

## Coleções

O checkout contém modelos/temas Original, Botânica, Ateliê, Biblioteca e Observatório. Plantas e peças compartilhadas precisam ter sua composição comercial definida antes do cadastro. Um tema visual no código ainda não equivale a um pacote comercial fechado.

### Produtos

Para vender cada coleção independentemente, cadastrar um produto não consumível por coleção em cada loja onde o app for distribuído. Exemplos de identificadores propostos, ainda não cadastrados:

| Conteúdo | Produto ilustrativo | Acesso lógico |
| --- | --- | --- |
| Botânica | nookly.collection.botanic | collection_botanic |
| Ateliê | nookly.collection.atelier | collection_atelier |
| Biblioteca | nookly.collection.library | collection_library |
| Observatório | nookly.collection.observatory | collection_observatory |

Original permanece como conjunto inicial gratuito. Os identificadores finais devem seguir a configuração das lojas. O preço é configurado nas lojas, pode ser alterado sem trocar o identificador e deve ser apresentado no app pela informação localizada retornada pela loja. Mesmo preço não significa mesmo produto.

Não é necessário um produto por móvel: a coleção libera seus modelos. Após a compra, o usuário pode reutilizá-los e misturá-los com outros modelos dentro dos limites do editor. Não há cobrança por instância posicionada.

Um pacote com várias coleções pode existir depois, com produto próprio e composição explícita. Evitar uma promessa de acesso a todas as coleções futuras. Não introduzir moedas compráveis ou consumo de unidades nesta etapa.

### Experiência

1. No editor, filtrar por coleção e mostrar as peças incluídas.
2. Permitir experimentar peças pagas em um rascunho, com identificação clara.
3. Mostrar a coleção aplicada em uma prévia antes da compra.
4. Para salvar um rascunho com peças não adquiridas, oferecer comprar a coleção ou retirar as peças bloqueadas. Cancelar a compra mantém o rascunho e a sala salva anterior.
5. Após confirmação válida, liberar a coleção e permitir salvar o rascunho sem obrigar a reconstrução.
6. Exibir estado adquirido e ação de restaurar compras nas configurações.

Tratar compra pendente, cancelada, falha, reembolso e restauração. Não liberar por um booleano no backup da biblioteca. Uma coleção adquirida não depende da assinatura Nookly+.

Se o acesso de uma compra for revogado, preservar o layout e os modelos no armazenamento; ao renderizar, usar uma alternativa gratuita para peças sem acesso. Não sobrescrever o projeto salvo. Falha temporária de rede não equivale a revogação: usar o último estado válido conforme a política de cache do provedor.

### Retenção

A hipótese é que a leitura alimenta a vontade de voltar ao ambiente e personalizá-lo. Coleções aumentam possibilidades de expressão, mas a compra sozinha não comprova retenção.

Começar sem economia virtual: registro de leitura → celebração existente → retorno à sala → personalização. Eventuais recompensas gratuitas por marcos de leitura ficam para uma etapa posterior e não são condição para usar peças já compradas.

Medir visualização, experimentação, compra, aplicação efetiva e retorno para editar em semanas diferentes. Comparar também retorno entre leitores que personalizam e que não personalizam, sem tratar essa associação como causalidade.

## Nookly+: primeira versão

Promessa: acompanhar sua leitura ao longo do tempo e criar retrospectivas pessoais com os seus registros.

### Estatísticas detalhadas

- Períodos: mês atual, mês anterior, ano atual e intervalo personalizado.
- Totais: tempo registrado, páginas registradas em sessões, sessões e dias com sessões.
- Livros concluídos no período, quando houver data de conclusão conhecida.
- Gráfico de atividade por dia: alternar páginas e tempo.
- Distribuição de tempo/páginas por livro.
- Duração média das sessões e páginas médias por sessão.
- Filtrar por livro; evitar gênero, formato e humor até existirem dados confiáveis para esses campos.

O resumo gratuito pode mostrar os totais do mês atual. O Plus libera detalhe diário, filtros e períodos adicionais. O histórico bruto no diário continua acessível gratuitamente.

### Comparações

- Mês selecionado versus mês anterior.
- Dois intervalos personalizados; informar duração de cada um.
- Comparar tempo, páginas, sessões, dias com sessões e conclusões conhecidas.
- Mostrar diferença absoluta e percentual quando a base for maior que zero.
- Base zero: mostrar a diferença absoluta e “sem base para comparação”, nunca crescimento infinito.
- Mês em andamento: comparar dias decorridos equivalentes por padrão; permitir período completo com indicação explícita.
- Para períodos de tamanhos diferentes, mostrar também médias por dia de calendário.

Evitar comparações entre usuários e rankings nesta versão.

### Retrospectivas personalizadas

- Gerar a partir do mesmo período e dos mesmos cálculos das estatísticas.
- Selecionar livros concluídos, tempo, páginas, dias de leitura e um trecho favorito.
- Três modelos visuais iniciais: capas, resumo de atividade e sala com livros.
- Escolher aparência clara/escura e quais informações entram no card.
- Exportar imagem quadrada e vertical, usando a infraestrutura de captura/compartilhamento existente quando adequada.
- Mostrar prévia antes de compartilhar; notas e nome só entram por escolha do usuário.
- Sala é uma imagem atual, identificada como tal; não representar como sala histórica do período.
- Se houver muitas capas, permitir selecionar quais exibir e indicar que é uma seleção.

Não usar texto automático com julgamentos ou resultados inventados. Não prometer metas cumpridas enquanto metas não fizerem parte do app.

### Navegação e compra

Uma tela “Sua leitura”, acessível pelo perfil, com três seções: Resumo, Comparar e Retrospectiva. O período selecionado é compartilhado entre elas. Retrospectiva permite editar a composição antes de exportar.

O usuário gratuito vê seu resumo real. Ao escolher comparação, intervalo personalizado ou modelo premium, a oferta mostra uma prévia do resultado e explica o desbloqueio. Aplicar “valor primeiro, compra depois”, princípio da skill revenue-centric-design. Evitar interromper cronômetro, progresso e conclusão do livro com oferta obrigatória.

Mensal e anual liberam o mesmo acesso lógico nookly_plus. No iOS, configurar no mesmo grupo de assinatura e nível de serviço. No Android, podem ser planos base de uma mesma assinatura. Identificadores propostos: nookly.plus.monthly e nookly.plus.annual; adequar à estrutura de cada loja antes do cadastro.

No cancelamento, manter acesso até o encerramento do período válido. Depois, voltar ao resumo gratuito sem apagar sessões, notas, datas ou biblioteca. Imagens já exportadas continuam com o usuário.

## Dados e cálculos

### Base disponível

- ReadingSession: livro, início/fim, páginas inicial/final, pagesRead e durationSeconds.
- ReadingEntry: texto, criação, página, favorito e pasta.
- Book: status, páginas atuais/totais e avaliação; sem data explícita de conclusão.
- readingDays: dias de progresso; não equivale a dias com cronômetro.

### Ajuste mínimo necessário

Adicionar completedAt opcional ao livro e oferecer correção manual da data. Registrar nas rotas de conclusão, inclusive adição manual de livro já lido. Uma conclusão passada só recebe a data informada pelo usuário; não assumir a data de importação como data de leitura.

Livros antigos concluídos sem data continuam na biblioteca, mas ficam fora da contagem de conclusões por período até o usuário informar a data. A interface explica isso e oferece corrigir. Reler com vários ciclos de conclusão fica fora desta etapa; um único completedAt não representa um histórico de releituras.

Persistência, normalização e sync devem preservar o campo. Confirmar o contrato remoto antes de alterar: não presumir que um campo novo no objeto local será aceito automaticamente.

### Regras

- Agregar sessões pelo dia local de endedAt, usando o fuso atual do dispositivo. Uma sessão que cruza meia-noite pertence ao dia de encerramento; não dividir tempo/páginas por estimativa.
- Usar intervalos de datas inclusivos no calendário, convertidos para início inclusivo e fim exclusivo nos cálculos.
- Identificar as métricas de sessões como “registradas”. Alterar currentPage diretamente não cria duração nem páginas históricas em uma sessão.
- Somar pagesRead das sessões válidas; releituras e intervalos repetidos podem contar novamente. Não apresentar como páginas únicas ou porcentagem total do livro.
- Dias com sessões vêm das datas das sessões, sem mistura silenciosa com readingDays.
- Edição/exclusão de sessão recalcula os resultados. Não criar uma segunda cópia permanente dos totais.
- Se não houver dados, explicar como começar; ausência de registro não prova ausência de leitura.
- Não usar eventos de analytics como histórico pessoal: a fonte é a biblioteca persistida.

Começar com cálculos locais sobre o snapshot existente. Uma função de agregação compartilhada serve resumo, comparação e cards. Sem novo serviço de relatórios, tarefas agendadas ou infraestrutura de BI.

## Ordem de execução

1. Fechar composição de cada coleção, direitos dos usuários existentes e preços de teste. Definir restauração/identidade antes de prometer uso entre iOS e Android.
2. Registrar data de conclusão e implementar a agregação, conferindo resultados com dados conhecidos.
3. Entregar resumo e gráficos, depois comparações e os três modelos de retrospectiva.
4. Integrar compras de uma coleção piloto e Plus mensal/anual; expandir o catálogo após validar compra/restauração.
5. Validar em sandbox e aparelhos: compra, pendência, cancelamento, restauração, renovação/expiração, reembolso, offline e troca de conta. Verificar instalação limpa e dados antigos.

RevenueCat é uma opção para unificar acessos, não uma dependência atual do projeto nem uma decisão fechada. Se usado, separar acesso de cada coleção do acesso Plus e definir política de identificação/transferência. Restauração na mesma loja não concede automaticamente portabilidade entre lojas.

## Decisões comerciais ainda abertas

- Preços iniciais de cada coleção e da assinatura.
- Qual coleção será o piloto e quais peças compartilhadas ela inclui.
- Quais modelos existentes serão preservados gratuitamente por usuário.
- Se compras serão associadas à conta Nookly para acesso entre plataformas.
- Provedor de compras e política de transferência ao trocar de conta.

## Fontes verificadas

- [Apple: configuração e tipos de IAP](https://developer.apple.com/help/app-store-connect/configure-in-app-purchase-settings/overview-for-configuring-in-app-purchases/)
- [Apple: criação de compras consumíveis e não consumíveis](https://developer.apple.com/help/app-store-connect/manage-in-app-purchases/create-consumable-or-non-consumable-in-app-purchases/)
- [Apple: preços por território e alterações](https://developer.apple.com/help/app-store-connect/manage-in-app-purchases/set-a-price-for-an-in-app-purchase/)
- [Google: produtos de compra única](https://developer.android.com/google/play/billing/one-time-products)
- [RevenueCat: acessos por produto](https://www.revenuecat.com/docs/getting-started/entitlements)
