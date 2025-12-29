import { serve } from 'https://deno.land/std@0.224.0/http/server.ts'
import { createServiceClient, createUserClient } from '../_shared/supabase.ts'
import { errorResponse, handleOptions, jsonResponse } from '../_shared/response.ts'
import { ensureTreeMember } from '../_shared/access.ts'

const normalizeEmail = (value: string) => value.trim().toLowerCase()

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
    const inviteId = url.searchParams.get('id')
    const treeId = url.searchParams.get('tree_id')
    const status = url.searchParams.get('status')
    const mode = url.searchParams.get('mode')
    const userEmail = user.email ? normalizeEmail(user.email) : ''

    let query = service
      .from('collaboration_invites')
      .select(
        'id, tree_id, requester_id, recipient_email, recipient_id, relationship_key, status, message, created_at, updated_at',
      )
      .order('created_at', { ascending: false })

    if (inviteId) {
      const { data, error } = await query.eq('id', inviteId).maybeSingle()
      if (error) return errorResponse(error.message, 400)
      return jsonResponse({ data })
    }

    if (treeId) query = query.eq('tree_id', treeId)
    if (status) query = query.eq('status', status)

    if (mode === 'sent') {
      query = query.eq('requester_id', user.id)
    } else if (mode === 'received') {
      if (userEmail) {
        query = query.or(`recipient_id.eq.${user.id},recipient_email.eq.${userEmail}`)
      } else {
        query = query.eq('recipient_id', user.id)
      }
    } else if (userEmail) {
      query = query.or(
        `requester_id.eq.${user.id},recipient_id.eq.${user.id},recipient_email.eq.${userEmail}`,
      )
    } else {
      query = query.or(`requester_id.eq.${user.id},recipient_id.eq.${user.id}`)
    }

    const { data, error } = await query
    if (error) return errorResponse(error.message, 400)
    return jsonResponse({ data })
  }

  if (req.method === 'POST') {
    const body = await req.json().catch(() => null)
    if (!body) return errorResponse('Missing request body', 400)

    const treeId = String(body.tree_id ?? '').trim()
    const recipientEmailRaw = String(body.recipient_email ?? '').trim()
    const recipientEmail = normalizeEmail(recipientEmailRaw)

    if (!treeId || !recipientEmail) {
      return errorResponse('tree_id and recipient_email are required', 400)
    }

    const requesterEmail = user.email ? normalizeEmail(user.email) : ''
    if (requesterEmail && recipientEmail === requesterEmail) {
      return errorResponse('You cannot invite yourself', 400)
    }

    const access = await ensureTreeMember(service, treeId, user.id)
    if (!access.ok) return errorResponse(access.error, access.status)

    const payload = {
      tree_id: treeId,
      requester_id: user.id,
      recipient_email: recipientEmail,
      recipient_id: body.recipient_id ? String(body.recipient_id) : null,
      relationship_key: body.relationship_key ? String(body.relationship_key) : null,
      message: body.message ? String(body.message) : null,
      status: 'pending',
    }

    const { data, error } = await service
      .from('collaboration_invites')
      .insert(payload)
      .select(
        'id, tree_id, requester_id, recipient_email, recipient_id, relationship_key, status, message, created_at, updated_at',
      )
      .single()

    if (error) return errorResponse(error.message, 400)
    return jsonResponse({ data }, 201)
  }

  if (req.method === 'PATCH') {
    const body = await req.json().catch(() => null)
    if (!body) return errorResponse('Missing request body', 400)

    const inviteId = String(body.id ?? '').trim()
    if (!inviteId) return errorResponse('id is required', 400)

    const action = String(body.action ?? body.status ?? '').trim().toLowerCase()
    if (!action) return errorResponse('action is required', 400)

    const { data: invite, error } = await service
      .from('collaboration_invites')
      .select(
        'id, tree_id, requester_id, recipient_email, recipient_id, relationship_key, status, message, created_at, updated_at',
      )
      .eq('id', inviteId)
      .maybeSingle()

    if (error) return errorResponse(error.message, 400)
    if (!invite) return errorResponse('Invite not found', 404)

    const userEmail = user.email ? normalizeEmail(user.email) : ''
    const recipientEmail = invite.recipient_email ? normalizeEmail(invite.recipient_email) : ''
    const isRecipient = invite.recipient_id === user.id || (!!userEmail && userEmail === recipientEmail)
    const isRequester = invite.requester_id === user.id

    if (action === 'accept' || action === 'decline') {
      if (!isRecipient) return errorResponse('Only the recipient can update this invite', 403)
      if (invite.status !== 'pending') return errorResponse('Invite is not pending', 409)

      const nextStatus = action === 'accept' ? 'accepted' : 'declined'
      const updates: Record<string, unknown> = { status: nextStatus }
      if (!invite.recipient_id) updates.recipient_id = user.id

      const { data: updated, error: updateError } = await service
        .from('collaboration_invites')
        .update(updates)
        .eq('id', inviteId)
        .select(
          'id, tree_id, requester_id, recipient_email, recipient_id, relationship_key, status, message, created_at, updated_at',
        )
        .single()

      if (updateError) return errorResponse(updateError.message, 400)

      if (action === 'accept') {
        const { error: memberError } = await service.from('tree_members').upsert(
          {
            tree_id: invite.tree_id,
            user_id: user.id,
            role: 'editor',
          },
          { onConflict: 'tree_id,user_id' },
        )

        if (memberError) return errorResponse(memberError.message, 400)
      }

      return jsonResponse({ data: updated })
    }

    if (action === 'cancel' || action === 'revoke') {
      if (!isRequester) return errorResponse('Only the requester can cancel this invite', 403)

      const { data: updated, error: updateError } = await service
        .from('collaboration_invites')
        .update({ status: 'cancelled' })
        .eq('id', inviteId)
        .select(
          'id, tree_id, requester_id, recipient_email, recipient_id, relationship_key, status, message, created_at, updated_at',
        )
        .single()

      if (updateError) return errorResponse(updateError.message, 400)
      return jsonResponse({ data: updated })
    }

    return errorResponse('Unsupported action', 400)
  }

  if (req.method === 'DELETE') {
    const inviteId = url.searchParams.get('id')
    if (!inviteId) return errorResponse('id is required', 400)

    const { data: invite, error: inviteError } = await service
      .from('collaboration_invites')
      .select('id, requester_id')
      .eq('id', inviteId)
      .maybeSingle()
    if (inviteError) return errorResponse(inviteError.message, 400)
    if (!invite) return errorResponse('Invite not found', 404)
    if (invite.requester_id !== user.id) {
      return errorResponse('Only the requester can delete this invite', 403)
    }

    const { error } = await service.from('collaboration_invites').delete().eq('id', inviteId)
    if (error) return errorResponse(error.message, 400)
    return jsonResponse({ success: true })
  }

  return errorResponse('Method not allowed', 405)
})
