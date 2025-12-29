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

    const messageId = url.searchParams.get('id')
    const since = url.searchParams.get('since')
    const before = url.searchParams.get('before')
    const limitParam = url.searchParams.get('limit')
    const limit = limitParam ? Math.min(Number(limitParam) || 0, 200) : 100

    let query = service
      .from('tree_messages')
      .select('id, tree_id, created_by, body, created_at')
      .eq('tree_id', treeId)
      .order('created_at', { ascending: true })
      .limit(limit)

    if (messageId) {
      const { data, error } = await query.eq('id', messageId).maybeSingle()
      if (error) return errorResponse(error.message, 400)
      return jsonResponse({ data })
    }

    if (since) query = query.gte('created_at', since)
    if (before) query = query.lte('created_at', before)

    const { data, error } = await query
    if (error) return errorResponse(error.message, 400)
    return jsonResponse({ data })
  }

  if (req.method === 'POST') {
    const body = await req.json().catch(() => null)
    if (!body) return errorResponse('Missing request body', 400)

    const treeId = String(body.tree_id ?? '').trim()
    const messageBody = String(body.body ?? '').trim()
    if (!treeId || !messageBody) return errorResponse('tree_id and body are required', 400)

    const access = await ensureTreeMember(service, treeId, user.id)
    if (!access.ok) return errorResponse(access.error, access.status)

    const payload = {
      tree_id: treeId,
      created_by: user.id,
      body: messageBody,
    }

    const { data, error } = await service
      .from('tree_messages')
      .insert(payload)
      .select('id, tree_id, created_by, body, created_at')
      .single()

    if (error) return errorResponse(error.message, 400)
    return jsonResponse({ data }, 201)
  }

  if (req.method === 'DELETE') {
    const messageId = url.searchParams.get('id')
    if (!messageId) return errorResponse('id is required', 400)

    const { data: message, error: messageError } = await service
      .from('tree_messages')
      .select('id, tree_id, created_by')
      .eq('id', messageId)
      .maybeSingle()

    if (messageError) return errorResponse(messageError.message, 400)
    if (!message) return errorResponse('Message not found', 404)
    if (message.created_by !== user.id) return errorResponse('Forbidden', 403)

    const access = await ensureTreeMember(service, message.tree_id, user.id)
    if (!access.ok) return errorResponse(access.error, access.status)

    const { error } = await service.from('tree_messages').delete().eq('id', messageId)
    if (error) return errorResponse(error.message, 400)
    return jsonResponse({ success: true })
  }

  return errorResponse('Method not allowed', 405)
})
