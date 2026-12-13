---
name: Nookly
description: "Sua biblioteca, no seu ritmo."
colors:
  ink: "#32251F"
  ink-soft: "#504138"
  muted: "#71645A"
  muted-light: "#776B63"
  cream: "#F6EFE5"
  paper: "#FAF5EE"
  soft-fill: "#EFE6D8"
  line: "#E3D7C7"
  terracotta: "#B65A3D"
  terracotta-dark: "#8C3F2B"
  sage: "#657457"
  sage-dark: "#536149"
  sage-soft: "#E0E5DA"
  danger: "#B64135"
  white: "#FFFFFF"
  night-bg: "#32251F"
  night-surface: "#3D3028"
  night-surface-elevated: "#49372E"
  night-border: "#665146"
  night-text: "#F6EFE5"
  night-muted: "#C6B7A9"
  night-subtle: "#B5A496"
  night-accent: "#D99573"
  night-accent-dark: "#8F543F"
  night-danger: "#EE9B8D"
  action-text: "#211C18"
typography:
  editorial:
    fontFamily: "Playfair Display, Georgia, serif"
    fontWeight: 400
  ui:
    fontFamily: "System on iOS, sans-serif/Roboto on Android"
rounded:
  sm: "10px"
  md: "16px"
  lg: "22px"
  full: "999px"
components:
  button-primary:
    backgroundColor: "{colors.terracotta}"
    textColor: "{colors.white}"
    typography: "{typography.ui}"
    rounded: "{rounded.md}"
    height: "56px"
    padding: "12px 20px"
  button-secondary:
    backgroundColor: "{colors.sage-soft}"
    textColor: "{colors.ink}"
    typography: "{typography.ui}"
    rounded: "{rounded.md}"
    height: "56px"
    padding: "12px 20px"
  input:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.sm}"
    height: "50px"
    padding: "13px 14px"
  icon-button:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.full}"
    width: "44px"
    height: "44px"
  book-card:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "13px"
  chip-selected:
    backgroundColor: "{colors.terracotta}"
    textColor: "{colors.white}"
    rounded: "{rounded.full}"
    height: "40px"
    padding: "8px 14px"
  navigation-tabs:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink-soft}"
---

# Design System: Nookly

## Overview

**Creative North Star: “O cantinho de leitura”**

The app carries the landing page's warm, editorial character into daily reading tasks. Cream and paper keep screens calm, cocoa anchors text, and sage and terracotta mark meaningful actions and states. Playfair Display gives selected titles an editorial voice; platform sans-serif keeps controls and reading details familiar.

The customizable virtual room is Nookly's signature space. Its existing isometric 3D scene and assets provide the dimensional character; library, progress, notes, and settings stay direct and readable. This phase establishes shared tokens and components. Route-by-route visual migration remains a later step.

**Key Characteristics:**
- Warm paper surfaces with cocoa text.
- Restrained terracotta actions and sage reading states.
- Editorial headings paired with native-feeling app controls.
- The virtual reading room remains the distinctive 3D moment.

## Colors

The palette comes from the approved landing page and keeps foreground text distinct from its soft surfaces.

### Primary
- **Terracotta** (`{colors.terracotta}`): primary action fills and selected indicators.
- **Deep terracotta** (`{colors.terracotta-dark}`): small accent text on light surfaces.
- **Danger** (`{colors.danger}`): error and destructive feedback.

### Secondary
- **Sage** (`{colors.sage}`): room and progress accents.
- **Deep sage** (`{colors.sage-dark}`): text on pale sage surfaces.
- **Pale sage** (`{colors.sage-soft}`): quiet secondary actions and completion surfaces.

### Neutral
- **Cocoa ink** (`{colors.ink}`) and **soft ink** (`{colors.ink-soft}`): primary and secondary text.
- **Muted brown** (`{colors.muted}`, `{colors.muted-light}`): supporting copy and placeholders.
- **Cream** (`{colors.cream}`), **paper** (`{colors.paper}`), and **soft fill** (`{colors.soft-fill}`): page, card, and control surfaces.
- **Warm line** (`{colors.line}`): separators and light control borders.
- **Night cocoa** (`{colors.night-bg}`) with elevated paper-brown surfaces and warm text: user-selected night ambience.

**The Foreground Rule.** Use deep terracotta and deep sage for small text; reserve their lighter counterparts for fills, larger accents, or icons.

## Typography

**Display Font:** Playfair Display, Georgia, serif
**Body Font:** System on iOS; platform sans-serif on Android
**Label/Mono Font:** Platform sans-serif; no separate mono family.

**Character:** Editorial headings add a quiet literary note. Body copy, labels, buttons, and inputs use the system sans-serif so everyday tasks remain familiar.

