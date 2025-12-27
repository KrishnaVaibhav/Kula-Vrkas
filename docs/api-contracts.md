# API Contracts (Supabase)

This document describes the current Supabase usage patterns and data contracts used by the web app.

## Access Control

- RLS is enabled on all core tables.
- Writes and reads are gated by `public.is_tree_member(tree_id)` and owner checks.
- Direct PostgREST access to `public` tables is revoked; use Edge Functions for data access.

## Edge Functions

The web app now calls Supabase Edge Functions for data access instead of direct table calls:

- `lookups` (relationship schemes/terms)
- `trees`
- `people`
- `relationships`
- `invites`
- `comments`
- `chat`
- `media`

## Tables and Usage

## Data Model (Canonical vs Derived Relations)

- Canonical relationships stored in `public.relationships`: `parent`, `child`, `spouse`.
- All other relation labels (sibling, grandparent, cousin, in-law) are derived client-side from canonical edges.
- Localized labels are resolved by `relationship_terms` using the derived key.

### Trees

- Create tree
  - Table: `public.trees`
  - Payload: `{ owner_id, name, scheme_id }`
  - Response: `{ id, name, scheme_id }`
- Update tree scheme
  - Table: `public.trees`
  - Payload: `{ scheme_id }`

### Tree Members

- Membership is enforced by `public.is_tree_member(tree_id)`.
- Current UI uses implicit owner-only tree creation; collaboration is planned.

### Collaboration Invites

- Table: `public.collaboration_invites`
- Create invite
  - Payload: `{ tree_id, recipient_email, relationship_key?, message? }`
  - Requester is inferred from the auth session.
- Accept/decline invite
  - Update `status` to `accepted` or `declined`.
  - On accept, insert into `public.tree_members` (via service role).

### People

- Create person
  - Table: `public.people`
  - Payload: `{ tree_id, created_by, display_name, birth_date?, avatar_url?, metadata: { x, y } }`
  - Response: `{ id, display_name, birth_date, avatar_url, metadata }`
- Update person
  - Table: `public.people`
  - Payload: `{ display_name, birth_date?, avatar_url?, metadata: { x, y, root? } }`
- Delete person
  - Table: `public.people`
  - Filter: `id = <person_id>`

### Relationships

- Create relationship
  - Table: `public.relationships`
  - Payload: `{ tree_id, person_id, related_person_id, type_key, created_by }`
  - Allowed `type_key` values: `parent`, `child`, `spouse` (all other relation names are derived client-side).
  - Server validation and a DB check constraint reject non-canonical types.
- Update relationship
  - Current UI flow: delete by `(tree_id, person_id)` then insert a new row
  - Reason: the current UI keeps a single edge per person

### Relationship Labels

- Schemes
  - Table: `public.relationship_schemes`
  - Read: list schemes for the relation label selector
- Terms
  - Table: `public.relationship_terms`
  - Read: filter by `scheme_id` to get localized labels

### Comments

- Table: `public.comments`
- Payload: `{ tree_id, target_type, target_id, body, parent_id? }`
- Nested comments use `parent_id`.

### Chat

- Table: `public.tree_messages`
- Payload: `{ tree_id, body }`

### Media

- Tables: `public.media`, `public.media_links`
- Signed URLs are issued by the `media` Edge Function:
  - Upload: `action = "sign-upload"` and `path = "<tree_id>/<filename>"`
  - Download: `action = "sign-download"` and `path = "<tree_id>/<filename>"`

### Storage (Media)

- Bucket: `media`
- Policies:
  - Authenticated read
  - Owner-only write/update/delete

## Supabase Auth

- Login and signup use `supabase.auth.signInWithPassword` and `supabase.auth.signUp`.
- Reset password uses `supabase.auth.resetPasswordForEmail`.
- Reset confirmation uses `supabase.auth.updateUser` (password change).
- Redirect URL: `${window.location.origin}/reset-password`.

## Realtime (Planned)

- Presence and live cursors: Supabase Realtime channels.
- Collaboration: updates broadcast on `people` and `relationships` changes.
