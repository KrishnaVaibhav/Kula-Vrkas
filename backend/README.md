# Backend

Supabase-backed APIs, migrations, and Edge Functions for Kula-Vrkas.

## Environment

Copy `.env.example` to `.env.local` and fill in values (do not commit `.env.local`).

Required for Edge Functions:

- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE` or `SERVICE_ROLE_KEY`

Optional for CLI workflows:

- `SUPABASE_ACCESS_TOKEN`
- `SUPABASE_DB_PASSWORD`

Never expose the service role key to the frontend.

## Migrations

SQL sources live in `backend/sql` and are copied into `backend/supabase/migrations`.

Push migrations:

```
npx supabase db push
```

Canonical relationships are enforced at the database level:
- Only `parent`, `child`, `spouse` types are allowed in `public.relationships`.
- All other relation names are derived in the web app.

## Edge Functions

Functions live in `backend/supabase/functions`:

- `lookups`
- `trees`
- `people`
- `relationships`
- `invites`
- `comments`
- `chat`
- `media`

Run locally:

```
npx supabase functions serve --env-file .env.local
```

## Tests

Backend unit tests use Deno:

```
deno test
# or: npx deno test
```

## Security

Direct PostgREST access to tables in `public` is revoked. The web app must use Edge Functions, which run with the service role and enforce access checks. Set the service role secret in Supabase:

```
npx supabase secrets set SERVICE_ROLE_KEY=your-service-role-key
```
