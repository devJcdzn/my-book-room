# Aquisição orgânica do Nookly — 4 semanas

Público inicial: leitores no Brasil com iPhone. Publicação manual de três peças semanais: dois Reels e um carrossel, com Stories de apoio no Instagram. Usar gravações do app e cenas reais de livros ou de um espaço de leitura; sem rosto, dados de biblioteca pessoal, notas privadas ou depoimentos inventados.

> **Atualização editorial:** este plano inicial mantém as 12 ideias em vídeo como banco de temas. O padrão semanal proposto com dois Reels, um carrossel e Stories de apoio está em [Roteiros semanais do Nookly](roteiros-semanais-nookly.md).

## Preparação

- Gravar em vertical 9:16, com dados de demonstração e texto grande o bastante para tela de celular.
- Manter cada vídeo entre 15 e 25 segundos. Usar áudio ambiente ou narração opcional.
- O CTA de cada plataforma usa o link da campanha daquela plataforma na bio: TikTok no TikTok e Instagram no Instagram.
- Antes de gravar, consultar o Creator Search Insights do TikTok quando estiver disponível para a conta. Para cada roteiro, procurar o tema e as perguntas abaixo, anotar uma expressão pesquisada que combine com o vídeo e usar essa expressão naturalmente na primeira linha da legenda. Não transformar volume de busca em promessa de alcance.
- Mostrar só recursos e telas que estejam na versão pública do Nookly.

## Status da implementação — 7 nov 2026

- Landing atualizada em `landing/`: CTAs abrem o link `site`, FAQ e textos refletem o app para iPhone e as compras avulsas; páginas de suporte, privacidade e termos revisadas. A lista pública do TestFlight foi removida, e a função publicada responde `410 waitlist_closed` para novas inscrições, sem consultar nem apagar os registros antigos. A landing está pronta no repositório; não há projeto Vercel vinculado neste checkout, então a publicação no domínio continua pendente.
- Quatro links de campanha foram criados no App Store Connect. Os botões usam `site`; TikTok e Instagram devem usar seus links na bio. A campanha `landing` está disponível para um posicionamento separado.
- Os eventos `app_opened`, `onboarding_completed`, `book_added` e `reading_session_saved` estão no app e o analytics está ativo no build publicado. Política do site e rótulo de privacidade da App Store foram alinhados ao fluxo de analytics, conta e compras.
- A versão 1.2 está em rascunho no App Store Connect, com `expo.version` configurado como `1.2` e os metadados abaixo. A localização `pt-BR` e o pedido nativo de avaliação após três sessões salvas estão no código e dependem de uma nova build aprovada para chegarem à loja.
- Um teste de página de produto foi enviado à revisão da Apple em 7 nov, com duas ordens de capturas (`Sala primeiro` e `Biblioteca + progresso`) contra a página atual. O teste ainda aguarda aprovação e não está coletando resultados.
- O calendário de conteúdo tem dois Reels e um carrossel por semana; os roteiros estão separados por semana em [Conteúdo semanal do Nookly](roteiros-semanais-nookly.md). A publicação continua manual e pendente.

## Links de campanha da App Store

Use o mesmo link de campanha durante as quatro semanas para manter a comparação consistente:

| Campanha | Link | Uso |
| --- | --- | --- |
| `site` | https://apps.apple.com/app/apple-store/id6810810549?pt=128672223&ct=site&mt=8 | Botões da landing (`Baixar na App Store`) |
| `tiktok` | https://apps.apple.com/app/apple-store/id6810810549?pt=128672223&ct=tiktok&mt=8 | Bio do TikTok |
| `instagram` | https://apps.apple.com/app/apple-store/id6810810549?pt=128672223&ct=instagram&mt=8 | Bio do Instagram |
| `landing` | https://apps.apple.com/app/apple-store/id6810810549?pt=128672223&ct=landing&mt=8 | Link criado; ainda sem posicionamento distinto do link `site` |

O token de campanha `pt=128672223` identifica a conta do desenvolvedor; `ct` diferencia a origem. Não altere os nomes durante o mês. A Apple pode levar mais de 24 horas para consolidar dados e só exibe métricas de campanha a partir de cinco downloads de primeira vez atribuídos. Abaixo disso, registre “amostra insuficiente”.

## Metadados do rascunho 1.2 da ficha

- **Nome mantido:** `Nookly: Sua biblioteca pessoal`.
- **Subtítulo salvo no rascunho:** `Diário e progresso de leitura`.
- **Palavras-chave salvas no rascunho:** `estante,anotações,páginas,marcador,organização,registro,hábito`. Antes de enviar a versão, conferir relevância no autocomplete da App Store e remover termos cobertos pelo nome, subtítulo ou categoria.
- `pt-BR` foi configurado no `app.json`, mas o binário público ainda é o anterior. A localização da loja só deve ser considerada corrigida depois de uma nova build ser enviada e aprovada.
- A ordem inicial do rascunho é sala personalizável; biblioteca organizada; progresso e diário. Foram reutilizadas as capturas já aprovadas no App Store Connect.
- O teste de otimização usa a página atual como controle e duas variações, `Sala primeiro` e `Biblioteca + progresso`; título e subtítulo ficam fora do teste. Enviado para revisão em 7 nov; aguardar a aprovação da Apple antes de iniciar.
- O app passou a solicitar avaliação nativa no iOS após a terceira sessão salva, quando a pessoa volta à sala, no máximo uma vez por instalação. A implementação usa `expo-store-review` 57.0.3, compatível com o Expo SDK 57.

## Conteúdos

A estratégia editorial, o padrão de automação e cada semana têm documentos próprios:

- [Plano editorial](plano-editorial-nookly.md) define público, pilares, rotação de temas e uso dos assets 3D.
- [Especificação da automação](automacao-conteudo-nookly.md) define a entrada semanal, as peças separadas e as validações.
- [Roteiros semanais](roteiros-semanais-nookly.md) reúne os quatro pacotes: cada semana contém dois Reels, um carrossel e Stories de apoio.

As telas de produto devem ser capturadas no app publicado com dados de demonstração. A criação e a publicação de cada peça continuam sujeitas à revisão.

## Registro semanal

Preencher uma vez por semana, separando os resultados de TikTok e Instagram:

Linha de base consultada no App Store Connect em 6 nov, na janela de 90 dias: 261 impressões, 22 visualizações da página e 3 downloads de primeira vez. A divisão por campanha ainda não atingiu o mínimo de cinco downloads atribuídos; registrar como amostra insuficiente.

| Semana | Plataforma | Visualizações | Compartilhamentos | Visitas ao perfil | Visualizações da página da App Store | Downloads de primeira vez | Ativações (`app_opened` → `onboarding_completed` → `book_added` → `reading_session_saved`) | Observações |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| 1 | TikTok |  |  |  |  |  |  |  |
| 1 | Instagram |  |  |  |  |  |  |  |
| 2 | TikTok |  |  |  |  |  |  |  |
| 2 | Instagram |  |  |  |  |  |  |  |
| 3 | TikTok |  |  |  |  |  |  |  |
| 3 | Instagram |  |  |  |  |  |  |  |
| 4 | TikTok |  |  |  |  |  |  |  |
| 4 | Instagram |  |  |  |  |  |  |  |

Na App Store Connect, anotar visualizações da página e downloads de primeira vez por campanha. A Apple pode ocultar métricas abaixo de cinco downloads atribuídos; registrar esses períodos como amostra insuficiente. Ao fim da quarta semana, comparar os canais e formatos pelas visualizações, compartilhamentos, downloads e primeiras ações no app, sem meta de instalações definida para a linha de base.