### Hierarchy
- **Editorial heading** (regular, about 22–26px in app components): screen and section titles, plus book titles where the cover content benefits from it.
- **Body** (regular, usually 14–16px): descriptions, author names, and supporting content.
- **Label** (medium or semibold, 12–14px): filters, counts, and secondary information.
- **Control text** (bold, 16px): primary and secondary button labels.

**The Two-Voice Rule.** Playfair Display is for editorial moments; platform sans-serif is for controls, data, and body copy.

## Layout

The app is a portrait-first, adaptive mobile interface with safe-area-aware scrolling and four top-level sections: Ambiente, Biblioteca, Diário, and Perfil. Shared horizontal insets are typically 20px; components use compact internal spacing to keep books and reading activity visible without turning the interface into a dashboard.

Keep native navigation and back behavior on iOS and Android. The room scene can occupy the primary visual area; forms and library tasks should keep their actions close to the content they change.

## Elevation & Depth

Depth comes mainly from warm tonal surfaces, real book covers, and the rendered room. Book cards use one subtle offset shadow (`0 2px 8px rgba(50, 37, 31, 0.04)`); other surfaces rely on their fill and light border. The app has no global decorative shadow scale.

## Shapes

Shared radii are 10px for inputs, 16px for buttons and common cards, and 22px for larger containers. Small icon controls use a 44px circular touch target. Use full pills for filters and compact controls rather than large content surfaces.

## Components

### Buttons
- **Shape:** 16px corners, 56px minimum height, 20px horizontal padding.
- **Primary:** terracotta fill with white text; use for the main action in a task.
- **Secondary:** pale sage fill with cocoa text.
- **State:** disabled and loading states stay legible; pressed feedback is brief and restrained.

### Chips
- **Style:** compact rounded filters with cocoa text on paper or soft fill.
- **Selected:** terracotta fill with white text; night mode uses the night accent surface.

### Cards / Containers
- **Corner Style:** shared card radius is 16px.
- **Background:** paper on cream; night surfaces follow the same warm tonal layering.
- **Shadow Strategy:** reserve the subtle book-card shadow for book content; don't stack decorative shadow and border treatments.

### Inputs / Fields
- **Style:** 50px minimum height, 10px corners, paper fill, warm line border, and 14px horizontal padding.
- **Text:** platform sans-serif; muted placeholders retain readable contrast.
- **Error:** use the semantic danger color for messages.

### Navigation

Keep the four current destinations and their platform-native navigation affordances. The selected state uses the terracotta family in day mode and the warm accent in night mode.

### Virtual Reading Room

Keep the existing isometric 3D scene and Nookly room assets as the product's signature visual. Preserve their relationship to reading progress and personalization; avoid replacing the room with generic decorative illustration.

## Do's and Don'ts

### Do:
- **Do** use the shared colors and control geometry from `src/theme.ts`.
- **Do** use `terracotta-dark`, `sage-dark`, and `danger` for small foreground text on light surfaces.
- **Do** preserve platform sans-serif for controls and the reader's primary content.
- **Do** keep the virtual room personal, readable, and connected to the reader's books.

### Don't:
- **Don't** imply that Nookly provides ebooks; it organizes the reader's library and activity.
- **Don't** add decorative gradients or hover treatments to cards.
- **Don't** replace the existing room assets with generic flat illustrations.
- **Don't** change route content or flows as part of the shared-token phase.


## Decisions log

- 2026-11-24: Colecionáveis 3D têm um botão próprio na barra do editor, separado do “+”. Os filtros por gênero e utilidade se combinam sem alterar os grupos por coleção, as prévias ou o resgate. Categorias de uso: Mesa e prateleira, Parede, Chão e Apoios. Reutilizar os controles e as cores de seleção do editor; não adicionar card de créditos. Apoios gratuitos permanecem no catálogo de móveis.

- 2026-11-25: Itens de Colecionáveis usam a mesma grade de duas colunas dos catálogos de móveis, com prévia acima do nome e indicação compacta de custo/disponibilidade. Manter filtros e grupos por coleção. Fonte ampliada usa uma coluna para preservar a leitura dos nomes.

- 2026-11-26: Filtros de Colecionáveis ficam em uma única linha, como seletores de gênero e utilidade. Cada seletor mostra o valor atual e abre as opções na LibrarySheet existente, com a seleção marcada.

- 2026-12-02: Presente de Natal usa a LibrarySheet atual, com prévias dos stickers e enfeites, resgate único gratuito por conta e compartilhamento opcional após a conquista. Reutilizar StickerRow para garantir dimensões nativas estáveis; manter os créditos de leitura intactos.

