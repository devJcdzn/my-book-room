# Animações, Gestos, Hápticos, Teclado e Acessibilidade

---

## 1. Sistema de Animações (`react-native-reanimated` 4.5 + Skia)

### Convenções técnicas obrigatórias
- **API Reanimated v4:** use `.get()` e `.set()` em `SharedValue` (ex.: `position.set(withSpring(...))`, `progress.get()`).
- **Reduzir Movimento:** toda animação Reanimated deve passar `reduceMotion: ReduceMotion.System`; animações Skia/complexas devem ler `useReducedMotion()` (ou `AccessibilityInfo.isReduceMotionEnabled()`) para saltar direto para o estado final sem loops ou cortes abruptos.
- **Cancelamento:** limpe animações contínuas (`withRepeat`) no cleanup do `useEffect` com `cancelAnimation(sv)`.

### Catálogo de curvas e timings do Nookly

| Contexto | Implementação | Parâmetros exatos |
|---|---|---|
| **Troca de aba / conteúdo** (`activity.tsx`, `diary/index.tsx`, `sticker-rewards.tsx`) | `Animated.View` `entering` | `FadeIn.duration(90..110).reduceMotion(ReduceMotion.System)` |
| **Indicador de `SegmentedTabs`** | `useDerivedValue` + `withTiming` | `duration: 170`, `easing: Easing.out(Easing.cubic)`, `ReduceMotion.System` |
| **Fita da `NooklyTabBar`** | `withSpring` | `stiffness: 640, damping: 48, overshootClamping: true` |
| **Ocultar `NooklyTabBar` (teclado/editor)** | `withTiming` | `130ms` (ocultar) / `160ms` (revelar), `Easing.out(Easing.cubic)` |
| **`TransitionModal` (`SheetModal`)** | `withTiming` + `scheduleOnRN` | Entrada `200ms` (`Easing.out(Easing.cubic)`), saída `165ms` (`Easing.in(Easing.cubic)`), `0ms` se `reduceMotion` |
| **Entrada de card em lista** (`BookCard`) | `FadeInUp` + `LinearTransition` | `FadeInUp.delay(index * 35).duration(200)`, `LinearTransition.duration(180)` |
| **Câmera 3D da Sala** (`isometric-skia-scene.tsx`) | `withSpring` / `withTiming` | Reset `stiffness: 250..300, damping: 30..32, overshootClamping: true`; foco `stiffness: 175, damping: 28`; reset painel `240ms`, `Easing.bezier(0.77, 0, 0.175, 1)` |
| **Palco de Revelação 60fps** (`UnlockRevealStage` — *Luz de Ateliê & Ex-Líbris*) | Reanimated + `@shopify/react-native-skia` | **Ato 1 (1050ms):** 12 partículas de poeira + anel Ex-Líbris traçado + silhueta comprimindo; **Ato 2:** corte `100ms`, salto `withSpring({ damping: 11, stiffness: 185, mass: 0.74 })`, onda concêntrica dupla, 20 partículas (diamantes/pontos), brilho especular diagonal; **Ato 3 (460ms):** pausa solo + 6 brilhos assimétricos |
| **Cordinha da luminária** (`light-pull-cord.tsx`) | `withSequence` + `withSpring` | Puxão `95ms -> 190ms` + balanço elástico `damping: 4.6..4.8, stiffness: 112, mass: 0.9` |

---

## 2. Gestos (`react-native-gesture-handler`)

Sempre use `Gesture` + `GestureDetector` compondo gestos explicitamente para não conflitar com `ScrollView` pai:

1. **Sala 3D (`src/components/room/isometric-skia-scene.tsx`):**
   - `pan` (`maxPointers(1)`): move móvel quando em modo de edição/arraste ou faz pan da câmera limitado às bordas da sala (`cancelAnimation` no início).
   - `pinch` (`MIN_ZOOM..MAX_ZOOM`) + `rotate` (limitado a `±(π/4 - 0.05)`) em `Gesture.Simultaneous(pan, pinch, rotate)`, competindo com `tap` (`maxDistance(8)`) via `Gesture.Race(...)`.
2. **Avaliação por estrelas (`src/components/book-rating.tsx`):**
   - `drag = Gesture.Pan().activeOffsetX([-5, 5]).failOffsetY([-9, 9]).runOnJS(true)` (não sequestra scroll vertical) + `tap = Gesture.Tap().maxDistance(10).runOnJS(true)` em `Gesture.Race(drag, tap)` com passos de `0.5`.
