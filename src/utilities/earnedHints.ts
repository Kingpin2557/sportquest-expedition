'use client'

import { useSyncExternalStore } from 'react'

export type EarnedHint = {
  challengeId: number
  title: string
  hint: string
  image?: { url: string; alt: string }
  solvedAt?: string | null
}

type BackpackState = {
  hints: EarnedHint[]
  loading: boolean
  error: string | null
}

type Request = { controller: AbortController; promise: Promise<void> }

const initialState: BackpackState = { hints: [], loading: true, error: null }
const listeners = new Set<() => void>()
let snapshot = initialState
let request: Request | undefined
let queuedRefresh: Promise<void> | undefined
let poll: ReturnType<typeof setInterval> | undefined

function publish(update: Partial<BackpackState>) {
  snapshot = { ...snapshot, ...update }
  listeners.forEach((listener) => listener())
}

function parseHints(result: unknown): EarnedHint[] {
  if (
    !result ||
    typeof result !== 'object' ||
    !('hints' in result) ||
    !Array.isArray(result.hints)
  ) {
    throw new Error('Invalid Backpack response.')
  }

  const hints = new Map<number, EarnedHint>()
  for (const value of result.hints) {
    if (
      !value ||
      typeof value !== 'object' ||
      !Number.isSafeInteger(value.challengeId) ||
      value.challengeId <= 0 ||
      typeof value.title !== 'string' ||
      typeof value.hint !== 'string'
    ) {
      throw new Error('Invalid Backpack challenge.')
    }
    const image = value.image
    const validImage =
      image &&
      typeof image.url === 'string' &&
      (/^\/(?!\/)/.test(image.url) || /^https?:\/\//i.test(image.url)) &&
      typeof image.alt === 'string'
    hints.set(value.challengeId, {
      challengeId: value.challengeId,
      title: value.title,
      hint: value.hint,
      ...(validImage ? { image: { url: image.url, alt: image.alt } } : {}),
      ...(value.solvedAt === null || typeof value.solvedAt === 'string'
        ? { solvedAt: value.solvedAt }
        : {}),
    })
  }
  return [...hints.values()]
}

function load(): Promise<void> {
  if (request) return request.promise
  const controller = new AbortController()
  const current: Request = { controller, promise: Promise.resolve() }
  request = current
  publish({ loading: true })
  let timedOut = false
  const timeout = setTimeout(() => {
    timedOut = true
    controller.abort()
  }, 10_000)

  current.promise = (async () => {
    try {
      const response = await fetch('/api/challenges/backpack', {
        cache: 'no-store',
        signal: controller.signal,
      })
      if (!response.ok) throw new Error('Backpack request failed.')
      const hints = parseHints(await response.json())
      if (controller.signal.aborted) throw new Error('Backpack request cancelled.')
      publish({ hints, loading: false, error: null })
    } catch {
      const message =
        'De rugzak kon niet worden bijgewerkt. De getoonde inhoud is mogelijk verouderd.'
      if (request === current && (!controller.signal.aborted || timedOut)) {
        publish({ loading: false, error: message })
      }
      throw new Error(message)
    } finally {
      clearTimeout(timeout)
      if (request === current) request = undefined
    }
  })()
  return current.promise
}

// An explicit refresh must read after an earlier in-flight GET, especially after a saved answer.
export function refreshEarnedHints(): Promise<void> {
  if (queuedRefresh) return queuedRefresh
  if (!request) return load()
  queuedRefresh = request.promise
    .catch(() => {})
    .then(() => {
      queuedRefresh = undefined
      return load()
    })
  return queuedRefresh
}

function refreshInBackground() {
  if (document.visibilityState === 'hidden' || request || queuedRefresh) return
  void load().catch(() => {})
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  if (listeners.size === 1) {
    document.addEventListener('visibilitychange', refreshInBackground)
    window.addEventListener('focus', refreshInBackground)
    window.addEventListener('online', refreshInBackground)
    poll = setInterval(refreshInBackground, 5_000)
    refreshInBackground()
  }
  return () => {
    listeners.delete(listener)
    if (listeners.size !== 0) return
    document.removeEventListener('visibilitychange', refreshInBackground)
    window.removeEventListener('focus', refreshInBackground)
    window.removeEventListener('online', refreshInBackground)
    clearInterval(poll)
    poll = undefined
    const previous = request
    request = undefined
    previous?.controller.abort()
  }
}

const getSnapshot = () => snapshot
const getServerSnapshot = () => initialState

export function useBackpack(): BackpackState {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
}

export function useEarnedHints(): EarnedHint[] {
  return useBackpack().hints
}
