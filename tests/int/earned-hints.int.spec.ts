import { act, createElement } from 'react'
import { createRoot, hydrateRoot, type Root } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { EarnedHint } from '../../src/utilities/earnedHints'

const first: EarnedHint = { challengeId: 1, title: 'De volgorde', hint: 'Kijk omhoog' }
const second: EarnedHint = { challengeId: 2, title: 'De Afstand', hint: '' }
let store: typeof import('../../src/utilities/earnedHints')
let container: HTMLDivElement
let root: Root | undefined
let serverHints: EarnedHint[]
let fetchMock: ReturnType<typeof vi.fn>

function Progress() {
  return createElement('output', null, JSON.stringify(store.useBackpack()))
}

async function mount() {
  await act(async () => {
    root = createRoot(container)
    root.render(createElement(Progress))
  })
}

function displayed() {
  return JSON.parse(container.querySelector('output')!.textContent!)
}

function response(hints: unknown) {
  return { ok: true, json: async () => ({ hints }) }
}

beforeEach(async () => {
  vi.resetModules()
  vi.useFakeTimers()
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible')
  serverHints = []
  fetchMock = vi.fn().mockImplementation(async () => response(serverHints))
  vi.stubGlobal('fetch', fetchMock)
  store = await import('../../src/utilities/earnedHints')
  container = document.createElement('div')
  document.body.append(container)
})

