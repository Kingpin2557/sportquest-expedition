import { afterEach, describe, expect, it, vi } from 'vitest'
import { recordChallengeSolved } from '../../src/utilities/recordChallengeSolved'

afterEach(() => vi.unstubAllGlobals())

describe('recordChallengeSolved', () => {
  it('posts the selected animal IDs and confirms server-validated success', async () => {
    const fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ correct: true }) })
    vi.stubGlobal('fetch', fetch)
    expect(await recordChallengeSolved(101, [11, 33])).toBe(true)
    expect(fetch).toHaveBeenCalledExactlyOnceWith('/api/challenges/101/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ animalIds: [11, 33] }),
      signal: expect.any(AbortSignal),
    })
  })

  it.each([{ correct: false }, {}, null, { correct: 'true' }])(
    'does not confirm an unsuccessful or malformed result (%j)',
    async (result) => {
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => result }))
      expect(await recordChallengeSolved(101, [11, 33])).toBe(false)
    },
  )

  it('handles HTTP errors without parsing the response', async () => {
    const json = vi.fn()
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, json }))
    expect(await recordChallengeSolved(101, [11, 33])).toBe(false)
    expect(json).not.toHaveBeenCalled()
  })

  it.each([new TypeError('Offline'), new DOMException('Timed out', 'TimeoutError')])(
    'handles network failures and request timeouts',
    async (error) => {
      vi.stubGlobal('fetch', vi.fn().mockRejectedValue(error))
      expect(await recordChallengeSolved(101, [11, 33])).toBe(false)
    },
  )

  it('handles malformed response JSON', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => {
          throw new SyntaxError('Invalid JSON')
        },
      }),
    )
    expect(await recordChallengeSolved(101, [11, 33])).toBe(false)
  })
})
