import type { Challenge } from '@/payload-types'
import { slugify } from './slugify'

export const fixedChallengeRoute = ['de-volgorde', 'de-afstand', 'de-bestemming'] as const
export const fixedChallengeTitles = ['De volgorde', 'De Afstand', 'De bestemming'] as const

export type RouteChallenge = Pick<Challenge, 'id' | 'title' | 'solved' | 'latitude' | 'longitude'>

export function getChallengeRoute(challenges: RouteChallenge[]) {
  const route = fixedChallengeRoute.map((slug) => {
    const matches = challenges.filter((challenge) => slugify(challenge.title) === slug)
    return matches.length === 1 ? matches[0] : null
  })
  const configured = route.every((challenge) => challenge !== null)
  const activeChallenge = configured
    ? (route.find((challenge) => challenge?.solved !== true) ?? null)
    : null

  return {
    configured,
    complete: configured && activeChallenge === null,
    activeChallenge,
    route,
  }
}
