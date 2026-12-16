---
name: Nookly
description: "Sua biblioteca, no seu ritmo."
colors:
  ink: "#32251F"
  ink-soft: "#504138"
  muted: "#706359"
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
  danger: "#A4342A"
  white: "#FFFFFF"
  night-bg: "#191717"
  night-surface: "#292523"
  night-surface-elevated: "#35302C"
  night-border: "#5D5147"
  night-text: "#F8EFE0"
  night-muted: "#D2C3B1"
  night-subtle: "#B8A996"
  night-accent: "#E9AE7C"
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

Depth follows a **Regra de 2 Camadas** so embossed controls keep their hierarchy and never overload the screen:
- **Camada Tátil (`TactileCard`, `TactileActionButton`, `PrimaryButton`, `SegmentedTabs`, `ScreenBackButton`, selects e steppers):** reserved for 1–2 protagonist cards per screen, specific interactive controls, AND standalone clickable cards on open canvases (anexos de livro na Comunidade e Meu histórico, cards de leitores, notas e coleções no Diário, entradas na timeline do Diário do livro).
- **Camada Calma (`PaperSurface` / `paperSurfaceStyle` in `src/components/paper-surface.tsx`):** flat warm paper (`borderWidth: StyleSheet.hairlineWidth`, `borderRadius: 20`, continuous corners, no top sheen, no bottom bevel, no drop shadow) for grouped utility lists (Configurações, Conta, Notificações, Privacidade), passive reading/chart panels (Detalhes/Sinopse/Progresso/Avaliação, Autor, Insights), and form wrappers holding tactile controls (Registrar leitura, Metas, Planos, Scanner, sheet de filtros) — never stack relief inside relief.

## Shapes

Shared radii are 10px for inputs, 16px for buttons and common cards, and 22px for larger containers. Small icon controls use a 44px circular touch target. Use full pills for filters and compact controls rather than large content surfaces.

## Components

A linha Diário do livro abre o histórico em toda a largura. O resumo usa PaperSurface para capa, progresso e métricas. Os registros clicáveis mantêm o relevo.

Os botões laterais do cabeçalho do Foco usam o mesmo relevo compacto e área de toque de 44 × 44 pontos.

`SessionThemes` oferece Papel, Noite, Cor da capa e o tema personalizado ativo. Na comunidade, Padrão acompanha a interface de cada visitante e evita repetir o tema ativo.

A barra compartilhada KeyboardDismissBar recolhe o teclado sem confirmar alterações. O alvo de toque tem ao menos 44 pontos de altura.

No compartilhamento, a sheet usa até 98% da área segura e se ajusta ao conteúdo horizontal. O Horizontal reúne nome opcional, livro, impressão e marca d’água em um único relevo. A comunidade usa o mesmo anexo.

No resumo da sessão, a duração fica sob o autor, junto ao relógio. Um lápis sem fundo sinaliza a edição do nome da sessão. Em foco, usa o campo padrão com fonte de interface. A impressão permanece aberta com filete de citação.

- A ficha do livro reúne progresso, edição do total de páginas, coleção, planejamento e Diário em uma superfície com divisórias. Em Editar livro, o acesso aos dados vem antes das fotos.

`ActivityBookCard` reúne capa, atividade, título e autor em Geral, Seguindo e Meu histórico. Quando há avaliação, um filete separa a leitura das estrelas centralizadas na cor do tema e da opinião entre aspas em Playfair. A prévia usa o mesmo card, com o tema Padrão ou Cor da capa com título em Playfair e detalhe ampliado da ilustração. O título ocupa até duas linhas e o autor uma. Favoritos recebem um selo plano com coração e texto junto às estrelas. O histórico usa a mesma moldura e o mesmo selo da Comunidade.

Em Atividade, o sino e o menu ficam no cabeçalho. A primeira opção do menu é Buscar leitores. Em Geral e Seguindo, a atividade aparece em destaque dentro do anexo, acima do título. Curtir e Quero ler dividem a linha de ações. A capa mede 52 × 78 e os controles mantêm pelo menos 44 pontos de altura.

O compartilhamento usa `ProfilePage` em modo de leitura, com a capa, o retrato, a frase, as métricas e a vitrine do tema ativo. A folha ocupa 98% da área disponível e a prévia inteira se ajusta ao espaço entre o cabeçalho e as ações, sem zoom manual. As folhas de foto e capa usam a própria imagem como botão de ampliação, a galeria como ação principal e a remoção como ação separada.

O visualizador de livro 3D mantém a rotação por arraste e concentra os atalhos de faces no menu do cubo. A dock compartilhada de `BookModelPreview` é uma `PaperSurface` opaca na paleta da capa. Na biblioteca pessoal, título e autor formam uma linha clicável para detalhes. A sessão usa `PrimaryButton` e o scanner fica ao lado. Nas visitas, a mesma superfície mostra o progresso e as ações Adicionar e Quero ler ou o estado Na sua biblioteca.

A biblioteca e as coleções usam a aba Organização no editor. “No topo” e “No final” definem onde entram os próximos livros. Reordenar exige confirmação e mostra a prévia antes de salvar. Durante o arraste, a lacuna indica o destino válido e a rolagem acelera junto às bordas. A última prateleira vazia recebe novos livros.

No Refúgio, tocar no livro da mesa ou no resumo da dock revela “Detalhes” e “Guardar na estante” na própria dock. Outro toque recolhe a linha. “Guardar na estante” fica também na ficha, em uma lista plana com divisórias. O aviso oferece “Desfazer” por seis segundos. Com a mesa vazia, o botão circular “+” abre a grade de capas disponíveis. Tocar na capa coloca o livro na mesa sem iniciar o cronômetro.

