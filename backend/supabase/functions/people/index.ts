import { serve } from 'https://deno.land/std@0.224.0/http/server.ts'
import { createServiceClient, createUserClient } from '../_shared/supabase.ts'
import { errorResponse, handleOptions, jsonResponse } from '../_shared/response.ts'
import { ensureTreeMember } from '../_shared/access.ts'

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
    const treeId = url.searchParams.get('tree_id')
    if (!treeId) return errorResponse('tree_id is required', 400)

    const access = await ensureTreeMember(service, treeId, user.id)
    if (!access.ok) return errorResponse(access.error, access.status)

    const personId = url.searchParams.get('id')
    let query = service
      .from('people')
      .select('id, tree_id, display_name, given_name, family_name, gender, birth_date, death_date, avatar_url, notes, metadata, created_at, updated_at')
      .eq('tree_id', treeId)
      .order('created_at', { ascending: true })

    if (personId) {
      const { data, error } = await query.eq('id', personId).maybeSingle()
      if (error) return errorResponse(error.message, 400)
      return jsonResponse({ data })
    }

    const { data, error } = await query
    if (error) return errorResponse(error.message, 400)
    return jsonResponse({ data })
  }

  if (req.method === 'POST') {
    const body = await req.json().catch(() => null)
    if (!body) return errorResponse('Missing request body', 400)

    const treeId = String(body.tree_id ?? '').trim()
    const displayName = String(body.display_name ?? '').trim()
    if (!treeId || !displayName) return errorResponse('tree_id and display_name are required', 400)

    const access = await ensureTreeMember(service, treeId, user.id)
    if (!access.ok) return errorResponse(access.error, access.status)

    const payload = {
      tree_id: treeId,
      created_by: user.id,
      display_name: displayName,
      given_name: body.given_name ? String(body.given_name) : null,
      family_name: body.family_name ? String(body.family_name) : null,
      gender: body.gender ? String(body.gender) : null,
      birth_date: body.birth_date ?? null,
      death_date: body.death_date ?? null,
      avatar_url: body.avatar_url ? String(body.avatar_url) : null,
      notes: body.notes ? String(body.notes) : null,
      metadata: typeof body.metadata === 'object' && body.metadata ? body.metadata : {},
    }

    const { data, error } = await service.from('people').insert(payload).select().single()
    if (error) return errorResponse(error.message, 400)
    return jsonResponse({ data }, 201)
  }

  if (req.method === 'PATCH') {
    const body = await req.json().catch(() => null)
    if (!body) return errorResponse('Missing request body', 400)

    const personId = String(body.id ?? '').trim()
    if (!personId) return errorResponse('id is required', 400)

    const { data: person, error: personError } = await service
      .from('people')
      .select('id, tree_id')
      .eq('id', personId)
      .maybeSingle()
    if (personError) return errorResponse(personError.message, 400)
    if (!person) return errorResponse('Person not found', 404)

    const access = await ensureTreeMember(service, person.tree_id, user.id)
    if (!access.ok) return errorResponse(access.error, access.status)

    const updates: Record<string, unknown> = {}
    if (body.display_name !== undefined) updates.display_name = String(body.display_name).trim()
    if (body.given_name !== undefined) updates.given_name = body.given_name ? String(body.given_name) : null
    if (body.family_name !== undefined) updates.family_name = body.family_name ? String(body.family_name) : null
    if (body.gender !== undefined) updates.gender = body.gender ? String(body.gender) : null
    if (body.birth_date !== undefined) updates.birth_date = body.birth_date ?? null
    if (body.death_date !== undefined) updates.death_date = body.death_date ?? null
    if (body.avatar_url !== undefined) updates.avatar_url = body.avatar_url ? String(body.avatar_url) : null
    if (body.notes !== undefined) updates.notes = body.notes ? String(body.notes) : null
    if (body.metadata !== undefined) updates.metadata = body.metadata ?? {}

    const { data, error } = await service.from('people').update(updates).eq('id', personId).select().single()
    if (error) return errorResponse(error.message, 400)
    return jsonResponse({ data })
  }

  if (req.method === 'DELETE') {
    const personId = url.searchParams.get('id')
    if (!personId) return errorResponse('id is required', 400)

    const { data: person, error: personError } = await service
      .from('people')
      .select('id, tree_id')
      .eq('id', personId)
      .maybeSingle()
    if (personError) return errorResponse(personError.message, 400)
    if (!person) return errorResponse('Person not found', 404)

    const access = await ensureTreeMember(service, person.tree_id, user.id)
    if (!access.ok) return errorResponse(access.error, access.status)

    const { error } = await service.from('people').delete().eq('id', personId)
    if (error) return errorResponse(error.message, 400)
    return jsonResponse({ success: true })
  }

  return errorResponse('Method not allowed', 405)
})
