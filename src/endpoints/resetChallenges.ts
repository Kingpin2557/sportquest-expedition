import type { PayloadHandler, PayloadRequest } from 'payload'
import { isChallengeAdmin } from '../collections/hooks/challengeCompletion'

export const resetChallenges: PayloadHandler = async (req) => {
  const headers = { 'Cache-Control': 'no-store' }
  if (!req.user) {
    return Response.json({ error: 'Authentication required.' }, { status: 401, headers })
  }
  if (!isChallengeAdmin({ req })) {
    return Response.json({ error: 'Forbidden.' }, { status: 403, headers })
  }

  const origin = req.headers.get('origin')
  if (origin !== null) {
    try {
      if (!req.url || origin !== new URL(req.url).origin) throw new Error('Wrong origin')
    } catch {
      return Response.json({ error: 'Forbidden.' }, { status: 403, headers })
    }
  }
  if (req.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    return Response.json(
      { error: 'A JSON body with confirm:true is required.' },
      { status: 400, headers },
    )
  }
  try {
    const body: unknown = await req.json?.()
    if (!body || typeof body !== 'object' || !('confirm' in body) || body.confirm !== true) {
      throw new Error('Missing confirmation')
    }
  } catch {
    return Response.json(
      { error: 'A JSON body with confirm:true is required.' },
      { status: 400, headers },
    )
  }

  const db = req.payload.db
  let transactionID: number | string | null = null
  try {
    // Despite its name, true enables sequential per-document transaction handling in
    // Payload 3.93: an error kills our outer transaction, then later documents can
    // commit in new transactions. Fail closed rather than risk a partial reset.
    if (db.bulkOperationsSingleTransaction) throw new Error('Atomic bulk updates unavailable')
    transactionID = await db.beginTransaction()
    if (transactionID === null || transactionID === undefined) {
      throw new Error('Transactions unavailable')
    }
    // Copy request state explicitly: inheriting a native Request breaks its branded getters.
    const transactionReq: Partial<PayloadRequest> = {
      transactionID,
      context: { ...req.context, skipRouteActiveFlag: true },
      user: req.user,
      headers: req.headers,
      url: req.url,
      locale: req.locale,
      fallbackLocale: req.fallbackLocale,
      i18n: req.i18n,
      t: req.t,
      payload: req.payload,
    }
    const result = await req.payload.update({
      collection: 'challenges',
      where: {},
      limit: 0,
      data: { solved: false, solvedAt: null },
      depth: 0,
      select: { solved: true },
      overrideAccess: true,
      req: transactionReq,
    })
    // Bulk updates resolve even when some documents fail. Never commit those successes.
    if (result.errors.length > 0 || transactionReq.transactionID !== transactionID) {
      throw new Error('Incomplete reset')
    }
    await db.commitTransaction(transactionID)
    transactionID = null
    return Response.json({ success: true, resetCount: result.docs.length }, { headers })
  } catch {
    if (transactionID !== null) {
      try {
        await db.rollbackTransaction(transactionID)
      } catch {
        // Still return failure; never turn a failed rollback into a successful response.
      }
    }
    return Response.json({ error: 'Unable to reset challenge progress.' }, { status: 503, headers })
  }
}