### Buttons
- **Shape:** 15px continuous corners, 48px minimum height, 16px horizontal padding, tactile bottom bevel (`borderBottomWidth: 2`) and subtle top light sheen on primary fills.
- **Primary:** follows the active `useAppTheme()` palette (cocoa ink in Default day, theme accent on custom themes, warm primary in night mode) with crisp high-contrast ink.
- **Secondary:** paper fill with translucent theme tint (`terracottaSoft`) and warm hairline border in day mode; night selection fill in night mode.
- **State:** disabled and loading states stay legible (exact size preserved); pressed feedback shifts down subtly (`translateY: 1.5`) with restrained opacity.

### Chips
- **Style:** compact rounded filters with cocoa text on paper or soft fill.
- **Selected:** terracotta fill with white text; night mode uses the night accent surface.

### Cards / Containers
- **Corner Style:** shared card radius is 16px; `PaperSurface` defaults to 20px continuous corners (`borderWidth: StyleSheet.hairlineWidth`, flat); `TactileCard` uses 22px continuous corners with embossed `boxShadow`; bottom sheets (`LibrarySheet`) and dialogs (`AppDialog`) use 24px continuous corners, accent-tinted grabber/editorial hairline dividers beneath the Playfair heading, and tactile rounded-square close controls.
- **Background:** paper on cream; night surfaces follow the same warm tonal layering.
- **Shadow Strategy:** reserve tactile relief (`TactileCard`) for protagonist cards, interactive controls, and standalone clickable cards on open canvases, and `PaperSurface` for calm structural lists, passive metadata/charts, and form wrappers; never stack embossed containers around embossed buttons/controls.

### Inputs / Fields
- **Style:** 50px minimum height, 14px continuous corners, paper fill, warm hairline border, and 14px horizontal padding.
- **Focus & Error:** active focus and validation error states apply a soft 3px tinted halo matching the theme accent or semantic danger color; `FieldError` pairs an inline alert icon with the message.
- **Text:** platform sans-serif; muted placeholders retain readable contrast.
- **Error:** use the semantic danger color for messages.

### Navigation

Keep the four current destinations and their platform-native navigation affordances (`NooklyTabBar` preserved). Sub-navigation (`SegmentedTabs`) uses the **Bandeja de Papel** pattern: a recessed `18px` tray (`softFill` / `surfaceElevated`) with a sliding elevated `14px` paper card pill and constant semibold weight to prevent layout shift, reacting automatically to `useAppTheme()`. Screen headers (`ScreenHeader`) pair a tactile `14px` squircle back button with a centered hairline-and-dot editorial rule under the Playfair title.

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

### Compartilhamento de leitura

O menu do livro oferece **Compartilhar leitura** apenas para a comunidade, com prévia horizontal e temas. O Diário exporta apenas imagens em Story e Card com os mesmos temas sem textura. Ordem e registros ficam em uma PaperSurface com divisória, assim como as opções de conclusão. A ação de concluir usa PrimaryButton com raio padrão.

## Decisions log

- 2026-12-16 · O botão de adicionar responde ao toque sem pulsar em repouso. A grade de escolha rola na vertical e o gesto de recolher começa no cabeçalho.

- 2026-12-16 · A dock mantém Ler e Registrar visíveis. Ações secundárias ficam em uma linha acima do livro, sem modal.

- 2026-12-16 · A mesa pode ficar vazia. A entrada automática do tutorial permanece. Guardar mantém posição e progresso e fica indisponível para o livro com sessão em andamento, pausada ou em revisão.

- 2026-12-16 · A biblioteca, Favoritos e Quero ler guardam preferências independentes. A inserção começa no topo por padrão. A ordem manual só é substituída ao confirmar e salvar a reorganização. Livros sem data de adição mantêm a ordem relativa entre si.

- 2026-12-16 · O compartilhamento do Diário do livro fica apenas no cabeçalho do próprio Diário.

- 2026-12-16 · Círculos indicam os temas do app. Um filete separa a opção Da capa. O card horizontal mostra o percentual final ou a contagem de páginas da sessão.

- 2026-12-16 · A área útil da sheet exclui os dois recuos do sistema. O nome da sessão passa para dentro do card compartilhado com o feed.

- 2026-12-16 · No compartilhamento externo, “Incluir nome da sessão” começa ativo e controla a prévia e o PNG nos três formatos.

- 2026-12-16 · Temas de sessão aparecem em uma fileira de círculos com anel de seleção e nomes acessíveis. Padrão substitui a opção equivalente na comunidade.

- 2026-12-16 · O formato Horizontal reutiliza o anexo do feed na prévia e no PNG. Story e Card continuam disponíveis. A publicação usa botões de tema com amostras de cor e preserva as escolhas de privacidade.

- 2026-12-16 · O controle esquerdo do Foco volta à sala 3D sem pausar. O X à direita segue o mesmo padrão tátil e pede confirmação antes de descartar. A sala oferece Retomar e Revisar quando há uma sessão por salvar.

- 2026-12-16 · Ficha do livro, registro manual e resumo da sessão usam Recolher teclado no lugar do acessório Done dos campos numéricos.

- 2026-12-16 · O título do livro ocupa até duas linhas ao lado da capa. O lápis do nome da sessão mantém uma área de toque de 44 × 44 pontos.

- 2026-12-16 · Cor da capa combina um gradiente de três tons e um recorte central da arte à direita, separado do texto. A prévia usa a arte local. Visitantes veem apenas a frente publicada na biblioteca atual. O controle de nome da sessão alinha o texto à esquerda e o interruptor à direita, sem ícone.

- 2026-12-16 · O título e a ação Editar abrem a mesma edição em linha. Próximo leva a Impressão da sessão. Durante a edição, o ícone de confirmação libera espaço para o nome e recolhe o teclado sem salvar a sessão.

- 2026-12-16 · Registro manual e resumo da sessão compartilham o seletor Páginas / Porcentagem. Sem total conhecido, o campo já abre em porcentagem.

- 2026-12-16 · A prévia de sessões públicas usa o card do feed. A publicação começa desligada. Ao ativar, a impressão acompanha a sessão e o nome é opcional. Padrão usa a paleta do app. Cor da capa prioriza escaneamento ou upload e envia a cor dominante e o tom secundário para o fundo do card.

