'use client'

import { Button, useConfig } from '@payloadcms/ui'
import { useEffect, useId, useRef, useState } from 'react'
import { refreshEarnedHints, useBackpack } from '@/utilities/earnedHints'

export default function BackpackContents() {
  const { config } = useConfig()
  const { hints, loading, error } = useBackpack()
  const headingId = useId()
  const refreshInFlight = useRef(false)
  const [refreshing, setRefreshing] = useState(true)
  const [refreshError, setRefreshError] = useState<string | null>(null)

  async function refresh() {
    if (refreshInFlight.current) return
    refreshInFlight.current = true
    setRefreshing(true)
    setRefreshError(null)
    try {
      await refreshEarnedHints()
    } catch (cause) {
      setRefreshError(cause instanceof Error ? cause.message : 'Could not load Backpack contents.')
    } finally {
      refreshInFlight.current = false
      setRefreshing(false)
    }
  }

  useEffect(() => {
    let active = true
    refreshInFlight.current = true
    void refreshEarnedHints()
      .catch((cause: unknown) => {
        if (active) {
          setRefreshError(
            cause instanceof Error ? cause.message : 'Could not load Backpack contents.',
          )
        }
      })
      .finally(() => {
        if (active) {
          refreshInFlight.current = false
          setRefreshing(false)
        }
      })
    return () => {
      active = false
    }
  }, [])

  const busy = loading || refreshing
  const failure = refreshError || error
  const adminRoute = config.routes.admin.replace(/\/$/, '')

  return (
    <section aria-labelledby={headingId} aria-busy={busy}>
      <h3 id={headingId}>Live Backpack contents</h3>
      <p>
        Shared by everyone and based on saved Challenges with Solved checked, including challenges
        without hint text. Edit a challenge to change Solved or Solved At. Links open in a new tab
        to preserve edits on this form; save the challenge, then refresh this list.
      </p>
      <p role="status" aria-live="polite" aria-atomic="true">
        {busy
          ? 'Loading Backpack contents…'
          : `${failure ? 'Last loaded: ' : ''}${hints.length} solved ${hints.length === 1 ? 'challenge' : 'challenges'}`}
      </p>
      {failure && <p role="alert">{failure} Refresh to try again.</p>}
      {!busy && !failure && hints.length === 0 && <p>No solved challenges in the Backpack.</p>}
      {hints.length > 0 && (
        <ul>
          {hints.map(({ challengeId, title }) => (
            <li key={challengeId}>
              <a
                href={`${adminRoute}/collections/challenges/${encodeURIComponent(challengeId)}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                {title || `Challenge ${challengeId}`}
              </a>
            </li>
          ))}
        </ul>
      )}
      <Button type="button" buttonStyle="secondary" disabled={busy} onClick={() => void refresh()}>
        {busy ? 'Refreshing contents…' : 'Refresh contents'}
      </Button>
    </section>
  )
}
