import { corsHeaders } from './cors.ts'

export const jsonResponse = (payload: unknown, status = 200) => {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json',
    },
  })
}

export const errorResponse = (message: string, status = 400, details?: unknown) => {
  return jsonResponse(
    {
      error: message,
      details,
    },
    status,
  )
}

export const handleOptions = (req: Request) => {
  if (req.method !== 'OPTIONS') return null
  return new Response('ok', { headers: corsHeaders })
}
