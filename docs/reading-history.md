# Histórico e retomada — primeira entrega

Implementado em 21/10/2026. Sem metas, notificações, resumos ou recompensas novas.

## Comportamento

- Mesa: livro do cronômetro ativo, livro ativo ou primeiro livro válido da mesa; ações Ler/Retomar sessão e Registrar. As capas continuam abrindo os detalhes.
- Cronômetro: Pausar e voltar conserva a sessão para retomada pela mesa; abrir o app não força mais a entrada no cronômetro. Continuar, finalizar e descartar permanecem disponíveis.
- Registrar leitura: página inicial/final, Hoje/Ontem/data DD/MM/AAAA, nome e descrição opcionais, minutos opcionais. Nome vazio vira Leitura; tempo vazio continua desconhecido.
- Corrigir página altera somente o marcador. Salvar, editar ou excluir registros não recua o marcador nem conclui o livro automaticamente.
- A conclusão mantém o fluxo de recompensa existente e ganha uma data editável. Reabrir remove essa data e preserva os registros.
- Diário e compartilhamento distinguem tempo cronometrado, informado e não informado.
- O formulário passou da navegação interna do Diário para `/reading-log`, preservando o retorno à mesa ou aos detalhes.

## Dados e sincronização

`ReadingSession.source` distingue timer/manual; ambos têm `readingDate` e `createdAt`. Somente o timer exige início, término e duração. `Book.completedOn` é uma data sem horário.

Snapshots usam `readingHistoryVersion: 1`. Os dias anteriores são preservados em `legacyReadingDays`; `readingDays` é a união dessa base com as datas de registros com páginas ou tempo positivo. Não se reconstrói atividade a partir do marcador. Históricos antigos continuam com cobertura parcial.

A migração `20261021000100_reading_history_version.sql` foi aplicada no Supabase vinculado. Um trigger na mesma transação da RPC `save_user_library_backup` impede regressão da versão, inclusive em updates diretos. O controle de revisão existente permanece. A rejeição PT426 conserva dados e exibe a necessidade de atualizar; não inicia uma repetição automática dessa gravação.

Analytics: `reading_session_saved` inclui origem, data/semana da leitura e primeira leitura registrada, além de páginas e duração quando conhecida. Abertura do app, início/retomada do cronômetro, uso das ações e correção do marcador são eventos separados. Não se enviam títulos, notas ou descrições nesses eventos.

## Validação

- 46 testes focados de leitura, persistência, sincronização e analytics passaram.
- TypeScript e lint passaram.
- Export iOS concluído.
- Migração aplicada e lint remoto do banco sem erros.
- PostgreSQL 17 isolado: inserção legada, upgrade para versão 1, rejeição de clientes antigos, conflito de revisão, preservação do snapshot após rejeição e gravação compatível passaram. Script: `supabase/tests/reading_history_version.sql` (transação com rollback).
- iPhone 17 Pro simulado: abertura do formulário pela mesa e retorno, Hoje/Ontem, campos, data futura rejeitada, dock em dia/noite e adaptação das ações à fonte ampliada; início/pausa, Pausar e voltar, Retomar sessão pela mesa e bloqueio do registro manual enquanto existe cronômetro do mesmo livro. A fonte do simulador foi restaurada após o teste.

Os testes de dados em Node usam `tests/native-runtime.mjs` apenas para as constantes de tema do React Native; isso não valida renderização nativa.

A suíte geral executou 168 testes: 157 passaram, 10 falharam e 1 foi ignorado. As falhas restantes estão em onboarding e personalização/layout da sala, fora desta entrega; não foram corrigidas ampliando o escopo. A fonte máxima também evidencia limitações anteriores no cabeçalho/calendário da sala.

Ainda é necessária a validação completa em iPhone físico antes de distribuir, incluindo salvar/editar/excluir e compartilhar manualmente, cronômetro ativo, mesa vazia e sincronização autenticada entre aparelhos. Nenhum novo build foi distribuído.
