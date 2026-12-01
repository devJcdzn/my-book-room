# Widgets da tela inicial

Três widgets gratuitos: Livro atual, Minha biblioteca e Meu quarto. Não iniciam sessões; os toques usam os deep links existentes. A Live Activity permanece independente.

## Integração

O módulo local ReadingSession exporta `activateWidgets`, `updateWidgets` e `setWidgetImage`. Dados ficam em armazenamento privado no Android e no App Group existente no iOS. Nenhuma nova dependência, permissão de notificação ou backend é necessária.

A extensão WidgetKit existente inclui os três widgets SwiftUI. No Android, três AppWidgetProviders usam RemoteViews, com redimensionamento horizontal/vertical. O plugin iOS inclui os novos arquivos de forma idempotente, inclusive em projetos já gerados.

O app publica dados ao hidratar, receber alterações e voltar ao foreground. Só sessões salvas entram nas estatísticas. Sem uso do app, estatísticas semanais antigas passam a zero; não existe contador de sessão nesses widgets.

A biblioteca gera imagens de uma ou quatro prateleiras com o componente compartilhado, sem cabeçalho ou marca d'água. Variantes estreita/alta e larga/baixa preservam a legibilidade durante o redimensionamento Android. O quarto usa captura quadrada da cena pronta, excluindo a interface e rascunhos do editor. A captura de widget não altera o cache do compartilhamento. Imagens locais anteriores são preservadas durante carregamento e falhas. Os três widgets usam toda a superfície com as cores exportadas do app; no iOS 17+, as margens padrão são desabilitadas e o fundo personalizado não é removível. A composição SwiftUI é rasterizada para manter imagens e textos legíveis também na aparência tingida.

Trocar de escopo limpa os dados nativos antes de ler a próxima biblioteca. Escritas assíncronas conferem escopo e identidade da imagem. O sistema operacional controla quando o widget visível passa a apresentar o novo snapshot. Capturas iOS com caminho absoluto são normalizadas para `file://`; o canvas SwiftUI preserva as cores e os textos no modo tingido. Os widgets desativam as margens do sistema e usam a paleta personalizada em toda a superfície, sem cartão de vidro externo. Atalhos identificados como widgets restauram a raiz de navegação, com no máximo uma tela de livro sobre a tab, inclusive após toques repetidos. O reset preserva o navegador interno `__root` do Expo SDK 57. No Expo Router 57, a redefinição preserva o navegador interno `__root` e altera apenas sua pilha filha, evitando que a ação seja rejeitada na tela de abertura.

## Validação nativa

São necessários novos development builds iOS e Android; clientes antigos ignoram a integração. OTA isolada não registra widgets.

- Adicionar os três widgets, incluindo várias instâncias. Biblioteca: somente retangular (uma prateleira) e quadrado grande (composição completa, até quatro prateleiras), sem quadrado pequeno no iOS; no Android, largura mínima de 250dp e altura redimensionável. Livro e quarto preservam pequeno/médio/grande.
- Conferir capa escaneada/oficial/ausente, livro removido, biblioteca vazia/grande, lombadas, ordem, papel de parede e mimos.
- Alterar a sala, salvar e cancelar o editor; somente alterações confirmadas devem aparecer.
- Testar logout, troca de conta com imagens carregando, offline, reinicialização e app fechado. Nenhuma imagem da conta anterior pode permanecer no armazenamento compartilhado.
- Conferir tema claro/escuro, aparência tingida no iOS, fontes ampliadas, títulos longos e atalhos com abertura fria.
- Conferir a Live Activity e os controles Android de uma sessão em andamento após instalar o novo binário.

Checagem Swift pode ser executada sem gerar o app inteiro, usando o SDK do simulador e os arquivos ReadingSessionState, ReadingSessionActivity, HomeWidgetState e HomeWidgets, com `READING_SESSION_EXTENSION` habilitado. Isso valida compilação, não instalação/entrega no aparelho.

Para testar abertura fria em development builds, informe `NOOKLY_DEV_SERVER_URL` no ambiente do build com a URL do Metro/túnel. O fallback é exclusivo do development client e precisa de servidor acessível; builds de distribuição usam o bundle embarcado.
