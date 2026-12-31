import type { CollectionBeforeChangeHook, PayloadRequest } from 'payload'
import type { Challenge } from '../../payload-types'

export const isChallengeAdmin = ({ req }: { req: PayloadRequest }): boolean =>
  req.user?.collection === 'users'

// beforeChange runs after Payload has removed unauthorized field writes.
export const challengeCompletion: CollectionBeforeChangeHook<Challenge> = ({
  data,
  originalDoc,
}) => {
  const solved = data.solved === undefined ? originalDoc?.solved : data.solved
  if (solved === false) {
    data.solvedAt = null
  } else if (solved === true) {
    const timestamp = data.solvedAt === undefined ? originalDoc?.solvedAt : data.solvedAt
    if (!timestamp) data.solvedAt = new Date().toISOString()
  }
  return data
}
