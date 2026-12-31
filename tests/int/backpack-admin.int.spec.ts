import { act, createElement, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import BackpackContents from '../../src/components/BackpackContents/BackpackContents'
import { Backpack } from '../../src/blocks/Backpack/config'

type Hint = { challengeId: number; title: string; hint: string; solvedAt?: string | null }

const store = vi.hoisted(() => ({
  snapshot: { hints: [] as Hint[], loading: false, error: null as string | null },
  refresh: vi.fn<() => Promise<void>>(),
  adminRoute: '/admin',
}))

vi.mock('@/utilities/earnedHints', () => ({
  useBackpack: () => store.snapshot,
  refreshEarnedHints: store.refresh,
}))

vi.mock('@payloadcms/ui', () => ({
  Button: ({
    children,
    buttonStyle: _style,
    ...props
  }: ButtonHTMLAttributes<HTMLButtonElement> & { buttonStyle?: string; children?: ReactNode }) =>
    createElement('button', props, children),
  useConfig: () => ({ config: { routes: { admin: store.adminRoute } } }),
}))

let container: HTMLDivElement
let root: Root

async function renderContents() {
  await act(async () => root.render(createElement(BackpackContents)))
}

function status() {
  return container.querySelector('[role="status"]')?.textContent
}

function button() {
  return container.querySelector('button')!
}

function link(title: string) {
  const result = [...container.querySelectorAll('a')].find((node) => node.textContent === title)
  if (!result) throw new Error(`Missing challenge link: ${title}`)
  return result
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  store.snapshot = { hints: [], loading: false, error: null }
  store.adminRoute = '/admin'
  store.refresh.mockReset().mockResolvedValue(undefined)
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
  vi.unstubAllGlobals()
})

describe('Backpack admin config', () => {
  it('adds only a UI field without persisting membership, relationships, or counts', () => {
    expect(Backpack.fields.map((field) => 'name' in field && field.name)).toEqual([
      'image',
      'contents',
    ])
    const image = Backpack.fields.find((field) => 'name' in field && field.name === 'image')
    const contents = Backpack.fields.find((field) => 'name' in field && field.name === 'contents')
    expect(image).toMatchObject({ type: 'upload', relationTo: 'media', required: true })
    if (image?.type !== 'upload') throw new Error('Missing image upload')
    expect(image.admin?.description).toMatch(
      /membership is shared and comes from Challenges with Solved checked/,
    )
    expect(contents).toMatchObject({
      type: 'ui',
      admin: { components: { Field: '/components/BackpackContents/BackpackContents' } },
    })
  })
})

