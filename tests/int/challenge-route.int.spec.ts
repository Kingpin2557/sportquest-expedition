// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { PayloadRequest } from 'payload'
import { Challenges } from '../../src/collections/Challenges'
import { activeChallenge, readActiveFlag } from '../../src/endpoints/activeChallenge'
import {
  fixedChallengeRoute,
  getChallengeRoute,
  type RouteChallenge,
} from '../../src/utilities/challengeRoute'

const route: RouteChallenge[] = [
  { id: 11, title: 'De volgorde', latitude: 51.05, longitude: 3.72 },
  { id: 22, title: 'De Afstand', latitude: 51.06, longitude: 3.73 },
  { id: 33, title: 'De bestemming', latitude: 51.07, longitude: 3.74 },
]
const find = vi.fn()
function request() {
  return { context: {}, payload: { find } } as unknown as PayloadRequest
}
function readFlag(data: RouteChallenge, req: PayloadRequest) {
  return readActiveFlag({ data, req } as unknown as Parameters<typeof readActiveFlag>[0])
}

beforeEach(() => {
  find.mockReset().mockResolvedValue({ docs: route })
})

describe('fixed challenge route', () => {
  it('keeps the required order regardless of collection sort order', () => {
    const state = getChallengeRoute([...route].reverse())
    expect(fixedChallengeRoute).toEqual(['de-volgorde', 'de-afstand', 'de-bestemming'])
    expect(state.route.map((challenge) => challenge?.id)).toEqual([11, 22, 33])
    expect(state.activeChallenge?.id).toBe(11)
    expect(state.configured).toBe(true)
  })

  it.each([0, 1, 2, 3])('advances after %i correct/solved challenges', (solvedCount) => {
    const docs = route.map((challenge, index) => ({ ...challenge, solved: index < solvedCount }))
    const state = getChallengeRoute(docs)
    expect(state.activeChallenge?.id ?? null).toBe(route[solvedCount]?.id ?? null)
    expect(state.complete).toBe(solvedCount === 3)
  })

  it('normalizes title capitalization and whitespace', () => {
    expect(
      getChallengeRoute(
        route.map((challenge) => ({ ...challenge, title: `  ${challenge.title.toUpperCase()}  ` })),
      ).activeChallenge?.id,
    ).toBe(11)
  })

  it('does not skip an unsolved earlier challenge when a later one was solved first', () => {
    expect(
      getChallengeRoute(route.map((challenge) => ({ ...challenge, solved: challenge.id === 22 })))
        .activeChallenge?.id,
    ).toBe(11)
  })

  it.each([[], route.slice(1), [...route, { ...route[0], id: 44 }]].map((docs) => ({ docs })))(
    'does not guess a target for a missing or duplicated route entry ($docs)',
    ({ docs }) => {
      const state = getChallengeRoute(docs)
      expect(state.configured).toBe(false)
      expect(state.complete).toBe(false)
      expect(state.activeChallenge).toBeNull()
    },
  )
})

describe('shared active challenge flag and endpoint', () => {
  it('adds a read-only virtual active checkbox to the challenge admin list', () => {
    const field = Challenges.fields.find((field) => 'name' in field && field.name === 'active')
    expect(field).toMatchObject({
      type: 'checkbox',
      virtual: true,
      admin: { position: 'sidebar', readOnly: true, disableListFilter: true },
      hooks: { afterRead: [readActiveFlag] },
    })
    expect(Challenges.admin?.defaultColumns).toContain('active')
    expect(Challenges.endpoints).toContainEqual({
      path: '/active-route',
      method: 'get',
      handler: activeChallenge,
    })
  })

  it('computes exactly one active flag and shares the route lookup within a request', async () => {
    const req = request()
    const flags = await Promise.all(route.map((doc) => readFlag(doc, req)))
    expect(flags).toEqual([true, false, false])
    expect(find).toHaveBeenCalledTimes(1)
    expect(find).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: 'challenges',
        depth: 0,
        select: { title: true, solved: true, latitude: true, longitude: true },
        context: { skipRouteActiveFlag: true },
      }),
    )
    expect(find.mock.calls[0][0]).not.toHaveProperty('req')
    expect(req.context).toEqual({})
  })

  it('avoids recursive active-flag reads in its internal lookup', async () => {
    const req = request()
    req.context.skipRouteActiveFlag = true
    expect(await readFlag(route[0], req)).toBe(false)
    expect(find).not.toHaveBeenCalled()
  })

  it('reflects a just-solved document before its transaction is committed', async () => {
    expect(await readFlag({ ...route[0], solved: true }, request())).toBe(false)
  })

  it('returns the next target as soon as a correct submission sets solved', async () => {
    find.mockResolvedValue({ docs: route.map((doc) => ({ ...doc, solved: doc.id === 11 })) })
    const response = await activeChallenge(request())
    expect(response.status).toBe(200)
    expect(response.headers.get('Cache-Control')).toBe('no-store')
    expect((await response.json()).activeChallenge).toMatchObject({ id: 22, title: 'De Afstand' })
    expect(await readFlag({ ...route[1], solved: false }, request())).toBe(true)
  })

  it('returns no active target once the route is complete', async () => {
    find.mockResolvedValue({ docs: route.map((doc) => ({ ...doc, solved: true })) })
    expect(await (await activeChallenge(request())).json()).toMatchObject({
      complete: true,
      activeChallenge: null,
    })
  })

  it('uses fresh route data for a new request', async () => {
    expect((await (await activeChallenge(request())).json()).activeChallenge.id).toBe(11)
    find.mockResolvedValue({ docs: route.map((doc) => ({ ...doc, solved: doc.id === 11 })) })
    expect((await (await activeChallenge(request())).json()).activeChallenge.id).toBe(22)
    expect(find).toHaveBeenCalledTimes(2)
  })

  it('returns a retryable failure rather than a guessed target if loading fails', async () => {
    find.mockRejectedValue(new Error('Private database details'))
    const response = await activeChallenge(request())
    expect(response.status).toBe(503)
    expect(await response.json()).toEqual({ error: 'Unable to load the active challenge.' })
  })
})
