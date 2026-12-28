import type { Challenge, Page } from '@/payload-types'
import { slugify } from '@/utilities/slugify'

export function resolveFormChallenge(
  blocks: NonNullable<Page['pageLayout']>,
  fallback: number | Challenge | null | undefined,
  activeOpdracht?: string,
): Challenge | null {
  const challenges = blocks.flatMap((block) =>
    block.blockType === 'challengeBlock'
      ? block.challenge.filter(
          (item): item is Challenge => typeof item === 'object' && item !== null,
        )
      : [],
  )
  const fallbackChallenge = typeof fallback === 'object' && fallback !== null ? fallback : null

  if (activeOpdracht) {
    const candidates = new Map(challenges.map((challenge) => [challenge.id, challenge]))
    if (fallbackChallenge) candidates.set(fallbackChallenge.id, fallbackChallenge)
    const matches = [...candidates.values()].filter(
      (challenge) => slugify(challenge.title) === activeOpdracht,
    )
    return matches.length === 1 ? matches[0] : null
  }

  if (fallbackChallenge) return fallbackChallenge
  const uniqueChallenges = new Map(challenges.map((challenge) => [challenge.id, challenge]))
  return uniqueChallenges.size === 1 ? [...uniqueChallenges.values()][0] : null
}
