-- Collaboration, invites, and chat enhancements.

create table if not exists public.collaboration_invites (
  id uuid primary key default gen_random_uuid(),
  tree_id uuid not null references public.trees(id) on delete cascade,
  requester_id uuid not null references auth.users(id) on delete cascade,
  recipient_email text not null,
  recipient_id uuid references auth.users(id) on delete set null,
  relationship_key text references public.relationship_types(key),
  status text not null default 'pending',
  message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.tree_messages (
  id uuid primary key default gen_random_uuid(),
  tree_id uuid not null references public.trees(id) on delete cascade,
  created_by uuid references auth.users(id) on delete set null,
  body text not null,
  created_at timestamptz not null default now()
);

alter table public.comments
  add column if not exists parent_id uuid references public.comments(id) on delete cascade;

create index if not exists idx_invites_tree on public.collaboration_invites(tree_id);
create index if not exists idx_invites_recipient_email on public.collaboration_invites(recipient_email);
create index if not exists idx_tree_messages_tree on public.tree_messages(tree_id);
create index if not exists idx_comments_parent on public.comments(parent_id);

create trigger set_updated_at_collaboration_invites
before update on public.collaboration_invites
for each row execute function public.set_updated_at();

alter table public.collaboration_invites enable row level security;
alter table public.tree_messages enable row level security;

create policy "collaboration_invites select"
on public.collaboration_invites
for select using (
  requester_id = auth.uid()
  or recipient_id = auth.uid()
  or recipient_email = (auth.jwt() ->> 'email')
);

create policy "collaboration_invites insert"
on public.collaboration_invites
for insert with check (
  requester_id = auth.uid()
  and public.is_tree_member(tree_id)
);

create policy "collaboration_invites update"
on public.collaboration_invites
for update using (
  requester_id = auth.uid()
  or recipient_id = auth.uid()
  or recipient_email = (auth.jwt() ->> 'email')
) with check (
  requester_id = auth.uid()
  or recipient_id = auth.uid()
  or recipient_email = (auth.jwt() ->> 'email')
);

create policy "collaboration_invites delete"
on public.collaboration_invites
for delete using (requester_id = auth.uid());

create policy "tree_messages select"
on public.tree_messages
for select using (public.is_tree_member(tree_id));

create policy "tree_messages insert"
on public.tree_messages
for insert with check (
  public.is_tree_member(tree_id)
  and created_by = auth.uid()
);

create policy "tree_messages update"
on public.tree_messages
for update using (created_by = auth.uid()) with check (created_by = auth.uid());

create policy "tree_messages delete"
on public.tree_messages
for delete using (created_by = auth.uid());
