import { act, createElement } from 'react'
import { createRoot, hydrateRoot, type Root } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { EarnedHint } from '../../src/utilities/earnedHints'

const storageKey = 'sportquest-earned-hints-v1'
const first: EarnedHint = { challengeId: 1, title: 'De toren', hint: 'Kijk omhoog' }
const second: EarnedHint = { challengeId: 2, title: 'De brug', hint: 'Onder de boog' }
let store: typeof import('../../src/utilities/earnedHints')
let container: HTMLDivElement
let root: Root | undefined
let snapshots: EarnedHint[][]

function Progress() {
  const hints = store.useEarnedHints()
  snapshots.push(hints)
  return createElement('output', null, JSON.stringify(hints))
}

function mount() {
  act(() => {
    root = createRoot(container)
    root.render(createElement(Progress))
  })
}

function displayed() {
  return JSON.parse(container.querySelector('output')!.textContent!)
}

function storageEvent(key: string | null = storageKey, storageArea = window.localStorage) {
  act(() => {
    window.dispatchEvent(new StorageEvent('storage', { key, storageArea }))
  })
}

beforeEach(async () => {
  vi.resetModules()
  store = await import('../../src/utilities/earnedHints')
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  window.localStorage.clear()
  window.sessionStorage.clear()
  snapshots = []
  container = document.createElement('div')
  document.body.append(container)
})

afterEach(() => {
  act(() => root?.unmount())
  root = undefined
  container.remove()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  window.localStorage.clear()
})

