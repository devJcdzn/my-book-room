# Natal no seu cantinho — entrega preparada

Campanha `natal-2026`: oito stickers, três objetos para mesas/prateleiras e três mimos da biblioteca. Todos seguem a paleta cozy (sálvia, vinho, creme e dourado) e os contornos atuais. O presente é gratuito, permanente e único por conta; compartilhar é opcional e não altera a conquista nem o saldo de créditos.

## Assets

- `assets/stickers/christmas-2026`: livro com laço, estrela, sino, ramo, chocolate quente, bengala doce, gorro e meia. PNGs individuais de 512 px, com alpha validado.
- `output/literary-decor/christmas-2026`: pinheiro, presente e globo de neve em GLB, prévias e quatro vistas. O arquivo `christmas-cozy.blend` preserva a construção. `build-christmas.py` reproduz pelo MCP interativo sem sobrescrever as coleções anteriores.
- `assets/library-mimos/christmas-2026`: bengala, gorro e meia frontais em WebP, derivados de geometria Blender. Integram os slots e limites atuais da biblioteca.

## Resgate e persistência

`claim_christmas_gift` usa a conta autenticada, com chave única `(user_id, campaign_id)`, data imutável e RLS. Repetir o pedido retorna o mesmo resgate. O app verifica a conta e o escopo local depois da resposta para não conceder o presente à conta que entrou durante o pedido.

A concessão usa `stickerRedemptions` com `targetType: 'seasonal'`, sem consumir créditos. Não há um segundo contador de saldo ou serviço de sync. O sync atual incorpora o registro imutável do servidor antes de normalizar/restaurar o backup. Livros, resgates e aplicações continuam no snapshot existente. A proteção do banco rejeita snapshots que inventem ou apaguem a conquista.

Primeiro resgate exige internet e login. Depois da confirmação, stickers, mimos e modelos funcionam offline. Os modelos e mimos são validados também no estado/persistência. Excluir livros não remove a conquista.

## Interface

A mesma sheet de presente abre pela galeria de stickers, pelos modelos natalinos no editor ou pelos mimos natalinos na personalização da biblioteca. Mostra prévias, resgate gratuito, entrada na conta, estado adquirido e erro com nova tentativa. Compartilhar só aparece depois do resgate; cancelar ou falhar não remove o presente.

## Verificação

- 301 testes passaram, um ignorado. Cobrem saldo intacto, deduplicação, posse, restauração, aplicações, sincronização e troca de conta durante uma resposta de resgate.
- GLBs reais carregados com Three; limites comparados ao catálogo, sem texturas externas.
- 14 checks em PostgreSQL temporário/PGlite passaram: seed, idempotência, RLS, escrita direta bloqueada, falsificação bloqueada e clientes antigos rejeitados. `database-validation.json` registra os checks; `supabase/tests/christmas_gift.sql` contém a suíte pgTAP para o ambiente Supabase.
- TypeScript, lint dos arquivos alterados e `git diff --check` passaram.
- A sheet foi renderizada em simulador isolado, nos estados não resgatado/noite e resgatado/dia, com fixtures fictícias. As prévias dos oito stickers e seis itens ficaram visíveis. A evidência está em `docs/evidence/christmas-2026/gift-claimed-light.png`. O suporte temporário de QA foi removido e a conquista fictícia foi limpa. Essa prévia não valida a navegação completa das três entradas, o compartilhamento efetivo, o desempenho em aparelho físico ou o resgate conectado no Supabase de produção.

## Atualização remota

A exportação local fica em `output/christmas-ota`, para Android e iOS, runtime `1.2-widgets-v1`. `ota-validation.json` registra os 17 assets novos e o hash do metadata. Produção não foi publicada e o Supabase remoto não foi alterado nesta preparação.

Antes da publicação:

1. Revisar as alterações do workspace: ele contém trabalho anterior além desta campanha. A exportação reflete o app atual, não um patch isolado apenas de Natal.
2. Conferir o runtime e os módulos nativos da versão efetivamente distribuída nas lojas. Não presumir compatibilidade só pelo runtime fixo no config.
3. No procedimento de migração existente, fazer o dry run e conferir que apenas `20261202000100_christmas_gift.sql` será aplicada. Não aplicar outras migrações pendentes sem revisão.
4. Aplicar a migração autorizada, executar a suíte pgTAP no ambiente de homologação e validar um resgate autenticado em duas instalações/contas.
5. Publicar primeiro no canal de teste compatível, conferir download, assets offline, login, resgate e compartilhamento. Validar os GLBs em aparelho físico.
6. Somente depois promover/publicar no canal de produção. Atualizações de clientes anteriores que tentem apagar o presente serão rejeitadas com `PT426`.

