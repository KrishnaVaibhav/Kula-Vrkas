import { serve } from 'https://deno.land/std@0.224.0/http/server.ts'
import { createServiceClient, createUserClient } from '../_shared/supabase.ts'
import { errorResponse, handleOptions, jsonResponse } from '../_shared/response.ts'
import { ensureTreeMember } from '../_shared/access.ts'
import { isCanonicalRelationshipType } from '../_shared/relationshipTypes.ts'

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

    const relationshipId = url.searchParams.get('id')
    const personId = url.searchParams.get('person_id')
    const relatedPersonId = url.searchParams.get('related_person_id')
    const typeKey = url.searchParams.get('type_key')

    let query = service
      .from('relationships')
      .select(
        'id, tree_id, person_id, related_person_id, type_key, qualifiers, created_by, created_at, updated_at',
      )
      .eq('tree_id', treeId)
      .order('created_at', { ascending: true })

    if (relationshipId) {
      const { data, error } = await query.eq('id', relationshipId).maybeSingle()
      if (error) return errorResponse(error.message, 400)
      return jsonResponse({ data })
    }

    if (personId) query = query.eq('person_id', personId)
    if (relatedPersonId) query = query.eq('related_person_id', relatedPersonId)
    if (typeKey) query = query.eq('type_key', typeKey)

    const { data, error } = await query
    if (error) return errorResponse(error.message, 400)
    return jsonResponse({ data })
  }

  if (req.method === 'POST') {
    const body = await req.json().catch(() => null)
    if (!body) return errorResponse('Missing request body', 400)

    const treeId = String(body.tree_id ?? '').trim()
    const personId = String(body.person_id ?? '').trim()
    const relatedPersonId = String(body.related_person_id ?? '').trim()
    const typeKey = String(body.type_key ?? '').trim()

    if (!treeId || !personId || !relatedPersonId || !typeKey) {
      return errorResponse('tree_id, person_id, related_person_id, and type_key are required', 400)
    }
    if (!isCanonicalRelationshipType(typeKey)) {
      return errorResponse('Only parent, child, and spouse relationships are allowed', 400)
    }

    const access = await ensureTreeMember(service, treeId, user.id)
    if (!access.ok) return errorResponse(access.error, access.status)

    const payload = {
      tree_id: treeId,
      person_id: personId,
      related_person_id: relatedPersonId,
      type_key: typeKey,
      qualifiers: typeof body.qualifiers === 'object' && body.qualifiers ? body.qualifiers : {},
      created_by: user.id,
    }

    const { data, error } = await service
      .from('relationships')
      .insert(payload)
      .select(
        'id, tree_id, person_id, related_person_id, type_key, qualifiers, created_by, created_at, updated_at',
      )
      .single()

    if (error) return errorResponse(error.message, 400)
    return jsonResponse({ data }, 201)
  }

  if (req.method === 'PATCH') {
    const body = await req.json().catch(() => null)
    if (!body) return errorResponse('Missing request body', 400)

    const relationshipId = String(body.id ?? '').trim()
    if (!relationshipId) return errorResponse('id is required', 400)

    const { data: relationship, error: relationshipError } = await service
      .from('relationships')
      .select('id, tree_id')
      .eq('id', relationshipId)
      .maybeSingle()
    if (relationshipError) return errorResponse(relationshipError.message, 400)
    if (!relationship) return errorResponse('Relationship not found', 404)

    const access = await ensureTreeMember(service, relationship.tree_id, user.id)
    if (!access.ok) return errorResponse(access.error, access.status)

    const updates: Record<string, unknown> = {}

    if (body.type_key !== undefined) {
      const typeKey = String(body.type_key ?? '').trim()
      if (!typeKey) return errorResponse('type_key cannot be empty', 400)
      if (!isCanonicalRelationshipType(typeKey)) {
        return errorResponse('Only parent, child, and spouse relationships are allowed', 400)
      }
      updates.type_key = typeKey
    }

    if (body.related_person_id !== undefined) {
      const relatedPersonId = String(body.related_person_id ?? '').trim()
      if (!relatedPersonId) return errorResponse('related_person_id cannot be empty', 400)
      updates.related_person_id = relatedPersonId
    }

    if (body.qualifiers !== undefined) updates.qualifiers = body.qualifiers ?? {}

    const { data, error } = await service
      .from('relationships')
      .update(updates)
      .eq('id', relationshipId)
      .select(
        'id, tree_id, person_id, related_person_id, type_key, qualifiers, created_by, created_at, updated_at',
      )
      .single()

    if (error) return errorResponse(error.message, 400)
    return jsonResponse({ data })
  }

  if (req.method === 'DELETE') {
    const relationshipId = url.searchParams.get('id')
    const treeId = url.searchParams.get('tree_id')
    const personId = url.searchParams.get('person_id')
    const typeKey = url.searchParams.get('type_key')
    const excludeTypeKey = url.searchParams.get('exclude_type_key')

    let query = service.from('relationships').delete()

    if (relationshipId) {
      const { data: relationship, error: relationshipError } = await service
        .from('relationships')
        .select('id, tree_id')
        .eq('id', relationshipId)
        .maybeSingle()
      if (relationshipError) return errorResponse(relationshipError.message, 400)
      if (!relationship) return errorResponse('Relationship not found', 404)

      const access = await ensureTreeMember(service, relationship.tree_id, user.id)
      if (!access.ok) return errorResponse(access.error, access.status)

      query = query.eq('id', relationshipId)
    } else if (treeId && personId) {
      const access = await ensureTreeMember(service, treeId, user.id)
      if (!access.ok) return errorResponse(access.error, access.status)

      query = query.eq('tree_id', treeId).eq('person_id', personId)
    } else {
      return errorResponse('id or tree_id + person_id are required', 400)
    }

    if (typeKey) {
      query = query.eq('type_key', typeKey)
    }
    if (excludeTypeKey) {
      query = query.neq('type_key', excludeTypeKey)
    }

    const { error } = await query
    if (error) return errorResponse(error.message, 400)
    return jsonResponse({ success: true })
  }

  return errorResponse('Method not allowed', 405)
})