describe('earned hints browser progress', () => {
  it('starts empty without writing fake progress and keeps snapshots stable on rerender', () => {
    mount()
    const initial = snapshots.at(-1)
    act(() => root!.render(createElement(Progress)))

    expect(displayed()).toEqual([])
    expect(window.localStorage.getItem(storageKey)).toBeNull()
    expect(snapshots.at(-1)).toBe(initial)
  })

  it('notifies every same-tab subscriber immediately and updates duplicates in place', () => {
    mount()
    const otherContainer = document.createElement('div')
    document.body.append(otherContainer)
    const otherRoot = createRoot(otherContainer)
    try {
      act(() => otherRoot.render(createElement(Progress)))
      act(() => store.addEarnedHint(first))
      expect(displayed()).toEqual([first])
      expect(JSON.parse(otherContainer.textContent!)).toEqual([first])

      const updated = { ...first, title: 'Nieuwe titel', hint: 'Een nieuwe hint' }
      act(() => {
        store.addEarnedHint(second)
        store.addEarnedHint(updated)
      })
      expect(displayed()).toEqual([updated, second])
      expect(JSON.parse(otherContainer.textContent!)).toEqual([updated, second])
      expect(JSON.parse(window.localStorage.getItem(storageKey)!)).toEqual([updated, second])
    } finally {
      act(() => otherRoot.unmount())
      otherContainer.remove()
    }
  })

  it('persists additions made before a subscriber mounts, across remount and fresh module load', async () => {
    store.addEarnedHint(first)
    mount()
    expect(displayed()).toEqual([first])
    act(() => root!.unmount())
    root = undefined

    vi.resetModules()
    store = await import('../../src/utilities/earnedHints')
    mount()
    expect(displayed()).toEqual([first])
  })

  it('persists uploaded hint images across a fresh store load', async () => {
    const withImage = { ...first, image: { url: '/api/media/file/toren.png', alt: 'Een toren' } }
    store.addEarnedHint(withImage)
    vi.resetModules()
    store = await import('../../src/utilities/earnedHints')
    mount()
    expect(displayed()).toEqual([withImage])
    expect(JSON.parse(window.localStorage.getItem(storageKey)!)).toEqual([withImage])
  })

  it.each([
    null,
    {},
    { url: '/media/hint.png' },
    { url: 'javascript:alert(1)', alt: '' },
    { url: '//example.com/image.png', alt: '' },
  ])('drops malformed optional images without losing legacy hints (%j)', (image) => {
    window.localStorage.setItem(storageKey, JSON.stringify([{ ...first, image }]))
    mount()
    expect(displayed()).toEqual([first])
  })

  it('keeps valid remote image metadata and strips unneeded image fields', () => {
    window.localStorage.setItem(
      storageKey,
      JSON.stringify([
        { ...first, image: { url: 'https://example.com/hint.png', alt: 'Hint', extra: 'drop' } },
      ]),
    )
    mount()
    expect(displayed()).toEqual([
      { ...first, image: { url: 'https://example.com/hint.png', alt: 'Hint' } },
    ])
  })

  it('refreshes images for earned hints without awarding unearned challenges', async () => {
    store.addEarnedHint(first)
    mount()
    const fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        docs: [
          {
            id: first.challengeId,
            hintImage: { url: '/api/media/file/tower.png', alt: 'Een toren' },
          },
          {
            id: second.challengeId,
            hintImage: { url: '/api/media/file/bridge.png', alt: 'Een brug' },
          },
        ],
      }),
    })
    vi.stubGlobal('fetch', fetch)
    await act(async () => store.refreshEarnedHintImages())
    const expected = [{ ...first, image: { url: '/api/media/file/tower.png', alt: 'Een toren' } }]
    expect(displayed()).toEqual(expected)
    expect(JSON.parse(window.localStorage.getItem(storageKey)!)).toEqual(expected)
    const url = new URL(fetch.mock.calls[0][0], 'https://example.test')
    expect(url.pathname).toBe('/api/challenges')
    expect(url.searchParams.get('where[id][in]')).toBe(String(first.challengeId))
    expect(url.searchParams.get('depth')).toBe('1')
    expect(url.searchParams.get('select[hintImage]')).toBe('true')
  })

  it('updates changed images and removes an image cleared in the admin', async () => {
    store.addEarnedHint({ ...first, image: { url: '/media/old.png', alt: 'Oud' } })
    mount()
    const fetch = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          docs: [
            { id: first.challengeId, hintImage: { url: '/api/media/file/new.png', alt: 'Nieuw' } },
          ],
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ docs: [{ id: first.challengeId, hintImage: null }] }),
      })
    vi.stubGlobal('fetch', fetch)
    await act(async () => store.refreshEarnedHintImages())
    expect(displayed()[0].image).toEqual({ url: '/api/media/file/new.png', alt: 'Nieuw' })
    await act(async () => store.refreshEarnedHintImages())
    expect(displayed()).toEqual([first])
  })

  it.each([
    { ok: false },
    { ok: true, json: async () => null },
    { ok: true, json: async () => ({ docs: 'invalid' }) },
    { ok: true, json: async () => ({ docs: [{ id: first.challengeId, hintImage: 123 }] }) },
  ])(
    'preserves cached images when a refresh fails or media is unresolved (%j)',
    async (response) => {
      const hint = { ...first, image: { url: '/media/cached.png', alt: 'Bewaard' } }
      store.addEarnedHint(hint)
      mount()
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response))
      await act(async () => store.refreshEarnedHintImages())
      expect(displayed()).toEqual([hint])
    },
  )

  it('preserves progress while offline and skips requests when no hints are earned', async () => {
    const fetch = vi.fn().mockRejectedValue(new TypeError('Offline'))
    vi.stubGlobal('fetch', fetch)
    await store.refreshEarnedHintImages()
    expect(fetch).not.toHaveBeenCalled()
    store.addEarnedHint(first)
    mount()
    await act(async () => store.refreshEarnedHintImages())
    expect(displayed()).toEqual([first])
  })

  it('does not restore cleared hints when a delayed image refresh completes', async () => {
    store.addEarnedHint(first)
    mount()
    let finish: (value: unknown) => void = () => {}
    vi.stubGlobal(
      'fetch',
      vi.fn().mockReturnValue(
        new Promise((resolve) => {
          finish = resolve
        }),
      ),
    )
    const loading = store.refreshEarnedHintImages()
    window.localStorage.clear()
    storageEvent(null)
    await act(async () => {
      finish({
        ok: true,
        json: async () => ({
          docs: [{ id: first.challengeId, hintImage: { url: '/media/new.png', alt: '' } }],
        }),
      })
      await loading
    })
    expect(displayed()).toEqual([])
  })

  it('uses a stable empty server snapshot and hydrates persisted browser hints', async () => {
    window.localStorage.setItem(storageKey, JSON.stringify([first]))
    const read = vi.spyOn(Storage.prototype, 'getItem')
    const html = renderToString(createElement(Progress))
    expect(html).toBe('<output>[]</output>')
    expect(read).not.toHaveBeenCalled()
    expect(renderToString(createElement(Progress))).toBe(html)
    expect(snapshots[0]).toBe(snapshots[1])

    container.innerHTML = html
    const onRecoverableError = vi.fn()
    await act(async () => {
      root = hydrateRoot(container, createElement(Progress), { onRecoverableError })
    })
    expect(displayed()).toEqual([first])
    expect(onRecoverableError).not.toHaveBeenCalled()
  })

  it('does not access browser storage or record hints when window is unavailable', () => {
    const read = vi.spyOn(Storage.prototype, 'getItem')
    const write = vi.spyOn(Storage.prototype, 'setItem')
    vi.stubGlobal('window', undefined)

    expect(() => store.addEarnedHint(first)).not.toThrow()
    expect(renderToString(createElement(Progress))).toBe('<output>[]</output>')
    expect(read).not.toHaveBeenCalled()
    expect(write).not.toHaveBeenCalled()
  })

  it.each(['{broken', 'null', '{}', '42', '"not an array"'])(
    'tolerates malformed or non-array stored data: %s',
    (raw) => {
      window.localStorage.setItem(storageKey, raw)
      mount()
      expect(displayed()).toEqual([])
      act(() => store.addEarnedHint(first))
      expect(displayed()).toEqual([first])
      expect(JSON.parse(window.localStorage.getItem(storageKey)!)).toEqual([first])
    },
  )

  it('filters invalid records, strips extra fields, and normalizes stored duplicate IDs', () => {
    const updated = { ...first, hint: 'De nieuwste hint' }
    window.localStorage.setItem(
      storageKey,
      JSON.stringify([
        null,
        false,
        {},
        { ...first, challengeId: '1' },
        { ...first, title: null },
        { ...first, hint: 12 },
        { ...first, hint: '   ' },
        first,
        second,
        { ...updated, extra: 'not progress' },
      ]),
    )
    mount()
    expect(displayed()).toEqual([updated, second])
  })

  it('ignores invalid additions rather than breaking progress', () => {
    mount()
    act(() => {
      store.addEarnedHint({ ...first, challengeId: NaN })
      store.addEarnedHint({ ...first, hint: ' \n ' })
      store.addEarnedHint(null as unknown as EarnedHint)
    })
    expect(displayed()).toEqual([])
    expect(window.localStorage.getItem(storageKey)).toBeNull()
  })

  it('keeps hints and duplicate updates usable in memory when writing storage fails', () => {
    window.localStorage.setItem(storageKey, JSON.stringify([first]))
    mount()
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Quota exceeded', 'QuotaExceededError')
    })
    const updated = { ...first, hint: 'Nieuwe hint zonder opslag' }
    act(() => {
      store.addEarnedHint(second)
      store.addEarnedHint(updated)
    })
    expect(displayed()).toEqual([updated, second])
    expect(JSON.parse(window.localStorage.getItem(storageKey)!)).toEqual([first])
    act(() => root!.unmount())
    mount()
    expect(displayed()).toEqual([updated, second])
  })

  it('remains usable when the localStorage getter itself is blocked', () => {
    vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new DOMException('Blocked', 'SecurityError')
    })
    mount()
    expect(displayed()).toEqual([])
    act(() => store.addEarnedHint(first))
    expect(displayed()).toEqual([first])
  })

  it('retains the last snapshot when reading storage starts failing', () => {
    mount()
    act(() => store.addEarnedHint(first))
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('Blocked', 'SecurityError')
    })
    storageEvent()
    expect(displayed()).toEqual([first])
    act(() => store.addEarnedHint(second))
    expect(displayed()).toEqual([first, second])
  })

  it('accepts cross-tab updates and removals, while filtering unrelated keys and session storage', () => {
    mount()
    window.localStorage.setItem(storageKey, JSON.stringify([first]))
    storageEvent('another-key')
    expect(displayed()).toEqual([])
    storageEvent(storageKey, window.sessionStorage)
    expect(displayed()).toEqual([])
    storageEvent()
    expect(displayed()).toEqual([first])

    window.localStorage.setItem(storageKey, JSON.stringify([second]))
    storageEvent()
    expect(displayed()).toEqual([second])

    window.localStorage.removeItem(storageKey)
    storageEvent()
    expect(displayed()).toEqual([])

    window.localStorage.setItem(storageKey, JSON.stringify([first]))
    storageEvent()
    window.localStorage.clear()
    storageEvent(null)
    expect(displayed()).toEqual([])
  })

  it('ignores unchanged storage events without publishing a fresh snapshot', () => {
    mount()
    act(() => store.addEarnedHint(first))
    const snapshot = snapshots.at(-1)
    const renderCount = snapshots.length
    storageEvent()
    expect(snapshots.at(-1)).toBe(snapshot)
    expect(snapshots).toHaveLength(renderCount)
  })

  it('releases its storage listener on unmount and rereads changes made while unmounted', () => {
    const remove = vi.spyOn(window, 'removeEventListener')
    mount()
    act(() => root!.unmount())
    root = undefined
    expect(remove).toHaveBeenCalledWith('storage', expect.any(Function))

    window.localStorage.setItem(storageKey, JSON.stringify([second]))
    mount()
    expect(displayed()).toEqual([second])
  })
})