- 2026-12-16 · Os cards ficam 16 pontos abaixo da identidade do leitor. O relógio destaca a duração. O nome da sessão antecede o anexo. A impressão fica dentro dele.

- 2026-12-16 · Opiniões públicas têm até três linhas na prévia e podem ser expandidas no feed. Em Meu histórico, o toque abre o registro completo. Datas retroativas preservam o dia escolhido e só mostram hora quando o registro ocorreu nesse dia.

- 2026-12-16 · As publicações começam 24 pontos abaixo das abas. O horário local acompanha Hoje, Ontem ou a data. Foto e nome abrem o perfil. O convite para visitar o cantinho fica reservado aos compartilhamentos de cantinho.

- 2026-12-16 · Na Comunidade, o livro ganha destaque sobre o título repetido da atividade. Sessões cronometradas sem avanço mostram só a duração ao lado do tipo de atividade. A busca fica no menu de Atividade e continua disponível no estado vazio de Seguindo.

- 2026-12-15 · A captura do perfil usa uma largura de referência de 390 pontos e altura pelo conteúdo. O arquivo mantém a composição da página e exclui edição, espaços vazios da vitrine e navegação. A escala da prévia fica fora da área capturada. A folha reserva espaço ao abrir e mede a altura natural do perfil antes de ajustar a escala. A ação de imagem tem destaque sobre os botões de link e feed.

- 2026-12-15 · Na sheet de Pets, o nome usa o campo padrão de formulário com rótulo persistente e contador de 20 caracteres. A pelagem selecionada combina contorno e marca de seleção.

- 2026-12-15 · Visualizador de livro 3D. Removida a faixa permanente de faces para liberar espaço para a capa. A dock reúne os dados e ações do livro sem sobreposição da estante. A posição na estante é independente da rotação 3D. Só o proprietário com lombada escaneada vê o seletor Capa ou Lombada.

- 2026-12-13 · A interface acompanha a noite da sala 3D com fundo carvão quente, marfim e sálvia. O ocaso mantém a interface clara. A barra mantém a forma e a fita padrão e usa a paleta do perfil na aba de perfil à noite. As paletas escolhidas pelo leitor são independentes do horário. Ouro escuro é uma opção própria do beta. Os controles do perfil usam as cores da edição selecionada pelo autor.

- 2026-12-13 · A Edição de Ouro usa identidade dourada com tinta escura, páginas em destaque e vitrine sobre um filete. Caderno usa linhas pautadas e títulos. Encadernado organiza os números em duas colunas e usa nogueira. Noturno mantém a faixa de indicadores com livros em leque. Capas e lombadas dividem a altura e preservam as proporções em todas as vitrines.

- 2026-12-13 · O seletor de temas ocupa a base da prévia, com setas, gesto lateral e pontos de posição. Noturno centraliza o retrato e abre os livros em leque. Encadernado destaca a frase em marfim sobre vinho. Caderno usa uma margem e uma vitrine compacta. A Edição de Ouro do beta usa filetes dourados sobre branco ou carvão. O perfil público respeita a escolha do autor. Só Aplicar publica alterações.