afterEach(() => {
  act(() => root?.unmount())
  root = undefined
  container.remove()
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('shared CMS Backpack store', () => {
  it('loads only server state and never reads or writes browser storage', async () => {
    const read = vi.spyOn(Storage.prototype, 'getItem')
    const write = vi.spyOn(Storage.prototype, 'setItem')
    const remove = vi.spyOn(Storage.prototype, 'removeItem')
    serverHints = [first, second]
    await mount()
    expect(displayed()).toEqual({ hints: [first, second], loading: false, error: null })
    expect(fetchMock).toHaveBeenCalledWith('/api/challenges/backpack', {
      cache: 'no-store',
      signal: expect.any(AbortSignal),
    })
    expect(read).not.toHaveBeenCalled()
    expect(write).not.toHaveBeenCalled()
    expect(remove).not.toHaveBeenCalled()
  })

  it('provides stable server snapshots and hydrates without mismatch', async () => {
    const html = renderToString(createElement(Progress))
    expect(html).toContain('loading&quot;:true')
    expect(renderToString(createElement(Progress))).toBe(html)
    expect(fetchMock).not.toHaveBeenCalled()
    container.innerHTML = html
    const onRecoverableError = vi.fn()
    serverHints = [first]
    await act(async () => {
      root = hydrateRoot(container, createElement(Progress), { onRecoverableError })
    })
    expect(displayed().hints).toEqual([first])
    expect(onRecoverableError).not.toHaveBeenCalled()
  })

  it('deduplicates IDs, keeps empty hints and validates image URLs', async () => {
    fetchMock.mockResolvedValue(
      response([
        first,
        second,
        { ...first, hint: 'Gewijzigd', image: { url: '/media/hint.png', alt: 'Hint', extra: 1 } },
        { challengeId: 3, title: 'Extra', hint: '', image: { url: 'javascript:x', alt: '' } },
      ]),
    )
    await mount()
    expect(displayed().hints).toEqual([
      { ...first, hint: 'Gewijzigd', image: { url: '/media/hint.png', alt: 'Hint' } },
      second,
      { challengeId: 3, title: 'Extra', hint: '' },
    ])
  })

  it('retains CMS dates and valid remote image metadata', async () => {
    serverHints = [
      {
        ...first,
        image: { url: 'https://example.test/hint.png', alt: 'Hint' },
        solvedAt: '2026-12-31T12:00:00.000Z',
      },
      { ...second, solvedAt: null },
    ]
    await mount()
    expect(displayed().hints).toEqual(serverHints)
  })

  it('polls for admin additions, removals and a global reset', async () => {
    await mount()
    serverHints = [first, second]
    await act(async () => vi.advanceTimersByTimeAsync(5_000))
    expect(displayed().hints).toEqual([first, second])
    serverHints = [second]
    await act(async () => vi.advanceTimersByTimeAsync(5_000))
    expect(displayed().hints).toEqual([second])
    serverHints = []
    await act(async () => vi.advanceTimersByTimeAsync(5_000))
    expect(displayed().hints).toEqual([])
  })

  it('pauses polling while hidden and refreshes on visibility, focus and reconnect', async () => {
    await mount()
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
    serverHints = [first]
    await act(async () => vi.advanceTimersByTimeAsync(15_000))
    expect(fetchMock).toHaveBeenCalledTimes(1)
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible')
    for (const event of ['visibilitychange', 'focus', 'online']) {
      await act(async () => {
        if (event === 'visibilitychange') document.dispatchEvent(new Event(event))
        else window.dispatchEvent(new Event(event))
      })
    }
    expect(fetchMock).toHaveBeenCalledTimes(4)
    expect(displayed().hints).toEqual([first])
  })

  it('keeps last good contents but exposes stale/error state until retry succeeds', async () => {
    serverHints = [first]
    await mount()
    fetchMock.mockRejectedValueOnce(new TypeError('Offline'))
    await act(async () => {
      await expect(store.refreshEarnedHints()).rejects.toThrow()
    })
    expect(displayed().hints).toEqual([first])
    expect(displayed().loading).toBe(false)
    expect(displayed().error).toContain('verouderd')
    serverHints = []
    await act(async () => store.refreshEarnedHints())
    expect(displayed()).toEqual({ hints: [], loading: false, error: null })
  })

  it.each([
    null,
    {},
    { hints: null },
    { hints: [null] },
    { hints: [{ ...first, challengeId: -1 }] },
    { hints: [{ ...first, challengeId: '1' }] },
    { hints: [{ ...first, hint: null }] },
  ])('does not replace good contents with a malformed response: %j', async (body) => {
    serverHints = [first]
    await mount()
    fetchMock.mockResolvedValueOnce({ ok: true, json: async () => body })
    await act(async () => {
      await expect(store.refreshEarnedHints()).rejects.toThrow()
    })
    expect(displayed().hints).toEqual([first])
    expect(displayed().error).not.toBeNull()
  })

  it('rejects unsuccessful HTTP responses without inventing contents', async () => {
    fetchMock.mockResolvedValue({ ok: false })
    await mount()
    expect(displayed().hints).toEqual([])
    expect(displayed().error).not.toBeNull()
    await act(async () => {
      await expect(store.refreshEarnedHints()).rejects.toThrow()
    })
  })

  it('queues one fresh read after an in-flight GET so post-submit refresh cannot miss a save', async () => {
    let finish: (value: unknown) => void = () => {}
    fetchMock.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve
        }),
    )
    await mount()
    expect(displayed().loading).toBe(true)
    serverHints = [first]
    let refreshed: Promise<void>
    let concurrent: Promise<void>
    act(() => {
      refreshed = store.refreshEarnedHints()
      concurrent = store.refreshEarnedHints()
    })
    expect(refreshed!).toBe(concurrent!)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    await act(async () => {
      finish(response([]))
      await refreshed!
    })
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(displayed().hints).toEqual([first])
  })

  it('retries a forced refresh even when the earlier in-flight GET failed', async () => {
    let fail: (reason: unknown) => void = () => {}
    fetchMock.mockImplementationOnce(
      () =>
        new Promise((_resolve, reject) => {
          fail = reject
        }),
    )
    await mount()
    serverHints = [first]
    const refreshed = store.refreshEarnedHints()
    await act(async () => {
      fail(new Error('Offline'))
      await refreshed
    })
    expect(displayed().hints).toEqual([first])
    expect(displayed().error).toBeNull()
  })

  it('aborts after a bounded timeout and displays a retryable error', async () => {
    fetchMock.mockImplementation(
      (_url, { signal }: { signal: AbortSignal }) =>
        new Promise((_resolve, reject) => {
          signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')))
        }),
    )
    await mount()
    await act(async () => vi.advanceTimersByTimeAsync(10_000))
    expect(fetchMock.mock.calls[0][1].signal.aborted).toBe(true)
    expect(displayed().loading).toBe(false)
    expect(displayed().error).not.toBeNull()
  })

  it('shares one polling lifecycle between subscribers and cleans up after the last unmount', async () => {
    const removeWindow = vi.spyOn(window, 'removeEventListener')
    const removeDocument = vi.spyOn(document, 'removeEventListener')
    await mount()
    const otherContainer = document.createElement('div')
    const otherRoot = createRoot(otherContainer)
    act(() => otherRoot.render(createElement(Progress)))
    expect(fetchMock).toHaveBeenCalledTimes(1)
    act(() => root!.unmount())
    root = undefined
    serverHints = [first]
    await act(async () => vi.advanceTimersByTimeAsync(5_000))
    expect(JSON.parse(otherContainer.textContent!).hints).toEqual([first])
    act(() => otherRoot.unmount())
    expect(removeWindow).toHaveBeenCalledWith('focus', expect.any(Function))
    expect(removeWindow).toHaveBeenCalledWith('online', expect.any(Function))
    expect(removeDocument).toHaveBeenCalledWith('visibilitychange', expect.any(Function))
    await act(async () => vi.advanceTimersByTimeAsync(15_000))
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('aborts an abandoned request, ignores its late response and refreshes on remount', async () => {
    let finish: (value: unknown) => void = () => {}
    fetchMock.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve
        }),
    )
    await mount()
    const signal = fetchMock.mock.calls[0][1].signal as AbortSignal
    act(() => root!.unmount())
    root = undefined
    expect(signal.aborted).toBe(true)
    serverHints = [second]
    await mount()
    await act(async () => finish(response([first])))
    expect(displayed().hints).toEqual([second])
  })
})
