# Compras de coleções

## Situação atual · 15/12/2026

As coleções da sala são gratuitas em todos os perfis, inclusive produção. `COLLECTION_IAP_ENABLED` permanece `false`; a implementação abaixo é histórica e está desativada. O teste de compras em desenvolvimento cobre somente a assinatura Nookly+.

## Referência histórica (desativada)

A flag `EXPO_PUBLIC_ENABLE_IAP` controla as compras. Somente o valor `true` ativa os bloqueios e o SDK. Ausente ou `false`, todas as coleções continuam disponíveis e o RevenueCat não é inicializado.

| Coleção | Offering e entitlement | Pacote verificado no RevenueCat |
| --- | --- | --- |
| Observatório | `nookly.collection.observatory` | `observatory_collection` |
| Casa de Chá | `nookly.collection.teahouse` | `nookly.collection.teahouse` |

As demais coleções continuam livres. Nookly Plus não libera essas duas coleções: cada compra concede seu próprio acesso.

## Configuração

- `EXPO_PUBLIC_ENABLE_IAP=false` é o padrão do exemplo. O `.env.local` e o perfil production estão com `true`, conforme solicitado para o novo build iOS; reinicie o Metro para carregar alterações locais.
- `EXPO_PUBLIC_REVENUECAT_IOS_API_KEY` recebe a chave pública `appl_` do app Nookly.
- `EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY` precisa de uma chave pública `goog_` e dos produtos Android correspondentes. O projeto RevenueCat inspecionado possui App Store e Test Store; não foi encontrado um app Google Play.
- Configure as variáveis também no ambiente EAS usado pelo build/update. Nenhuma variável remota EAS foi alterada nesta implementação.
- Chaves `test_` são rejeitadas em builds de produção. Expo Go e web não concedem acesso por compras simuladas.
- Um novo development build/binário é necessário: os módulos nativos de compras foram adicionados. Uma atualização OTA sozinha não instala esses módulos.

## Acesso

O acesso vem de `CustomerInfo.entitlements.active`, não de um booleano salvo na biblioteca. O SDK mantém seu próprio cache. Compra, restauração, retorno ao app e atualizações do RevenueCat atualizam os acessos. Trocar de conta limpa os acessos exibidos e sincroniza a identidade do SDK; resultados de uma identidade anterior são ignorados.

Sem acesso, modelos, variações de tapetes, paletas de piso/parede e cores de objetos das duas coleções ficam bloqueados. O editor também rejeita mudanças bloqueadas. A cena mostra os equivalentes originais para escolhas antigas bloqueadas, preservando a configuração salva para quando o acesso voltar. A flag desligada libera tudo novamente.

O catálogo permite ver as coleções antes da compra. Selecionar um item/cor bloqueado ou tocar em “Desbloquear coleção” abre o paywall específico. “Restaurar compras” fica disponível no menu do editor e nos paywalls. Cancelamento ou erro não cria acesso.

## Paywalls no RevenueCat

- [Observatório](https://app.revenuecat.com/projects/ffb2ce5f/paywalls/wf8cd2ec3a56864b19/builder)
- [Casa de Chá](https://app.revenuecat.com/projects/ffb2ce5f/paywalls/wf1bf0733c65d94047/builder)

Publicados no RevenueCat em 12/10/2026, em português, com as imagens oficiais completas das coleções, preço dinâmico `{{ product.price }}`, botão de compra única, fechar e restaurar. Cada um está associado à sua oferta e pacote. Os links de Privacidade e Termos usam https://www.nooklyapp.site/privacy.html e https://www.nooklyapp.site/terms.html, confirmados pelo usuário. A publicação dos paywalls não ativa a flag do app. O perfil production foi ativado em 13/10/2026 por solicitação do usuário para o novo build iOS. Os Termos públicos ainda descrevem uma versão sem compras: revisar as condições comerciais antes de ativar a flag em produção.

## Validação

### Sandbox iOS

Os paywalls publicados já são abertos por `openCollectionPaywall` ao selecionar uma coleção, peça ou cor bloqueada. O perfil EAS `sandbox` estende `development` e ativa IAP sem alterar o perfil production:

```sh
npx eas-cli build --platform ios --profile sandbox
```

Configure `EXPO_PUBLIC_REVENUECAT_IOS_API_KEY` no ambiente EAS `development` com a chave pública App Store do Nookly; o `.env.local` ignorado pelo Git não substitui essa configuração remota. Instale o development build em um iPhone registrado e execute `npx expo start --dev-client --clear`. Para sandbox Apple, mantenha a chave `appl_` e use uma conta sandbox no dispositivo. O RevenueCat detecta o ambiente da transação; a flag apenas habilita a funcionalidade, não transforma uma compra de produção em sandbox. Expo Go não valida compras reais.

No desenvolvimento, a rota `mybookroom://collection-unlock-preview` permite rever as duas animações sem comprar e sem conceder acesso. Em produção ela redireciona para o início. A animação usa Skia/Reanimated e as imagens oficiais: Observatório inclui constelações e marcações astronômicas; Casa de Chá abre painéis inspirados em shōji, com folhas, xícara e vapor. A celebração só aparece após compra/restauração que confirme novos entitlements. Cancelamento, erro, acesso já existente e carregamento do cache não geram celebração. Respeita redução de movimento e pode ser fechada imediatamente.

Para validar: abrir cada paywall, comprar em sandbox e conferir o entitlement correspondente, cancelar uma compra, restaurar após reinstalação, trocar de conta e validar revogação. Verifique também se a coleção liberada deixa de mostrar bloqueios, enquanto a outra continua bloqueada. Não use a chave Test Store para afirmar que uma transação Apple foi validada.

Prévia de direção de movimento: `videos/collection-unlock` (HyperFrames e Remotion), isolada do bundle nativo. As animações no app não dependem desses servidores nem de reprodução de vídeo.

TypeScript, lint, 44 testes existentes da sala, cinco testes de acesso e desbloqueio com a flag ativa e export iOS passaram. A Casa de Chá está em “Preparar para envio” no App Store Connect; nenhuma submissão/revisão Apple foi realizada nesta tarefa. Ainda é necessário validar em um development build/TestFlight: abertura dos dois paywalls, compra sandbox, cancelamento, restauração após reinstalação, troca de conta, funcionamento offline com cache válido e revogação/reembolso. Os testes locais e o export não comprovam uma transação Apple.
