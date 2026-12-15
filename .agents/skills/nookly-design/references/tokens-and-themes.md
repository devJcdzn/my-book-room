# Tokens, Temas, Tipografia e Geometria

Fontes da verdade no código:
- [src/theme.ts](../../../../src/theme.ts) — tokens base (`colors`, `darkTheme`, `typography`, `radii`, `controls`, `getReadingNotePalette`).
- [src/profile-theme.ts](../../../../src/profile-theme.ts) — temas selecionáveis pelo leitor (`themeNames`, `profilePalette`, `profileIsDark`, `visibleTheme`).
- [src/app-theme.ts](../../../../src/app-theme.ts) — resolvedor `appTheme(id, night)`, `useAppTheme()`, `makeThemeStyles()`.
- [src/components/area-theme.ts](../../../../src/components/area-theme.ts) — `surfaceTheme(tokens)` e `roomThemes` (adaptação de superfícies locais como Biblioteca e Sala 3D).
- [src/utils/reading-session.ts](../../../../src/utils/reading-session.ts) — `getReadingControlsPalette(isNight, light, dark)` e `getReadingSessionPalette`.

---

## 1. Os 7 estados de tema do aplicativo

`useAppTheme()` retorna `{ id, isNight, colors, darkTheme, palette, reading }`:

| Tema (`ProfileTheme`) | Nome | Fundo (`bg` / `cream`) | Superfície (`surface` / `paper`) | Elevado (`raised` / `softFill`) | Tinta (`ink` / `text`) | Muted | Acento (`accent` / `terracotta`) | Linha (`line` / `border`) | Modo |
|---|---|---|---|---|---|---|---|---|---|
| `default` (Dia) | Padrão | `#F6EFE5` | `#FAF5EE` | `#EFE6D8` | `#32251F` | `#706359` | `#B65A3D` / `#8C3F2B` (texto) · Sálvia `#657457` / `#536149` | `#E3D7C7` | Claro |
| `default` (Noite) | Padrão | `#191717` | `#292523` | `#35302C` | `#F8EFE0` | `#B8A996` / `#D2C3B1` | `#E9AE7C` · Seleção `#344334` / `#DDEACB` | `#5D5147` | Escuro |
| `notebook` | Caderno | `#F9F1E2` | `#EFE4D1` | `#E6D9C1` | `#31281E` | `#685642` | `#465B3E` | `#D5C5A9` | Claro |
| `bound` | Encadernado | `#411E28` | `#5C2C38` | `#703946` | `#FFF2DA` | `#EBD3C5` | `#F0CB91` | `#87505A` | Escuro |
| `night` | Noturno | `#161F2C` | `#233044` | `#303F55` | `#FFF2DA` | `#CCD5E4` | `#EAC584` | `#455165` | Escuro |
| `gold` | Edição de Ouro | `#F5F5F4` | `#FFFFFF` | `#ECEAE5` | `#29251F` | `#635B50` | `#79510E` | `#DED6C6` | Claro |
| `goldDark` | Ouro escuro | `#191A1C` | `#272729` | `#343437` | `#FFF9EF` | `#DBCEB7` | `#F1CC80` | `#544A3B` | Escuro |

### Cores semânticas e especiais
- **Perigo (`danger`):** `#A4342A` (claro), `#EE9B8D` (escuro), `#FFB8A8` (`bound`).
- **Nookly+ (`colors`):** `plusGold: #BC853E`, `plusGoldDark: #A56B2C`, `plusGoldLight: #EDC47D`.
- **Ocaso (`sunsetBackdrop`):** `#D8B5A3` (mantém a interface clara).
- **Papéis de Memórias (`getReadingNotePalette`):** **sempre claros** em qualquer tema (`['#FFE399', '#F5C7E2', '#FFCEA0', '#C5E5AD', '#FFBDB1', '#AFE1EC']`), com tinta fixa (`text: #32251F`, `muted: #504138`, `accent: #673D25`, `border: rgba(50,37,31,0.18)`).

### Regras de contraste e leitura (`tests/app-theme.test.ts`)
- **The Foreground Rule:** nunca use `terracotta` (`#B65A3D`) ou `sage` (`#657457`) em texto pequeno sobre fundo claro; use `terracottaDark` (`#8C3F2B`) e `sageDark` (`#536149`).
- **Mínimos testados:** texto normal/acento/perigo sobre superfícies `>= 4.5:1`; bordas de input (`inputBorder`) e swatches `>= 3.0:1`.
- **Sub-áreas:** a Biblioteca e a Sala 3D têm paletas próprias via `surfaceTheme(tokens)` e `roomThemes[phase]` (mantendo `terracotta`, `terracottaDark` e `terracottaSoft` alinhados a `p.accent` / `p.mutedSurface` no modo claro).

---

## 2. Tipografia (`typography`)

- **Editorial (`Playfair Display`):** títulos de telas (`24px` no `ScreenHeader`), cabeçalhos de sheets (`25px`), diálogos (`24px`), títulos de livros em destaque, citações/resenhas e marcadores numéricos grandes (ex.: cronômetro).
- **UI (`System` no iOS, `sans-serif` no Android):** botões (`15px`, `fontWeight: '600'`), abas (`13px`, `fontWeight: '600'` fixo), inputs (`15px`), metadados, rótulos e corpo de texto.
- **Numerais tabulares:** aplique `fontVariant: ['tabular-nums']` em contadores de páginas, percentuais, datas numéricas, fichas de créditos e cronômetros (`controls.pageValue` usa `fontSize: 20, fontWeight: '700', fontVariant: ['tabular-nums']`).
- **Estabilidade de largura:** nunca altere `fontWeight` entre estado normal e selecionado em abas/pílulas inline, evitando salto horizontal de texto.

---

## 3. Geometria, Raios e Alvos de Toque

| Token / Padrão | Valor | Uso |
|---|---|---|
| `radii.small` | `10` | Badges internos, mini ícones de linha |
| `radii.medium` | `16` | Inputs base (`14` em `useFormFieldStyles`), cards médios |
| `radii.large` | `22` | `TactileCard`, grupos grandes, toast `SaveFeedback` |
| `radii.full` | `999` | Pílulas compactas, badges de status, `ReadingEmptyState` CTA |
| Cantos contínuos | `borderCurve: 'continuous'` | Obrigatório em todo card, botão, sheet, input e squircle |
| Squircles táteis | `44×44`, `borderRadius: 14` (`36×36`, `12` com `hitSlop={6}` em sheets) | `ScreenBackButton`, ações de cabeçalho, botão fechar |
| Botão padrão (`controls.button`) | `minHeight: 48`, `borderRadius: 15`, `paddingHorizontal: 16` | `PrimaryButton`, `TactileActionButton`, ações do `AppDialog` |
| Input padrão (`controls.input`) | `minHeight: 50`, `borderRadius: 14`, `paddingHorizontal: 14` | `AppTextInput` com `useFormFieldStyles` |
| Borda fina | `StyleSheet.hairlineWidth` | `PaperSurface`, divisores internos, `SegmentedTabs`, `LibrarySheet`, `AppDialog` |
