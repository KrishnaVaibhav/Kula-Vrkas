# Kula-Vrkas

## Overview
Kula-Vrkas is a collaborative family history app where multiple users build a living family tree on a full-screen canvas with localized relationship labels and shared editing.

## Core Features
- Multi-user trees: each user can create and manage their own family trees.
- Controlled collaboration: users establish a relationship/permission link before co-editing a tree.
- Workspace canvas: pan/zoom, minimap, snap-to-grid, undo/redo, and drag-to-arrange cards.
- Two layouts: `Family` (auto-layout) and `Free` (manual).
- Canonical data model: only `parent`, `child`, `spouse` edges are stored in the database.
- Derived relations: sibling, grandparent, cousin, in-law labels are computed client-side for clarity.
- Localized relations: labels adapt to each user's language while keeping canonical keys in storage.
- Shared context: comments and chat anchor to people, events, and the tree.

## Commands
- `npm run test` (from repo root): runs web Vitest + backend Deno tests.
- See `web/README.md` and `backend/README.md` for app-specific commands.
