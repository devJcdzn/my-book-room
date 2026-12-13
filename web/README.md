# Nookly Web Hub

Hub público de visualização e descoberta de salas 3D e bibliotecas compartilhadas pelo app mobile do Nookly.

Executar em `web/`:
- `npm run dev` (porta `3100`, sincroniza assets automaticamente via `predev`)
- Checks: `npm run typecheck`, `npm test`, `npm run build`

## Variáveis de ambiente

Copie `.env.example` para `.env.local` (ou configure no host de deploy):

```bash
SUPABASE_URL=https://your-project-ref.supabase.co
SUPABASE_PUBLISHABLE_KEY=sb_publishable_your_key_here
```

Sem essas variáveis, o Hub entra em modo demonstração local servindo a sala oficial `/@nookly`.

## Rotas

- `/` — Vitrine **Explorar** com busca por `@usuário`, nome ou biblioteca, filtro por coleção, paginação e destaque da sala oficial `/@nookly`.
- `/@<handle>` — Página pública interativa da sala 3D (`Room3DViewer`) + estante personalizada (`PersonalizedBookshelf`) somente leitura. Funciona tanto para salas listadas no Hub quanto para salas compartilhadas apenas por link (`is_listed = false`).
- `/share/<code>` — Compatibilidade com links legados (`nookly-demo` e handles redirecionam para `/@<handle>`).
- `/api/book-cover` — Proxy same-origin estrito para capas públicas da Open Library (`covers.openlibrary.org`), permitindo uso seguro em texturas WebGL e `<img>`.

## Integração com Supabase e privacidade

- A migração `supabase/migrations/20261211000100_shared_rooms.sql` cria `public.shared_rooms` (1 registro por usuário, sincronizado com `profile_usernames`) e as RPCs:
  - App mobile (`authenticated`): `publish_shared_room`, `get_my_shared_room`, `unpublish_shared_room`
  - Web Hub (`anon`/`authenticated`): `get_public_shared_room`, `list_public_shared_rooms`
- Snapshots públicos passam por whitelist estrita tanto na origem (`src/services/shared-room-hub.ts`) quanto na leitura web (`web/src/lib/share-dto.ts`). Notas, diário de leitura, fotos pessoais em porta-retratos e arquivos locais nunca entram no snapshot público.
- O domínio padrão gerado pelo app mobile é `https://hub.nooklyapp.site` e pode ser sobrescrito por `EXPO_PUBLIC_WEB_HUB_URL`.
