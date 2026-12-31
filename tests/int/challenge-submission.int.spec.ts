// @vitest-environment node

import { NotFound, type Field, type PayloadRequest } from 'payload'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Challenges } from '../../src/collections/Challenges'
import { submitChallenge } from '../../src/endpoints/submitChallenge'
import { up, down } from '../../src/migrations/20261231_150000_challenge_hint_status'
import { migrations } from '../../src/migrations'

vi.mock('@payloadcms/db-postgres', () => ({
  sql: (strings: TemplateStringsArray) => strings.join(''),
}))

function namedField(fields: Field[], name: string) {
  const field = fields.find((field) => 'name' in field && field.name === name)
  if (!field) throw new Error(`Missing field: ${name}`)
  return field
}

const endpoint =
  Challenges.endpoints && Challenges.endpoints.find((item) => item.path === '/:id/submit')
if (!endpoint) throw new Error('Missing challenge submission endpoint')
const submit = endpoint.handler

const findByID = vi.fn()
const update = vi.fn()

function request(body: unknown = { animalIds: [22, 11] }, id: unknown = '101') {
  return {
    routeParams: { id },
    json: vi.fn().mockResolvedValue(body),
    payload: { findByID, update },
    user: null,
  } as unknown as PayloadRequest
}

function configuredChallenge(overrides: Record<string, unknown> = {}) {
  return {
    id: 101,
    correctAnimals: [11, 22],
    hint: '  Look under the bridge.  ',
    solved: false,
    solvedAt: null,
    ...overrides,
  }
}

beforeEach(() => {
  vi.resetAllMocks()
  findByID.mockResolvedValue(configuredChallenge())
  update.mockResolvedValue({})
})

describe('challenge submission admin configuration', () => {
  it('registers the public POST handler and preserves existing collection access', () => {
    expect(endpoint).toMatchObject({ method: 'post', handler: submitChallenge })
    expect(Object.keys(Challenges.access ?? {})).toEqual(['read', 'update'])
    const req = request()
    expect(Challenges.access?.read?.({ req })).toBe(true)
    expect(Challenges.access?.update?.({ req })).toBe(true)
  })

  it('adds an optional image-only upload in Answers & Hint without moving the other tabs', () => {
    const tabs = Challenges.fields.find((field) => field.type === 'tabs')
    if (!tabs || tabs.type !== 'tabs') throw new Error('Missing challenge tabs')
    expect(tabs.tabs.map((tab) => tab.label)).toEqual(['Information', 'Location', 'Answers & Hint'])
    const hintImage = namedField(tabs.tabs[2].fields, 'hintImage')
    expect(hintImage).toMatchObject({
      type: 'upload',
      relationTo: 'media',
      filterOptions: { mimeType: { contains: 'image/' } },
      admin: { description: 'Optional image displayed beside the earned hint in Backpack.' },
    })
    expect(hintImage).not.toHaveProperty('required', true)
  })

  it('shows global solved status in the list and editable sidebar fields', () => {
    expect(Challenges.admin?.defaultColumns).toEqual([
      'title',
      'active',
      'solved',
      'solvedAt',
      'updatedAt',
    ])
    expect(namedField(Challenges.fields, 'solved')).toMatchObject({
      type: 'checkbox',
      defaultValue: false,
      admin: {
        position: 'sidebar',
        description: 'Solved at least once by any visitor. This status is global, not per visitor.',
      },
    })
    expect(namedField(Challenges.fields, 'solvedAt')).toMatchObject({
      type: 'date',
      admin: {
        position: 'sidebar',
        description: 'When a visitor last submitted a correct answer (global timestamp).',
      },
    })
    expect(namedField(Challenges.fields, 'solved').admin).not.toHaveProperty('readOnly', true)
    expect(namedField(Challenges.fields, 'solvedAt').admin).not.toHaveProperty('readOnly', true)
  })

  it.each(['solved', 'solvedAt'])(
    'limits API create and update access to admins for %s',
    async (name) => {
      const field = namedField(Challenges.fields, name)
      if (field.type !== 'checkbox' && field.type !== 'date')
        throw new Error('Unexpected status field')
      expect(field.access?.create).toBeTypeOf('function')
      expect(field.access?.update).toBeTypeOf('function')
      for (const user of [
        null,
        { id: 1, collection: 'visitors' },
        { id: 1, collection: 'users' },
      ]) {
        const req = Object.assign(request(), { user })
        expect(await field.access?.create?.({ req })).toBe(user?.collection === 'users')
        expect(await field.access?.update?.({ req })).toBe(user?.collection === 'users')
      }
    },
  )
})

