import { serve } from 'https://deno.land/std@0.224.0/http/server.ts'
import { createServiceClient, createUserClient } from '../_shared/supabase.ts'
import { ensureTreeMember, ensureTreeOwner } from '../_shared/access.ts'
import { errorResponse, handleOptions, jsonResponse } from '../_shared/response.ts'

serve(async (req) => {
  const options = handleOptions(req)
  if (options) return options

  const supabase = createUserClient(req)
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()

  if (authError || !user) {
    return errorResponse('Unauthorized', 401, authError?.message)
  }

  const service = createServiceClient()
  const url = new URL(req.url)

  if (req.method === 'GET') {
    const treeId = url.searchParams.get('id')

    if (treeId) {
      const access = await ensureTreeMember(service, treeId, user.id)
      if (!access.ok) return errorResponse(access.error, access.status)

      const { data, error } = await service
        .from('trees')
        .select('id, name, description, scheme_id, owner_id, created_at, updated_at')
        .eq('id', treeId)
        .maybeSingle()
      if (error) return errorResponse(error.message, 400)
      return jsonResponse({ data })
    }

    const { data: owned, error: ownedError } = await service
      .from('trees')
      .select('id, name, description, scheme_id, owner_id, created_at, updated_at')
      .eq('owner_id', user.id)

    if (ownedError) return errorResponse(ownedError.message, 400)

    const { data: memberships, error: memberError } = await service
      .from('tree_members')
      .select('tree_id')
      .eq('user_id', user.id)

    if (memberError) return errorResponse(memberError.message, 400)

    const memberIds = (memberships ?? []).map((row) => row.tree_id)
    let memberTrees: typeof owned = []

    if (memberIds.length) {
      const { data, error } = await service
        .from('trees')
        .select('id, name, description, scheme_id, owner_id, created_at, updated_at')
        .in('id', memberIds)
      if (error) return errorResponse(error.message, 400)
      memberTrees = data ?? []
    }

    const merged = new Map<string, (typeof owned)[number]>()
    ;(owned ?? []).forEach((tree) => merged.set(tree.id, tree))
    memberTrees.forEach((tree) => merged.set(tree.id, tree))

    const combined = Array.from(merged.values()).sort((a, b) => {
      const aTime = new Date(a.created_at).getTime()
      const bTime = new Date(b.created_at).getTime()
      return aTime - bTime
    })

    return jsonResponse({ data: combined })
  }

  if (req.method === 'POST') {
    const body = await req.json().catch(() => null)
    if (!body) return errorResponse('Missing request body', 400)

    const name = String(body.name ?? '').trim()
    const description = body.description ? String(body.description) : null
    const schemeId = body.scheme_id ? String(body.scheme_id) : null

    if (!name) return errorResponse('Tree name is required', 400)

    const { data, error } = await service
      .from('trees')
      .insert({
        owner_id: user.id,
        name,
        description,
        scheme_id: schemeId,
      })
      .select('id, name, description, scheme_id, owner_id, created_at, updated_at')
      .single()

    if (error) return errorResponse(error.message, 400)
    return jsonResponse({ data }, 201)
  }

  if (req.method === 'PATCH') {
    const body = await req.json().catch(() => null)
    if (!body) return errorResponse('Missing request body', 400)

    const treeId = String(body.id ?? '').trim()
    if (!treeId) return errorResponse('Tree id is required', 400)

    const access = await ensureTreeOwner(service, treeId, user.id)
    if (!access.ok) return errorResponse(access.error, access.status)

    const updates: Record<string, unknown> = {}
    if (body.name !== undefined) updates.name = String(body.name).trim()
    if (body.description !== undefined) updates.description = body.description ? String(body.description) : null
    if (body.scheme_id !== undefined) updates.scheme_id = body.scheme_id ? String(body.scheme_id) : null

    const { data, error } = await service
      .from('trees')
      .update(updates)
      .eq('id', treeId)
      .select('id, name, description, scheme_id, owner_id, created_at, updated_at')
      .single()

    if (error) return errorResponse(error.message, 400)
    return jsonResponse({ data })
  }

  return errorResponse('Method not allowed', 405)
})
