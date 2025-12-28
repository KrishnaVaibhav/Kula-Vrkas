# Repository Guidelines

## Project Structure & Module Organization
- `web/` holds the React + TypeScript frontend (`web/src`).
- `backend/` holds Supabase migrations and Edge Functions (`backend/supabase`).
- `assets/` stores sample GEDCOM files, mock media, and design references referenced in specs.
- `tests/` (when added) should mirror the `web/src` and `backend/` hierarchy; add fixtures under `tests/fixtures`.
- `docs/` contains architectural notes, API contracts, and research summaries.

## Feature & UX Vision (Family Trees, Maps, Collaboration)
- Offer multiple tree/relationship views: pedigree/left-to-right, descendant/top-down, fan and radial charts, relationship graph for complex kinship, and lifeline/timeline views with filters by person, date, and tag.
- Provide map and place views: map of residences and events with clustering, heat/choropleth overlays, timeline slider, travel path lines, and offline-capable base tiles.
- Support rich interactions: drag-and-drop to reorder households, attach media to people/events, arrange relationship graphs, and build storyboards; keep all interactions keyboard-accessible.
- Add comments and collaboration: threaded comments with mentions and reactions on people, events, media, and map pins; notifications, change history, and presence indicators for concurrent editing.
- Include power-user features: saved views/filters, what-if mode for tentative links, quick-add from search, inline GEDCOM import/export checks, printable/exportable tree snapshots, and audit logs for data trust.
- Prioritize accessibility and performance: keyboard shortcuts, screen reader labels on nodes and map features, virtualization for large trees, and offline/slow-network resilience.

## Build, Test, and Development Commands
- `npm install` - install JavaScript dependencies; rerun after package updates.
- `npm run dev` - launch the Vite dev server for the web app with hot reload (run from `web/`).
- `npm run build` - produce release artifacts under `dist/` (run from `web/`).
- `npm run test` - from repo root, runs web Vitest + backend Deno tests.
- `npm run test:web` - run web tests only.
- `npm run test:backend` - run backend Deno tests only.
- `npm run lint` - lint and format check using ESLint + Prettier; CI blocks on failures.

## Coding Style & Naming Conventions
- Use TypeScript across the stack; maintain 2-space indentation and trailing commas in multiline literals.
- Follow feature-folder naming (`family-tree`, `media-library`) and prefer descriptive filenames (`PersonTimelineCard.tsx` over `Card.tsx`).
- Run `npm run lint -- --fix` before opening a PR; do not bypass ESLint or Prettier configs.
- Commit GEDCOM samples or media in compressed form if they exceed 1 MB; reference originals in `docs/`.

## Recommended Tech Stack for Rich Family Visualizations
- Frontend: TypeScript + React with Vite; use accessible primitives (e.g., Radix UI) and CSS variables for theming.
- Trees/graphs: React Flow for editable relationship graphs and drag-and-drop; D3 utilities for fan/radial charts and lifeline timelines; virtualization (React Window/Virtual) for large datasets.
- Maps/places: MapLibre GL JS (or Leaflet fallback) with PostGIS-backed geo queries; deck.gl or GeoJSON overlays for routes and clusters; offline tile caching where possible.
- Data layer: GraphQL or tRPC over Node.js; TanStack Query for server state, Zustand/Redux Toolkit for UI state, and background sync workers for offline edits.
- Collaboration: WebSocket transport for presence, comments, and live cursors; CRDT or server-side conflict resolution for concurrent edits; notification channel for mentions and comment updates.
- Storage: PostgreSQL + PostGIS for structured and spatial data; Prisma for schema management; S3-compatible object storage for media with signed URLs and image transcoding queues.
- Testing: Vitest for units, Playwright for tree/map/drag-drop flows, and contract tests for data/API shape stability.

## Testing Guidelines
- Place unit tests adjacent to the files they cover (`PersonRepository.test.ts`), and end-to-end scenarios under `tests/e2e`.
- Aim for 85% line coverage; justify gaps in the PR description.
- Use Vitest `describe/it` blocks with plain-English test names (`it("imports GEDCOM notes with source citations")`).
- When adding data migrations, include regression fixtures under `tests/fixtures/migrations`.

## Commit & Pull Request Guidelines
- Use Conventional Commits (`feat(tree-sync): add GEDCOM export pipeline`). Squash minor fixups before pushing.
- Reference issue IDs in the body (`Refs #42`) and describe user-facing changes plus verification steps.
- Include screenshots or GIFs for UI tweaks and sample command output for CLI updates.
- Draft PRs early for coordination, but mark them ready only after lint/tests pass locally.

## Security & Configuration Tips
- Never commit API keys or genealogy data for living individuals. Store secrets in `.env.local` (ignored by default).
- Keep OS-specific scripts in `scripts/` and gate them with platform checks to preserve cross-platform builds.

## Data Model Notes
- Store only canonical edges in the database: `parent`, `child`, `spouse`.
- Derive all other relation labels (sibling, grandparent, cousin, in-law) in the frontend for consistency.
