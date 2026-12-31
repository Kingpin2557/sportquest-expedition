import { NotFound, type PayloadHandler } from 'payload'
import type { Challenge } from '../payload-types'

function isAnimalIds(value: unknown): value is number[] {
  return (
    Array.isArray(value) &&
    value.length > 0 &&
    value.length <= 9 &&
    value.every((id) => typeof id === 'number' && Number.isSafeInteger(id) && id > 0) &&
    new Set(value).size === value.length
  )
}

export const submitChallenge: PayloadHandler = async (req) => {
  const rawId = req.routeParams?.id
  const id =
    typeof rawId === 'number'
      ? rawId
      : typeof rawId === 'string' && /^[1-9]\d*$/.test(rawId)
        ? Number(rawId)
        : NaN

  if (!Number.isSafeInteger(id) || id <= 0) {
    return Response.json({ error: 'Invalid challenge ID.' }, { status: 400 })
  }

  let body: unknown
  try {
    body = await req.json?.()
  } catch {
    return Response.json({ error: 'Invalid JSON body.' }, { status: 400 })
  }

  const animalIds = body && typeof body === 'object' && 'animalIds' in body ? body.animalIds : null
  if (!isAnimalIds(animalIds)) {
    return Response.json(
      { error: 'animalIds must contain one to nine unique positive safe integers.' },
      { status: 400 },
    )
  }

  try {
    const challenge: Challenge | null = await req.payload.findByID({
      collection: 'challenges',
      id,
      depth: 0,
      disableErrors: true,
      overrideAccess: true,
      req,
    })

    if (!challenge) {
      return Response.json({ error: 'Challenge not found.' }, { status: 404 })
    }

    const correctAnimals = challenge.correctAnimals
    if (
      !isAnimalIds(correctAnimals) ||
      typeof challenge.hint !== 'string' ||
      challenge.hint.trim().length === 0
    ) {
      return Response.json(
        { error: 'Challenge is not configured for animal submissions.' },
        { status: 400 },
      )
    }

    if (
      animalIds.length !== correctAnimals.length ||
      !animalIds.every((animalId) => correctAnimals.includes(animalId))
    ) {
      return Response.json({ correct: false })
    }

    await req.payload.update({
      collection: 'challenges',
      id,
      data: { solved: true, solvedAt: new Date().toISOString() },
      depth: 0,
      overrideAccess: true,
      req,
    })

    return Response.json({ correct: true })
  } catch (error) {
    if (error instanceof NotFound) {
      return Response.json({ error: 'Challenge not found.' }, { status: 404 })
    }
    return Response.json({ error: 'Unable to submit challenge.' }, { status: 500 })
  }
}
