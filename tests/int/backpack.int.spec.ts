import { act, createElement, type ImgHTMLAttributes } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { BackpackBlock, Media } from '../../src/payload-types'
import { Backpack } from '../../src/blocks/Backpack/Component'
import styles from '../../src/blocks/Backpack/Backpack.module.css'
import * as earnedHintsStore from '../../src/utilities/earnedHints'

vi.mock('next/image', () => ({
  default: (props: ImgHTMLAttributes<HTMLImageElement>) => createElement('img', props),
}))
vi.mock('../../src/utilities/earnedHints', () => ({
  useBackpack: vi.fn(),
  refreshEarnedHints: vi.fn(),
}))

const image: Media = {
  id: 1,
  alt: 'Een groene rugzak',
  url: '/media/backpack.png',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
}
const textHint = {
  challengeId: 13,
  title: 'De oude brug',
  hint: 'Kijk onder de boog.\n  Volg daarna het water.',
}
const showModal = vi.fn(function (this: HTMLDialogElement) {
  this.setAttribute('open', '')
})
const close = vi.fn(function (this: HTMLDialogElement) {
  this.removeAttribute('open')
  this.dispatchEvent(new Event('close'))
})

let backpack: ReturnType<typeof earnedHintsStore.useBackpack>
let container: HTMLDivElement
let root: Root | undefined
let previousOverflow: string

function renderBackpack(media: BackpackBlock['image'] = image) {
  act(() => {
    root!.render(createElement(Backpack, { blockType: 'backpack', image: media }))
  })
  const dialog = document.body.querySelector('dialog')
  if (dialog) {
    // jsdom does not implement the native dialog lifecycle.
    Object.defineProperties(dialog, {
      showModal: { configurable: true, value: showModal },
      close: { configurable: true, value: close },
    })
  }
}
function getTrigger() {
  return document.body.querySelector<HTMLButtonElement>('button[aria-haspopup="dialog"]')!
}
function getDialog() {
  return document.body.querySelector('dialog')!
}
function click(element: Element) {
  act(() => element.dispatchEvent(new MouseEvent('click', { bubbles: true })))
}