describe('additive challenge hint/status migration (mocked SQL, no database)', () => {
  it('registers the new migration after the existing migration', () => {
    expect(migrations.map((migration) => migration.name)).toEqual([
      '20261206_163815',
      '20261231_150000_challenge_hint_status',
      '20261231_160000_map_live_location',
    ])
    expect(migrations[1]).toMatchObject({ up, down })
  })

  it('only adds the three guarded columns, guarded media FK, and guarded index', async () => {
    const execute = vi.fn().mockResolvedValue(undefined)
    await up({ db: { execute } } as unknown as Parameters<typeof up>[0])
    expect(execute).toHaveBeenCalledOnce()
    const statement = execute.mock.calls[0][0] as string
    expect(statement).toContain('ADD COLUMN IF NOT EXISTS "solved" boolean DEFAULT false')
    expect(statement).toContain('ADD COLUMN IF NOT EXISTS "solved_at" timestamp(3) with time zone')
    expect(statement).toContain('ADD COLUMN IF NOT EXISTS "hint_image_id" integer')
    expect(statement.match(/ADD COLUMN/g)).toHaveLength(3)
    expect(statement).toContain('IF NOT EXISTS (')
    expect(statement).toContain("conname = 'challenges_hint_image_id_media_id_fk'")
    expect(statement).toContain("conrelid = 'public.challenges'::regclass")
    expect(statement).toContain('FOREIGN KEY ("hint_image_id") REFERENCES "public"."media"("id")')
    expect(statement).toContain('ON DELETE SET NULL ON UPDATE NO ACTION')
    expect(statement).toContain('CREATE INDEX IF NOT EXISTS "challenges_hint_image_idx"')
    expect(statement).toContain('ON "public"."challenges" USING btree ("hint_image_id")')
    expect(statement.match(/ALTER TABLE "public"\."challenges"/g)).toHaveLength(2)
    expect(statement).not.toMatch(/\b(?:DROP|CREATE TABLE|TRUNCATE)\b/)
  })

  it('limits rollback to the new constraint, index, and three columns', async () => {
    const execute = vi.fn().mockResolvedValue(undefined)
    await down({ db: { execute } } as unknown as Parameters<typeof down>[0])
    expect(execute).toHaveBeenCalledOnce()
    const statement = execute.mock.calls[0][0] as string
    expect(statement).toContain('DROP CONSTRAINT IF EXISTS "challenges_hint_image_id_media_id_fk"')
    expect(statement).toContain('DROP INDEX IF EXISTS "public"."challenges_hint_image_idx"')
    expect(statement.match(/DROP COLUMN IF EXISTS "[^"]+"/g)).toEqual([
      'DROP COLUMN IF EXISTS "hint_image_id"',
      'DROP COLUMN IF EXISTS "solved_at"',
      'DROP COLUMN IF EXISTS "solved"',
    ])
    expect(statement).not.toMatch(/\b(?:CASCADE|DROP TABLE|TRUNCATE)\b/)
  })
})

