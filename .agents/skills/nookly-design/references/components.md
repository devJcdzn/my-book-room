# Catálogo de Componentes Compartilhados

Use sempre os componentes existentes abaixo antes de criar estilos locais. Todos devem consumir o tema via `useAppTheme()` (ou receber overrides explícitos quando renderizados sobre superfícies especiais como a Biblioteca).

---

## 1. Superfícies: `TactileCard` vs. `PaperSurface`

### `TactileCard` · `tactileReliefStyle` · `TactileActionButton`
Fonte: [src/components/tactile-card.tsx](../../../../src/components/tactile-card.tsx)

- **Quando usar:**
  - 1–2 cards protagonistas por tela (ex.: `Diário do livro` em `book-progress.tsx`, card do livro em `reading-log.tsx`, resumo no topo de `author.tsx`, meta anual em `reading-goal-summary.tsx`, hero de `book-journal.tsx`, `reading-session.tsx`, `book-completion-activity.tsx`).
  - Cards clicáveis soltos em canvas aberto (anexos de livro na Comunidade e *Meu histórico*, `ReaderDirectoryCard`, notas e pastas do Diário/Coleção, entradas da timeline do Diário do livro).
  - Controles compactos individuais (`tactileReliefStyle(isNight, { borderColor, compact: true })`): steppers `-`/`+`, selects, pílulas `Seg–Dom`, chips removíveis e barras de busca.
- **Anatomia do relevo (`boxShadow` multi-camada sem `borderBottomWidth`):**
  1. Brilho superior interno: `inset 0 1px 0` (`rgba(255,255,255,0.65)` dia / `0.12` noite).
  2. Chanfro inferior interno: `inset 0 -(compact ? 2 : 2.5)px 0` (`rgba(50,37,31,0.14)` dia / `rgba(0,0,0,0.38)` noite).
  3. Sombra externa suave (omitida com `flatShadow: true`): `0 4px 12px rgba(32,20,14,0.08)` dia / `0 6px 16px rgba(0,0,0,0.24)` noite.
  - Borda: `StyleSheet.hairlineWidth` com `borderCurve: 'continuous'` e `overflow: 'hidden'` (ou `allowOverflow: true`).
- **`TactileActionButton`:** botão secundário de largura igual (`flex: 1, minHeight: 50, borderRadius: 15`) com ícone + label em `surface`, borda `palette.border` e chanfro que comprime ao pressionar (`-2 -> -0.5`, `translateY: 1.5`, `opacity: 0.9`).

### `PaperSurface` · `paperSurfaceStyle`
Fonte: [src/components/paper-surface.tsx](../../../../src/components/paper-surface.tsx)

- **Quando usar:**
  - Listas agrupadas utilitárias (`settings.tsx`, `account.tsx`, `notifications.tsx`, privacidade e Wrappeds em `community.tsx`).
  - Painéis informativos/gráficos passivos (coleção, progresso, `Sua avaliação`, `Detalhes`/sinopse, avaliações da comunidade, `author.tsx`, `reading-insights.tsx`, `GenreSpinesCard`, `ReadingRhythmCard`).
  - **Todo contêiner de formulário ou seção que envolva controles táteis** (`reading-log.tsx`, `reading-goal.tsx`, `reading-plan.tsx`, `book-scanner.tsx`, sheet de filtros do Diário, `OwnHandleShareCard`, `ReadingPlans`).
- **Anatomia:** `backgroundColor` (`colors.paper` / `darkTheme.surface`), `radius = 20`, `borderCurve: 'continuous'`, `overflow: 'hidden'`, **`borderWidth: StyleSheet.hairlineWidth`** — zero brilho, zero chanfro, zero sombra.

---

## 2. Botões (`PrimaryButton`)
Fonte: [src/components/primary-button.tsx](../../../../src/components/primary-button.tsx)

- **Props:** `label`, `icon?`, `iconSize = 17`, `loading = false`, `tone = 'primary' | 'secondary'`, `isNight?`, `backgroundColor?`, `textColor?`, `disabled?`.
- **Cores reativas ao tema:**
  - `primary`: `darkTheme.primary` (noite) · `palette ? colors.terracotta : colors.ink` (dia), texto `darkTheme.actionText` / `colors.white`.
  - `secondary`: `darkTheme.selection` (noite) · `colors.paper` com camada `colors.terracottaSoft` (dia), texto `darkTheme.selectionText` / `colors.terracottaDark`.
