-- Storage bucket and policies for media uploads.

insert into storage.buckets (id, name, public)
values ('media', 'media', false)
on conflict (id) do nothing;

drop policy if exists "media read" on storage.objects;
drop policy if exists "media insert" on storage.objects;
drop policy if exists "media update" on storage.objects;
drop policy if exists "media delete" on storage.objects;

create policy "media read"
  on storage.objects
  for select
  using (bucket_id = 'media' and auth.role() = 'authenticated');

create policy "media insert"
  on storage.objects
  for insert
  with check (bucket_id = 'media' and auth.role() = 'authenticated' and owner = auth.uid());

create policy "media update"
  on storage.objects
  for update
  using (bucket_id = 'media' and owner = auth.uid());

create policy "media delete"
  on storage.objects
  for delete
  using (bucket_id = 'media' and owner = auth.uid());
