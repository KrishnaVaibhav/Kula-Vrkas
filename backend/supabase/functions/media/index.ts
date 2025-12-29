import { serve } from 'https://deno.land/std@0.224.0/http/server.ts'
import { createServiceClient, createUserClient } from '../_shared/supabase.ts'
import { errorResponse, handleOptions, jsonResponse } from '../_shared/response.ts'
import { ensureTreeMember } from '../_shared/access.ts'

const normalizePath = (path: string) => path.replace(/^\/+/, '')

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

    const mediaId = url.searchParams.get('id')
    const targetType = url.searchParams.get('target_type')
    const targetId = url.searchParams.get('target_id')

    if (mediaId) {
      const { data, error } = await service
        .from('media')
        .select('id, tree_id, created_by, kind, title, description, url, storage_path, metadata, created_at')
        .eq('tree_id', treeId)
        .eq('id', mediaId)
        .maybeSingle()

      if (error) return errorResponse(error.message, 400)
      return jsonResponse({ data })
    }

    if (targetType && targetId) {
      const { data, error } = await service
        .from('media_links')
        .select(
          'id, media_id, target_type, target_id, media:media_id (id, tree_id, created_by, kind, title, description, url, storage_path, metadata, created_at)',
        )
        .eq('tree_id', treeId)
        .eq('target_type', targetType)
        .eq('target_id', targetId)
        .order('created_at', { ascending: true })

      if (error) return errorResponse(error.message, 400)
      return jsonResponse({ data })
    }

    const { data, error } = await service
      .from('media')
      .select('id, tree_id, created_by, kind, title, description, url, storage_path, metadata, created_at')
      .eq('tree_id', treeId)
      .order('created_at', { ascending: true })

    if (error) return errorResponse(error.message, 400)
    return jsonResponse({ data })
  }

  if (req.method === 'POST') {
    const body = await req.json().catch(() => null)
    if (!body) return errorResponse('Missing request body', 400)

    const action = body.action ? String(body.action).trim().toLowerCase() : ''
    const treeId = String(body.tree_id ?? '').trim()
    if (!treeId) return errorResponse('tree_id is required', 400)

    const access = await ensureTreeMember(service, treeId, user.id)
    if (!access.ok) return errorResponse(access.error, access.status)

    if (action === 'sign-upload') {
      const rawPath = String(body.path ?? '').trim()
      if (!rawPath) return errorResponse('path is required', 400)

      const path = normalizePath(rawPath)
      if (!path.startsWith(`${treeId}/`)) {
        return errorResponse('path must start with tree_id/', 400)
      }

      const { data, error } = await service.storage.from('media').createSignedUploadUrl(path)
      if (error) return errorResponse(error.message, 400)
      return jsonResponse({ data })
    }

    if (action === 'sign-download') {
      const rawPath = String(body.path ?? '').trim()
      if (!rawPath) return errorResponse('path is required', 400)

      const path = normalizePath(rawPath)
      if (!path.startsWith(`${treeId}/`)) {
        return errorResponse('path must start with tree_id/', 400)
      }

      const expiresIn = Number(body.expires_in ?? 3600)
      const { data, error } = await service.storage.from('media').createSignedUrl(path, expiresIn)
      if (error) return errorResponse(error.message, 400)
      return jsonResponse({ data })
    }

    const kind = String(body.kind ?? '').trim()
    if (!kind) return errorResponse('kind is required', 400)

    const payload = {
      tree_id: treeId,
      created_by: user.id,
      kind,
      title: body.title ? String(body.title) : null,
      description: body.description ? String(body.description) : null,
      url: body.url ? String(body.url) : null,
      storage_path: body.storage_path ? String(body.storage_path) : null,
      metadata: typeof body.metadata === 'object' && body.metadata ? body.metadata : {},
    }

    const { data: mediaItem, error } = await service
      .from('media')
      .insert(payload)
      .select('id, tree_id, created_by, kind, title, description, url, storage_path, metadata, created_at')
      .single()

    if (error) return errorResponse(error.message, 400)

    const targetType = body.target_type ? String(body.target_type) : null
    const targetId = body.target_id ? String(body.target_id) : null

    if (targetType && targetId && mediaItem) {
      const { error: linkError } = await service.from('media_links').insert({
        tree_id: treeId,
        media_id: mediaItem.id,
        target_type: targetType,
        target_id: targetId,
      })

      if (linkError) return errorResponse(linkError.message, 400)
    }

    return jsonResponse({ data: mediaItem }, 201)
  }

  if (req.method === 'DELETE') {
    const mediaId = url.searchParams.get('id')
    if (!mediaId) return errorResponse('id is required', 400)

    const { data: mediaItem, error: mediaError } = await service
      .from('media')
      .select('id, tree_id')
      .eq('id', mediaId)
      .maybeSingle()
    if (mediaError) return errorResponse(mediaError.message, 400)
    if (!mediaItem) return errorResponse('Media not found', 404)

    const access = await ensureTreeMember(service, mediaItem.tree_id, user.id)
    if (!access.ok) return errorResponse(access.error, access.status)

    const { error } = await service.from('media').delete().eq('id', mediaId)
    if (error) return errorResponse(error.message, 400)
    return jsonResponse({ success: true })
  }

  return errorResponse('Method not allowed', 405)
})
