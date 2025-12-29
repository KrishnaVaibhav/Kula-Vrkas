import { serve } from 'https://deno.land/std@0.224.0/http/server.ts'
import { createServiceClient } from '../_shared/supabase.ts'
import { errorResponse, handleOptions, jsonResponse } from '../_shared/response.ts'

serve(async (req) => {
  const options = handleOptions(req)
  if (options) return options

  if (req.method !== 'GET') {
    return errorResponse('Method not allowed', 405)
  }

  const supabase = createServiceClient()
  const url = new URL(req.url)
  const type = url.searchParams.get('type')

  if (type === 'schemes') {
    const { data, error } = await supabase
      .from('relationship_schemes')
      .select('id, name, locale')
      .order('name', { ascending: true })
    if (error) return errorResponse(error.message, 400)
    return jsonResponse({ data })
  }

  if (type === 'terms') {
    const schemeId = url.searchParams.get('scheme_id')
    if (!schemeId) return errorResponse('scheme_id is required', 400)

    const { data, error } = await supabase
      .from('relationship_terms')
      .select('type_key, label, short_label')
      .eq('scheme_id', schemeId)
    if (error) return errorResponse(error.message, 400)
    return jsonResponse({ data })
  }

  return errorResponse('Unsupported lookup type', 400)
})