Não utilizar OTA para contornar mudanças nativas ou revisão das lojas. O rollback da interface não deve apagar `user_seasonal_claims`; os presentes já concedidos continuam sendo dos leitores.

## Verificação remota — 02/12/2026

- App Store: versão 1.2.1, build 28, `READY_FOR_DISTRIBUTION`, runtime `1.2-widgets-v1`. Build EAS `71d5250e-320a-41cf-9c05-7ec0940d90f5`. A campanha não altera dependências ou módulos nativos; a execução no binário da loja ainda não foi validada.
- Canal `production` aponta para a branch `production`. Grupo atual preservado: `37cd21c6-7460-4fb7-a394-6b0bb446c802`, runtime `1.2-widgets-v1` em iOS e Android.
- As consultas EAS de builds e submissões Android de loja retornaram listas vazias. Isso não confirma ausência do app na Play Store; a versão Android efetivamente distribuída continua pendente de verificação.
- O dry run da migração no projeto `hsvkqzpkmxntfejzoyka` foi recusado pelo Supabase com HTTP 403 por falta de privilégios. A sessão CLI atual lista somente o projeto Talli. A consulta de chaves do projeto Nookly também não disponibilizou credenciais. Nenhuma migração remota foi aplicada.
- O resgate autenticado conectado continua pendente desse acesso. A publicação de produção não foi executada, pois a autorização depende dessa validação. Restaurar o acesso Supabase ao projeto Nookly pelo login seguro da CLI, sem registrar credenciais em documentação ou chat, antes de retomar.

## Continuação autorizada — 02/12/2026

O login da CLI foi renovado com a conta que acessa o Nookly. O dry run confirmou somente a migração de Natal, aplicada com sucesso no projeto vinculado. Quinze checks reais passaram usando duas contas sintéticas, removidas ao final: resgate autenticado, repetição idempotente/data original, isolamento, backup/restauração, revisão conflitante, bloqueio de falsificação/cliente antigo e seed público. Evidência: `production-claim-validation.json`. O comando pgTAP vinculado não executou porque a CLI exige Docker local; não foi contabilizado como teste aprovado.

A suíte local teve 301 testes aprovados, um ignorado e nenhuma falha; TypeScript e diff check passaram. A exportação isolada de HEAD `df4fa33` com somente o overlay de fontes/assets natalinos contém 17 assets sazonais e usa o ambiente EAS de produção, sem dotenv local. URL e chave pública do Supabase foram verificadas sem exposição de credenciais. As chaves administrativas temporárias foram removidas.

O IPA do build 28 foi inspecionado: bundle `com.devjc.bookroom`, versão 1.2.1, runtime `1.2-widgets-v1`, canal `production` e URL EAS do projeto correto. O status atual da App Store confirmou READY_FOR_DISTRIBUTION. Não há mudanças de dependências, configuração ou módulos nativos em relação ao commit desse build. Isso valida compatibilidade estática; não representa execução da campanha em aparelho físico.

A publicação foi limitada ao iOS validado. Android permanece pendente: EAS não retorna builds/submissões de loja e não possui credencial de submissão/consulta Play para confirmar o binário distribuído.

OTA iOS publicada: grupo `b1c630b3-0d76-43ee-a3e6-c83a2a6a6a59`, update `01a238bb-0374-793a-9cec-d5274d86eedc`, branch/canal `production`. O endpoint Expo Updates confirmou esse update para o runtime da loja. O bundle foi baixado usando os cabeçalhos de autorização fornecidos na parte extensions do manifesto e seu SHA-256 conferido. Evidência: `served-update-validation.json`. Não houve validação de instalação/reinicialização em aparelho físico nesta etapa.

## Ajuste dos mimos e convite global

Três novos sprites transparentes ilustrados em `assets/library-mimos/christmas-2026/*-hanging.webp`, gerados com image_gen e convertidos para WebP. Prompts e arquivos: `hanging-library-manifest.json`. IDs, posse e resgates anteriores preservados. A biblioteca e o cartão compartilhável usam a mesma distância de ancoragem por mimo, respeitando a escala e reservando espaço abaixo da tábua.

A sheet atual também abre pelo layout raiz após hidratação/autenticação, em qualquer página normal. Não interfere no onboarding, login, compra ou recompensa em andamento. Pode ser dispensada com Agora não. A dispensa é local, separada por conta/visitante neste aparelho; a posse continua sincronizada e impede novos convites mesmo em outro aparelho. Não foi acrescentado serviço de sync nem requisito de compartilhamento.