- **Relevo & estados:** `minHeight: 48`, `borderRadius: 15`, `borderCurve: 'continuous'`, `boxShadow` com brilho superior `1px` no primário e chanfro inferior (`-2 -> -0.5` ao pressionar + `translateY: 1.5`, `opacity: 0.9`). `loading` exibe `<ActivityIndicator size="small" />` sem encolher; `disabled` aplica `opacity: 0.45` e remove o relevo.

---

## 3. Navegação & Cabeçalhos

### `SegmentedTabs` (Bandeja de Papel)
Fonte: [src/components/segmented-tabs.tsx](../../../../src/components/segmented-tabs.tsx)

- **Props:** `items` (`{ id, label, accessibilityLabel?, icon? }`), `selected`, `onSelect`, `isNight`, `style?`, `stacked?`, `accentColor?`, `mutedColor?`, `borderColor?`.
- **Visual:** bandeja externa (`borderRadius: 18`, `padding: 4`, `softFill` / `surfaceElevated`, borda hairline) + cartão indicador deslizante (`borderRadius: 14`, `paper` / `surface`, sombra leve).
- **Regras:** `fontWeight: '600'` fixo em todos os segmentos (`numberOfLines={1}`, `adjustsFontSizeToFit`, `minimumFontScale={0.85}`). Em telas sem `paddingHorizontal` no contêiner pai (como `sticker-rewards.tsx` e `community.tsx`), passe `style={{ marginHorizontal: 20, marginBottom: 8 }}` para alinhar com o `ScreenHeader`.

### `ScreenHeader` & `ScreenBackButton`
Fonte: [src/components/screen-header.tsx](../../../../src/components/screen-header.tsx)

- **Props (`ScreenHeader`):** `title`, `isNight`, `onBack`, `right?`, `rightWidth?`, `compactTop?`, `backPalette?`, `titleColor?`, `ornamentColor?`.
- **Visual:** `ScreenBackButton` em squircle `44×44` (`borderRadius: 14`, `boxShadow` com brilho superior e chanfro `-2 -> -0.5` + `translateY: 1` ao toque). O título usa `Playfair Display` `24px` centralizado com ornamento editorial sutil abaixo (`20px` hairline · ponto `4×4` no acento · `20px` hairline).

### `NooklyTabBar`
Fonte: [app/(tabs)/_layout.tsx](../../../../app/(tabs)/_layout.tsx)

- Dock inferior flutuante com fita de marcador de página em Skia (`Path` + `LinearGradient` + `Shadow`), oculta automaticamente quando há rota aninhada ativa, edição da biblioteca/sala, sessão ativa ou teclado aberto. **Não modificar sem pedido explícito.**

---

## 4. Campos de Texto (`AppTextInput` & `FieldError`)
Fonte: [src/components/app-text-input.tsx](../../../../src/components/app-text-input.tsx)

- **`useFormFieldStyles`:** `field` em `colors.paper` (`darkTheme.inputBg` à noite), `borderRadius: 14`, `borderWidth: 1`, `minHeight: 50`, `paddingHorizontal: 14`.
- **Foco e Erro:** quando o estilo possui borda (`borderWidth` ou `borderBottomWidth`), aplica borda `accent`/`danger` e halo `boxShadow: '0 0 0 3px ...'`.
- **Regra iOS Fabric:** inputs `singleLine` mantêm `paddingVertical: 0, paddingTop: 0, paddingBottom: 0` no iOS (`UITextField` centraliza nativamente; padding vertical corta ou desloca o placeholder).
- **`FieldError`:** exibe `Ionicons name="alert-circle-outline"` (`14px`) + mensagem com `accessibilityRole="alert"` e `accessibilityLiveRegion="polite"`.

---

## 5. Folhas, Diálogos e Menus Nativos

### `LibrarySheet` & `TransitionModal`
Fontes: [src/components/library-sheet.tsx](../../../../src/components/library-sheet.tsx) · [src/components/transition-modal.tsx](../../../../src/components/transition-modal.tsx)

