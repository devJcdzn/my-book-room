---
name: nookly-design
description: >-
  Define e aplica o sistema de design oficial do app Nookly (hierarquia tátil em duas camadas, tokens e temas, componentes compartilhados, animações Reanimated/Skia, gestos, hápticos, teclado e acessibilidade). Use sempre que criar, redesenhar, refatorar, revisar ou auditar telas, fluxos, modais, sheets, cards, botões, inputs ou interações no Nookly.
---

# Nookly Design System (`O cantinho de leitura`)

Skill oficial de interface do Nookly. Traduz a identidade editorial acolhedora do app — papel quente, tinta cacau, *Playfair Display* combinada com tipografia nativa, sala 3D isométrica e temas personalizáveis — em decisões consistentes de código e UI.

## Invariantes do produto

- **O que o Nookly é:** organiza a biblioteca física/pessoal do leitor, sessões, diário e cantinho 3D. **Nunca** dê a entender que o app fornece ou vende ebooks.
- **Idioma:** português brasileiro editorial natural, direto e humano.
- **Two-Voice Rule:** `typography.editorial` (`Playfair Display`) apenas em títulos de tela/seção, títulos de livros, citações e numerais esculturais; `typography.ui` (`System` / `sans-serif`) em controles, labels, formulários e metadados.
- **Intocáveis por padrão:** a tab bar inferior (`NooklyTabBar` em `app/(tabs)/_layout.tsx`) e o palco 3D isométrico (`src/components/room/isometric-skia-scene.tsx`) só devem ser alterados quando o usuário pedir explicitamente.
- **Ícones:** usar exclusivamente `@expo/vector-icons/Ionicons` (e `FontAwesome` apenas para marca Amazon quando já existente). Evitar `sparkles` em novas interfaces de UI (preferir `shapes-outline`, `star`, `book-outline`, `ticket-outline` ou arte dedicada).

## Regra de 2 Camadas (Relevo Tátil vs. Folha Lisa)

Para que botões e destaques nunca percam contraste visual por excesso de relevo, toda superfície do Nookly pertence a uma de duas camadas:

| Camada | Componentes / Helpers | Quando usar |
|---|---|---|
| **Camada Tátil (em relevo)** | `TactileCard`, `TactileActionButton`, `PrimaryButton`, `SegmentedTabs`, `ScreenBackButton`, `tactileReliefStyle` | 1–2 cards protagonistas por tela; botões e controles interativos específicos (selects, steppers `-`/`+`, pílulas de filtro/dia, barras de busca); **cards clicáveis soltos em canvas aberto** (anexos de livro na Comunidade e Meu histórico, `ReaderDirectoryCard`, notas e pastas do Diário, entradas da timeline do Diário do livro). |
| **Camada Calma (plana)** | `PaperSurface`, `paperSurfaceStyle` (`StyleSheet.hairlineWidth`, sem brilho, chanfro ou sombra) | Listas agrupadas utilitárias (Configurações, Conta, Notificações, Privacidade, Wrappeds por ano); blocos passivos de leitura, metadados e gráficos (Detalhes, Sinopse, Progresso, Avaliação, Autor, Insights); **contêineres de formulário que abrigam controles táteis** (Registrar leitura, Metas, Planos, Scanner, sheet de filtros). |

### Regras obrigatórias de superfície

1. **Nunca empilhar relevo dentro de relevo:** se um card contém `<PrimaryButton>`, `<TactileActionButton>`, steppers ou pílulas táteis, o contêiner externo **deve** ser `PaperSurface` (ou um protagonista com emblemas internos **planos**, como o card `Diário do livro` em `app/book-progress.tsx` e os cards da timeline em `app/book-journal.tsx`).
2. **Nunca usar `borderBottomWidth: 2` em cards/botões curvos:** causa artefatos nos cantos inferiores com `borderCurve: 'continuous'`. Use sempre `tactileReliefStyle` / `boxShadow` com `inset` curvo.
3. **Borda da `PaperSurface`:** sempre `StyleSheet.hairlineWidth` (nunca `borderWidth: 1` sólido), preservando leveza em temas claros e escuros.

## Processo de design e implementação

1. **Alinhar antes de codar:** leia [DESIGN.md](../../../DESIGN.md) e as referências desta skill pertinentes à tarefa. Para novas telas ou redesigns estruturais, siga também `using-craft` (`craft-explore` com quadro HTML comparativo em `explorations/<tema>/`, checagem visual via Chrome headless e remoção da pasta temporária após a aprovação).
2. **Temas por tokens:** consuma `useAppTheme()` ou `makeThemeStyles()` de `src/app-theme.ts` (ou `surfaceTheme` em `src/components/area-theme.ts` quando a área tiver paleta própria). Nunca use hex solto em telas ou componentes fora dos arquivos de tema.
3. **Matriz de estados:** cubra sempre normal, pressionado, foco, carregando (`ActivityIndicator` preservando dimensões), desabilitado, erro (`FieldError`) e vazio (`ReadingEmptyState`).
4. **Movimento, gestos e hápticos:** respeite `ReduceMotion.System` / `useReducedMotion()`, use Reanimated v4 (`.get()` / `.set()`), `GestureDetector` para arraste/pinça/avaliação e `Haptics` no iOS conforme o guia de interações.
5. **Documentar decisão:** atualize `DESIGN.md` (`## Decisions log` e seções impactadas) na mesma entrega.
6. **Verificar após a última edição:**
   - `npm run typecheck` (0 erros TypeScript)
   - `npm test` (inclui validação automática de contraste em `tests/app-theme.test.ts` e `tests/library-themes-and-share.test.ts`)
   - `npx eslint <arquivos modificados>` (0 erros/avisos)

## Referências detalhadas

Consulte conforme a necessidade da tarefa:
- **[Tokens, temas, tipografia e contraste](./references/tokens-and-themes.md)** — os 7 temas do app, paletas locais (`surfaceTheme`, `roomThemes`, `getReadingNotePalette`), Two-Voice Rule e geometria.
- **[Catálogo de componentes](./references/components.md)** — anatomia, props, variantes e regras de uso de todos os componentes compartilhados (relevo, folha lisa, botões, abas, inputs, sheets, diálogos, menus nativos e modais Ex-Líbris).
- **[Animações, gestos, hápticos e acessibilidade](./references/motion-gestures-interactions.md)** — timings Reanimated/Skia, composição de `GestureDetector`, teclado (`FormScrollView`), feedback tátil/háptico e checklist a11y.