O convite global foi renderizado em modo noite e os três mimos aplicados foram conferidos na biblioteca em modo claro, usando uma biblioteca fictícia no simulador isolado. Estado original restaurado depois. Evidências: `global-invitation-night.jpg` e `hanging-library-light.jpg`. A versão compartilhável recebeu ajuste de escala; sua captura e a interação de arraste não foram validadas visualmente nesta etapa. Estas alterações ainda não foram publicadas em uma nova OTA.

## Publicação da revisão aprovada

Revisão dos mimos pendurados e convite global publicada em produção somente para iOS. Grupo `85ccd4a8-9d11-4131-b171-ac9e76fb30d1`, update `01a238da-1c43-724b-9565-2935253fa1f4`, runtime `1.2-widgets-v1`. Exportação isolada com ambiente EAS de produção: 302 testes aprovados, um ignorado, zero falhas e TypeScript aprovado. Nenhuma alteração nativa ou nova migração. Android preservado. Evidências: `hanging-release-validation.json` e `hanging-served-update-validation.json`.

## Correção de escala e ancoragem — 09/12/2026

Após o relato de posicionamento incorreto, substituídas margens negativas dos mimos por deslocamento explícito relativo ao ponto de fixação. O gorro prende pelo punho; meia pela alça; bengala pelo gancho. Aumentadas as dimensões preservando proporção dos sprites. A distribuição e o arraste reservam a largura real do gorro, sem alterar a escala dos mimos comuns. A mesma regra foi aplicada ao cartão compartilhável.

Conferidos no simulador isolado: gorro sozinho em fundo claro, e três mimos com quatro livros em fundo escuro. Evidências `anchor-v2-single-light.png` e `anchor-v2-group-dark.png`. Fixtures locais removidas depois. A captura do cartão compartilhável e o arraste não foram validados visualmente. Dezesseis testes focados passaram, lint e diff check aprovados. TypeScript do workspace apontou erro em `tests/plus-paywall.test.ts:16` referente a `testimonials`, fora deste ajuste; nenhum erro nos arquivos alterados foi reportado. Não publicada nova OTA nesta etapa.

## OTA consolidada — 09/12/2026

Publicadas todas as alterações mobile pendentes compatíveis com OTA: escala/ancoragem e capacidade das fileiras, convite e itens de Natal, simplificação do paywall, analytics de compra/restauração e seleção de capas Open Library no cliente. Snapshot isolado de 36 arquivos, 303 testes aprovados, um ignorado, nenhuma falha; TypeScript, lint e export iOS aprovados.

Produção iOS: grupo `bb704f6b-8a21-4623-979e-7300380846ed`, update `01a25a90-a9ce-7687-88d1-ab849dafcdac`, runtime `1.2-widgets-v1`. App Store consultada: 1.2.1 (28), READY_FOR_DISTRIBUTION. Manifesto servido, bundle e três sprites conferidos por hash. Evidências em `docs/evidence/ota/2026-12-09-ios.json`. Nova OTA ainda não validada em aparelho físico.

Mudanças em `supabase/functions/search-books` só participaram da cópia de testes; não fazem parte do bundle OTA e não foram implantadas no servidor. Landing, web, vídeos e fontes Blender também não são entregues pela OTA. Nenhuma mudança nativa. Android preservado.

## Busca no servidor e CLI separada — 09/12/2026

CLI 3.5.0 autenticada com perfil YAML em `~/.supabase-nookly/profile.yaml` e estado isolado via `SUPABASE_HOME=~/.supabase-nookly`. O seletor padrão `~/.supabase/profile` permaneceu ausente; o login da outra conta não foi substituído. O argumento --profile recebe caminho de arquivo, não um nome arbitrário. Para comandos futuros: `SUPABASE_HOME="$HOME/.supabase-nookly" npx supabase projects list`.

Publicada somente a função search-books no projeto hsvkqzpkmxntfejzoyka; versão final 4, ACTIVE. Snapshot de três arquivos, deploy via API sem Docker e fonte anterior baixada para rollback local. Trinta testes locais passaram. Sete verificações no endpoint publicado passaram: título estrangeiro, obra brasileira, ISBN na busca comum, ISBN no scanner, GET rejeitado, CORS e JSON inválido. A validação revelou troca de ISBN por uma edição localizada; corrigido para preservar o ISBN solicitado quando confirmado pelos identificadores da obra, inclusive nos resultados do catálogo em cache. Sem migração SQL, alteração nas demais funções ou necessidade de nova OTA. Evidência e hashes: `docs/evidence/ota/2026-12-09-search-server.json`.