- 2026-12-13 · Perfil e visita compartilham capa de 180 pontos e selo Nookly+ junto ao nome de usuário. O pincel do dono abre a prévia e a câmera continua acessível pelo banner. Edição de Ouro combina Floresta, dourado e nogueira na identidade, métricas e vitrine. Só Aplicar salva o tema. Sem Plus, exibir o padrão preservando a escolha. A biblioteca e a sala mantêm suas próprias cores.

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
- 2026-12-13 · Progressão e desbloqueios reformulados em dois pilares integrados ao quadro pós-onboarding: (A) Marcos de leitura com escolha entre 2 opções reais (`first_session`, `reading_days_3`, `memories_3`, `annual_goal`), derivados de dados persistidos e salvos em `claimedMilestones` (com sincronização na nuvem, isolamento por conta, bônus de `+1 escolha livre` para veteranos que já possuam ambas as opções, diálogo temático amplo e personalizado com cabeçalho ilustrado em Skia reagindo ao mundo da opção selecionada e banner discreto `PendingMilestoneBanner` caso o leitor escolha depois ou saia do app); (B) Escolhas universais de leitura (`1 livro concluído = 1 escolha livre` para qualquer pacote de stickers ou peça 3D, mantendo os gêneros como curadoria e nos Insights). Todas as revelações (quadro pós-onboarding, peça 3D, pacote de stickers e bônus de marco) usam o palco unificado `UnlockRevealStage` em Skia + Reanimated a 60fps (~3,2s: fundo profundo temático com 9 colunas verticais ascendentes + silhueta crescendo em curva contínua e compressão → corte seco para sunburst radial esfumado com 16 raios giratórios, medalhão hairline de ex-líbris, pontos de luz assimétricos, sombra radial elíptica suave e salto elástico → pausa de destaque solo → assentamento escalonado com filetes editoriais e botão temático), respeitando Modo Dia/Noite e Reduzir Movimento.
- 2026-12-13 · Cartão de entrada no Perfil evoluído para **Marcos e mimos** (`StickerRewardsLink`, mantendo 1 único cartão compacto com ponto terracota quando há marco pronto) levando à tela **Mimos** (`app/sticker-rewards.tsx`, título curto para nunca truncar no `ScreenHeader`) com 3 abas limpas (`Marcos`, `Stickers`, `Sala 3D`). A aba `Marcos` exibe cada marco uma única vez sem duplicação nem eyebrows: linhas enxutas para marcos concluídos (com título em Playfair, arte solta e `✓` na cor do mundo) e futuros, e um único cartão temático suave em Skia para o marco ativo/pronto. O **Extrato** (`app/sticker-credits.tsx`) adota o mesmo padrão: cartão editorial de saldo com lavagem suave em Skia, filtro nativo (`MenuView`) no cabeçalho, agrupamento mensal e linhas com capa real do livro (tocável para abrir detalhes) ou arte do mimo. Em **Atividade → Meu histórico**, o filtro nativo também subiu para o cabeçalho, eliminando a faixa vazia abaixo das abas.
- 2026-12-13 · Prévia de temas do perfil/app (`ThemePreview` em `app/(tabs)/profile/index.tsx`): ao abrir pelo pincel, dispara háptico, oculta os botões inativos do perfil acima (`🖌`, `🔔`, `⚙️`, `✏️`, `×`) para evitar toques mortos, sobe a folha com mola Reanimated em superfície neutra de alto contraste + sombra elevada (sem se camuflar na cor do tema) e substitui as setas cegas por uma faixa horizontal de miniaturas visuais de todos os temas (mantendo o gesto de arrastar).
- 2026-12-13 · Criado o modal base reutilizável para eventos sazonais e liberações especiais (`SpecialEventModal` + `SPECIAL_EVENT_PRESETS` em `src/components/celebrations/special-event-modal.tsx`), alinhado visual e tecnicamente ao diálogo temático de marcos (cabeçalho em Skia por `worldId`, artes soltas para stickers/peças 3D/mimos de estante/escolhas bônus, transição segura iOS/Android) e conectado diretamente à animação 60fps `UnlockRevealStage`. Todas as prévias de teste em Configurações ficam estritamente sob `__DEV__`.
- 2026-12-14 · Redesenhada a folha de anotação rápida durante a leitura (`ReadingMemorySheet` em `src/components/reading-memory-sheet.tsx`) no modo ultra-focado: área de escrita protagonista com cor e placeholder explícitos no Modo Dia/Noite e filete lateral discreto indicando a cor do papel, cabeçalho com o nome do livro e pílula `Salvar`, e barra única acima do teclado com Página (sugerindo a página atual), seletor recolhível da cor do papel e estrela de favorito (`☆`/`★`) — deixando Tags, Coleção e Stickers no editor completo do Diário.
- 2026-12-14 · Redesenhada a tela de conclusão da sessão de leitura (`Resumo da sessão` em `app/reading-timer.tsx` e `src/components/session-page-review.tsx`) na direção editorial em canvas aberto (Opção A, sem caixas empilhadas): topo compacto sempre visível (capa `44×66`, título, autor e tempo lido à direita), marcador central escultural (`58px` Playfair livre sem borda nem sublinhado, botões `-`/`+`, retorno ao vivo de páginas lidas e `%` do livro, chips `+5`/`+10`/`+25` e fita fina em duas camadas), detalhes de diário separados por filetes finos (`Nome da sessão` editável em Playfair e impressão expansível com filete vertical estilo citação) e botão `Salvar sessão` ancorado no rodapé acima da área segura e do teclado. Na dock do livro na Sala 3D (`app/(tabs)/index.tsx`), a hierarquia das ações foi reorganizada com a pílula `▶ Ler` (`80×34`) acima dos utilitários lado a lado (`Meta anual` + `Registrar leitura`).
- 2026-12-14 · Redesenhados a folha e os cards de compartilhamento de sessão (`app/reading-session.tsx`) seguindo o padrão das sheets de biblioteca e sala 3D: cabeçalho compacto com `SegmentedTabs` (`Story` `320×569` e `Card` `320×400`) e seletor de tema em pílulas com swatch (`Do app` usando `appTheme(...)`, `Papel` e `Noite`), prévia escalada 1:1 com a exportação (`1080×1920` / `1080×1350`) sem cortes, e cards editoriais com moldura interna hairline, capa protagonista, citação marginal com filete em `accent`, métricas abertas, barra de progresso em duas camadas e `NooklyWatermark` com domínio.
- 2026-12-14 · Unificada a sheet e os cards de compartilhamento de conclusão (`src/components/completion-share-sheet.tsx`) no mesmo padrão editorial de `app/reading-session.tsx`: cabeçalho com `SegmentedTabs` (`Story` `320×569` e `Card` `320×400`) + 3 pílulas de tema (`[Tema atual]`, `Papel` e `Noite`), prévia 1:1 sem cortes, `PrimaryButton` limpo no rodapé e cards sem molduras ou pílulas cinzas (capa protagonista com brilho de borda, estrelas + `♥ Favorito` abaixo, resenha como citação com filete vertical em `accent`, filete hairline inferior e `NooklyWatermark`).
- 2026-12-14 · Redesenhada a página **Finalizou um Livro** (`app/book-completion-activity.tsx`) testando a estética de **cards com relevo tátil** (`TactileCard` com `borderBottomWidth: 2.5`, filete superior de luz `topSheen` de `1px` e sombra suave): cartão hero com capa protagonista (`104×154`), estrelas douradas (`22px`), `♥ Favorito` centralizado abaixo e metadados em linha inferior; cartão de avaliação com resenha em *Playfair* estilo citação e mini estrelas por categoria; `PrimaryButton` para compartilhar conquista + par secundário `TactileActionButton` (`Editar` e `Ver livro`); e `<ReadingEmptyState />` para registro indisponível.
- 2026-12-14 · Promovido o sistema de **cards com relevo tátil** para `src/components/tactile-card.tsx` (`TactileCard`, `TactileActionButton`, `TactileTopSheen`, `tactileReliefStyle`) e aplicado de ponta a ponta nas telas e listas do aplicativo: cartões de livros nos posts da Comunidade (`Geral`/`Seguindo` em `src/components/community.tsx` e `Meu histórico` em `app/(tabs)/activity.tsx`, com estrelas douradas e coração terracota nos favoritos), anexo de cantinho e cartões de privacidade (`app/community.tsx`), resumo da sessão (`app/reading-session.tsx`), detalhes do livro (`app/book-progress.tsx`), detalhes do autor (`app/author.tsx`), insights (`app/reading-insights.tsx`, `ReadingRhythmCard`, `GenreSpinesCard`), metas (`src/components/reading-goal-summary.tsx`), cartões de marcos/mimos e métricas do perfil (`src/components/sticker-picker.tsx`, `app/(tabs)/profile/index.tsx`), notas do diário (`app/(tabs)/diary/index.tsx`), configurações (`app/settings.tsx`), conta (`app/account.tsx`) e notificações (`app/notifications.tsx`).
- 2026-12-13 · Memórias usam os seis papéis claros de `getReadingNotePalette` em todos os temas. Texto, metadados, estrela e marca de seleção usam a tinta do papel. As folhas de opções seguem o tema do aplicativo. As cores persistidas identificam a escolha original no Diário, nas coleções, no histórico do livro, no compartilhamento e na retrospectiva.

