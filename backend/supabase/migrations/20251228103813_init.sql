-- Core schema for trees, people, relationships, and collaboration.

create extension if not exists "pgcrypto";
create extension if not exists "postgis";

create table if not exists public.relationship_schemes (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  locale text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.relationship_types (
  key text primary key,
  description text
);

create table if not exists public.relationship_terms (
  id uuid primary key default gen_random_uuid(),
  scheme_id uuid not null references public.relationship_schemes(id) on delete cascade,
  type_key text not null references public.relationship_types(key) on delete cascade,
  qualifiers jsonb not null default '{}'::jsonb,
  label text not null,
  short_label text,
  created_at timestamptz not null default now(),
  unique (scheme_id, type_key, qualifiers)
);

create table if not exists public.trees (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  description text,
  scheme_id uuid references public.relationship_schemes(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.tree_members (
  tree_id uuid not null references public.trees(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'editor',
  added_at timestamptz not null default now(),
  primary key (tree_id, user_id)
);

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  avatar_url text,
  locale text not null default 'en-US',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.people (
  id uuid primary key default gen_random_uuid(),
  tree_id uuid not null references public.trees(id) on delete cascade,
  created_by uuid references auth.users(id) on delete set null,
  display_name text not null,
  given_name text,
  family_name text,
  gender text,
  birth_date date,
  death_date date,
  avatar_url text,
  notes text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.relationships (
  id uuid primary key default gen_random_uuid(),
  tree_id uuid not null references public.trees(id) on delete cascade,
  person_id uuid not null references public.people(id) on delete cascade,
  related_person_id uuid not null references public.people(id) on delete cascade,
  type_key text not null references public.relationship_types(key),
  qualifiers jsonb not null default '{}'::jsonb,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.relationship_overrides (
  id uuid primary key default gen_random_uuid(),
  tree_id uuid not null references public.trees(id) on delete cascade,
  user_id uuid references auth.users(id) on delete cascade,
  type_key text not null references public.relationship_types(key) on delete cascade,
  qualifiers jsonb not null default '{}'::jsonb,
  label text not null,
  short_label text,
  created_at timestamptz not null default now()
);

create table if not exists public.places (
  id uuid primary key default gen_random_uuid(),
  tree_id uuid not null references public.trees(id) on delete cascade,
  name text not null,
  location geography(Point, 4326),
  description text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  tree_id uuid not null references public.trees(id) on delete cascade,
  type text not null,
  event_date date,
  place_id uuid references public.places(id) on delete set null,
  description text,
  metadata jsonb not null default '{}'::jsonb,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.event_people (
  event_id uuid not null references public.events(id) on delete cascade,
  person_id uuid not null references public.people(id) on delete cascade,
  role text,
  primary key (event_id, person_id)
);

create table if not exists public.media (
  id uuid primary key default gen_random_uuid(),
  tree_id uuid not null references public.trees(id) on delete cascade,
  created_by uuid references auth.users(id) on delete set null,
  kind text not null,
  title text,
  description text,
  url text,
  storage_path text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.media_links (
  id uuid primary key default gen_random_uuid(),
  tree_id uuid not null references public.trees(id) on delete cascade,
  media_id uuid not null references public.media(id) on delete cascade,
  target_type text not null,
  target_id uuid not null,
  created_at timestamptz not null default now()
);

create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  tree_id uuid not null references public.trees(id) on delete cascade,
  created_by uuid references auth.users(id) on delete set null,
  target_type text not null,
  target_id uuid not null,
  body text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_tree_members_user on public.tree_members(user_id);
create index if not exists idx_people_tree on public.people(tree_id);
create index if not exists idx_relationships_tree on public.relationships(tree_id);
create index if not exists idx_relationships_person on public.relationships(person_id);
create index if not exists idx_relationships_related on public.relationships(related_person_id);
create index if not exists idx_places_tree on public.places(tree_id);
create index if not exists idx_events_tree on public.events(tree_id);
create index if not exists idx_media_tree on public.media(tree_id);
create index if not exists idx_comments_tree on public.comments(tree_id);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger set_updated_at_trees
before update on public.trees
for each row execute function public.set_updated_at();

create trigger set_updated_at_profiles
before update on public.profiles
for each row execute function public.set_updated_at();

create trigger set_updated_at_people
before update on public.people
for each row execute function public.set_updated_at();

create trigger set_updated_at_relationships
before update on public.relationships
for each row execute function public.set_updated_at();

create trigger set_updated_at_places
before update on public.places
for each row execute function public.set_updated_at();

create trigger set_updated_at_events
before update on public.events
for each row execute function public.set_updated_at();

create or replace function public.is_tree_member(check_tree uuid)
returns boolean
language sql
stable
as $$
  select exists (
    select 1
    from public.trees t
    left join public.tree_members tm on tm.tree_id = t.id
    where t.id = check_tree
      and (t.owner_id = auth.uid() or tm.user_id = auth.uid())
  );
$$;

alter table public.trees enable row level security;
alter table public.tree_members enable row level security;
alter table public.profiles enable row level security;
alter table public.people enable row level security;
alter table public.relationships enable row level security;
alter table public.relationship_overrides enable row level security;
alter table public.places enable row level security;
alter table public.events enable row level security;
alter table public.event_people enable row level security;
alter table public.media enable row level security;
alter table public.media_links enable row level security;
alter table public.comments enable row level security;
alter table public.relationship_schemes enable row level security;
alter table public.relationship_types enable row level security;
alter table public.relationship_terms enable row level security;

create policy "trees select" on public.trees
for select using (public.is_tree_member(id));

create policy "trees insert" on public.trees
for insert with check (owner_id = auth.uid());

create policy "trees update" on public.trees
for update using (owner_id = auth.uid()) with check (owner_id = auth.uid());

create policy "trees delete" on public.trees
for delete using (owner_id = auth.uid());

create policy "tree_members select" on public.tree_members
for select using (
  user_id = auth.uid()
  or exists (select 1 from public.trees t where t.id = tree_id and t.owner_id = auth.uid())
);

create policy "tree_members insert" on public.tree_members
for insert with check (
  exists (select 1 from public.trees t where t.id = tree_id and t.owner_id = auth.uid())
);

create policy "tree_members update" on public.tree_members
for update using (
  exists (select 1 from public.trees t where t.id = tree_id and t.owner_id = auth.uid())
) with check (
  exists (select 1 from public.trees t where t.id = tree_id and t.owner_id = auth.uid())
);

create policy "tree_members delete" on public.tree_members
for delete using (
  exists (select 1 from public.trees t where t.id = tree_id and t.owner_id = auth.uid())
);

create policy "profiles select" on public.profiles
for select using (id = auth.uid());

create policy "profiles insert" on public.profiles
for insert with check (id = auth.uid());

create policy "profiles update" on public.profiles
for update using (id = auth.uid()) with check (id = auth.uid());

create policy "people access" on public.people
for all using (public.is_tree_member(tree_id)) with check (public.is_tree_member(tree_id));

create policy "relationships access" on public.relationships
for all using (public.is_tree_member(tree_id)) with check (public.is_tree_member(tree_id));

create policy "relationship_overrides access" on public.relationship_overrides
for all using (public.is_tree_member(tree_id)) with check (public.is_tree_member(tree_id));

create policy "places access" on public.places
for all using (public.is_tree_member(tree_id)) with check (public.is_tree_member(tree_id));

create policy "events access" on public.events
for all using (public.is_tree_member(tree_id)) with check (public.is_tree_member(tree_id));

create policy "event_people access" on public.event_people
for all using (
  exists (
    select 1 from public.events e
    where e.id = event_id and public.is_tree_member(e.tree_id)
  )
) with check (
  exists (
    select 1 from public.events e
    where e.id = event_id and public.is_tree_member(e.tree_id)
  )
);

create policy "media access" on public.media
for all using (public.is_tree_member(tree_id)) with check (public.is_tree_member(tree_id));

create policy "media_links access" on public.media_links
for all using (public.is_tree_member(tree_id)) with check (public.is_tree_member(tree_id));

create policy "comments access" on public.comments
for all using (public.is_tree_member(tree_id)) with check (public.is_tree_member(tree_id));

create policy "relationship_schemes read" on public.relationship_schemes
for select using (true);

create policy "relationship_types read" on public.relationship_types
for select using (true);

create policy "relationship_terms read" on public.relationship_terms
for select using (true);

insert into public.relationship_schemes (name, locale)
values
  ('western', 'en-US'),
  ('telugu', 'te-IN'),
  ('indian', 'hi-IN'),
  ('chinese', 'zh-CN')
on conflict do nothing;

insert into public.relationship_types (key, description)
values
  ('parent', 'Direct parent'),
  ('child', 'Direct child'),
  ('sibling', 'Sibling'),
  ('spouse', 'Spouse or partner'),
  ('ancestor', 'Ancestor'),
  ('descendant', 'Descendant'),
  ('grandparent', 'Grandparent'),
  ('grandchild', 'Grandchild'),
  ('cousin', 'Cousin'),
  ('aunt_uncle', 'Aunt or uncle'),
  ('niece_nephew', 'Niece or nephew'),
  ('in_law', 'In-law relation'),
  ('step_parent', 'Step parent'),
  ('step_child', 'Step child'),
  ('half_sibling', 'Half sibling'),
  ('adoptive_parent', 'Adoptive parent'),
  ('adoptive_child', 'Adoptive child')
on conflict do nothing;
