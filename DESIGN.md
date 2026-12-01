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
