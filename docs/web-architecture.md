# Fronteiras do Nookly

Raiz = Expo mobile. `landing/` = HTML/CSS/JS independente. `web/` = TanStack Start com package/lock/config próprios, sem workspace na raiz. `supabase/` = contratos/migrations compartilhados. Não mover arquivos mobile enquanto houver alterações locais na branch `codex/nookly-skia-room`.

## Deploy

`nooklyapp.site` continua servindo `landing/`. Usar origem própria para web, por exemplo `app.nooklyapp.site`: `/app/:path*` e AASA de `landing/vercel.json` continuam reservados ao fluxo mobile.

## Executar

Dentro de `web/`: `npm install`, `npm run dev` (porta 3100). `predev`/`prebuild` sincronizam modelos. Checks: `npm run sync:assets`, `npm run typecheck`, `npm test`, `npm run build`. `routeTree.gen.ts` é gerado pelo Vite e acompanha a base. Node local 22.15.0, npm 10.9.2; TanStack Start atual exige Vite 8, versões resolvidas no lock independente.

## Contratos para o Front-end

- `/` redireciona `/room`; `/library`; `/library/$bookId`; `/share/$code` com loader SSR, título/OG e 404. `nookly-demo` não exige publicação prévia. Páginas são placeholders funcionais; visual final e viewer 3D ficam para a próxima etapa.
- `src/store/web-library-store.ts`: `useWebLibraryStore`, seed `isDemoSeed`, perfil Clara Mendes, 10 livros reais com páginas/progresso ilustrativos e notas demo separadas. Layout v3 e aparência. `hydrate()` em effect após SSR, persist com `skipHydration` e chave `nookly-web-demo:v1`. Ações: `updateBookProgress`, `addBookNote`, `setBookStatus`, `setAmbienceMode`, `toggleLamp`, `setWallPalette`, `setFloorPalette`, `setWallFinish`, `setRoomCollection`, `setDeskBooks`, `resetDemo`.
- Status web `reading | finished | want_to_read` corresponde a `reading | completed | want-to-read` mobile. Preservar `completing` recebido do mobile até edição explícita. `dusk` web corresponde a `sunset` mobile. Sem capas inventadas: fallback por cor.
- `src/lib/room-models.ts`: `essentialRoomModels`, `onDemandRoomModels`, `roomModelUrls`, `roomPreviewUrls`, `roomModelUrl(modelId)`, `roomPreviewUrl(themeId)`. Manifesto JSON gerado pelo sync, arquivos em `public/models/` ignorados no Git. URLs não fazem preload automático. Usar tipos compartilhados com `import type` e helpers puros diretamente; não importar store mobile em runtime.
- `src/lib/share-dto.ts`: `SharedRoomDTO`, `SharedBook`, `buildSharedRoomDTO(input,code,publishedAt)`, `validShareCode`. Whitelist explícita; limites 256 KiB, 100 livros, 100 peças e 3 livros na mesa. IDs públicos remapeados. Status/progresso somente com `includeProgress: true` (padrão false). Exclui notas, email, fotos privadas, caminhos locais e dados completos de backup. Capas HTTPS somente de provedores permitidos. Snapshot público é independente do estado privado.
- `src/server/shared-rooms.ts`: `publishSharedRoom({data:payload})` POST retorna DTO com código aleatório de 128 bits; `getSharedRoom({data:code})` GET retorna DTO ou null. Arquivos em `.data/shared-rooms/<code>.json` via módulo servidor `shared-room-storage.ts`; valida código antes de acessar caminho. CWD deve ser `web/`. Persistência dura enquanto disco da instância existir, não é solução serverless. Link local só funciona onde a origem é acessível. Publicação é endpoint local de protótipo sem Auth/rate limiting: não liberá-lo publicamente sem essas etapas.

## Supabase futuro

Auth por cookies/cliente por request e identidade validada no servidor. Buscar `user_library_backups` do próprio usuário. Manter snapshot completo + revision, alterar só campos suportados e salvar via RPC `save_user_library_backup(p_snapshot,p_expected_revision)`. Tratar conflito `PT409` relendo/reconciliando ou pedindo escolha; nunca sobrescrever snapshot mobile com seed parcial. Isolar estado/cache por conta. Extrair apenas normalizadores puros necessários à integração, sem importar runtime mobile.

Tabela proposta (não aplicada): `shared_rooms(id uuid PK, owner_id uuid FK auth.users, code text UNIQUE, schema_version int, snapshot jsonb, created_at, updated_at, revoked_at)`, com limites de payload e RLS owner-only para SELECT/INSERT/UPDATE/DELETE autenticados, USING/WITH CHECK `auth.uid() = owner_id`. Sem SELECT anon na tabela. RPC `get_shared_room(code)` SECURITY DEFINER com search_path fixo, grants explícitos e filtro de share ativo retorna apenas DTO público por código; não owner_id/backup nem listagem. Publicação deriva owner da sessão; atualizar/revogar exige dono. Cache deve respeitar revogação.

`profile_usernames` não fornece SELECT público; copiar handle obtido no fluxo autenticado com consentimento. `room-photos` permanece privado; fotos futuras exigem cópia autorizada ou proxy ligado a share ativo. Não persistir signed URLs expirantes no DTO.

## Organização futura, após commit/merge mobile

- [ ] Mover assets runtime de `output/` para `assets/room/`, atualizar requires/manifests e validar mobile.
- [ ] Arquivar relatórios Markdown em `docs/` por assunto/data.
- [ ] Agrupar marketing (vídeos, carrosséis, screenshots e materiais de loja).
- [ ] Separar fontes Blender/previews do pacote EAS, preservando os modelos runtime efetivamente usados.

Esta etapa altera somente cinco arquivos de fronteira, este documento e `web/`. Sem commit ou movimentação de assets mobile.
