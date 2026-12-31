// @vitest-environment node
import type { PayloadRequest } from 'payload'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Challenges } from '../../src/collections/Challenges'
import { backpack } from '../../src/endpoints/backpack'
import { resetChallenges } from '../../src/endpoints/resetChallenges'

const beginTransaction = vi.fn()
const commitTransaction = vi.fn()
const rollbackTransaction = vi.fn()
const update = vi.fn()
const find = vi.fn()
const db = {
  beginTransaction,
  commitTransaction,
  rollbackTransaction,
  bulkOperationsSingleTransaction: false,
}
function request(body: unknown = { confirm: true }) {
  return {
    user: { id: 1, collection: 'users' },
    url: 'https://sportquest.example/api/challenges/reset-progress',
    headers: new Headers({
      'Content-Type': 'application/json',
      Origin: 'https://sportquest.example',
    }),
    json: vi.fn().mockResolvedValue(body),
    context: { existing: true },
    payload: { db, update, find },
  } as unknown as PayloadRequest
}

beforeEach(() => {
  vi.resetAllMocks()
  db.bulkOperationsSingleTransaction = false
  beginTransaction.mockResolvedValue('reset-transaction')
  commitTransaction.mockResolvedValue(undefined)
  rollbackTransaction.mockResolvedValue(undefined)
  update.mockResolvedValue({ docs: [], errors: [] })
})

function expectNoWrites() {
  expect(beginTransaction).not.toHaveBeenCalled()
  expect(update).not.toHaveBeenCalled()
  expect(commitTransaction).not.toHaveBeenCalled()
}

