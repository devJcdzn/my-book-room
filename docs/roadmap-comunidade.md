# Comunidade do Nookly

Ajudar leitores a conhecer pessoas pelos livros e cantinhos que compartilham, acompanhar suas leituras e descobrir o próximo livro.

## Escopo

O roadmap cobre quatro etapas. O planejamento atual detalha as etapas 1 e 2.

## Modelo de comunidade aprovado

A participação é opcional. Nesta primeira versão, uma única escolha de privacidade vale para perfil, biblioteca inteira e cantinho. O progresso só pode ser exibido a quem já tem acesso à biblioteca.

| Visibilidade | Público | Privado |
|---|---|---|
| Perfil, biblioteca e cantinho | Toda a comunidade | Apenas o proprietário |
| Atividades em Geral e Seguindo | Conforme as regras de publicação | Nunca |
| Busca por @ e recomendações | Sim | Não |
| Receber seguidores | Imediatamente | Não |
| Explorar a comunidade e seguir perfis públicos | Sim | Sim |

**Entrada na comunidade.** Apresentar a escolha de privacidade no onboarding e na primeira visita à comunidade. Proposta: aproveitar a escolha já feita e só pedir uma decisão se estiver pendente.

**Visibilidade por publicação.** Toda ação que possa gerar um post, inclusive conclusão de livro e sessão de leitura, terá um botão de visibilidade no cabeçalho. Em perfis públicos, cada nova atividade começa em Comunidade. Escolher Somente eu vale apenas para aquela atividade. A próxima volta a começar em Comunidade. Um perfil privado não publica no feed.

**Publicar a partir de um perfil privado.** Ao escolher Comunidade no cabeçalho, pedir confirmação e explicar que o perfil, o cantinho e a biblioteca inteira ficarão públicos. Confirmar torna o perfil público e permite publicar ao salvar a atividade. Cancelar mantém o perfil privado e a atividade em Somente eu, sem perder o preenchimento.

**Interações identificadas.** Leitores privados podem seguir, curtir e, na etapa 3, comentar com nome e foto. A identificação vale também nas listas e notificações dessas interações. Verificar que tocar na identidade de um leitor privado não permite abrir seu perfil, segui-lo ou acessar sua biblioteca e seu cantinho. Essas ações não geram publicações próprias no feed.

**Mudança para privado.** Não há pedidos de aprovação. Validar com uma conta que já seguia o leitor que ela perde o acesso ao perfil, ao cantinho, ao acervo e aos livros em comum. As atividades anteriores saem dos dois feeds e as novas permanecem fora deles. O histórico pessoal em Minha Atividade continua disponível.

**Seguidores preservados.** A mudança para privado mantém os vínculos existentes sem conceder acesso. Quando o perfil volta a ser público, quem já o seguia volta a acompanhá-lo automaticamente, sem precisar seguir de novo.

**Retorno ao modo público.** O perfil volta sem publicações no feed. Somente novas atividades após o retorno podem aparecer em Geral e Seguindo. Testar que nenhuma atividade anterior ou do período privado reaparece, mesmo após sincronização atrasada. Minha Atividade mantém o histórico completo.

**Imagens para Stories e feed externo.** Qualquer leitor pode compartilhar uma imagem do cantinho sem alterar a privacidade do perfil ou publicar no feed do Nookly.

**Link do cantinho.** Tornar o perfil público ativa automaticamente o link pelo @, acessível sem login. Todo perfil público aparece automaticamente no Explorar do Hub. Informar o alcance do link antes de cada ativação, inclusive pelo cabeçalho de uma atividade. Ao mudar para privado, a sala sai da listagem do [Hub](../web/README.md) e os links existentes deixam de dar acesso à sala, inclusive pelo @. Testar o link antigo sem login e verificar que a exportação de imagens continua funcionando.

**Próxima sprint.** Com a chegada de múltiplas bibliotecas, revisar a visibilidade por biblioteca. Nesta entrega, não criar controles por livro ou categoria.

## Roadmap proposto

### 1. Perfis, descoberta e visitas

**Moderação no Supabase.** Registrar denúncias de perfis e, na etapa 2, de publicações. Administradores revisam o motivo diretamente no Supabase e podem remover conteúdo ou suspender a participação na comunidade. Verificar que contas comuns não consultam denúncias alheias nem executam sanções. Sem painel próprio nesta versão.

**Bloqueio dentro do aplicativo.** Ocultar mutuamente perfis e conteúdo e impedir interações no app. Testar busca, visitas, feed e notificações nas duas contas. O Hub mantém os links públicos acessíveis sem login, inclusive para quem foi bloqueado no app. Validar que tornar o perfil privado revoga o acesso externo para todos.

