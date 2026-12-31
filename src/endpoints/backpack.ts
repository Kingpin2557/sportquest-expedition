import type { PayloadHandler } from 'payload'
import { fixedChallengeRoute } from '../utilities/challengeRoute'
import { slugify } from '../utilities/slugify'

type BackpackHint = {
  challengeId: number
  title: string
  hint: string
  image?: { url: string; alt: string }
  solvedAt?: string | null
}

function routePosition(title: string): number {
  const index = fixedChallengeRoute.findIndex((slug) => slug === slugify(title))
  return index === -1 ? fixedChallengeRoute.length : index
}

export const backpack: PayloadHandler = async (req) => {
  const headers = { 'Cache-Control': 'no-store' }
  try {
    const hints: BackpackHint[] = []
    let page = 1
    while (true) {
      const result = await req.payload.find({
        collection: 'challenges',
        where: { solved: { equals: true } },
        depth: 1,
        limit: 100,
        page,
        sort: 'id',
        select: { title: true, hint: true, hintImage: true, solvedAt: true },
        overrideAccess: true,
        // A separate local request keeps this guard out of any surrounding route query.
        context: { skipRouteActiveFlag: true },
      })
      for (const challenge of result.docs) {
        const image = challenge.hintImage
        hints.push({
          challengeId: challenge.id,
          title: challenge.title,
          hint: challenge.hint ?? '',
          ...(image && typeof image === 'object' && typeof image.url === 'string'
            ? { image: { url: image.url, alt: image.alt } }
            : {}),
          solvedAt: challenge.solvedAt ?? null,
        })
      }
      if (!result.hasNextPage) break
      page += 1
    }
    hints.sort((a, b) => routePosition(a.title) - routePosition(b.title))
    return Response.json({ hints }, { headers })
  } catch {
    return Response.json({ error: 'Unable to load Backpack.' }, { status: 503, headers })
  }
}
