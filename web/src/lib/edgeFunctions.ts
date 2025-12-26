import { supabase } from './supabaseClient'

type InvokeParams = Record<string, string | number | boolean | null | undefined>
type InvokeOptions = {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE'
  params?: InvokeParams
  body?: unknown
}

const buildQuery = (params?: InvokeParams) => {
  if (!params) return ''
  const search = new URLSearchParams()
  Object.entries(params).forEach(([key, value]) => {
    if (value === null || value === undefined || value === '') return
    search.set(key, String(value))
  })
  const query = search.toString()
  return query ? `?${query}` : ''
}

export const invokeFunction = async <T>(
  name: string,
  options: InvokeOptions = {},
): Promise<{ data?: T; error?: string }> => {
  const method = options.method ?? 'GET'
  const path = `${name}${buildQuery(options.params)}`
  const invokeOptions: { method: string; body?: unknown } = { method }
  if (options.body !== undefined) {
    invokeOptions.body = options.body
  }

  const { data, error } = await supabase.functions.invoke(path, invokeOptions)
  if (error) {
    return { error: error.message }
  }

  if (data && typeof data === 'object' && 'error' in data) {
    const message =
      typeof (data as { error?: unknown }).error === 'string'
        ? (data as { error?: string }).error
        : 'Request failed'
    return { error: message }
  }

  if (data && typeof data === 'object' && 'data' in data) {
    return { data: (data as { data: T }).data }
  }

  return { data: data as T }
}