- 2026-12-02: Natal na biblioteca usa sprites ilustrados pendurados na borda da prateleira (meia pela alça, bengala pelo gancho, gorro pelo punho). Reutilizar a sheet de presente como convite global, uma vez por conta neste aparelho, com Agora não; não reapresentar para contas que já resgataram. Preservar o catálogo e os controles existentes.

- 2026-12-09: Corrigir ancoragem dos mimos natalinos com deslocamento relativo explícito (top), sem margem inferior negativa no flex. Gorro 78×78, bengala 33×90, meia 54×103; reservar largura real de cada slot para evitar sobreposição. Conferidos gorro sozinho e três mimos com quatro livros no simulador.

- 2026-12-11: Transformar `web/` no Hub público de compartilhamento de cantinhos 3D e bibliotecas (`/` como vitrine Explorar e `/@<handle>` como visita interativa somente leitura, removendo o editor web demo). Link fixo vinculado ao `@username` da conta com listagem pública no Hub como opt-in (padrão desligado) e progresso de leitura configurável, nunca expondo notas, diário ou fotos pessoais. No mobile, adicionar a aba “Link 3D” dentro dos modais `ShareRoomModal` e `ShareLibraryModal` reaproveitando `SegmentedTabs` e `LibrarySheet`. No web mobile (`<=1040px`), alternar entre Sala 3D e Biblioteca por abas para preservar o palco 3D interativo e a estante sem espremê-los.

- 2026-12-11 (Refinamento Apple-like do Web Hub): Evoluir `web/` para linguagem minimalista estilo iOS alinhada ao app nativo — topbar global translúcida em vidro fosco apenas nas rotas do Hub e oculta em `/@<handle>` para palco 3D full-bleed (`100dvh`) sobre o fundo tonal do ambiente (`#EFE6D8` dia, `#D8B5A3` ocaso, `#24211F` noite); controles flutuantes em vidro fosco (`backdrop-filter: blur(22px)`); drawer flutuante recolhível no desktop; dock inferior flutuante + bottom sheet com curva spring e gesto de arrasto para fechar no mobile (`<=960px`); hero editorial aberto sem caixas na Home com barra de busca unificada estilo Spotlight, filtros horizontais roláveis e animações respeitando `prefers-reduced-motion`.

- 2026-12-12: O visor 3D usa fundo noturno, giro por arraste e atalhos para capa, lombada, verso e corte. Fotos têm prioridade sobre a encadernação tipográfica. Na biblioteca, a dock destaca Ler agora entre Detalhes e Escanear.

- 2026-12-12: Importação em Configurações com prévia e confirmação em lote. A página do autor prioriza o acervo local. Livros sem paginação usam o editor existente ao iniciar a leitura ou registrar progresso.

