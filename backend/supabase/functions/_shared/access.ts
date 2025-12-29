import { createServiceClient } from './supabase.ts'

type ServiceClient = ReturnType<typeof createServiceClient>

type AccessResult =
  | { ok: true; tree: { id: string; owner_id: string } }
  | { ok: false; status: number; error: string }

export const ensureTreeMember = async (
  service: ServiceClient,
  treeId: string,
  userId: string,
): Promise<AccessResult> => {
  const { data: tree, error } = await service
    .from('trees')
    .select('id, owner_id')
    .eq('id', treeId)
    .maybeSingle()

  if (error) return { ok: false, status: 400, error: error.message }
  if (!tree) return { ok: false, status: 404, error: 'Tree not found' }
  if (tree.owner_id === userId) return { ok: true, tree }

  const { data: member, error: memberError } = await service
    .from('tree_members')
    .select('user_id')
    .eq('tree_id', treeId)
    .eq('user_id', userId)
    .maybeSingle()

  if (memberError) return { ok: false, status: 400, error: memberError.message }
  if (!member) return { ok: false, status: 403, error: 'Forbidden' }
  return { ok: true, tree }
}

export const ensureTreeOwner = async (
  service: ServiceClient,
  treeId: string,
  userId: string,
): Promise<AccessResult> => {
  const { data: tree, error } = await service
    .from('trees')
    .select('id, owner_id')
    .eq('id', treeId)
    .maybeSingle()

  if (error) return { ok: false, status: 400, error: error.message }
  if (!tree) return { ok: false, status: 404, error: 'Tree not found' }
  if (tree.owner_id !== userId) return { ok: false, status: 403, error: 'Forbidden' }
  return { ok: true, tree }
}
