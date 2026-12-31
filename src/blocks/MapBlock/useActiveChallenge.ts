'use client'

import { useEffect, useState } from 'react'

export function useActiveChallenge(initialId: number | null) {
  const [activeId, setActiveId] = useState<number | null | undefined>()

  useEffect(() => {
    const controller = new AbortController()
    let loading = false
    const refresh = async () => {
      if (loading || document.visibilityState === 'hidden') return
      loading = true
      try {
        const response = await fetch('/api/challenges/active-route', {
          cache: 'no-store',
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10_000)]),
        })
        if (!response.ok) return
        const result: unknown = await response.json()
        if (controller.signal.aborted) return
        if (!result || typeof result !== 'object' || !('activeChallenge' in result)) return
        const challenge = result.activeChallenge
        if (challenge === null) setActiveId(null)
        else if (
          typeof challenge === 'object' &&
          'id' in challenge &&
          typeof challenge.id === 'number'
        ) {
          setActiveId(challenge.id)
        }
      } catch {
        // Retain the last known route target when the mobile connection drops.
      } finally {
        loading = false
      }
    }
    const onFocus = () => {
      void refresh()
    }
    void refresh()
    const interval = window.setInterval(onFocus, 5000)
    window.addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', onFocus)
    return () => {
      controller.abort()
      window.clearInterval(interval)
      window.removeEventListener('focus', onFocus)
      document.removeEventListener('visibilitychange', onFocus)
    }
  }, [])

  return activeId === undefined ? initialId : activeId
}