describe('POST /api/challenges/reset-progress', () => {
  it('registers the POST endpoint', () => {
    expect(Challenges.endpoints).toContainEqual({
      path: '/reset-progress',
      method: 'post',
      handler: resetChallenges,
    })
  })

  it('returns 401 for anonymous requests', async () => {
    const req = request()
    req.user = null
    expect((await resetChallenges(req)).status).toBe(401)
    expectNoWrites()
  })

  it('returns 403 for another auth collection, even with admin-looking roles', async () => {
    const req = request()
    Object.assign(req, { user: { id: 1, collection: 'visitors', roles: ['admin'] } })
    expect((await resetChallenges(req)).status).toBe(403)
    expectNoWrites()
  })

  it.each([
    'https://attacker.example',
    'http://sportquest.example',
    'https://sportquest.example:444',
    'null',
    '',
    'https://sportquest.example/path',
  ])('rejects a nonmatching Origin: %s', async (origin) => {
    const req = request()
    req.headers.set('origin', origin)
    expect((await resetChallenges(req)).status).toBe(403)
    expectNoWrites()
  })

  it('fails closed when Origin cannot be checked against a valid request URL', async () => {
    const req = request()
    Object.assign(req, { url: '/api/challenges/reset-progress' })
    expect((await resetChallenges(req)).status).toBe(403)
    expectNoWrites()
  })

  it.each([
    null,
    'text/plain',
    'application/x-www-form-urlencoded',
    'multipart/form-data',
    'application/jsonp',
  ])('requires JSON content type (%j)', async (contentType) => {
    const req = request()
    if (contentType === null) req.headers.delete('content-type')
    else req.headers.set('content-type', contentType)
    expect((await resetChallenges(req)).status).toBe(400)
    expect(req.json).not.toHaveBeenCalled()
    expectNoWrites()
  })

  it.each([
    null,
    [],
    {},
    { confirm: false },
    { confirm: 'true' },
    { confirm: 1 },
    true,
    'confirm:true',
  ])('requires explicit boolean confirmation (%j)', async (body) => {
    expect((await resetChallenges(request(body))).status).toBe(400)
    expectNoWrites()
  })

  it('rejects malformed JSON without exposing parser details', async () => {
    const req = request()
    vi.mocked(req.json!).mockRejectedValue(new Error('Secret parser details'))
    const response = await resetChallenges(req)
    expect(response.status).toBe(400)
    expect(await response.json()).toEqual({ error: 'A JSON body with confirm:true is required.' })
    expectNoWrites()
  })

  it('rejects a missing body reader', async () => {
    const req = request()
    delete req.json
    expect((await resetChallenges(req)).status).toBe(400)
    expectNoWrites()
  })

  it.each([true, false])(
    'allows a users admin without roles and Origin present=%j',
    async (includeOrigin) => {
      const req = request()
      if (!includeOrigin) req.headers.delete('origin')
      req.headers.set('content-type', 'application/json; charset=utf-8')
      const response = await resetChallenges(req)
      expect(response.status).toBe(200)
      expect(response.headers.get('Cache-Control')).toBe('no-store')
      expect(await response.json()).toEqual({ success: true, resetCount: 0 })
      expect(update).toHaveBeenCalledExactlyOnceWith({
        collection: 'challenges',
        where: {},
        limit: 0,
        data: { solved: false, solvedAt: null },
        depth: 0,
        select: { solved: true },
        overrideAccess: true,
        req: expect.objectContaining({
          transactionID: 'reset-transaction',
          context: { existing: true, skipRouteActiveFlag: true },
        }),
      })
      const transactionReq = update.mock.calls[0][0].req
      expect(transactionReq).not.toBe(req)
      expect(transactionReq.payload).toBe(req.payload)
      expect(req).not.toHaveProperty('transactionID')
      expect(req.context).toEqual({ existing: true })
      expect(beginTransaction).toHaveBeenCalledOnce()
      expect(commitTransaction).toHaveBeenCalledExactlyOnceWith('reset-transaction')
      expect(rollbackTransaction).not.toHaveBeenCalled()
      expect(beginTransaction.mock.invocationCallOrder[0]).toBeLessThan(
        update.mock.invocationCallOrder[0],
      )
      expect(update.mock.invocationCallOrder[0]).toBeLessThan(
        commitTransaction.mock.invocationCallOrder[0],
      )
    },
  )

  it.each([false, undefined])(
    'allows atomic bulk transaction mode when the flag is %j',
    async (flag) => {
      Object.assign(db, { bulkOperationsSingleTransaction: flag })
      update.mockResolvedValue({ docs: [{ id: 1 }, { id: 2 }, { id: 3 }], errors: [] })
      const response = await resetChallenges(request())
      expect(response.status).toBe(200)
      expect(await response.json()).toEqual({ success: true, resetCount: 3 })
      expect(commitTransaction).toHaveBeenCalledExactlyOnceWith('reset-transaction')
      expect(rollbackTransaction).not.toHaveBeenCalled()
    },
  )

  it('isolates transaction state safely when Payload supplies a native Request', async () => {
    const base = request()
    const req = Object.assign(new Request(base.url!, { headers: base.headers }), {
      user: base.user,
      json: base.json,
      context: base.context,
      payload: base.payload,
    }) as PayloadRequest
    update.mockImplementation(async ({ req: transactionReq }) => {
      // createLocalReq accesses these properties before invoking the bulk operation.
      expect(transactionReq.headers.get('content-type')).toBe('application/json')
      expect(transactionReq.url).toBe(req.url)
      return { docs: [], errors: [] }
    })
    expect((await resetChallenges(req)).status).toBe(200)
    expect(req).not.toHaveProperty('transactionID')
    expect(req.context).toEqual({ existing: true })
  })

  it('resets every document, preserves content, and immediately empties Backpack (in-memory transaction)', async () => {
    let docs = Array.from({ length: 215 }, (_, index) => ({
      id: index + 1,
      title: `Challenge ${index}`,
      hint: index === 0 ? '' : `Hint ${index}`,
      correctAnimals: [1, 2],
      hintImage: 17,
      latitude: 51,
      description: { content: 'Preserve' },
      solved: index % 2 === 0,
      solvedAt: index % 2 === 0 ? '2026-12-31T12:00:00.000Z' : null,
    }))
    const before = structuredClone(docs)
    let pending = structuredClone(docs)
    beginTransaction.mockImplementation(async () => {
      pending = structuredClone(docs)
      return 'reset-transaction'
    })
    update.mockImplementation(async ({ data, req }) => {
      expect(req.transactionID).toBe('reset-transaction')
      pending = pending.map((doc) => ({ ...doc, ...data }))
      return { docs: pending, errors: [] }
    })
    commitTransaction.mockImplementation(async () => {
      docs = pending
    })
    find.mockImplementation(async ({ where, page, limit }) => {
      const solved = docs.filter((doc) => doc.solved === where.solved.equals)
      return {
        docs: solved.slice((page - 1) * limit, page * limit),
        hasNextPage: page * limit < solved.length,
      }
    })
    const req = request()
    expect((await (await backpack(req)).json()).hints).toHaveLength(108)
    const response = await resetChallenges(req)
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ success: true, resetCount: 215 })
    expect(docs).toEqual(before.map((doc) => ({ ...doc, solved: false, solvedAt: null })))
    expect(await (await backpack(req)).json()).toEqual({ hints: [] })
  })

  it('rolls back already-updated documents on returned partial bulk errors (in-memory transaction)', async () => {
    let docs = [
      { id: 1, solved: true },
      { id: 2, solved: true },
    ]
    let pending = structuredClone(docs)
    update.mockImplementation(async () => {
      pending[0].solved = false
      return { docs: [pending[0]], errors: [{ id: 2, message: 'private SQL failure' }] }
    })
    commitTransaction.mockImplementation(async () => {
      docs = pending
    })
    rollbackTransaction.mockImplementation(async () => {
      pending = structuredClone(docs)
    })
    const response = await resetChallenges(request())
    expect(response.status).toBe(503)
    expect(await response.json()).toEqual({ error: 'Unable to reset challenge progress.' })
    expect(commitTransaction).not.toHaveBeenCalled()
    expect(rollbackTransaction).toHaveBeenCalledExactlyOnceWith('reset-transaction')
    expect(docs).toEqual([
      { id: 1, solved: true },
      { id: 2, solved: true },
    ])
    expect(pending).toEqual(docs)
  })

  it.each(['begin', 'update', 'commit', 'rollback'])(
    'returns a generic no-store failure on %s failure',
    async (stage) => {
      const error = new Error('postgres://user:secret@internal/db')
      if (stage === 'begin') beginTransaction.mockRejectedValue(error)
      if (stage === 'update' || stage === 'rollback') update.mockRejectedValue(error)
      if (stage === 'commit') commitTransaction.mockRejectedValue(error)
      if (stage === 'rollback') rollbackTransaction.mockRejectedValue(error)
      const response = await resetChallenges(request())
      expect(response.status).toBe(503)
      expect(response.headers.get('Cache-Control')).toBe('no-store')
      expect(await response.json()).toEqual({ error: 'Unable to reset challenge progress.' })
      if (stage === 'begin') {
        expect(update).not.toHaveBeenCalled()
        expect(rollbackTransaction).not.toHaveBeenCalled()
      } else expect(rollbackTransaction).toHaveBeenCalledWith('reset-transaction')
      if (stage !== 'commit') expect(commitTransaction).not.toHaveBeenCalled()
    },
  )

  it('does not commit when Payload has aborted the request transaction', async () => {
    update.mockImplementation(async ({ req }) => {
      delete req.transactionID
      return { docs: [], errors: [] }
    })
    expect((await resetChallenges(request())).status).toBe(503)
    expect(commitTransaction).not.toHaveBeenCalled()
    expect(rollbackTransaction).toHaveBeenCalledWith('reset-transaction')
  })

  it('fails closed when transactions are disabled', async () => {
    beginTransaction.mockResolvedValue(null)
    expect((await resetChallenges(request())).status).toBe(503)
    expect(update).not.toHaveBeenCalled()
    expect(commitTransaction).not.toHaveBeenCalled()
  })

  it('refuses Payload per-document bulk transaction mode before writing', async () => {
    db.bulkOperationsSingleTransaction = true
    expect((await resetChallenges(request())).status).toBe(503)
    expectNoWrites()
  })
})
