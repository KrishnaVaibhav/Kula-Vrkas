-- Enforce canonical relationship edges (parent, child, spouse only).

delete from public.relationships
where type_key not in ('parent', 'child', 'spouse');

alter table public.relationships
  add constraint relationships_type_key_canonical_check
  check (type_key in ('parent', 'child', 'spouse'));