**Atualização automática.** O cantinho público no app e na web acompanha inclusões e remoções de livros, mudanças de decoração e progresso autorizado após a sincronização. Essas atualizações não geram posts do cantinho. Testar com outra conta após sincronizar e verificar que uma mudança pendente não reabre um perfil tornado privado.

**Visita e acervo completo.** O visitante pode explorar a sala 3D e consultar a biblioteca completa com busca, filtros e carregamento progressivo. A busca e os livros em comum abrangem todo o acervo, inclusive obras fora dos 100 livros da [sala compartilhada](../src/services/shared-room-hub.ts). Testar com 150 livros e localizar um título ausente da sala. Ao tornar o perfil privado, verificar que a busca e a paginação também perdem acesso.

**Livros em comum.** Contar cada obra uma vez, mesmo com edições diferentes. Usar identificadores da obra ou ISBN coincidente e, quando faltarem vínculos de catálogo, comparar título e autor normalizados. Incluir cadastros manuais. Preservar números de volumes e distinguir autores diferentes. A correspondência textual pode gerar falsos positivos. Em Quero ler, sinalizar possíveis duplicatas sem alterar a edição ou o progresso existentes.

1. Conferir o Supabase remoto. A [migração de salas](../supabase/migrations/20261211000100_shared_rooms.sql) existe localmente, mas a consulta pública de listagem retornou PGRST202. Validar com uma sala listada, outra acessível por link e outra despublicada.
2. Definir adesão, perfil com foto, nome, @ e bio, visibilidade única do perfil, cantinho e biblioteca e controle de progresso. Manter diário, fotos pessoais e backups privados. Conferir com outra conta o que aparece após revogar cada permissão.
3. Habilitar busca por @ apenas para encontrar perfis públicos, seguir e deixar de seguir, bloqueio e denúncia com revisão. Verificar o efeito do bloqueio na busca e nas relações existentes.
4. Permitir visitas 3D pelo app, em modo de leitura, aproveitando o [Hub](../web/README.md). Mostrar livros em comum e permitir salvar uma obra em Quero ler.

**Teste de entrega.** Ana encontra e segue Bruno, visita seu cantinho e salva um livro. Repetir a ação preserva o exemplar e o progresso que Ana já tinha.

### 2. Feed e interações

**Escopo aprovado para o primeiro feed.** Início de leitura, sessões, conclusão, avaliação e compartilhamento manual do cantinho. Editar a decoração por si só não publica nada. Metas e Wrapped ficam para uma versão posterior.

**Uma publicação por conclusão.** Agrupar a sessão que encerrou a leitura, a conclusão e a avaliação correspondente. Exibir apenas os registros marcados como Comunidade. Uma sessão privada não expõe páginas nem duração. Se tudo for privado, nada aparece. Minha Atividade mantém os registros separados.

**Sincronização automática offline.** Salvar a atividade localmente e enviar as publicações pendentes ao reconectar, sem pedir nova confirmação. O servidor confere a conta, a última visibilidade escolhida e se o perfil permaneceu público desde o registro. Não publicar conteúdo excluído, tornado privado ou anterior à última reativação do perfil. Testar reconexões repetidas, troca de conta e mudança de privacidade em outro aparelho.

1. Limitar a publicação no feed a perfis públicos. As avaliações públicas antigas continuam anônimas nos detalhes do livro e contam para a média, sem aparecer no perfil ou no feed. Somente novas avaliações públicas exibem autoria e entram no feed.
2. Integrar Geral e Seguindo à [aba Atividade](<../app/(tabs)/activity.tsx>), mantendo Minha Atividade. Geral reúne as publicações públicas da comunidade. Seguindo mostra somente as de perfis acompanhados. Ambos exibem as publicações da mais recente à mais antiga. Se o leitor ainda não segue ninguém, propor um atalho para Geral.
3. Permitir curtir atividades e cantinhos, abrir perfis, salvar livros e consultar notificações no app. Aplicar bloqueios e denúncias ao feed.

**Teste de entrega.** Bruno compartilha uma conclusão. Ana vê uma publicação, curte e salva o livro. Bruno recebe uma notificação. Repetir a sincronização não duplica a publicação. Ao torná-la privada, o conteúdo deixa de aparecer no feed e na notificação de Ana.

### 3. Conversas e recomendações

Ampliar a moderação antes de liberar comentários e respostas de um nível. Incluir proteção contra spoilers, sugestões de leitores, livros populares, quem está lendo comigo e push social configurável.

**Teste de entrega.** Dois leitores conversam sobre a mesma obra sem revelar spoilers involuntariamente e conseguem denunciar abusos e silenciar alertas.

### 4. Experiências coletivas

Avaliar leitura conjunta, clubes, desafios, livro de visitas, presentes de adesivos, eventos sazonais e conquistas cosméticas. Priorizar conforme o uso das visitas e interações.

**Primeiro piloto possível.** Dois leitores acompanham um livro juntos e cada um mantém o controle do próprio progresso.