- 2026-12-13 · Criada a subpage do **Beta Android (`/android`)** em `landing/android.html` com rewrite em `landing/vercel.json`, integrada ao Supabase via tabela `android_beta_waitlist` (RLS fechada para chaves públicas) e Edge Function `android-beta-waitlist` (lista aberta, idempotente para e-mails já cadastrados e encerrável via `ANDROID_BETA_CLOSED=true`). Segue a linguagem editorial da LP (`--ink` + cartão `--paper` com botão primário `--terra` de 56px, passos `01`–`03` sobre `--cream`, prévia 3D sobre `--paper`, FAQ e fechamento em `--sage` com Niko) e conecta os selos Google Play e o rodapé da página principal (`landing/index.html`) diretamente a `/android`.
- 2026-12-13 · Refinamento de `/android` alinhado ao novo design do app (`src/theme.ts` + `.impeccable/design.json`) e regras Impeccable: alternância interativa **Dia / Noite** em toda a página (`#191717` / `#292523` / `#E9AE7C` / `#F8EFE0` na noite e `#F6EFE5` / `#FAF5EE` / `#8C3F2B` / `#32251F` no dia), hero em grade assimétrica com palco 3D da sala de leitura + pilha de livros + Niko e coreografia de entrada `cubic-bezier(0.16, 1, 0.3, 1)` (respeitando `prefers-reduced-motion`), sem eyebrow/kicker acima do `h1`, sem numeração `01/02/03` e sem grade de 3 cartões iguais (substituídos por trilha editorial e pilares assimétricos separados por filetes).
- 2026-12-13 · `/android` fixada no **modo claro atual do app** (`PrimaryButton` em tinta cacau `#32251F` com texto branco, campo em `#EFE6D8`, superfícies creme `#F6EFE5` e papel `#FAF5EE`, destaques/links/foco em sálvia escuro `#536149`), removendo completamente o terracota e o seletor Dia/Noite.
- 2026-12-14 · Aprovada e aplicada a **Opção A · Bandeja de Papel & Lacre** no pacote base compartilhado de interface (`SegmentedTabs`, `PrimaryButton`, `ScreenHeader`/`ScreenBackButton`, `AppTextInput`/`FieldError`, `LibrarySheet` e `AppDialog`, além do alinhamento de `terracotta` em `surfaceTheme` de `src/components/area-theme.ts` e margem lateral nas telas `app/sticker-rewards.tsx` e `app/community.tsx`), preservando `NooklyTabBar` intacta. Todos os controles base agora respondem ao tema ativo em `useAppTheme()` com camadas táteis de papel, relevo sutil de lacre e fios editoriais.
- 2026-12-14 · Refinados o Diário e as folhas de edição de memória e coleções: removido o botão legado `✨ Stickers` do cabeçalho do Diário (`app/(tabs)/diary/index.tsx`); conectado o botão de voltar de `Editar/Nova memória` (`app/diary/note.tsx` + `src/components/screen-header.tsx`) ao tema ativo do app preservando o título na tinta da folha; harmonizada a barra inferior do editor com `<PrimaryButton>` na tinta do papel e botões táteis de `Stickers` (com miniatura ou `shapes-outline` no lugar de `sparkles`) e `Detalhes` com indicador discreto; e redesenhadas as sheets **Detalhes da memória** (`src/components/diary-entry-form.tsx`) e **Nova coleção / Editar coleção** (`src/components/diary-collection-editor.tsx`) usando `TactileCard`, cabeçalhos sans-serif (`Two-Voice Rule`), prévia ao vivo da pasta com seletor segmentado para posição do sticker, cápsula integrada de tags/coleção e `<PrimaryButton>` fixo no rodapé.
- 2026-12-14 · Eliminado o artefato nos cantos inferiores laterais dos cards e botões táteis (`src/components/tactile-card.tsx`, `src/components/primary-button.tsx`, `src/components/screen-header.tsx`, `src/components/diary-entry-form.tsx` e `app/(tabs)/diary/index.tsx`): substituído o `borderBottomWidth: 2/2.5` + `TactileTopSheen` reto por borda hairline uniforme e `boxShadow` multi-camada com `inset` superior/inferior curvos acompanhando `borderCurve: 'continuous'`. Também atualizadas as pastas de coleções (`READING_FOLDER_COLORS` em `src/utils/reading-note.ts`, `extraColors` e `FolderCover` em `src/components/diary-collection-editor.tsx`) com tons mais vívidos, folhas luminosas por tema com micro-linhas de pauta e relevo em camadas.
- 2026-12-14 · O recadastro em `/android` recupera a preferência no mesmo navegador pelo token de sessão; em outro navegador, apenas confirma que o endereço já está inscrito, sem revelar @, emitir link ou enviar email automático. Convites do Beta por email serão enviados manualmente, a pedido de Jean, após inclusão dos destinatários na lista de testadores.
- 2026-12-14 · Redesign da Biblioteca e correção da vela (`app/(tabs)/books/index.tsx`, `src/components/books/appearance-dock.tsx`, `src/components/books/shelf-props.tsx`, `src/hooks/use-library-appearance.ts`): dock de aparência refeita com pílulas táteis confortáveis em rolagem horizontal, botão de recolher, prévias maiores e controles espaçados em Luzes (sem `sparkles`); cabeçalho principal e barra de edição (`×` / `Aparência` / `✓`) atualizados para botões icônicos táteis com borda hairline + `inset boxShadow`; botão flutuante `+` em squircle tátil `54×54`; sheets **Adicionar livro** e **Renomear biblioteca** migradas para `<TactileCard>` + `<PrimaryButton>` incluindo acesso direto a **Importar biblioteca**; e vela desvinculada da iluminação global da sala (`hasActivatableLights` ignora `'candle'`), acendendo/apagando ao toque com chama Skia orgânica em 3 harmônicos, aura radial local suave e fio de fumaça ao apagar.
- 2026-12-14 · Refinamento de Comunidade e Notificações (`src/components/community.tsx`, `app/notifications.tsx`, `app/community.tsx`): removido o texto redundante `"Abrir perfil"` em `ProfileAttachment`, comprimindo a altura do anexo; corrigido o card `Comunidade` em `app/notifications.tsx` (cabeçalho com ícone, divisores e espaçamento uniforme entre seções e dias da semana); e movido o acesso às configurações de notificações da Central (`app/community.tsx`, `view === 'notifications'`) para botão tátil de engrenagem no `ScreenHeader`, mantendo divisores sutis entre avisos.
- 2026-12-14 · Redesign de Scanner, Minhas metas e Edição de meta (`app/book-scanner.tsx`, `src/utils/reading-goal.ts`, `src/components/reading-goal-summary.tsx`, `app/reading-goal.tsx`): Scanner e sheets atualizados para `TactileCard`, cabeçalho com botões squircle `42×42` + micro-ornamento, palco agrupado para as 4 faces, lista agrupada de ações com ícone + subtítulo, miniatura viva em **Dados do livro**, `LibrarySheet` em fundo `cream`/`bg` com `<PrimaryButton label="Concluir" />` fixado em `footer` para `details`/`appearance` e campos single-line com `height: 48` (corrigindo corte do placeholder em `Autor(a)`); **Minhas metas** elevada com anel Skia `92×92` + numeral Playfair `42px` + ritmo mensal sugerido + faixa de capas concluídas (`annualCompletedBooks`), pílulas táteis `Seg–Dom` e meta diária integrada sem caixas internas (ícone `star` no selo `Nookly+`); e tela de **Meta anual / Rotina de leitura** redesenhada com `<SegmentedTabs>` fora do card, stepper escultural aberto, barra horizontal de presets sem quebra desigual e 3 cards uniformes de frequência semanal.
- 2026-12-14 · Correção da busca e redesign da tela **Leitores** (`src/components/community-readers.tsx`, `app/community.tsx`): substituído o `TextInput` com padding vertical direto (que deslocava e cortava o placeholder no iOS Fabric) pela `ReaderSearchBar` tátil fixa no topo (`height: 48`, input sem padding vertical, botão limpar e spinner inline); adicionada faixa horizontal **Visitados recentemente** (até 6 perfis salvos por conta no `AsyncStorage`), cartões táteis (`ReaderDirectoryCard`) exibindo avatar/selo `Nookly+`, `@usuário`, tag `Privado` e prévia da bio em 2 linhas, cartão **Seu @ na comunidade** para compartilhar o `@` nativamente via `Share.share` (sem link 3D do hub), estado dedicado para conta desconectada e cartão tátil de erro/retentativa.
- 2026-12-14 · Deep links e compartilhamento de link para Perfil, Cantinho e Biblioteca (`src/utils/deep-links.ts`, `app/community.tsx`, `src/components/room/community-room.tsx`, `src/components/community-readers.tsx`, `src/components/profile-share-sheet.tsx`, `src/components/room/share-room-modal.tsx`, `src/components/books/share-library-modal.tsx`, `landing/open-app.html`): cadastradas rotas canônicas sob `/app/@usuario`, `/app/@usuario/room` e `/app/@usuario/library` (mapeadas internamente para `/community` com resolução por `handle`, fallback seguro de voltar e tela de login amigável para visitante deslogado); adicionados botões nativos de compartilhar link direto do app em Perfil, Leitores, Cantinho e Biblioteca; e atualizado `landing/open-app.html` com Open Graph e links de instalação iOS/Android.
- 2026-12-14 · Redesign das telas de Leitura expandida, Resumo da sessão e Registrar leitura (`app/reading-timer.tsx`, `src/components/session-page-review.tsx`, `app/reading-log.tsx`): **Leitura expandida** migrada para palco imersivo editorial com halo radial Skia derivado da capa, indicador pulsante (`Lendo agora` / `Leitura pausada`), progresso aberto abaixo da capa, cronômetro Playfair escultural aberto com pílula da meta diária quando ativa e dock inferior tátil para o polegar (`Memória` · `Pausar/Continuar` · `Finalizar`); **Resumo da sessão** e `SessionPageReview` estruturados em `TactileCard` com steppers squircle `48×48`, chips uniformes e `<PrimaryButton>` fixo no rodapé; e **Registrar leitura** unificada com `TactileCard`s em todas as seções (livro, páginas com squircles táteis, data, duração, observações e bloqueio de sessão) e `<PrimaryButton>` no rodapé.
- 2026-12-14 · Refinamento tátil da sheet **Anotação** em sessão (`src/components/reading-memory-sheet.tsx`): fundo ajustado para `cream`/`darkTheme.bg`, controles do cabeçalho (`×` e `Salvar`) e barra utilitária (`Página`, seletor de cor e favoritar) padronizados em squircles táteis `38px` (`borderRadius: 13`, `tactileReliefStyle`), e campo de texto + faixa de cores envolvidos em `TactileCard`s com marcador de cor do papel à esquerda e input de página sem padding vertical para evitar cortes no iOS.
- 2026-12-14 · Redesign completo do modo de personalização do **Cantinho** (`src/components/room/isometric-skia-scene.tsx`, `src/components/room/room-editor-panel.tsx`, `src/components/room/room-decor-catalog.tsx`, `src/components/room/room-customization-overlay.tsx`): barra superior flutuante limpa (`×`, `Desfazer | Refazer` + menu `__DEV__`, `✓` salvar no topo), dock inferior recolhido (`Na sala`, `Adicionar`, `Colecionáveis`, `Ambiente`), sheet expansível adaptada ao tema ativo claro/escuro (`cream`/`darkTheme.bg`), previews padronizados em 3D/altura fixa (`desk.webp`, `library-window.png`, `RoomPreviewStage` + `2:3` em `Pôster`), grade de `Colecionáveis` com `TactileCard` e filtros em `<MenuView>` nativo, e controle `Mover` lado a lado (`D-pad` tátil + giro `45°` / trocar parede / suporte).
- 2026-12-14 · Redesign da busca de **Memórias**, sheet **Filtrar memórias**, aba **Coleções** e página **Coleção** (`app/(tabs)/diary/index.tsx`, `app/(tabs)/diary/collection.tsx`, `src/components/diary-collection-editor.tsx`): busca tátil em `TextInput` sem padding vertical (`height: 48`, botão squircle de filtro ao lado com contador de filtros ativos + faixa horizontal de chips removíveis), sheet de filtros em `cream`/`darkTheme.bg` com `TactileCard`s agrupados, toggle de favoritas, período `De`/`Até` e rodapé fixo com `Limpar` + `<PrimaryButton>`; cards táteis na aba Coleções com `CollectionOptionsMenu` em `<MenuView>` nativo iOS/Android com ícones (`Editar nome e capa`, `Nova memória`, `Excluir coleção`); e detalhe da Coleção com hero em `TactileCard`, `<ReadingEmptyState>` nos estados vazio/indisponível e cards completos de memórias com botão flutuante `+ Nova memória`.
- 2026-12-14 · Redesign da família de diálogos de eventos, marcos, convites e liberações no padrão **Ex-Líbris Tátil** (`src/components/celebrations/event-dialog-chrome.tsx`, `src/components/celebrations/special-event-modal.tsx`, `src/components/celebrations/milestone-reward-modal.tsx`, `src/components/wrapped/monthly-wrapped-launch-dialog.tsx`, `src/components/christmas-gift-sheet.tsx`, `src/components/plus-pending-release.tsx`): cabeçalho em Skia medido dinamicamente via `onLayout` (`ExLibrisPosterBackdrop`, eliminando o corte horizontal de `HEADER_HEIGHT` fixo), corpo com `TactileCard`, `tactileReliefStyle`, `<PrimaryButton>`, squircles táteis de fechar (`36×36`, raio `12`), vitrine adaptativa para 1/2/3/4+ itens e alerta de erro inline (`DialogInlineError`).
- 2026-12-14 · Upgrade de todas as animações de revelação e desbloqueio para **Luz de Ateliê & Ex-Líbris** a 60fps em Skia + Reanimated (`src/components/celebrations/unlock-reveal-stage.tsx`, `src/components/celebrations/plus-unlock.tsx`, `src/components/room/collection-unlock.tsx`, `src/components/celebrations/book-celebration-stage.tsx`, `app/book-reward.tsx`): antecipação de ~1,05s com foco radial, anel Ex-Líbris sendo traçado e 12 partículas finas de poeira literária; eclosão com onda concêntrica dupla, halo luminoso radial, 20 partículas orgânicas (diamantes e pontos de tinta/ouro) e brilho especular diagonal cruzando a arte; `PlusUnlock` unificado no `UnlockRevealStage`; `CollectionUnlock` e `BookCelebrationStage` com palco Skia atualizado e zero `Ionicons name="sparkles"`; e hubs `__DEV__` atualizados (`src/components/celebrations/dev-rewards-preview.tsx`, `app/collection-unlock-preview.tsx`).
- 2026-12-14 · Redesign do **Diário do livro**, **Detalhe do livro** e **Compartilhar diário** no padrão **Caderno Editorial Vivo** (`app/book-journal.tsx`, `app/book-progress.tsx`, `src/components/books/share-book-journal-modal.tsx`, `src/components/primary-button.tsx`): `PrimaryButton` ganhou prop opcional `icon`; `Diário do livro` ganhou hero de jornada em `<TactileCard>` com lavagem radial Skia da capa, faixa de métricas (Sessões · Tempo lido · Memórias), filtros `<SegmentedTabs>` (`Tudo` · `Memórias` · `Sessões`) com ordenação alternável, meses com capitalização correta (`Novembro de 2026`), timeline tátil (sessões em `<TactileCard>`, memórias preservando os 6 papéis de `getReadingNotePalette` e stickers) e barra inferior fixa (`+ Nova memória` + `Sessão`); `Detalhe do livro` ganhou cabeçalho em squircles táteis, `<PrimaryButton>` + `<TactileActionButton>`s, o **Cartão Vivo "Diário do livro"** em destaque logo após o progresso (com resumo, prévia do último registro e compartilhamento direto em Story) e unificação de `Sua avaliação`, `Detalhes`, `Comunidade`, `Estado da leitura` e `Total de páginas` em superfícies táteis; e `ShareBookJournalModal` alinhada com fundo `cream`/`bg`, grupo `<TactileCard>`, ícone `shapes` (sem `sparkles`) e `<PrimaryButton>` fixo no `footer`.
- 2026-12-15 · Criado o contraponto calmo **Folha Lisa** (`PaperSurface` e `paperSurfaceStyle` em `src/components/paper-surface.tsx`) para equilibrar o relevo visual sem alterar `TactileCard`, `TactileActionButton`, `PrimaryButton` ou controles interativos táteis. Aplicado no pacote piloto de 4 telas: **Configurações** (`app/settings.tsx`, grupos de navegação), **Conta** (`app/account.tsx`, mantendo o cartão de identidade/hero em relevo e os blocos de benefícios, status, conflito e ações em `paperSurfaceStyle`), **Detalhe do livro** (`app/book-progress.tsx`, preservando `Diário do livro` em `TactileCard` e movendo coleção, progresso, avaliação, detalhes/sinopse e avaliações da comunidade para `PaperSurface`) e **Registrar leitura** (`app/reading-log.tsx`, preservando o cartão do livro, steppers, pílulas e `PrimaryButton` em relevo e movendo as seções de formulário para `PaperSurface`).
- 2026-12-15 · Expandida a hierarquia de **Folha Lisa (`PaperSurface` / `paperSurfaceStyle`)** mantendo relevo intacto apenas nos protagonistas e controles interativos: **Detalhe do livro** (`app/book-progress.tsx`: removidos relevos internos em emblemas estáticos e na prévia de nota do Diário do livro), **Planos de leitura** (`src/components/reading-plans.tsx`, `app/reading-plan.tsx`), **Comunidade, Atividade e Notificações** (`src/components/community.tsx`, `app/(tabs)/activity.tsx`, `app/community.tsx`, `src/components/community-readers.tsx`, `app/notifications.tsx`), **Autor** (`app/author.tsx`, mantendo resumo do topo em relevo), **Diário do livro, Sessão e Conclusão** (`app/book-journal.tsx`, `app/reading-session.tsx`, `app/book-completion-activity.tsx`, mantendo os respectivos cards heróis em relevo), **Insights e Metas** (`app/reading-insights.tsx`, `src/components/insights/genre-spines-card.tsx`, `src/components/insights/reading-rhythm-card.tsx`, `app/reading-goal.tsx`, `src/components/reading-goal-summary.tsx`, preservando meta anual, steppers e pílulas `Seg–Dom` em relevo), **Scanner** (`app/book-scanner.tsx`, preservando o palco de 4 faces em relevo) e **Diário / Coleção** (`app/(tabs)/diary/index.tsx`, `app/(tabs)/diary/collection.tsx`, preservando hero da coleção, busca, filtros e chips em relevo).
- 2026-12-15 · Calibragem após revisão visual em dispositivo: refinada a borda de `PaperSurface` / `paperSurfaceStyle` (`src/components/paper-surface.tsx`) de `1pt` para `StyleSheet.hairlineWidth`, eliminando o aspecto pesado nas folhas planas; e restaurado o relevo compacto (`TactileCard compact` / `tactileReliefStyle(..., { compact: true })`) nos cards clicáveis soltos em canvas aberto (anexos de livro em `src/components/community.tsx` e `app/(tabs)/activity.tsx`, `ReaderDirectoryCard` em `src/components/community-readers.tsx`, notas e pastas em `app/(tabs)/diary/index.tsx` e `app/(tabs)/diary/collection.tsx`, e entradas da timeline em `app/book-journal.tsx` mantendo os emblemas internos planos), preservando `PaperSurface` nas listas estruturais, configurações, blocos passivos de leitura/gráficos e contêineres de formulário.
- 2026-12-16 · Evolução do modo personalizado pela capa no compartilhamento e publicação de sessões (**Opção A · Atmosfera da Capa** em `src/components/session-themes.tsx`, `app/reading-session.tsx` e `src/components/community.tsx`): `SessionThemes` trocou as bolinhas anônimas por pílulas rotuladas (respeitando a Regra de 2 Camadas — pílula ativa em relevo tátil e inativas planas com `hairlineWidth`), destacando `"Da capa"` com a miniatura viva da própria capa do livro (original ou escaneada via `useBookCoverUri`, com fallback de mini-livro na `coverColor`); criado `CoverAtmosphereBackdrop` com gradiente tonal multi-stop, capa ampliada desfocada (`blurRadius`), véu calibrado para contraste AA e halo no pigmento do livro aplicado nos formatos `Story`, `Card` e moldura `Horizontal`; e suavizada a transição da capa em `ActivityBookCard` (bleed lateral mais amplo de `44%` com gradiente contínuo sem corte seco).
- 2026-12-16 · Meu histórico preserva a paleta de sessões e conclusões. Conclusões usam Story, Card e Horizontal com amostras de tema e a opção Da capa. A publicação na comunidade exige escolha explícita e prévia.
- 2026-12-16 · Compartilhar leitura exibe “Lendo” no feed. A exportação de imagens permanece nos fluxos próprios do Diário e da conclusão. As opções de publicação usam o mesmo switch alinhado ao texto.
- 2026-12-16 · Compartilhar leitura acompanha a altura da prévia. Os cards de atividade usam capas de 68 × 102 em todos os temas. O Diário mantém ordem e seleção de registros apenas para imagens em Story e Card.
- 2026-12-16 · A escolha de perfil público ou privado depende da conta autenticada e do perfil da Comunidade. Em caso de falha ou demora ao carregar o perfil, oferecer nova tentativa. A biblioteca e o cantinho aguardam a sincronização. Conflitos de backup são resolvidos em Conta.
- 2026-12-16 · Na visita ao cantinho, Seguir e o coração ficam acima da Biblioteca ou junto à margem segura quando a estante está oculta. Seguir sai após a confirmação. O dono não vê as duas ações. As prévias públicas mostram nome e @ à esquerda. À direita, o perfil destaca a leitura ativa da biblioteca pública sobre a capa desfocada. O cantinho usa a captura completa e as cores do jardim no momento do compartilhamento. Sem imagem, entram os livros ilustrados ou o Niko.
- 2026-12-16 · Compartilhar cantinho e biblioteca segue o perfil. A sheet ocupa 98% da área segura. A prévia preserva a proporção de Story ou Feed no espaço medido entre controles e rodapé fixo. Enviar link e Copiar resumo usam botões secundários.
- 2026-12-16 · No perfil visitado, “Segue você” acompanha o @ em um selo discreto quando a pessoa segue o visitante, mesmo se o vínculo for mútuo.