describe('POST /api/challenges/:id/submit', () => {
  it.each(
    [
      undefined,
      null,
      [],
      'animalIds',
      42,
      {},
      { animalIds: null },
      { animalIds: '11' },
      { animalIds: [] },
      { animalIds: [11, 11] },
      { animalIds: ['11'] },
      { animalIds: [11, '22'] },
      { animalIds: [true] },
      { animalIds: [null] },
      { animalIds: [{}] },
      { animalIds: [0] },
      { animalIds: [-1] },
      { animalIds: [1.5] },
      { animalIds: [NaN] },
      { animalIds: [Infinity] },
      { animalIds: [Number.MAX_SAFE_INTEGER + 1] },
      { animalIds: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] },
    ].map((body) => ({ body })),
  )('returns 400 for an invalid body: $body', async ({ body }) => {
    const req = request()
    vi.mocked(req.json!).mockResolvedValue(body)
    const response = await submit(req)
    expect(response.status).toBe(400)
    expect(await response.json()).toHaveProperty('error')
    expect(findByID).not.toHaveBeenCalled()
    expect(update).not.toHaveBeenCalled()
  })

  it('safely rejects malformed JSON without exposing parser details', async () => {
    const req = request()
    vi.mocked(req.json!).mockRejectedValue(new SyntaxError('secret parser details'))
    const response = await submit(req)
    expect(response.status).toBe(400)
    expect(await response.json()).toEqual({ error: 'Invalid JSON body.' })
    expect(findByID).not.toHaveBeenCalled()
    expect(update).not.toHaveBeenCalled()
  })

  it('safely rejects a request without a JSON reader', async () => {
    const req = request()
    delete req.json
    expect((await submit(req)).status).toBe(400)
    expect(findByID).not.toHaveBeenCalled()
    expect(update).not.toHaveBeenCalled()
  })

  it.each(
    [
      undefined,
      null,
      '',
      'abc',
      '1 OR 1=1',
      '1.5',
      '1e2',
      ' 101 ',
      [],
      {},
      0,
      -1,
      1.5,
      Infinity,
      Number.MAX_SAFE_INTEGER + 1,
      String(Number.MAX_SAFE_INTEGER + 1),
    ].map((id) => ({ id })),
  )('returns 400 for a missing or invalid route ID: $id', async ({ id }) => {
    const req = request()
    req.routeParams = { id } as PayloadRequest['routeParams']
    const response = await submit(req)
    expect(response.status).toBe(400)
    expect(await response.json()).toEqual({ error: 'Invalid challenge ID.' })
    expect(findByID).not.toHaveBeenCalled()
    expect(update).not.toHaveBeenCalled()
  })

  it('handles missing route parameters', async () => {
    const req = request()
    delete req.routeParams
    expect((await submit(req)).status).toBe(400)
    expect(findByID).not.toHaveBeenCalled()
    expect(update).not.toHaveBeenCalled()
  })

  it.each([[11], [11, 33], [11, 22, 33]].map((animalIds) => ({ animalIds })))(
    'returns only correct:false for a valid but non-exact answer: $animalIds',
    async ({ animalIds }) => {
      const req = request({ animalIds })
      const response = await submit(req)
      expect(response.status).toBe(200)
      expect(await response.json()).toEqual({ correct: false })
      expect(findByID).toHaveBeenCalledExactlyOnceWith({
        collection: 'challenges',
        id: 101,
        depth: 0,
        disableErrors: true,
        overrideAccess: true,
        req,
      })
      expect(update).not.toHaveBeenCalled()
    },
  )

  it('does not trust caller-provided answers, hints, or solved status', async () => {
    const response = await submit(
      request({
        animalIds: [33],
        correctAnimals: [33],
        hint: 'Injected hint',
        solved: true,
        solvedAt: '2000-01-01T00:00:00.000Z',
      }),
    )
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ correct: false })
    expect(update).not.toHaveBeenCalled()
  })

  it.each(
    [
      { correctAnimals: undefined },
      { correctAnimals: null },
      { correctAnimals: [] },
      { correctAnimals: [11, 11] },
      { correctAnimals: ['11', '22'] },
      { correctAnimals: [0] },
      { correctAnimals: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] },
      { hint: undefined },
      { hint: null },
      { hint: '' },
      { hint: ' \n\t ' },
      { hint: 42 },
    ].map((overrides) => ({ overrides })),
  )('rejects unconfigured or invalid stored answers/hints: $overrides', async ({ overrides }) => {
    findByID.mockResolvedValue(configuredChallenge(overrides))
    const response = await submit(request())
    expect(response.status).toBe(400)
    expect(await response.json()).toEqual({
      error: 'Challenge is not configured for animal submissions.',
    })
    expect(update).not.toHaveBeenCalled()
  })

  it('records an anonymous exact-set success with an ISO timestamp using the same request', async () => {
    const req = request()
    const before = Date.now()
    const response = await submit(req)
    const after = Date.now()
    expect(req.user).toBeNull()
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ correct: true })
    expect(update).toHaveBeenCalledExactlyOnceWith({
      collection: 'challenges',
      id: 101,
      data: { solved: true, solvedAt: expect.any(String) },
      depth: 0,
      overrideAccess: true,
      req,
    })
    const timestamp = update.mock.calls[0][0].data.solvedAt as string
    expect(new Date(timestamp).toISOString()).toBe(timestamp)
    expect(Date.parse(timestamp)).toBeGreaterThanOrEqual(before)
    expect(Date.parse(timestamp)).toBeLessThanOrEqual(after)
  })

  it.each([undefined, null])('can mark legacy challenges with solved=%j', async (solved) => {
    findByID.mockResolvedValue(configuredChallenge({ solved }))
    const response = await submit(request())
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ correct: true })
    expect(update).toHaveBeenCalledOnce()
  })

  it.each(
    [[Number.MAX_SAFE_INTEGER], [1, 2, 3, 4, 5, 6, 7, 8, 9]].map((animalIds) => ({ animalIds })),
  )('accepts boundary-size sets and safe integer IDs: $animalIds', async ({ animalIds }) => {
    findByID.mockResolvedValue(configuredChallenge({ correctAnimals: animalIds }))
    const response = await submit(request({ animalIds: [...animalIds].reverse() }, 101))
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ correct: true })
    expect(update).toHaveBeenCalledOnce()
  })

  it.each(['2026-01-01T00:00:00.000Z', null])(
    'records the current submission time even for an already-solved challenge with solvedAt=%j',
    async (solvedAt) => {
      findByID.mockResolvedValue(configuredChallenge({ solved: true, solvedAt }))
      vi.useFakeTimers()
      try {
        for (const timestamp of ['2026-12-31T10:00:00.000Z', '2026-12-31T11:00:00.000Z']) {
          vi.setSystemTime(new Date(timestamp))
          const req = request()
          const response = await submit(req)
          expect(response.status).toBe(200)
          expect(await response.json()).toEqual({ correct: true })
          expect(update).toHaveBeenLastCalledWith({
            collection: 'challenges',
            id: 101,
            data: { solved: true, solvedAt: timestamp },
            depth: 0,
            overrideAccess: true,
            req,
          })
        }
        expect(update).toHaveBeenCalledTimes(2)
      } finally {
        vi.useRealTimers()
      }
    },
  )

  it('still validates answers on already-solved challenges', async () => {
    findByID.mockResolvedValue(configuredChallenge({ solved: true }))
    const response = await submit(request({ animalIds: [33] }))
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ correct: false })
    expect(update).not.toHaveBeenCalled()
  })

  it.each([null, undefined])('returns 404 when the challenge does not exist: %j', async (value) => {
    findByID.mockResolvedValue(value)
    const response = await submit(request())
    expect(response.status).toBe(404)
    expect(await response.json()).toEqual({ error: 'Challenge not found.' })
    expect(update).not.toHaveBeenCalled()
  })

  it.each(['find', 'update'])('handles a Payload NotFound during %s', async (operation) => {
    if (operation === 'find') findByID.mockRejectedValue(new NotFound())
    else update.mockRejectedValue(new NotFound())
    const response = await submit(request())
    expect(response.status).toBe(404)
    expect(await response.json()).toEqual({ error: 'Challenge not found.' })
    if (operation === 'find') expect(update).not.toHaveBeenCalled()
  })

  it.each(['find', 'update'])(
    'redacts unexpected %s errors and never reports success',
    async (operation) => {
      const error = new Error('SQL failure: postgres://secret:password@internal/challenges')
      if (operation === 'find') findByID.mockRejectedValue(error)
      else update.mockRejectedValue(error)
      const response = await submit(request())
      expect(response.status).toBe(500)
      expect(await response.json()).toEqual({ error: 'Unable to submit challenge.' })
      if (operation === 'find') expect(update).not.toHaveBeenCalled()
    },
  )
})
