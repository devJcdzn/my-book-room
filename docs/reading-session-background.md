# Sessão de leitura fora do app

A sessão ativa é persistida pelo módulo local `ReadingSession`. O estado da biblioteca é reconciliado ao hidratar, voltar ao foreground ou receber um comando nativo. O cronômetro é derivado dos timestamps; não há serviço permanente, wakelock, atualização por segundo via JS ou push remoto.

## Builds

- O runtime é `1.2-reading-session-v1`: exige um novo development build para iOS e Android. Clientes antigos mantêm o cronômetro JS, sem controles externos.
- iOS: o plugin `with-reading-session` gera o target `ReadingSessionActivity`, adiciona a dependência/embed ao app e configura o App Group `group.com.devjc.bookroom.reading` nos dois targets e nos metadados EAS. Os perfis de provisionamento do app e da extensão precisam incluir esse grupo. Não é necessário configurar APNs.
- Android: autolinking registra o módulo e o listener da Activity. A permissão `POST_NOTIFICATIONS` e o receiver privado vêm do manifest do módulo. A permissão só é solicitada uma vez, durante uma sessão. Não há foreground service nem alarme exato.
- Uma OTA não adiciona esses componentes a um binário antigo.

## Estado e ações

- Uma sessão ativa por escopo local. Cada comando usa escopo, ID e revisão; comandos antigos não podem alterar outra sessão ou conta.
- Trocar de conta pausa o cronômetro do escopo anterior e troca os controles visíveis.
- Uma remoção persistida impede que um snapshot JS antigo ressuscite a sessão. A migração do snapshot legado só ocorre na primeira ativação do escopo.
- Pausar/continuar são executados nativamente. Encerrar congela o tempo em `review` e abre a revisão no app; não salva páginas, metas ou histórico.
- Voltar da revisão retorna à sessão pausada. Salvar ou descartar remove os controles.
- Capas escaneadas/cacheadas têm prioridade; a capa oficial é fallback. A extensão iOS lê somente miniaturas locais no App Group.
- Recusa de permissão, ausência de capa ou indisponibilidade da apresentação não impedem a sessão. O sistema pode remover controles após força de parada, reinício ou limite da Live Activity. A sessão continua recuperável ao abrir o app.

## Verificações locais

```sh
npm run typecheck
node --import ./tests/native-runtime.mjs --import tsx --test tests/reading-session*.test.ts tests/onboarding*.test.ts tests/library-persistence.test.ts tests/library-sync.test.ts
```

O teste do estado nativo compila e executa o Swift real em macOS, substituindo apenas o diretório do App Group por uma pasta temporária. Em outros sistemas, esse teste é ignorado. O teste do plugin verifica a idempotência e a configuração do target.

## Checklist em aparelhos com novos development builds

1. Iniciar sessão com livro escaneado; conferir título, capa e cronômetro na tela bloqueada/Dynamic Island ou notificação.
2. Trocar de app e bloquear por alguns minutos; pausar e continuar pelos controles; conferir que o intervalo pausado não foi somado.
3. Encerrar fora do app, inclusive com processo encerrado pelo sistema: o tempo deve congelar antes do JS carregar e a revisão deve abrir. O histórico e a página do livro não mudam até confirmar.
4. Voltar da revisão, continuar e encerrar novamente; salvar apenas uma vez. Repetir descartando.
5. Negar notificações Android; dispensar controles; conferir que a leitura segue no app sem novo pedido de permissão.
6. Testar sem rede, sem capa, título longo, tema claro/escuro e texto ampliado. Testar iPhone com e sem Dynamic Island.
7. Encerrar o processo, forçar parada e reiniciar o aparelho separadamente; reabrir e conferir a recuperação. Não prometer permanência dos controles após intervenções do sistema.
8. Trocar de conta durante a sessão e tentar uma ação antiga: ela não pode afetar a nova conta. Conferir que um backup remoto não inicia contagem automaticamente.
9. Percorrer o onboarding real, pausando/continuando externamente; confirmar que o guia acompanha as ações.

Nenhuma configuração ou teste de assinatura/RevenueCat é alterado por esta implementação.
