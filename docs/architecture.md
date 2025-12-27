# Kula-Vrkas Architecture Overview

This document summarizes the current backend + web architecture, what is implemented, and the main extension points for future work.

## Repository Layout

- `backend/`: Supabase project configuration, SQL migrations, and environment files.
- `web/`: Vite + React + TypeScript web application.
- `assets/`: Sample GEDCOM/media/design references.
- `docs/`: Architecture notes (this file).

## Related Docs

- `docs/api-contracts.md`: API contract notes for Supabase tables and common flows.
- `docs/sequence-diagrams.md`: Sequence diagrams for auth and workspace sync.

## System Diagram (Current)

```
Browser (web/)
  |
  | Supabase JS (auth + data)
  v
Supabase API (auth + storage + postgres)
  |
  v
Postgres (RLS policies + schema) ---- Storage bucket (media)
```

## Web Application (Vite + React + TypeScript)

### Entry Points

- `web/src/main.tsx`: React bootstrap.
- `web/src/App.tsx`: Routing, landing page, auth UI, and workspace canvas.
- `web/src/auth/AuthProvider.tsx`: Supabase auth wrapper.
- `web/src/lib/supabaseClient.ts`: Supabase client initialization.
- `web/src/App.css`: Core styling for landing, auth, and workspace.

### Routing

- `/`: Landing page with in-place auth (login, signup, reset).
- `/workspace`: Full-screen canvas workspace.
- `/reset-password`: Password update screen for Supabase reset link.

### Auth Flow

- Login/signup/reset are handled inline on the landing page.
- Reset emails use `window.location.origin/reset-password`.
- Auth state is provided via `AuthProvider` and `useAuth` in `web/src/auth/AuthProvider.tsx`.

### Workspace Canvas

- Full-screen, pan/zoom workspace with node cards and relationship connectors.
- Canvas zoom is handled by a non-passive wheel handler so only the canvas scales.
- Minimap overlay and snap-to-grid are available in the toolbar.
- Undo/redo is available via toolbar buttons and Ctrl/Cmd+Z / Ctrl/Cmd+Shift+Z.
- Two layout modes:
  - `Family`: auto-layout based on relationship types, nodes stay in fixed positions.
  - `Free`: manual drag layout (default toggle in toolbar).
- Dragging:
  - Free mode: nodes can be moved by dragging.
  - Family mode: nodes are locked except for the root.

### Relationship Rendering

- Lines render only for canonical edges:
  - Parent/child.
  - Spouse/partner.
- Other relations (siblings, grandparents, cousins) are derived in the frontend from canonical edges relative to the root person.
- Parent-child lines attach to card edges, not centers.
- Spouse line connects the partner cards; child lines can drop from the midpoint between partners.

### Data Sync (Supabase)

On `/workspace`:
- If no tree exists, create one and seed a root person.
- Load `people` + `relationships` and map them to canvas nodes.
- Save node positions and edits back to Supabase.
- Relationship labels are localized based on selected scheme.
- Only canonical edges (`parent`, `child`, `spouse`) are persisted; derived labels are computed client-side.

### Search + Link

In the right panel (selected person):
- Search existing people and link them via a relation type.
- If no match, create a new person and link to the selected person.

## Module Ownership Map

This is a suggested ownership map to keep features parallelizable:

- UI layout and theming: `web/src/App.css`, `web/src/index.css`.
- Routing and app shell: `web/src/App.tsx`.
- Authentication: `web/src/auth/AuthProvider.tsx`.
- Supabase client: `web/src/lib/supabaseClient.ts`.
- Workspace interactions (canvas, layout, links): `web/src/App.tsx`.
- Database schema and policies: `backend/sql/001_init.sql`.
- Relationship localization seeds: `backend/sql/002_terms.sql`.
- Storage policies: `backend/sql/003_storage.sql`.

## Backend (Supabase Postgres)

### Schema

Core tables (see `backend/sql/001_init.sql`):
- `trees`, `tree_members`
- `people`, `relationships`
- `profiles`
- `relationship_schemes`, `relationship_types`, `relationship_terms`, `relationship_overrides`
- `places`, `events`, `event_people`
- `media`, `media_links`
- `comments`
- `collaboration_invites`, `tree_messages`

### Relationship Localization

- `relationship_types` enumerates all label keys (canonical + derived) used for localization.
- `relationship_schemes` defines language/locale sets (western, telugu, indian, chinese).
- `relationship_terms` stores localized labels per scheme.
- The `relationships` table only stores parent/child/spouse edges; all other relation names are computed client-side.
- A database check constraint enforces the canonical relationship types.

### Security / RLS

- RLS is enabled across core tables.
- `public.is_tree_member(tree_id)` gates access to tree data.
- Policies allow tree owners and members to read/write relevant rows.
- Direct PostgREST access to `public` tables is revoked; Edge Functions use the service role with explicit access checks.

### Storage

- `storage.buckets` includes a `media` bucket.
- Policies allow authenticated users to read and write objects they own.
- If stricter access is needed, scope policies to tree membership and folder prefixes.

### Migrations

- Supabase migrations live in `backend/supabase/migrations/`.
- Source SQL files live in `backend/sql/`.
- Applied via `npx supabase db push` from `backend/`.

## API Contracts

See `docs/api-contracts.md` for the full Supabase usage details.

## Environment Configuration

Frontend (`web/.env.local`):
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`

Backend (`backend/.env.local`):
- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE` or `SERVICE_ROLE_KEY`
- `SUPABASE_DB_PASSWORD`
- `SUPABASE_ACCESS_TOKEN`

## Development Commands

- `npm install` (root/web if needed)
- `npm run dev` (from `web/`)
- `npm run build` (from `web/`)
- `npx supabase db push` (from `backend/`)

## Extension Points / Next Steps

- Collaboration: use `tree_members`, `comments`, and `profiles` for presence, mentions, and chat.
- Realtime: Supabase Realtime channels for live cursors and update broadcasts.
- Media: `media`, `media_links`, and storage bucket integration with signed URLs.
- Places + events: build timeline and map views from `events` + `places`.
- GEDCOM: import/export pipeline using canonical parent/child/spouse edges plus derived labels.
- Permissions: roles on `tree_members` and additional policy checks.

## Reference Files

- Web app: `web/src/App.tsx`, `web/src/App.css`
- Supabase schema: `backend/sql/001_init.sql`
- Relationship term seeds: `backend/sql/002_terms.sql`
- Storage policies: `backend/sql/003_storage.sql`

## Derived Relations Appendix

Derived relations are computed client-side from canonical edges (`parent`, `child`, `spouse`), relative to the root person.

```
Path (from root) -> Derived label
U                 -> Parent
D                 -> Child
S                 -> Spouse
UU                -> Grandparent
DD                -> Grandchild
U+ (>=3)          -> Ancestor
D+ (>=3)          -> Descendant
UD                -> Sibling
UUD               -> Aunt/Uncle
UDD               -> Niece/Nephew
UUDD              -> Cousin
*S*               -> In-law
```

Notes:
- `U` = up to parent, `D` = down to child, `S` = spouse link.
- The current UI uses the shortest path from the root to label each card.
