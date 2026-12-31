'use client'

import {
  Button,
  useAuth,
  useConfig,
  useForm,
  useFormBackgroundProcessing,
  useFormInitializing,
  useFormModified,
  useFormProcessing,
} from '@payloadcms/ui'
import { useId, useLayoutEffect, useRef, useState } from 'react'

export default function ResetChallenges() {
  const { user } = useAuth()
  const { config } = useConfig()
  const form = useForm()
  const modified = useFormModified()
  const processing = useFormProcessing()
  const backgroundProcessing = useFormBackgroundProcessing()
  const initializing = useFormInitializing()
  const warningId = useId()
  const [confirming, setConfirming] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [resetCount, setResetCount] = useState<number | null>(null)
  const requestInFlight = useRef(false)
  const modifiedRef = useRef(modified)
  useLayoutEffect(() => {
    modifiedRef.current = modified
  }, [modified])

  if (!user || user.collection !== 'users') return null

  const blocked = modified || processing || backgroundProcessing || initializing || form.disabled

  async function resetChallenges() {
    if (blocked || modifiedRef.current || requestInFlight.current || resetCount !== null) return

    requestInFlight.current = true
    setPending(true)
    setError(null)
    // Lock editing and saving until the reset fails or the fresh form has loaded.
    form.setDisabled(true)
    let succeeded = false

    try {
      const response = await fetch(`${config.routes.api}/challenges/reset-progress`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirm: true }),
      })
      const result: unknown = await response.json().catch(() => null)

      if (!response.ok) {
        const serverError =
          result && typeof result === 'object' && 'error' in result ? result.error : null
        throw new Error(
          typeof serverError === 'string' && serverError.trim()
            ? serverError
            : response.status === 401 || response.status === 403
              ? 'Your session cannot reset challenges. Sign in as an administrator and try again.'
              : 'Could not reset challenges. Please try again.',
        )
      }

      if (
        !result ||
        typeof result !== 'object' ||
        !('success' in result) ||
        result.success !== true ||
        !('resetCount' in result) ||
        typeof result.resetCount !== 'number' ||
        !Number.isSafeInteger(result.resetCount) ||
        result.resetCount < 0
      ) {
        throw new Error(
          'The server did not confirm the reset. Reload to check progress before retrying.',
        )
      }

      succeeded = true
      setResetCount(result.resetCount)
      setConfirming(false)
      // A full reload also replaces Payload's client-side field state, unlike router.refresh().
      if (!modifiedRef.current) window.location.reload()
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Could not reset challenges. Please try again.',
      )
    } finally {
      setPending(false)
      if (!succeeded) {
        requestInFlight.current = false
        form.setDisabled(false)
      }
    }
  }

  return (
    <div aria-busy={pending} aria-describedby={warningId}>
      <p id={warningId}>
        This resets progress globally for everyone: all Challenges have Solved unchecked and Solved
        At cleared, the Backpack is emptied, and De volgorde becomes active again. This cannot be
        undone.
      </p>
      {resetCount !== null ? (
        <>
          <p role="status">
            Reset complete: {resetCount} challenges reset. Reloading the current form…
          </p>
          {modified && (
            <p role="alert">
              Unsaved changes appeared during the reset. Copy any draft text before reloading. This
              form is locked to prevent saving stale progress. Reloading will discard those edits.
            </p>
          )}
          <Button type="button" buttonStyle="secondary" onClick={() => window.location.reload()}>
            {modified ? 'Discard unsaved edits and reload' : 'Reload current form'}
          </Button>
        </>
      ) : (
        <>
          {modified && (
            <p role="status">Save or discard unsaved changes before resetting challenges.</p>
          )}
          {!modified && (processing || backgroundProcessing || initializing) && (
            <p role="status">Wait for the current form to finish loading or saving.</p>
          )}
          {error && <p role="alert">{error}</p>}
          {confirming ? (
            <div role="group" aria-label="Confirm global challenge reset">
              <p>Are you sure you want to reset all challenges for everyone?</p>
              <Button
                type="button"
                buttonStyle="error"
                disabled={blocked || pending}
                onClick={() => void resetChallenges()}
              >
                {pending
                  ? 'Resetting challenges…'
                  : error
                    ? 'Retry reset'
                    : 'Yes, reset all challenges'}
              </Button>
              <Button
                type="button"
                buttonStyle="secondary"
                disabled={pending}
                onClick={() => {
                  setConfirming(false)
                  setError(null)
                }}
              >
                Cancel
              </Button>
            </div>
          ) : (
            <Button
              type="button"
              buttonStyle="error"
              disabled={blocked || pending}
              onClick={() => setConfirming(true)}
            >
              Reset all challenges
            </Button>
          )}
        </>
      )}
    </div>
  )
}