## Arquitetura e ordem de implementação

**Decisão aprovada.** Separar o acervo público completo da representação 3D no Supabase. A sala sincronizada atende ao app e ao Hub. A biblioteca permite busca e paginação sem carregar a cena. Ambas obedecem à mesma privacidade.

A sequência abaixo é a proposta de execução. Cada passo inclui uma verificação para avançar.

| Passo | Trabalho | Como validar |
|---|---|---|
| 1.1 Base remota | Conferir migrations e funções no ambiente alvo. Verificar salas existentes antes da transição e manter contas sem escolha fora da descoberta pública. | Comparar o acesso pelo @, a listagem e a retirada da sala com e sem login. |
| 1.2 Identidade e acesso | Reutilizar contas e @. Centralizar visibilidade no perfil, aplicar permissões no servidor e integrar onboarding, primeira visita e configurações. | Com duas contas, testar mudança de privacidade e link antigo. Impedir que versões antigas do app republiquem salas privadas. |
| 1.3 Acervo e sala | Usar `nookly.books` para os dados compartilháveis e shared_rooms para a cena. Sincronizar alterações e remoções sem consultar backups privados. | Conferir o caso de 150 livros, filtros, progresso oculto e ausência de notas, fotos pessoais e dados locais nas respostas. |
| 1.4 Visitas e relações | Integrar busca, seguir, visitas, livros em comum, Quero ler, bloqueios e denúncias. | Executar o teste de entrega da etapa 1, incluindo bloqueio bilateral no app e revisão no Supabase. |
| 2.1 Publicação | Associar cada post à atividade de origem e ao período público em que foi criada. Encerrar o período ao tornar o perfil privado. Sincronizar por conta e atualizar o mesmo registro em reenvios. | Testar sessão privada com conclusão pública, reconexão e retorno ao público com feed vazio. |
| 2.2 Leitura do feed | Consultar Geral e Seguindo por páginas, em ordem cronológica com desempate estável. Preservar avaliações antigas sem autoria. | Verificar ordem, ausência de duplicações, bloqueios e retirada de conteúdo após mudança de visibilidade. |
| 2.3 Interações | Integrar curtidas, notificações internas, denúncias e remoção pela moderação. | Executar o teste de entrega da etapa 2 e verificar que uma notificação antiga não abre conteúdo restrito. |

Antes de liberar cada etapa, validar os fluxos no iOS e Android e as mudanças de acesso no navegador. Se o acesso administrativo continuar indisponível, a validação do Supabase remoto permanece pendente.

## Questões em aberto

Nenhuma decisão de produto pendente para iniciar as etapas 1 e 2. A disponibilidade das funções remotas precisa ser confirmada no passo 1.1.

## Entrega local de 13/12/2026

As etapas 1 e 2 estão implementadas localmente. O app usa a função autenticada `public.community`. O período de visibilidade impede que uma publicação offline antiga reapareça quando o perfil voltar a ser público. A visita 3D usa o renderizador do app e funciona independentemente do domínio do Hub.

### Antes de liberar

1. Conferir no projeto Supabase do Nookly o histórico das migrations de salas compartilhadas, avaliações com meia estrela e comunidade, nessa ordem. Aplicar as pendentes em homologação antes de distribuir o app. As três migrations e a listagem automática de perfis públicos foram aplicadas em 13/12/2026 com o perfil isolado da CLI do Nookly.
2. Executar `supabase/tests/community.sql` em banco descartável. O teste local usa PGlite com autenticação simulada. Repetir com duas contas reais para conferir permissões, imagens, bloqueios e reconexão no iOS e Android.
3. Validar o DNS e a publicação de `hub.nooklyapp.site`. Abrir o mesmo link em janela anônima antes e depois de privatizar o perfil. O bloqueio entre leitores vale dentro do app.

### Moderação pelo Supabase

No SQL Editor, consultar `select * from nookly.reports where reviewed is false`. Conferir o alvo e a publicação antes de agir. Para retirar uma publicação, marcar `removed` em `nookly.posts` pelo ID da publicação. Para suspender a conta, marcar `suspended` em `nookly.profiles` pelo ID do leitor. A suspensão fecha o perfil e remove o histórico público. Após a análise, marcar `reviewed` na denúncia correspondente.

### Validação com uma conta pública

Em Atividade, abrir o menu de três pontos, Perfil e privacidade e Ver como visitante. Conferir capa, bio e os livros escolhidos em Exibidos no perfil. O controle de progresso afeta páginas lidas, conclusões e filtros. A prévia do próprio autor omite seguir e bloquear a si mesmo. Usar Visitar cantinho e depois Abrir biblioteca. Verificar a paleta, o papel de parede, as luzes, os objetos e o estilo da estante após sincronizar. O acervo público é paginado e as prateleiras se adaptam à largura disponível.