3. **Dock de aparência da Biblioteca (`src/components/books/appearance-dock.tsx`):**
   - `Gesture.Pan().activeOffsetY([-10, 10])`: arraste vertical recolhe (`translationY > 24 || velocityY > 360`) ou expande (`translationY < -20 || velocityY < -360`).
4. **Cordinha de luz da Biblioteca (`src/components/books/light-pull-cord.tsx`):**
   - `Gesture.Exclusive(panGesture, tapGesture)`: `pan` vertical com resistência elástica progressiva após `CLICK_THRESHOLD` e impulso lateral baseado em `velocityX`.
5. **Prévia de Temas (`app/(tabs)/profile/index.tsx`):**
   - Gesto horizontal sincronizado com faixa de miniaturas visuais de todos os temas.
6. **Atualização por gesto (`app/(tabs)/activity.tsx`):**
   - `RefreshControl` nativo com `tintColor={accent}` e `colors={[accent]}`.

---

## 3. Interações e Hápticos (`expo-haptics`)

Dispare hápticos com proteção de plataforma (`if (process.env.EXPO_OS === 'ios')` ou `Platform.OS === 'ios'`):

- **Troca de seleção** (`SegmentedTabs`, `NooklyTabBar`, chips, switches, steppers de página, menus, seletor de tema): `void Haptics.selectionAsync()`.
- **Abertura / ação primária leve** (criar memória, abrir detalhes, confirmar conclusão): `void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)`.
- **Ação destrutiva ou alerta crítico** (remover livro): `void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)`.
- **Feedback visual ao pressionar (`Pressable`):**
  - Controles em relevo (`PrimaryButton`, `TactileActionButton`, `ScreenBackButton`): `transform: [{ translateY: 1..1.5 }]`, compressão do chanfro `boxShadow` (`-2 -> -0.5`) e `opacity: 0.78..0.92`.
  - Linhas planas / links: `controls.buttonPressed` (`opacity: 0.76`).

---

## 4. Teclado e Ergonomia de Formulários

- **Scroll de formulário:** use sempre [FormScrollView](../../../../src/components/form-scroll-view.tsx) em vez de `ScrollView` puro quando houver inputs. Ele fornece `FormFocusContext` para `AppTextInput` rolar automaticamente o campo focado acima do teclado (`keyboardShouldPersistTaps="handled"`, `keyboardDismissMode="on-drag"`).
- **Inputs single-line no iOS:** use `AppTextInput` (que zera `paddingVertical` no iOS) ou fixe altura explícita sem padding vertical excessivo para evitar corte de placeholder no iOS Fabric.
- **KeyboardAvoidingView + Rodapé fixo:** em formulários e sheets (`reading-log.tsx`, `book-scanner.tsx`, `reading-memory-sheet.tsx`), mantenha a barra de ação / `<PrimaryButton>` ancorada acima de `insets.bottom` e do teclado (ou recolhida durante rolagem quando especificado pela tela).

---

## 5. Acessibilidade e Responsividade

- **Papéis semânticos:** títulos com `accessibilityRole="header"`, ações com `"button"`, abas com `"tab"` e container `"tablist"` + `accessibilityState={{ selected }}`, sliders/estrelas com `"adjustable"` + `accessibilityActions`, barras de progresso com `"progressbar"` + `accessibilityValue`, erros com `accessibilityRole="alert"` e `accessibilityLiveRegion="polite"`.
- **Ícones decorativos:** marque `accessible={false}` em todo `<Ionicons>` ou `<Image>` puramente ilustrativo dentro de botões/cards que já tenham `accessibilityLabel`.
- **Alvos de toque:** mínimo `44×44` pontos (use `controls.iconButton` ou `hitSlop` quando o ícone visual for `36×36`).
- **Fonte ampliada e telas estreitas (`useWindowDimensions`):**
  - Grids de 2 colunas (como Diário e Colecionáveis) colapsam para 1 coluna quando `width < 360 || fontScale > 1.2`.
  - Linhas de frequência/dias colapsam ou abreviam rótulos quando `fontScale > 1.25` (ex.: `reading-goal.tsx`, `reading-plan.tsx`, `notifications.tsx`).
  - Textos em abas/cabeçalhos usam `numberOfLines={1}` + `adjustsFontSizeToFit` (`minimumFontScale={0.85}`) sem truncamento destrutivo.