- 2026-12-12: Na visualização 3D, as fotos substituem individualmente as faces geradas. A lombada usa leitura de cima para baixo, o verso traz dados da edição e o corte recebe um motivo vegetal. A importação de capa aberta separa contracapa, lombada e capa no rascunho do scanner, preservando o corte.
- 2026-12-12: Conclusão e edição usam uma página inteira. A nota geral e as categorias aceitam toque e arraste em passos de meia estrela. A ação de concluir fica no fim da rolagem e desaparece com o teclado aberto. Data, gêneros e notas abrem uma seção por vez. A visibilidade da avaliação fica no menu nativo do cabeçalho.
- 2026-12-12: Na conclusão e na edição, a capa fica na prateleira entre a planta e o gato. Estrelas sem cartão, resenha em Playfair com aspas e ajustes separados por linhas finas.
- 2026-12-12: A avaliação mantém as estrelas fixas e revela o coração após qualquer nota. Data, gêneros e notas por categoria abrem em painéis para preservar a posição da resenha. O menu da Biblioteca reúne os favoritos pessoais sem limite. Os três destaques do perfil continuam independentes.
- 2026-12-13: Comunidade em Atividade com Geral e Seguindo. Busca, notificações e privacidade ficam no cabeçalho. O menu de visibilidade acompanha os registros de leitura. Na visita, o cantinho 3D abre sob demanda e a biblioteca mostra filtros de estado apenas quando o leitor compartilha o progresso.
- 2026-12-13: Atividade reúne Geral, Seguindo e Meu histórico numa única faixa para quem já escolheu a visibilidade. Atualização por gesto, compartilhamento e privacidade no menu de três pontos. Em Comunidade, interruptores alteram preferências e setas indicam navegação.
- 2026-12-13: A comunidade usa o Perfil do app. Perfis públicos aparecem no Hub automaticamente. Os menus de opções são nativos e as curtidas dão retorno imediato. Estados vazios têm ilustração e ação apenas quando há um próximo passo útil.
- 2026-12-13: Publicações de cantinho usam um anexo ilustrado. Tocar no anexo abre o perfil público, inclusive para o autor. Foto e nome continuam levando ao perfil. Os menus da Comunidade usam ícones e priorizam Perfil e privacidade.
- 2026-12-13: Perfil e visita compartilham ProfilePage, com capa, identidade, indicadores, destaques e ação ilustrada. Quem visita abre o cantinho em página própria e acessa a biblioteca personalizada em modo de leitura. Para validar com uma conta pública, use Perfil e privacidade → Ver como visitante.
- 2026-12-13 · O dono vê “Ver seguidores” em contorno. Visitantes veem “Seguir” em destaque. O coração curte o cantinho. Livros em destaque vêm logo após as métricas. A dock antecipa o tema da biblioteca. Na visita, tocar na capa abre o livro 3D com progresso e ações para o próprio acervo. Fotos e capas ficam nos objetos, sem gerar publicações.
- 2026-12-13 · Biblioteca, Favoritos e Quero ler compartilham livros e visor 3D. O menu indica a seleção atual. Cada estante guarda aparência, luzes, decoração e ordem próprias. O link público continua na principal.
- 2026-12-13 · Mostrar biblioteca permite escolher Padrão ou Favoritos antes da publicação. A escolha permanece salva ao ocultar a estante. Perfil, cantinho e Hub usam o mesmo acervo e tema. O total de páginas continua global.
- 2026-12-13 · Em Atividade → Meu histórico, os filtros (Tudo, Sessões, Conclusões) viram um botão compacto com menu nativo (iOS/Android com ícones e estado selecionado) ao lado da contagem. Os registros seguem timeline contínua separada por linhas finas (inspirada no ritmo de posts do X), com avatar do leitor, nome/@usuário/data curta, nota livre em primeiro plano e anexo compacto do livro com métricas; Geral e Seguindo seguem inalterados.
- 2026-12-13 · Onboarding migrado para o padrão imersivo Fundo Vivo da Biblioteca (Opção C): nas etapas da estante, estilo e catálogo, a metade superior da tela exibe a parede e a prateleira reais em largura total atrás da status bar (com contraste adaptativo e apenas as 3 barrinhas de progresso, sem contador `1/3` e sem enfeites pendurados flutuando), enquanto a folha inferior de papel reúne abas limpas (`SegmentedTabs`), prévias ilustradas reais dos temas sem truncamento de rótulos, ajustes inline de madeira/luzes/ambiente e demonstração viva que coloca *Dom Casmurro* diretamente na prateleira acima ao tocar em `Quero ler`. As demais etapas (boas-vindas, caminhos, marcador, conta e meta) respiram direto no papel sem caixas aninhadas nem badges circulares.
- 2026-12-13 · Importar biblioteca (`app/library-import.tsx`) alinhada ao tema global do app (`cream`/`paper` e noite, deixando de herdar a parede da biblioteca), com `<PrimaryButton>`, cartões limpos por origem (Kindle e CSV) e painel estruturado na revisão de arquivos.
- 2026-12-13 · Fluxo do onboarding otimizado com instrumentação completa no Himetrica: personalização da estante (`TOUR.profileSetup`) agora acontece logo após o nome para todos os caminhos; removida a demonstração artificial do catálogo (`TOUR.catalogDemo`), levando direto ao catálogo real; tour do cronômetro reduzido de 5 para 2 etapas (`memory` → `finish`); `skipOnboarding` respeita o pulo sem forçar quadro/notificações/paywall; e a etapa opcional de conta (`TOUR.account`) entra ativamente no fluxo principal após a meta anual (mantendo “Já tenho uma conta” no passo 0), destacando backup, comunidade e histórico salvo.

### Primeira leitura

Niko pergunta o nome opcional e usa o primeiro nome para oferecer três caminhos. Retomar leva ao livro e à página atual, organizar abre três etapas guiadas de biblioteca, personalização e catálogo e escolher uma próxima leitura leva a Quero ler. A importação por arquivo tem entrada própria. O guia usa exemplos sem criar livros na conta. A estante mostra as escolhas reais e deixa os ajustes finos recolhidos. Depois da escolha do livro, o guia usa a mesa, o cronômetro e o registro manual do próprio app. Dicas breves aparecem no primeiro acesso a cada área após a conclusão. A oferta final mantém a saída gratuita visível.
- 2026-12-13 · Na Comunidade, o Nookly+ combina aro dourado, fita terracota e selo “+” junto ao nome. A fita remete ao marcador de página e mantém o rosto livre. O selo identifica a assinatura e não indica verificação de identidade. A prévia geral fica restrita ao desenvolvimento.
