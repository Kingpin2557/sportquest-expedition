// @vitest-environment node
import { beforeValidateTraverseFields, type PayloadRequest } from 'payload'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Challenges } from '../../src/collections/Challenges'
import { challengeCompletion } from '../../src/collections/hooks/challengeCompletion'
import type { Challenge } from '../../src/payload-types'

const timestamp = '2026-12-31T12:00:00.000Z'
const previousDate = '2026-01-01T10:00:00.000Z'
const fields = Challenges.fields.filter(
  (field) => 'name' in field && ['solved', 'solvedAt'].includes(field.name),
)

type Input = Partial<Challenge>
async function apply(
  data: Input,
  originalDoc: Input = {},
  {
    user = { id: 1, collection: 'users' },
    overrideAccess = false,
    operation = 'update',
  }: { user?: unknown; overrideAccess?: boolean; operation?: 'create' | 'update' } = {},
) {
  const req = { user, context: {} } as PayloadRequest
  // Use Payload's installed field traversal: denied inputs must be removed BEFORE
  // the collection hook runs, including for anonymous writes to this public collection.
  await beforeValidateTraverseFields({
    collection: null,
    context: {},
    data,
    doc: originalDoc,
    fields,
    global: null,
    operation,
    overrideAccess,
    parentIndexPath: '',
    parentPath: '',
    parentSchemaPath: '',
    req,
    siblingData: data,
    siblingDoc: originalDoc,
  })
  return challengeCompletion({ data, originalDoc, req, operation } as Parameters<
    typeof challengeCompletion
  >[0])
}

afterEach(() => vi.useRealTimers())

describe('global challenge completion', () => {
  it('registers the timestamp hook and sidebar reset UI without changing collection access', () => {
    expect(Challenges.hooks?.beforeChange).toContain(challengeCompletion)
    expect(Challenges.fields).toContainEqual({
      name: 'resetProgress',
      type: 'ui',
      admin: {
        position: 'sidebar',
        components: { Field: '/components/ResetChallenges/ResetChallenges' },
      },
    })
    const req = { user: null } as PayloadRequest
    expect(Challenges.access?.read?.({ req })).toBe(true)
    expect(Challenges.access?.update?.({ req })).toBe(true)
  })

  it.each([undefined, null, ''])(
    'fills the current date when an admin solves without a date (%j)',
    async (solvedAt) => {
      vi.useFakeTimers().setSystemTime(new Date(timestamp))
      expect(
        await apply({ solved: true, solvedAt }, { solved: false, solvedAt: null }),
      ).toMatchObject({
        solved: true,
        solvedAt: timestamp,
      })
    },
  )

  it('allows creating a solved challenge with an automatic timestamp', async () => {
    vi.useFakeTimers().setSystemTime(new Date(timestamp))
    expect(await apply({ solved: true }, {}, { operation: 'create' })).toMatchObject({
      solved: true,
      solvedAt: timestamp,
    })
  })

  it('preserves an explicit admin date when solving or correcting the date', async () => {
    expect(await apply({ solved: true, solvedAt: previousDate }, { solved: false })).toMatchObject({
      solved: true,
      solvedAt: previousDate,
    })
    expect(
      await apply({ solvedAt: previousDate }, { solved: true, solvedAt: timestamp }),
    ).toMatchObject({
      solved: true,
      solvedAt: previousDate,
    })
  })

  it('preserves the existing date on unrelated updates and re-saving solved status', async () => {
    for (const data of [{ title: 'Edited title' }, { solved: true }]) {
      expect(await apply(data, { solved: true, solvedAt: previousDate })).toMatchObject({
        solved: true,
        solvedAt: previousDate,
      })
    }
  })

  it.each([undefined, null, previousDate])(
    'always clears the date when unsolving (%j)',
    async (solvedAt) => {
      expect(
        await apply({ solved: false, solvedAt }, { solved: true, solvedAt: timestamp }),
      ).toMatchObject({
        solved: false,
        solvedAt: null,
      })
    },
  )

  it('does not permit an admin timestamp on an unsolved challenge', async () => {
    expect(await apply({ solvedAt: timestamp }, { solved: false })).toMatchObject({
      solved: false,
      solvedAt: null,
    })
  })

  it.each([null, { id: 2, collection: 'visitors' }])(
    'denies completion changes from %j',
    async (user) => {
      expect(
        await apply(
          { solved: true, solvedAt: timestamp },
          { solved: false, solvedAt: null },
          { user },
        ),
      ).toMatchObject({
        solved: false,
        solvedAt: null,
      })
      expect(
        await apply(
          { solved: false, solvedAt: null },
          { solved: true, solvedAt: previousDate },
          { user },
        ),
      ).toMatchObject({
        solved: true,
        solvedAt: previousDate,
      })
      const created = await apply(
        { solved: true, solvedAt: timestamp },
        {},
        { user, operation: 'create' },
      )
      expect(created.solved).toBe(false)
      expect(created.solvedAt).toBeNull()
    },
  )

  it.each([{ solved: true }, { solvedAt: timestamp }])(
    'does not generate a completion timestamp from denied anonymous writes (%j)',
    async (data) => {
      vi.useFakeTimers().setSystemTime(new Date(timestamp))
      expect(await apply(data, { solved: false, solvedAt: null }, { user: null })).toMatchObject({
        solved: false,
        solvedAt: null,
      })
    },
  )

  it('keeps the anonymous submission override and explicit timestamp working', async () => {
    expect(
      await apply(
        { solved: true, solvedAt: timestamp },
        { solved: false },
        {
          user: null,
          overrideAccess: true,
        },
      ),
    ).toMatchObject({ solved: true, solvedAt: timestamp })
  })
})
