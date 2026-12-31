import type { FieldHook, PayloadHandler, PayloadRequest } from 'payload'
import {
  fixedChallengeTitles,
  getChallengeRoute,
  type RouteChallenge,
} from '../utilities/challengeRoute'

const routeRequests = new WeakMap<PayloadRequest, Promise<RouteChallenge[]>>()

function readRoute(req: PayloadRequest) {
  let pending = routeRequests.get(req)
  if (!pending) {
    // Use a separate local request so this recursion guard cannot leak into the outer request.
    pending = req.payload
      .find({
        collection: 'challenges',
        depth: 0,
        limit: 1000,
        pagination: false,
        where: { or: fixedChallengeTitles.map((title) => ({ title: { like: title } })) },
        select: { title: true, solved: true, latitude: true, longitude: true },
        overrideAccess: true,
        context: { skipRouteActiveFlag: true },
      })
      .then(({ docs }) => docs)
    routeRequests.set(req, pending)
  }
  return pending
}

export const readActiveFlag: FieldHook = async ({ data, req }) => {
  if (req.context?.skipRouteActiveFlag) return false
  const challenges = await readRoute(req)
  // Include a just-updated document before its write transaction has committed.
  const current =
    data && typeof data.id === 'number' && typeof data.title === 'string'
      ? (data as RouteChallenge)
      : null
  const route = current
    ? [...challenges.filter(({ id }) => id !== current.id), current]
    : challenges
  return getChallengeRoute(route).activeChallenge?.id === current?.id && current !== null
}

export const activeChallenge: PayloadHandler = async (req) => {
  try {
    const state = getChallengeRoute(await readRoute(req))
    return Response.json(state, { headers: { 'Cache-Control': 'no-store' } })
  } catch {
    return Response.json(
      { error: 'Unable to load the active challenge.' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    )
  }
}