- **Anatomia:** topo `borderTopLeftRadius: 24`, `borderTopRightRadius: 24`, `maxHeight: '88%'`, grabber `40×4` tingido no acento (`terracotta` / `darkTheme.accent`, `opacity: 0.48`), título `Playfair Display` `25px` (ou `20px` centralizado com `headerAction`), botão fechar em squircle `36×36` (`borderRadius: 12`, `hitSlop={6}`, `softFill`/`surfaceElevated`) e divisor hairline abaixo do cabeçalho.
- **Scroll & Rodapé:** use `hasForm` ou `height` para habilitar `FormScrollView` interno; use `footer` para fixar o `<PrimaryButton>` acima da área segura; sempre use `TransitionModal` (`sheet` para fade suave de fundo).

### `AppDialog` (`showAlert` / `showMenu`)
Fonte: [src/components/app-dialog.tsx](../../../../src/components/app-dialog.tsx)

- Cartão central (`maxWidth: 352`, `borderRadius: 24`), sombra elevada, cabeçalho (`title` em Playfair + `message`) separado das ações por fio hairline. Ação principal ou destrutiva usa relevo tátil (`borderBottomWidth: 2` em `styles` ou botão `14px`), ação `cancel` usa superfície calma (`softFill` / `surfaceElevated`), e item selecionado em `showMenu` usa `terracottaSoft` / `selection` + `checkmark`.

### Menus Nativos (`@expo/ui/community/menu`)
Exemplos: [app/(tabs)/activity.tsx](../../../../app/(tabs)/activity.tsx) · [src/components/community.tsx](../../../../src/components/community.tsx) · [app/book-progress.tsx](../../../../app/book-progress.tsx) · [src/components/diary-collection-editor.tsx](../../../../src/components/diary-collection-editor.tsx)

- Prefira `<MenuView>` nativo para menus contextuais e seletores compactos de cabeçalho.
- **Ícones multiplataforma:** use SF Symbols no iOS e gere `ImageSource` em cache via `Ionicons.getImageSource(iconName, 24, 'black')` para Android (`useAndroidMenuIcons()`). Nunca envolva `<MenuView>` dentro de `<Pressable>` — mantenha-o como irmão direto para não interceptar toques.

---

## 6. Modais Temáticos & Feedbacks

- **Família Ex-Líbris Tátil:** [src/components/celebrations/event-dialog-chrome.tsx](../../../../src/components/celebrations/event-dialog-chrome.tsx) (`ExLibrisPosterBackdrop` em Skia medido via `onLayout`, `TactileCloseButton`, `DialogInlineError`) — base para `SpecialEventModal`, `MilestoneRewardModal`, `MonthlyWrappedLaunchDialog`, `ChristmasGiftSheet` e `PlusPendingRelease`.
- **`ReadingEmptyState`:** [src/components/reading-empty-state.tsx](../../../../src/components/reading-empty-state.tsx) — cartão `22px` com medalhão `78×78` flanqueado por fios, título Playfair `22px`, descrição e botão pílula (ou fleuron quando não há ação).
- **`SaveFeedback`:** [src/components/save-feedback.tsx](../../../../src/components/save-feedback.tsx) — banner no topo (`insets.top + 8`), auto-dispensa em `2800ms` (ou persistente com `Tentar novamente` quando `retry` é passado) e `AccessibilityInfo.announceForAccessibility` no iOS.

---

## 7. Livros, Pastas e Cartões de Compartilhamento

- **`BookCover`:** [src/components/book-cover.tsx](../../../../src/components/book-cover.tsx) — prioriza foto escaneada (`artwork.faces.cover`) com `contentFit="contain"`, depois `coverUrl` adaptativa por tamanho em `PixelRatio` e fallback `isbnCover`.
- **`BookCard`:** [src/components/book-card.tsx](../../../../src/components/book-card.tsx) — card de estante/lista com sombra sutil (`0 2px 8px rgba(50,37,31,0.04)`), capa `64px` com marcador, progresso e steppers `-10`/`+10` (`44×44`).
- **Pastas (`FolderCover`) e Memórias:** 6 papéis fixos claros (`getReadingNotePalette`); pastas em [src/components/diary-collection-editor.tsx](../../../../src/components/diary-collection-editor.tsx) com pauta interna e posição configurável de sticker.
- **Compartilhamento:** prévia 1:1 com dimensões reais da exportação (`Story 320×569` / `Card 320×400`), `SegmentedTabs` + 3 pílulas de tema independentes do app (`Do app` / `Papel` / `Noite`), `<PrimaryButton>` no rodapé e [NooklyWatermark](../../../../src/components/nookly-watermark.tsx) (`showDomain`).
