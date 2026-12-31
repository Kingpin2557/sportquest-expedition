'use client'

import { useSyncExternalStore } from 'react'

export type EarnedHint = {
  challengeId: number
  title: string
  hint: string
  image?: { url: string; alt: string }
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

function normalizeHint(value: EarnedHint): EarnedHint {
  const image = value.image
  const validImage =
    image &&
    typeof image.url === 'string' &&
    (/^\/(?!\/)/.test(image.url) || /^https?:\/\//i.test(image.url)) &&
    typeof image.alt === 'string'

  return {
    challengeId: value.challengeId,
    title: value.title,
    hint: value.hint,
    ...(validImage ? { image: { url: image.url, alt: image.alt } } : {}),
  }
}

function parseHints(raw: string | null): EarnedHint[] {
  try {
    const values: unknown = JSON.parse(raw ?? '[]')
    if (!Array.isArray(values)) return emptyHints
    const hints = new Map<number, EarnedHint>()
    for (const value of values) {
      if (isEarnedHint(value)) {
        hints.set(value.challengeId, normalizeHint(value))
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

function saveHints(hints: EarnedHint[]): void {
  snapshot = hints
  try {
    const raw = JSON.stringify(snapshot)
    window.localStorage.setItem(storageKey, raw)
    cachedStorage = raw
  } catch {
    // Leave the last storage value cached so a failed write retains the memory snapshot.
  }
  notify()
}

export function addEarnedHint(value: EarnedHint): void {
  if (typeof window === 'undefined' || !isEarnedHint(value)) return
  const hints = new Map(getSnapshot().map((hint) => [hint.challengeId, hint]))
  hints.set(value.challengeId, normalizeHint(value))
  saveHints([...hints.values()])
}

export async function refreshEarnedHintImages(signal?: AbortSignal): Promise<void> {
  if (typeof window === 'undefined') return
  const ids = getSnapshot()
    .map(({ challengeId }) => challengeId)
    .filter((id) => Number.isSafeInteger(id) && id > 0)
  if (ids.length === 0) return

  const timeout = AbortSignal.timeout(10_000)
  const requestSignal = signal ? AbortSignal.any([signal, timeout]) : timeout
  const images = new Map<number, EarnedHint['image']>()
  try {
    for (let offset = 0; offset < ids.length; offset += 100) {
      const batch = ids.slice(offset, offset + 100)
      const params = new URLSearchParams({
        depth: '1',
        limit: String(batch.length),
        'where[id][in]': batch.join(','),
        'select[hintImage]': 'true',
      })
      const response = await fetch(`/api/challenges?${params}`, {
        cache: 'no-store',
        signal: requestSignal,
      })
      if (!response.ok) return
      const result: unknown = await response.json()
      if (
        !result ||
        typeof result !== 'object' ||
        !('docs' in result) ||
        !Array.isArray(result.docs)
      )
        return
      for (const doc of result.docs) {
        if (!doc || typeof doc !== 'object' || !batch.includes(doc.id)) continue
        if (doc.hintImage === null) {
          images.set(doc.id, undefined)
        } else if (
          doc.hintImage &&
          typeof doc.hintImage === 'object' &&
          typeof doc.hintImage.url === 'string'
        ) {
          images.set(doc.id, {
            url: doc.hintImage.url,
            alt: typeof doc.hintImage.alt === 'string' ? doc.hintImage.alt : '',
          })
        }
      }
    }
    if (requestSignal.aborted) return

    // Reread progress so a delayed response cannot restore hints cleared while loading.
    let changed = false
    const hints = getSnapshot().map((hint) => {
      if (!images.has(hint.challengeId)) return hint
      const updated = normalizeHint({ ...hint, image: images.get(hint.challengeId) })
      if (updated.image?.url === hint.image?.url && updated.image?.alt === hint.image?.alt)
        return hint
      changed = true
      return updated
    })
    if (changed) saveHints(hints)
  } catch {
    // Keep cached hint images available offline and retry the next time Backpack opens.
  }
}

export function useEarnedHints(): EarnedHint[] {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
}
