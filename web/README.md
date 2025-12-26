# Web App

React + TypeScript + Vite frontend for Kula-Vrkas.

## Features

- Full-screen workspace canvas with pan/zoom, minimap, snap-to-grid, and undo/redo.
- Family auto-layout and freeform layout modes.
- Canonical relationship edges only (`parent`, `child`, `spouse`) with derived relation labels in the UI.
- In-place auth flow on the landing page (login, signup, reset).

## Environment

Create `web/.env.local` with:

```
VITE_SUPABASE_URL=...
VITE_SUPABASE_ANON_KEY=...
```

## Commands

```
npm install
npm run dev
npm run build
npm run test
npm run lint
```
