# Notificações de leitura

## Implementado

- Lembretes locais gratuitos, desativados inicialmente, por instalação e escopo da biblioteca. Sugestão: todos os dias às 20h.
- Janela móvel de 28 dias, sem repetição permanente e sem avisos atrasados. Abrir o app ou alterar registros/preferências reconcilia somente os lembretes desta instalação.
- O critério de leitura é `readingHistoryDays`: sessões salvas com páginas ou duração e dias legados válidos. O cronômetro não confirmado não suprime lembretes.
- Convite opcional depois do quadro e antes do paywall. Adiar resolve o convite; recusar a permissão não dispara nova solicitação automática. A configuração fica acessível em Configurações → Notificações.
- Deep links aguardam o convite, recompensas e paywall. Toques de outra conta são ignorados; a última resposta é persistida para evitar replay.
- Primeiro plano sem banner/som. Android usa `reading-reminders` (som padrão) e `monthly-retrospective` (silencioso). O controle da sessão e a Live Activity permanecem independentes.
- Identidade da instalação e prova de transferência ficam no SecureStore. Preferências e IDs de agendamento ficam no AsyncStorage. O segredo nunca vai para snapshots/backup.
- Registro remoto exige JWT validado e consentimento mensal. Desvinculação exige prova da instalação e proprietário esperado: um logout atrasado não desvincula a conta seguinte. Falhas de conexão são tentadas novamente ao abrir o app.

## Retrospectiva mensal

A função `push-notifications` usa o backup existente, sem copiar o histórico. Escolhe o aparelho autorizado com atividade mais recente (desempate por ID) e verifica dia 1 às 10h no fuso IANA desse aparelho. Sem leitura anterior, registra `skipped`, sem campanha retroativa.

`notification_deliveries` tem unicidade por usuário/tipo/mês. Tickets são consultados depois de 15 minutos. Recibos positivos significam aceitação pelo provedor, não prova de exibição no aparelho. Tokens `DeviceNotRegistered` são desativados com comparação do token original. Só `MessageRateExceeded`/HTTP429 autorizam novas tentativas, limitadas a três e 24h. Respostas perdidas, HTTP5xx e envios interrompidos ficam `unknown`, sem reenvio automático.

O cron `nookly-monthly-retrospective` foi preparado para cada 15 minutos e **permanece inativo**. A configuração `notification_dispatch_config.enabled` também permanece `false`. Segredos do cron ficam no Vault e em secrets de Edge Functions, nunca no app.

## Configuração e implantação

- Expo SDK57: `expo-notifications ~57.0.25`, plugin nativo e runtime `1.2-notifications-v1`.
- APNs: chave criada e atribuída no EAS ao bundle `com.devjc.bookroom`.
- Android: Firebase `nookly-d9e72`, app `com.bookroom.app`, API FCM v1 ativada. `google-services.json` fica fora do Git e é disponibilizado pelo EAS como arquivo `GOOGLE_SERVICES_JSON` nos três ambientes. Conta de envio dedicada `nookly-expo-push`, com papel Firebase Cloud Messaging API Admin; chave FCM v1 atribuída ao app no EAS. Nenhuma credencial foi adicionada ao Git.
- Migração `20261122000100_reading_notifications.sql` e função `push-notifications` implantadas no Supabase vinculado. Endpoints verificam autorização por operação mesmo com `verify_jwt=false` no gateway.
- Ações da função: `register` (JWT), `detach` (prova e proprietário), `dispatch` (segredo de cron). Um `dispatch` autenticado enquanto desativado retorna `{ enabled: false }` sem enviar.
- Alterações nativas exigem novos development builds e binários de distribuição. Não publicar apenas por OTA.

## Verificações executáveis

```sh
npm run typecheck
npm run lint
npm test
deno check --no-lock supabase/functions/push-notifications/index.ts
```

`tests/notifications.test.ts` cobre janela, dias, exclusão, horários passados, DST, mudança de fuso, isolamento de agendamentos, conta antiga, escolha de aparelho, elegibilidade e resultados de entrega.

`supabase/tests/notifications.sql` valida prova, transferência, logout atrasado, RLS, proteção de tokens/segredos e unicidade. Rodar em transação; os usuários e registros de teste são revertidos. Não usar testes que enviem mensagens a usuários reais.

## Validação em aparelhos — pendente

Usar somente contas e aparelhos de teste:

1. Instalar o novo development build, configurar lembrete para alguns minutos depois, bloquear o aparelho e conferir texto, som e toque. Conferir ausência de banner/som no foreground.
2. Negar/revogar a permissão, reabrir e verificar estado/ajustes. Adiar no onboarding não deve repetir o convite. Concluir também quadro/paywall e verificar destino pendente.
3. Registrar leitura antes do horário e confirmar supressão; excluir o registro e confirmar reagendamento futuro. Uma sessão em andamento não deve suprimir o aviso.
4. Trocar conta e fuso, reinstalar e revogar token; conferir isolamento, renovação, offline e cancelamento. Sem abrir por 28 dias, não deve haver nova recorrência.
5. Para remoto, validar com uma instância de teste do dispatcher/backup e token de teste, inclusive dois aparelhos. Nunca habilitar o cron de produção só para testar. Conferir mês de destino com app encerrado e ativo.
6. Somente após comprovação local/remota em iOS e Android: habilitar explicitamente `notification_dispatch_config` e o job do cron. Esta etapa não foi executada.

A seleção do aparelho e a deduplicação foram verificadas em testes, mas entrega por APNs/FCM e apresentação nativa não estão comprovadas até essa validação.

Build iOS de validação: a primeira tentativa `8c5319f1-ebb4-4039-b431-5a9ea5312787` foi recusada pelo perfil Ad Hoc antigo sem Associated Domains e Push Notifications. O perfil foi atualizado com as duas capacidades, e a nova tentativa é `1eec32dc-f5c4-4e1e-8403-4177cb43236f`. Não confundir build iniciado com instalação ou entrega comprovada.

Build Android: a primeira tentativa `1619591b-adf1-4910-966f-cb4f34f89363` identificou falta de `defaultConfig.versionName` nos módulos locais, requisito do plugin Expo SDK57. Scanner e sessão foram corrigidos; nova tentativa `531f4a91-0a14-4835-aea0-ad501f6e4ac5` (development).

O build iOS `1eec32dc-f5c4-4e1e-8403-4177cb43236f` terminou com sucesso. A validação de lembrete no iPhone foi iniciada pelo usuário; resultado ainda pendente.
