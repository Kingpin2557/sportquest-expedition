'use client'

import { useSyncExternalStore } from 'react'

export type EarnedHint = {
  challengeId: number
  title: string
  hint: string
}

const storageKey = 'sportquest-earned-hints-v1'
const emptyHints: EarnedHint[] = []
const listeners = new Set<() => void>()
let snapshot = emptyHints
let cachedStorage: string | null | undefined

function isEarnedHint(value: unknown): value is EarnedHint {
  if (typeof value !== 'object' || value === null) return false
  const hint = value as Partial<EarnedHint>
  return (
    typeof hint.challengeId === 'number' &&
    Number.isFinite(hint.challengeId) &&
    typeof hint.title === 'string' &&
    typeof hint.hint === 'string' &&
    hint.hint.trim().length > 0
  )
}

function parseHints(raw: string | null): EarnedHint[] {
  try {
    const values: unknown = JSON.parse(raw ?? '[]')
    if (!Array.isArray(values)) return emptyHints
    const hints = new Map<number, EarnedHint>()
    for (const value of values) {
      if (isEarnedHint(value)) {
        hints.set(value.challengeId, {
          challengeId: value.challengeId,
          title: value.title,
          hint: value.hint,
        })
      }
    }
    return hints.size ? [...hints.values()] : emptyHints
  } catch {
    return emptyHints
  }
}

function getSnapshot(): EarnedHint[] {
  if (typeof window === 'undefined') return emptyHints
  try {
    const raw = window.localStorage.getItem(storageKey)
    if (raw !== cachedStorage) {
      cachedStorage = raw
      snapshot = parseHints(raw)
    }
  } catch {
    // Keep browser progress usable in memory when storage is unavailable.
  }
  return snapshot
}

const getServerSnapshot = () => emptyHints

function notify() {
  listeners.forEach((listener) => listener())
}

function onStorage(event: StorageEvent) {
  if (event.key !== storageKey && event.key !== null) return
  try {
    if (event.storageArea && event.storageArea !== window.localStorage) return
  } catch {
    return
  }
  notify()
}

function subscribe(listener: () => void) {
  if (listeners.size === 0) window.addEventListener('storage', onStorage)
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
    if (listeners.size === 0) window.removeEventListener('storage', onStorage)
  }
}

export function addEarnedHint(value: EarnedHint): void {
  if (typeof window === 'undefined' || !isEarnedHint(value)) return
  const hints = new Map(getSnapshot().map((hint) => [hint.challengeId, hint]))
  hints.set(value.challengeId, {
    challengeId: value.challengeId,
    title: value.title,
    hint: value.hint,
  })
  snapshot = [...hints.values()]
  try {
    const raw = JSON.stringify(snapshot)
    window.localStorage.setItem(storageKey, raw)
    cachedStorage = raw
  } catch {
    // Leave the last storage value cached so a failed write retains the memory snapshot.
  }
  notify()
}

export function useEarnedHints(): EarnedHint[] {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
}