describe('BackpackContents', () => {
  it('refreshes on mount and explains how to manage shared challenge membership', async () => {
    await renderContents()
    expect(store.refresh).toHaveBeenCalledOnce()
    const region = container.querySelector('section')!
    expect(document.getElementById(region.getAttribute('aria-labelledby')!)?.textContent).toBe(
      'Live Backpack contents',
    )
    expect(status()).toBe('0 solved challenges')
    expect(container.textContent).toContain('No solved challenges in the Backpack.')
    expect(container.textContent).toContain('based on saved Challenges with Solved checked')
    expect(container.textContent).toContain('change Solved or Solved At')
  })

  it('counts and links every solved challenge, even with empty hint text or solvedAt', async () => {
    store.snapshot.hints = [
      { challengeId: 7, title: 'De toren', hint: 'Kijk omhoog', solvedAt: '2026-01-01T00:00:00Z' },
      { challengeId: 8, title: 'De brug', hint: '', solvedAt: null },
      { challengeId: 9, title: 'Het plein', hint: '   ' },
    ]
    await renderContents()
    expect(status()).toBe('3 solved challenges')
    expect(container.querySelectorAll('ul > li')).toHaveLength(3)
    for (const hint of store.snapshot.hints) {
      const anchor = link(hint.title)
      expect(anchor.getAttribute('href')).toBe(`/admin/collections/challenges/${hint.challengeId}`)
      expect(anchor.target).toBe('_blank')
      expect(anchor.rel).toBe('noopener noreferrer')
    }
    expect(container.querySelector('input, select, textarea')).toBeNull()
  })

  it('uses configured admin routes, plain text titles, and a fallback for an empty title', async () => {
    store.adminRoute = '/manage/'
    store.snapshot.hints = [
      { challengeId: 5, title: '<img src=x onerror=alert(1)>', hint: '' },
      { challengeId: 6, title: '', hint: '' },
    ]
    await renderContents()
    expect(link('<img src=x onerror=alert(1)>').getAttribute('href')).toBe(
      '/manage/collections/challenges/5',
    )
    expect(link('Challenge 6')).toBeTruthy()
    expect(container.querySelector('img')).toBeNull()
  })

  it('updates count and titles from the shared store without a separately stored admin value', async () => {
    await renderContents()
    store.snapshot = {
      hints: [{ challengeId: 1, title: 'De volgorde', hint: '' }],
      loading: false,
      error: null,
    }
    await renderContents()
    expect(status()).toBe('1 solved challenge')
    expect(link('De volgorde')).toBeTruthy()
    store.snapshot = { hints: [], loading: false, error: null }
    await renderContents()
    expect(status()).toBe('0 solved challenges')
    expect(container.querySelector('ul')).toBeNull()
  })

  it('shows shared loading state, disables refresh, and does not claim an empty Backpack', async () => {
    store.snapshot.loading = true
    await renderContents()
    expect(status()).toBe('Loading Backpack contents…')
    expect(button().disabled).toBe(true)
    expect(container.querySelector('section')?.getAttribute('aria-busy')).toBe('true')
    expect(container.textContent).not.toContain('No solved challenges in the Backpack.')
    store.snapshot.loading = false
    await renderContents()
    expect(button().disabled).toBe(false)
  })

  it('keeps the last loaded list visible on a store error and allows refresh', async () => {
    store.snapshot = {
      hints: [{ challengeId: 3, title: 'De poort', hint: '' }],
      loading: false,
      error: 'Unable to fetch shared progress',
    }
    await renderContents()
    expect(container.querySelector('[role="alert"]')?.textContent).toContain(
      'Unable to fetch shared progress',
    )
    expect(status()).toBe('Last loaded: 1 solved challenge')
    expect(link('De poort')).toBeTruthy()
    expect(button().disabled).toBe(false)
    expect(container.textContent).not.toContain('No solved challenges in the Backpack.')
  })

  it('handles a rejected refresh and permits retry without duplicate in-flight requests', async () => {
    store.refresh.mockRejectedValueOnce(new Error('Network unavailable'))
    await renderContents()
    expect(container.querySelector('[role="alert"]')?.textContent).toContain('Network unavailable')
    let resolve!: () => void
    store.refresh.mockImplementationOnce(
      () =>
        new Promise<void>((done) => {
          resolve = done
        }),
    )
    const refreshButton = button()
    act(() => {
      refreshButton.click()
      refreshButton.click()
    })
    expect(store.refresh).toHaveBeenCalledTimes(2)
    expect(button().disabled).toBe(true)
    expect(status()).toBe('Loading Backpack contents…')
    expect(container.querySelector('[role="alert"]')).toBeNull()
    await act(async () => resolve())
    expect(button().disabled).toBe(false)
  })

  it('requests a fresh shared snapshot when an administrator clicks Refresh contents', async () => {
    await renderContents()
    store.refresh.mockImplementationOnce(async () => {
      store.snapshot = {
        hints: [{ challengeId: 4, title: 'Nieuwe inhoud', hint: '' }],
        loading: false,
        error: null,
      }
    })
    expect(button().type).toBe('button')
    await act(async () => button().click())
    expect(store.refresh).toHaveBeenCalledTimes(2)
    expect(status()).toBe('1 solved challenge')
    expect(link('Nieuwe inhoud')).toBeTruthy()
  })
})
