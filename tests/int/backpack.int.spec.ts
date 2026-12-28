import { act, createElement, type ImgHTMLAttributes } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { BackpackBlock, Media } from '../../src/payload-types'
import { Backpack } from '../../src/blocks/Backpack/Component'
import styles from '../../src/blocks/Backpack/Backpack.module.css'
import { addEarnedHint } from '../../src/utilities/earnedHints'

vi.mock('next/image', () => ({
  default: (props: ImgHTMLAttributes<HTMLImageElement>) => createElement('img', props),
}))

const image: Media = {
  id: 1,
  alt: 'Een groene rugzak',
  url: '/media/backpack.png',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
}

const showModal = vi.fn(function (this: HTMLDialogElement) {
  this.setAttribute('open', '')
})
const close = vi.fn(function (this: HTMLDialogElement) {
  this.removeAttribute('open')
  this.dispatchEvent(new Event('close'))
})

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
  act(() => {
    element.dispatchEvent(new MouseEvent('click', { bubbles: true }))
  })
}

beforeEach(() => {
  vi.clearAllMocks()
  window.localStorage.clear()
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
})

describe('Backpack', () => {
  it('renders and updates earned hints immediately as plain text in a semantic list', () => {
    renderBackpack()
    click(getTrigger())

    act(() => {
      addEarnedHint({ challengeId: 7, title: 'De toren', hint: 'Kijk omhoog' })
      addEarnedHint({ challengeId: 8, title: 'Het plein', hint: 'Bij de fontein' })
    })

    const dialog = getDialog()
    expect(dialog.querySelectorAll('ul > li')).toHaveLength(2)
    expect(dialog.querySelector('li h3')?.textContent).toBe('De toren')
    expect(dialog.querySelector('li p')?.textContent).toBe('Kijk omhoog')

    act(() => {
      addEarnedHint({
        challengeId: 7,
        title: '<b>De toren</b>',
        hint: '<img src=x onerror=alert(1)>\n  Tweede regel',
      })
    })

    expect(dialog.querySelectorAll('ul > li')).toHaveLength(2)
    expect(dialog.querySelector('li h3')?.textContent).toBe('<b>De toren</b>')
    expect(dialog.querySelector('li p')?.textContent).toBe(
      '<img src=x onerror=alert(1)>\n  Tweede regel',
    )
    expect(dialog.querySelector('li p')?.classList.contains(styles.hintText)).toBe(true)
    expect(dialog.querySelector('li img, li b')).toBeNull()
    expect(dialog.open).toBe(true)
  })

  it('shows persisted hints after navigating to a new Backpack instance', () => {
    renderBackpack()
    act(() => addEarnedHint({ challengeId: 3, title: 'De brug', hint: 'Onder de boog' }))
    act(() => root!.unmount())
    root = createRoot(container)
    renderBackpack()
    click(getTrigger())

    expect(getDialog().querySelector('li h3')?.textContent).toBe('De brug')
    expect(getDialog().querySelector('li p')?.textContent).toBe('Onder de boog')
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

  it('opens the labelled native dialog with an otherwise empty content area', () => {
    renderBackpack()
    click(getTrigger())

    const dialog = getDialog()
    const title = dialog.querySelector('h2')!
    const content = dialog.querySelector(`.${styles.content}`)!
    expect(showModal).toHaveBeenCalledOnce()
    expect(dialog.open).toBe(true)
    expect(dialog.parentElement).toBe(document.body)
    expect(getTrigger().getAttribute('aria-expanded')).toBe('true')
    expect(getTrigger().getAttribute('aria-controls')).toBe(dialog.id)
    expect(title.textContent).toBe('De verdiende hints')
    expect(dialog.getAttribute('aria-labelledby')).toBe(title.id)
    expect(content.innerHTML).toBe('')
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
