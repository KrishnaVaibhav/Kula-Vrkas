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

    const commentId = url.searchParams.get('id')
    const targetType = url.searchParams.get('target_type')
    const targetId = url.searchParams.get('target_id')
    const parentId = url.searchParams.get('parent_id')

    let query = service
      .from('comments')
      .select('id, tree_id, created_by, target_type, target_id, parent_id, body, created_at')
      .eq('tree_id', treeId)
      .order('created_at', { ascending: true })

    if (commentId) {
      const { data, error } = await query.eq('id', commentId).maybeSingle()
      if (error) return errorResponse(error.message, 400)
      return jsonResponse({ data })
    }

    if (targetType) query = query.eq('target_type', targetType)
    if (targetId) query = query.eq('target_id', targetId)
    if (parentId) query = query.eq('parent_id', parentId)

    const { data, error } = await query
    if (error) return errorResponse(error.message, 400)
    return jsonResponse({ data })
  }

  if (req.method === 'POST') {
    const body = await req.json().catch(() => null)
    if (!body) return errorResponse('Missing request body', 400)

    const treeId = String(body.tree_id ?? '').trim()
    const targetType = String(body.target_type ?? '').trim()
    const targetId = String(body.target_id ?? '').trim()
    const commentBody = String(body.body ?? '').trim()

    if (!treeId || !targetType || !targetId || !commentBody) {
      return errorResponse('tree_id, target_type, target_id, and body are required', 400)
    }

    const access = await ensureTreeMember(service, treeId, user.id)
    if (!access.ok) return errorResponse(access.error, access.status)

    const payload = {
      tree_id: treeId,
      created_by: user.id,
      target_type: targetType,
      target_id: targetId,
      parent_id: body.parent_id ? String(body.parent_id) : null,
      body: commentBody,
    }

    const { data, error } = await service
      .from('comments')
      .insert(payload)
      .select('id, tree_id, created_by, target_type, target_id, parent_id, body, created_at')
      .single()

    if (error) return errorResponse(error.message, 400)
    return jsonResponse({ data }, 201)
  }

  if (req.method === 'PATCH') {
    const body = await req.json().catch(() => null)
    if (!body) return errorResponse('Missing request body', 400)

    const commentId = String(body.id ?? '').trim()
    const commentBody = String(body.body ?? '').trim()
    if (!commentId || !commentBody) return errorResponse('id and body are required', 400)

    const { data: comment, error: commentError } = await service
      .from('comments')
      .select('id, tree_id, created_by')
      .eq('id', commentId)
      .maybeSingle()

    if (commentError) return errorResponse(commentError.message, 400)
    if (!comment) return errorResponse('Comment not found', 404)
    if (comment.created_by !== user.id) return errorResponse('Forbidden', 403)

    const access = await ensureTreeMember(service, comment.tree_id, user.id)
    if (!access.ok) return errorResponse(access.error, access.status)

    const { data, error } = await service
      .from('comments')
      .update({ body: commentBody })
      .eq('id', commentId)
      .select('id, tree_id, created_by, target_type, target_id, parent_id, body, created_at')

    if (error) return errorResponse(error.message, 400)
    if (!data || data.length === 0) return errorResponse('Comment not found', 404)
    return jsonResponse({ data: data[0] })
  }

  if (req.method === 'DELETE') {
    const commentId = url.searchParams.get('id')
    if (!commentId) return errorResponse('id is required', 400)

    const { data: comment, error: commentError } = await service
      .from('comments')
      .select('id, tree_id, created_by')
      .eq('id', commentId)
      .maybeSingle()

    if (commentError) return errorResponse(commentError.message, 400)
    if (!comment) return errorResponse('Comment not found', 404)
    if (comment.created_by !== user.id) return errorResponse('Forbidden', 403)

    const access = await ensureTreeMember(service, comment.tree_id, user.id)
    if (!access.ok) return errorResponse(access.error, access.status)

    const { error } = await service.from('comments').delete().eq('id', commentId)
    if (error) return errorResponse(error.message, 400)
    return jsonResponse({ success: true })
  }

  return errorResponse('Method not allowed', 405)
})
