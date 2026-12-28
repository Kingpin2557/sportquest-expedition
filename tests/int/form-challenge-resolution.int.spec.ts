import { describe, expect, it } from 'vitest'
import type { Challenge, ChallengeBlock, Page } from '../../src/payload-types'
import { resolveFormChallenge } from '../../src/blocks/AnimalSelectionForm/resolveChallenge'

function makeChallenge(id: number, title: string): Challenge {
  return {
    id,
    title,
    description: {
      root: {
        type: 'root',
        children: [],
        direction: null,
        format: '',
        indent: 0,
        version: 1,
      },
    },
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  }
}

function challengeBlock(...challenge: ChallengeBlock['challenge']): ChallengeBlock {
  return { blockType: 'challengeBlock', challenge }
}

const first = makeChallenge(101, 'Vind de vriendjes')
const second = makeChallenge(202, 'Zoek bij het water')
const fallback = makeChallenge(303, 'Volg het pad')

describe('resolveFormChallenge', () => {
  it('matches activeOpdracht against the title slug in any populated challenge block', () => {
    const accented = makeChallenge(404, '  Héél veel vriendjes!  ')
    const blocks: NonNullable<Page['pageLayout']> = [
      { blockType: 'backpack', image: 1 },
      challengeBlock(first, 999),
      challengeBlock(second, accented),
    ]

    expect(resolveFormChallenge(blocks, undefined, 'heel-veel-vriendjes')).toBe(accented)
    expect(resolveFormChallenge(blocks, undefined, 'zoek-bij-het-water')).toBe(second)
  })

  it('uses a matching query challenge instead of an explicit fallback', () => {
    expect(
      resolveFormChallenge([challengeBlock(first, second)], fallback, 'zoek-bij-het-water'),
    ).toBe(second)
  })

  it('includes the populated fallback among query candidates even when absent from blocks', () => {
    expect(resolveFormChallenge([challengeBlock(first)], fallback, 'volg-het-pad')).toBe(fallback)
  })

  it.each([
    { name: 'a populated fallback', fallback },
    { name: 'an unresolved fallback', fallback: fallback.id },
    { name: 'a null fallback', fallback: null },
    { name: 'no fallback', fallback: undefined },
  ])(
    'returns null for an unknown query despite a sole page challenge and $name',
    ({ fallback }) => {
      expect(
        resolveFormChallenge([challengeBlock(first)], fallback, 'onbekende-opdracht'),
      ).toBeNull()
    },
  )

  it('does not use a fallback for an unknown query even with no challenge blocks', () => {
    expect(resolveFormChallenge([], fallback, 'onbekende-opdracht')).toBeNull()
  })

  it.each([undefined, ''])('uses the explicit populated fallback without a query (%j)', (query) => {
    expect(resolveFormChallenge([challengeBlock(first, second)], fallback, query)).toBe(fallback)
    expect(resolveFormChallenge([], fallback, query)).toBe(fallback)
  })

  it.each([undefined, null, fallback.id])(
    'uses the sole unique populated page challenge without a populated fallback (%j)',
    (fallback) => {
      expect(resolveFormChallenge([challengeBlock(first)], fallback)).toBe(first)
    },
  )

  it.each([undefined, null, first.id])(
    'returns null when there are no populated challenges or populated fallback (%j)',
    (fallback) => {
      expect(resolveFormChallenge([], fallback)).toBeNull()
      expect(resolveFormChallenge([challengeBlock(first.id, second.id)], fallback)).toBeNull()
    },
  )

  it('returns null without a query when multiple unique populated challenges are available', () => {
    expect(
      resolveFormChallenge([challengeBlock(first), challengeBlock(second)], undefined),
    ).toBeNull()
  })

  it('ignores a form fallback embedded in a non-challenge block', () => {
    const blocks: NonNullable<Page['pageLayout']> = [
      {
        blockType: 'animalSelectionForm',
        heading: 'Kies de dieren',
        animals: [],
        challenge: second,
        submitLabel: 'Controleer',
        successMessage: 'Juist',
        errorMessage: 'Probeer opnieuw',
      },
      challengeBlock(first),
    ]

    expect(resolveFormChallenge(blocks, undefined)).toBe(first)
    expect(resolveFormChallenge(blocks, undefined, 'zoek-bij-het-water')).toBeNull()
  })

  it('ignores numeric challenge references when matching a query or counting unique challenges', () => {
    const blocks = [challengeBlock(first.id, second.id), challengeBlock(first)]

    expect(resolveFormChallenge(blocks, undefined)).toBe(first)
    expect(resolveFormChallenge(blocks, undefined, 'vind-de-vriendjes')).toBe(first)
    expect(resolveFormChallenge(blocks, second.id, 'zoek-bij-het-water')).toBeNull()
  })

  it('dedupes repeated populated challenge IDs within and across blocks without a query', () => {
    const repeated = { ...first }
    const blocks = [challengeBlock(first, repeated), challengeBlock(first.id, repeated)]

    expect(resolveFormChallenge(blocks, undefined)).toBe(repeated)
  })

  it('dedupes repeated challenge IDs across blocks and fallback when matching a query', () => {
    const repeated = { ...first }
    const blocks = [challengeBlock(first, first), challengeBlock(repeated, second)]

    expect(resolveFormChallenge(blocks, undefined, 'vind-de-vriendjes')).toBe(repeated)
    expect(resolveFormChallenge(blocks, first, 'vind-de-vriendjes')).toBe(first)
  })

  it.each([
    { name: 'identical titles', title: first.title },
    { name: 'titles with the same normalized slug', title: 'VÍND de vriendjes!' },
  ])('returns null for different IDs with $name, with or without a query', ({ title }) => {
    const duplicateTitle = makeChallenge(404, title)
    const blocks = [challengeBlock(first), challengeBlock(duplicateTitle)]

    expect(resolveFormChallenge(blocks, undefined, 'vind-de-vriendjes')).toBeNull()
    expect(resolveFormChallenge(blocks, undefined)).toBeNull()
  })

  it('returns null when a different fallback ID makes the query title ambiguous', () => {
    const duplicateTitle = makeChallenge(404, first.title)

    expect(
      resolveFormChallenge([challengeBlock(first)], duplicateTitle, 'vind-de-vriendjes'),
    ).toBeNull()
  })
})