beforeEach(() => {
  vi.clearAllMocks()
  backpack = { hints: [], loading: false, error: null }
  vi.mocked(earnedHintsStore.useBackpack).mockImplementation(() => backpack)
  vi.mocked(earnedHintsStore.refreshEarnedHints).mockResolvedValue(undefined)
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  previousOverflow = document.body.style.overflow
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})
afterEach(() => {
  act(() => root?.unmount())
  root = undefined
  container.remove()
  document.body.style.overflow = previousOverflow
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('Backpack presentation and lifecycle', () => {
  it('lays out an uploaded icon beside the complete title and multiline hint text', () => {
    const hint = {
      challengeId: 12,
      title: 'Zoek het verborgen symbool op het plein',
      hint: `${'Volg de groene tekens langs de rand van het plein. '.repeat(30)}\n  Kijk ook achter de fontein.`,
      image: { url: '/media/fountain.png', alt: 'Een fontein als aanwijzing' },
    }
    backpack.hints = [hint]
    renderBackpack()
    click(getTrigger())

    const card = getDialog().querySelector('ul > li')!
    const icon = card.querySelector('img')!
    const body = card.querySelector(`.${styles.hintBody}`)!
    expect(card.classList.contains(styles.hint)).toBe(true)
    expect(card.children).toHaveLength(2)
    expect(card.firstElementChild).toBe(icon)
    expect(card.lastElementChild).toBe(body)
    expect(icon.classList.contains(styles.hintImage)).toBe(true)
    expect(icon.getAttribute('src')).toBe(hint.image.url)
    expect(icon.getAttribute('alt')).toBe(hint.image.alt)
    expect(icon.getAttribute('width')).toBe('64')
    expect(icon.getAttribute('height')).toBe('64')
    expect(body.querySelector('h3')?.textContent).toBe(hint.title)
    expect(body.querySelector('p')?.textContent).toBe(hint.hint)
    expect(body.querySelector('p')?.classList.contains(styles.hintText)).toBe(true)
  })

  it('refreshes on every opening, including when there are no earned hints', () => {
    renderBackpack()
    expect(earnedHintsStore.refreshEarnedHints).not.toHaveBeenCalled()
    click(getTrigger())
    expect(earnedHintsStore.refreshEarnedHints).toHaveBeenCalledTimes(1)
    click(getDialog().querySelector('button')!)
    click(getTrigger())
    expect(earnedHintsStore.refreshEarnedHints).toHaveBeenCalledTimes(2)
  })

  it('renders text-only hints without an icon or empty image column', () => {
    backpack.hints = [textHint]
    renderBackpack()
    click(getTrigger())
    const card = getDialog().querySelector('li')!
    expect(card.querySelector('img')).toBeNull()
    expect(card.querySelector(`.${styles.hintImage}`)).toBeNull()
    expect(card.children).toHaveLength(1)
    expect(card.firstElementChild?.classList.contains(styles.hintBody)).toBe(true)
    expect(card.querySelector('h3')?.textContent).toBe(textHint.title)
    expect(card.querySelector('p')?.textContent).toBe(textHint.hint)
  })

  it('omits the badge at zero while associating a live count with the trigger', () => {
    renderBackpack()
    const trigger = getTrigger()
    const status = document.getElementById(trigger.getAttribute('aria-describedby')!)!
    expect(trigger.querySelector(`.${styles.badge}`)).toBeNull()
    expect(trigger.getAttribute('aria-label')).toBe('Open de verdiende hints')
    expect(status.textContent).toBe('0 verdiende hints')
    expect(status.getAttribute('role')).toBe('status')
    expect(status.getAttribute('aria-live')).toBe('polite')
    expect(status.getAttribute('aria-atomic')).toBe('true')
    expect(status.classList.contains(styles.srOnly)).toBe(true)
  })

  it.each([1, 3, 12])('shows the server total of %i hints in the badge', (count) => {
    backpack.hints = Array.from({ length: count }, (_, index) => ({
      challengeId: index + 1,
      title: `Plek ${index}`,
      hint: `Hint ${index}`,
    }))
    renderBackpack()
    const badge = getTrigger().querySelector(`.${styles.badge}`)!
    const status = document.getElementById(getTrigger().getAttribute('aria-describedby')!)!
    expect(badge.textContent).toBe(String(count))
    expect(badge.getAttribute('aria-hidden')).toBe('true')
    expect(status.textContent).toBe(count === 1 ? '1 verdiende hint' : `${count} verdiende hints`)
  })

  it('updates the existing modal and live badge when the hook snapshot changes', () => {
    renderBackpack()
    click(getTrigger())
    const dialog = getDialog()
    const trigger = getTrigger()
    const status = document.getElementById(trigger.getAttribute('aria-describedby')!)!
    backpack = { ...backpack, hints: [textHint, { ...textHint, challengeId: 14 }] }
    renderBackpack()
    expect(getDialog()).toBe(dialog)
    expect(dialog.open).toBe(true)
    expect(dialog.querySelectorAll('ul > li')).toHaveLength(2)
    expect(trigger.querySelector(`.${styles.badge}`)?.textContent).toBe('2')
    expect(status.textContent).toBe('2 verdiende hints')
    backpack = { ...backpack, hints: [] }
    renderBackpack()
    expect(dialog.querySelector('ul')).toBeNull()
    expect(dialog.textContent).toContain('Er zijn nog geen hints verdiend.')
    expect(trigger.querySelector(`.${styles.badge}`)).toBeNull()
    expect(status.textContent).toBe('0 verdiende hints')
  })

  it('renders titles and multiline hints as plain text in a semantic list', () => {
    backpack.hints = [
      {
        challengeId: 7,
        title: '<b>De toren</b>',
        hint: '<img src=x onerror=alert(1)>\n  Tweede regel',
      },
    ]
    renderBackpack()
    click(getTrigger())
    const dialog = getDialog()
    expect(dialog.querySelectorAll('ul > li')).toHaveLength(1)
    expect(dialog.querySelector('li h3')?.textContent).toBe(backpack.hints[0].title)
    expect(dialog.querySelector('li p')?.textContent).toBe(backpack.hints[0].hint)
    expect(dialog.querySelector('li p')?.classList.contains(styles.hintText)).toBe(true)
    expect(dialog.querySelector('li img, li b')).toBeNull()
  })

  it('shows loading rather than an empty-state message while fetching', () => {
    backpack.loading = true
    renderBackpack()
    click(getTrigger())
    expect(getDialog().textContent).toContain('Hints laden…')
    expect(getDialog().textContent).not.toContain('Er zijn nog geen hints verdiend.')
    backpack = { hints: [textHint], loading: false, error: null }
    renderBackpack()
    expect(getDialog().textContent).not.toContain('Hints laden…')
    expect(getDialog().querySelector('li h3')?.textContent).toBe(textHint.title)
  })

  it('offers a refresh retry after a fetch error and recovers without closing the modal', () => {
    backpack.error = 'De hints konden niet worden geladen.'
    renderBackpack()
    click(getTrigger())
    const dialog = getDialog()
    expect(dialog.textContent).toContain(backpack.error)
    const retry = Array.from(dialog.querySelectorAll('button')).find(
      (button) => button.textContent === 'Opnieuw proberen',
    )!
    expect(retry).toBeDefined()
    const refreshes = vi.mocked(earnedHintsStore.refreshEarnedHints).mock.calls.length
    click(retry)
    expect(earnedHintsStore.refreshEarnedHints).toHaveBeenCalledTimes(refreshes + 1)
    backpack = { hints: [textHint], loading: false, error: null }
    renderBackpack()
    expect(getDialog()).toBe(dialog)
    expect(dialog.open).toBe(true)
    expect(dialog.textContent).not.toContain('Opnieuw proberen')
    expect(dialog.querySelector('li h3')?.textContent).toBe(textHint.title)
  })

  it('portals the styled trigger to the body with the configured image and alt text', () => {
    renderBackpack()
    const trigger = getTrigger()
    const img = trigger.querySelector('img')!
    expect(container.childElementCount).toBe(0)
    expect(trigger.parentElement).toBe(document.body)
    expect(trigger.classList.contains(styles.trigger)).toBe(true)
    expect(trigger.getAttribute('aria-label')).toBe('Open de verdiende hints')
    expect(trigger.getAttribute('aria-expanded')).toBe('false')
    expect(img.getAttribute('src')).toBe(image.url)
    expect(img.getAttribute('alt')).toBe(image.alt)
    expect(getDialog().open).toBe(false)
    expect(showModal).not.toHaveBeenCalled()
  })

  it('opens the labelled native dialog with an explicit empty state', () => {
    renderBackpack()
    click(getTrigger())
    const dialog = getDialog()
    const title = dialog.querySelector('h2')!
    expect(showModal).toHaveBeenCalledOnce()
    expect(dialog.open).toBe(true)
    expect(dialog.parentElement).toBe(document.body)
    expect(getTrigger().getAttribute('aria-expanded')).toBe('true')
    expect(getTrigger().getAttribute('aria-controls')).toBe(dialog.id)
    expect(title.textContent).toBe('De verdiende hints')
    expect(dialog.getAttribute('aria-labelledby')).toBe(title.id)
    expect(dialog.querySelector(`.${styles.content}`)?.textContent).toContain(
      'Er zijn nog geen hints verdiend.',
    )
    expect(dialog.querySelector('ul')).toBeNull()
  })

  it('closes with the close button, restores overflow, and returns focus to the trigger', () => {
    document.body.style.overflow = 'scroll'
    renderBackpack()
    click(getTrigger())
    expect(document.body.style.overflow).toBe('hidden')
    const closeButton = getDialog().querySelector('button')!
    expect(closeButton.getAttribute('aria-label')).toBe('Sluit de verdiende hints')
    closeButton.focus()
    expect(document.activeElement).toBe(closeButton)
    click(closeButton)
    expect(close).toHaveBeenCalledOnce()
    expect(getDialog().open).toBe(false)
    expect(getTrigger().getAttribute('aria-expanded')).toBe('false')
    expect(document.body.style.overflow).toBe('scroll')
    expect(document.activeElement).toBe(getTrigger())
  })

  it('ignores clicks inside the panel but closes when the dialog itself is clicked', () => {
    renderBackpack()
    click(getTrigger())
    const dialog = getDialog()
    click(dialog.querySelector(`.${styles.panel}`)!)
    click(dialog.querySelector('h2')!)
    expect(close).not.toHaveBeenCalled()
    expect(dialog.open).toBe(true)
    expect(getTrigger().getAttribute('aria-expanded')).toBe('true')
    expect(document.body.style.overflow).toBe('hidden')
    click(dialog)
    expect(close).toHaveBeenCalledOnce()
    expect(dialog.open).toBe(false)
    expect(getTrigger().getAttribute('aria-expanded')).toBe('false')
    expect(document.body.style.overflow).toBe(previousOverflow)
  })

  it('synchronizes state and focus when a native close event is received', () => {
    renderBackpack()
    click(getTrigger())
    getDialog().querySelector('button')!.focus()
    act(() => {
      getDialog().removeAttribute('open')
      getDialog().dispatchEvent(new Event('close'))
    })
    expect(getTrigger().getAttribute('aria-expanded')).toBe('false')
    expect(document.body.style.overflow).toBe(previousOverflow)
    expect(document.activeElement).toBe(getTrigger())
  })

  it('restores the previous body overflow when unmounted while open', () => {
    document.body.style.overflow = 'auto'
    renderBackpack()
    click(getTrigger())
    expect(document.body.style.overflow).toBe('hidden')
    act(() => root!.unmount())
    root = undefined
    expect(document.body.style.overflow).toBe('auto')
    expect(document.body.querySelector('dialog')).toBeNull()
    expect(document.body.querySelector('button[aria-haspopup="dialog"]')).toBeNull()
  })

  it.each([
    { name: 'an unresolved media ID', media: image.id },
    { name: 'a missing URL', media: { ...image, url: undefined } },
    { name: 'a null URL', media: { ...image, url: null } },
    { name: 'an empty URL', media: { ...image, url: '' } },
  ])('renders nothing for $name', ({ media }) => {
    renderBackpack(media)
    expect(container.childElementCount).toBe(0)
    expect(document.body.querySelector('button[aria-haspopup="dialog"]')).toBeNull()
    expect(document.body.querySelector('dialog')).toBeNull()
    expect(document.body.style.overflow).toBe(previousOverflow)
    expect(showModal).not.toHaveBeenCalled()
  })

  it('renders nothing on the server before mounting', () => {
    expect(renderToString(createElement(Backpack, { blockType: 'backpack', image }))).toBe('')
    expect(document.body.querySelector('dialog')).toBeNull()
    expect(showModal).not.toHaveBeenCalled()
  })
})
