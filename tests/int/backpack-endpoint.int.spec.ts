// @vitest-environment node
import type { PayloadRequest } from 'payload'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Challenges } from '../../src/collections/Challenges'
import { backpack } from '../../src/endpoints/backpack'
import { readActiveFlag } from '../../src/endpoints/activeChallenge'

const find = vi.fn()
function request() {
  return { user: null, context: { existing: true }, payload: { find } } as unknown as PayloadRequest
}
function challenge(id: number, title = `Other ${id}`, extra: Record<string, unknown> = {}) {
  return { id, title, solved: true, hint: `Hint ${id}`, solvedAt: null, ...extra }
}

beforeEach(() => {
  find.mockReset().mockResolvedValue({ docs: [], hasNextPage: false })
})

describe('GET /api/challenges/backpack', () => {
  it('registers the fixed public GET endpoint before the parameterized submit route', () => {
    const endpoints = Challenges.endpoints || []
    expect(endpoints).toContainEqual({ path: '/backpack', method: 'get', handler: backpack })
    expect(endpoints.findIndex(({ path }) => path === '/backpack')).toBeLessThan(
      endpoints.findIndex(({ path }) => path === '/:id/submit'),
    )
  })

  it('returns an empty no-store response when no saved flags are true', async () => {
    const response = await backpack(request())
    expect(response.status).toBe(200)
    expect(response.headers.get('Cache-Control')).toBe('no-store')
    expect(await response.json()).toEqual({ hints: [] })
  })

  it('selects only solved membership and safe fields, populating images at depth 1', async () => {
    const req = request()
    await backpack(req)
    expect(find).toHaveBeenCalledExactlyOnceWith({
      collection: 'challenges',
      where: { solved: { equals: true } },
      depth: 1,
      limit: 100,
      page: 1,
      sort: 'id',
      select: { title: true, hint: true, hintImage: true, solvedAt: true },
      overrideAccess: true,
      context: { skipRouteActiveFlag: true },
    })
    expect(find.mock.calls[0][0]).not.toHaveProperty('req')
    expect(req.context).toEqual({ existing: true })
    const guardedReq = { ...req, context: find.mock.calls[0][0].context } as PayloadRequest
    expect(await readActiveFlag({ req: guardedReq } as Parameters<typeof readActiveFlag>[0])).toBe(
      false,
    )
    expect(find).toHaveBeenCalledTimes(1)
  })

  it('keeps all solved challenges including empty hints and returns no answer or media metadata', async () => {
    find.mockResolvedValue({
      docs: [
        challenge(1, 'De volgorde', {
          hint: '',
          correctAnimals: [99],
          description: 'Private extra content',
          hintImage: { id: 7, url: '/media/hint.png', alt: 'A hint', filename: 'secret.png' },
          solvedAt: '2026-12-31T12:00:00.000Z',
        }),
        challenge(2, 'De Afstand', { hint: null, hintImage: 7 }),
        challenge(3, 'De bestemming', { hint: undefined, hintImage: { alt: 'Missing URL' } }),
      ],
      hasNextPage: false,
    })
    const body = await (await backpack(request())).json()
    expect(body).toEqual({
      hints: [
        {
          challengeId: 1,
          title: 'De volgorde',
          hint: '',
          image: { url: '/media/hint.png', alt: 'A hint' },
          solvedAt: '2026-12-31T12:00:00.000Z',
        },
        { challengeId: 2, title: 'De Afstand', hint: '', solvedAt: null },
        { challengeId: 3, title: 'De bestemming', hint: '', solvedAt: null },
      ],
    })
    expect(body.hints).toHaveLength(3)
  })

  it('orders fixed route entries first and keeps other challenges stable across every page', async () => {
    const docs = Array.from({ length: 205 }, (_, index) => challenge(index + 1))
    docs[9].title = 'De bestemming'
    docs[104].title = 'DE AFSTAND'
    docs[203].title = '  De volgorde  '
    find.mockImplementation(async ({ page, where, limit }) => {
      expect(where).toEqual({ solved: { equals: true } })
      return { docs: docs.slice((page - 1) * limit, page * limit), hasNextPage: page < 3 }
    })
    const body = await (await backpack(request())).json()
    expect(body.hints).toHaveLength(205)
    expect(body.hints.map((hint: { challengeId: number }) => hint.challengeId)).toEqual([
      204,
      105,
      10,
      ...docs.filter(({ id }) => ![204, 105, 10].includes(id)).map(({ id }) => id),
    ])
    expect(find.mock.calls.map(([options]) => options.page)).toEqual([1, 2, 3])
  })

  it('never loads unsolved hints or answers even when a client supplies query overrides', async () => {
    const docs = [
      challenge(1),
      challenge(2, 'Unsolved', { solved: false, hint: 'Do not disclose' }),
    ]
    find.mockImplementation(async ({ where }) => ({
      docs: docs.filter(({ solved }) => solved === where.solved.equals),
      hasNextPage: false,
    }))
    const req = request()
    req.query = {
      where: { solved: { equals: false } },
      depth: 10,
      select: { correctAnimals: true },
    }
    const body = await (await backpack(req)).json()
    expect(body.hints.map((hint: { challengeId: number }) => hint.challengeId)).toEqual([1])
    expect(JSON.stringify(body)).not.toContain('Do not disclose')
  })

  it.each([1, 2])(
    'redacts a failure on page %i without returning partial hints',
    async (failedPage) => {
      find.mockImplementation(async ({ page }) => {
        if (page === failedPage) throw new Error('postgres://secret/password')
        return { docs: [challenge(1)], hasNextPage: true }
      })
      const response = await backpack(request())
      expect(response.status).toBe(503)
      expect(response.headers.get('Cache-Control')).toBe('no-store')
      expect(await response.json()).toEqual({ error: 'Unable to load Backpack.' })
    },
  )
})
