import { beforeEach, describe, expect, it, vi } from 'vitest'
import { invokeFunction } from './edgeFunctions'
import { supabase } from './supabaseClient'

vi.mock('./supabaseClient', () => ({
  supabase: {
    functions: {
      invoke: vi.fn(),
    },
  },
}))

const invokeMock = vi.mocked(supabase.functions.invoke)

describe('invokeFunction', () => {
  beforeEach(() => {
    invokeMock.mockReset()
  })

  it('builds query strings from params', async () => {
    invokeMock.mockResolvedValue({
      data: { data: { ok: true } },
      error: null,
    })

    await invokeFunction('people', { params: { tree_id: 'tree-1', empty: '' } })

    expect(invokeMock).toHaveBeenCalledWith('people?tree_id=tree-1', { method: 'GET' })
  })

  it('returns data when function succeeds', async () => {
    invokeMock.mockResolvedValue({
      data: { data: { ok: true } },
      error: null,
    })

    const result = await invokeFunction<{ ok: boolean }>('trees')

    expect(result.data).toEqual({ ok: true })
    expect(result.error).toBeUndefined()
  })

  it('returns an error when supabase returns an error', async () => {
    invokeMock.mockResolvedValue({
      data: null,
      error: { message: 'Bad request' },
    })

    const result = await invokeFunction('trees')

    expect(result.error).toBe('Bad request')
  })

  it('returns an error when payload includes an error field', async () => {
    invokeMock.mockResolvedValue({
      data: { error: 'Denied' },
      error: null,
    })

    const result = await invokeFunction('trees')

    expect(result.error).toBe('Denied')
  })

  it('sends request bodies for non-GET calls', async () => {
    invokeMock.mockResolvedValue({
      data: { data: { ok: true } },
      error: null,
    })

    await invokeFunction('people', { method: 'POST', body: { name: 'Ada' } })

    expect(invokeMock).toHaveBeenCalledWith('people', { method: 'POST', body: { name: 'Ada' } })
  })
})
