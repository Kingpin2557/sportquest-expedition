import { act, createElement, type AnchorHTMLAttributes, type ImgHTMLAttributes } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ActionButton as ActionButtonProps, Media } from '../../src/payload-types'
import { ActionButton } from '../../src/blocks/ActionButton/Component'
import { ActionButton as ActionButtonConfig } from '../../src/blocks/ActionButton/config'
import styles from '../../src/blocks/ActionButton/ActionButton.module.css'

const { back } = vi.hoisted(() => ({ back: vi.fn() }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ back }) }))
vi.mock('next/image', () => ({
  default: (props: ImgHTMLAttributes<HTMLImageElement>) => createElement('img', props),
}))
vi.mock('next/link', () => ({
  default: (props: AnchorHTMLAttributes<HTMLAnchorElement>) => createElement('a', props),
}))

const icon: Media = {
  id: 1,
  url: '/api/media/file/arrow.png',
  alt: 'Arrow',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
}

let root: Root
let container: HTMLDivElement

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
  vi.unstubAllGlobals()
})

function renderButton(props: Partial<ActionButtonProps> & { className?: string } = {}) {
  act(() =>
    root.render(
      createElement(ActionButton, {
        blockType: 'actionButton',
        button: 'Verder',
        url: '/welkom',
        ...props,
      }),
    ),
  )
}

describe('ActionButton', () => {
  it('preserves normal internal links', () => {
    renderButton({ url: 'welkom' })
    expect(container.querySelector('a')?.getAttribute('href')).toBe('/welkom')
    expect(container.textContent).toBe('Verder')
    expect(container.querySelector('button')).toBeNull()
    expect(container.querySelector('a')?.classList.contains(styles.previous)).toBe(false)
  })

  it('preserves external links and their new-tab protections', () => {
    renderButton({ url: 'https://example.com/route' })
    const link = container.querySelector('a')!
    expect(link.getAttribute('href')).toBe('https://example.com/route')
    expect(link.target).toBe('_blank')
    expect(link.rel).toBe('noopener noreferrer')
  })

  it('goes back without requiring or following a URL', () => {
    renderButton({ goBack: true, url: undefined })
    const button = container.querySelector('button')!
    expect(button.type).toBe('button')
    expect(button.classList.contains(styles.previous)).toBe(true)
    expect(container.querySelector('a')).toBeNull()
    act(() => button.click())
    expect(back).toHaveBeenCalledOnce()
  })

  it('keeps the page-width class on a wrapper rather than stretching the return button', () => {
    renderButton({ goBack: true, className: 'page-grid__block' })
    const button = container.querySelector('button')!
    expect(button.parentElement?.classList.contains('page-grid__block')).toBe(true)
    expect(button.parentElement?.classList.contains(styles.previousWrapper)).toBe(true)
    expect(button.classList.contains('page-grid__block')).toBe(false)
  })

  it('ignores a previously saved URL when previous-page navigation is enabled', () => {
    renderButton({ goBack: true, url: 'https://example.com/unused' })
    act(() => container.querySelector('button')!.click())
    expect(back).toHaveBeenCalledOnce()
    expect(container.querySelector('a')).toBeNull()
  })

  it.each([false, true])('places an enabled icon before the text for goBack=%s', (goBack) => {
    renderButton({ goBack, showIcon: true, icon })
    const control = container.querySelector('a, button')!
    const image = control.querySelector('img')!
    expect(control.firstElementChild).toBe(image)
    expect(image.getAttribute('src')).toBe(icon.url)
    expect(image.getAttribute('alt')).toBe('')
    expect(control.lastElementChild?.textContent).toBe('Verder')
  })

  it('does not display a stored icon when the icon option is off', () => {
    renderButton({ showIcon: false, icon })
    expect(container.querySelector('img')).toBeNull()
  })

  it.each([undefined, null, icon.id])('safely handles an unpopulated icon: %j', (icon) => {
    renderButton({ showIcon: true, icon })
    expect(container.querySelector('img')).toBeNull()
    expect(container.textContent).toBe('Verder')
  })

  it.each([undefined, null, '', '   '])('does not render an invalid normal URL: %j', (url) => {
    renderButton({ url })
    expect(container.innerHTML).toBe('')
  })
})

describe('ActionButton admin options', () => {
  const url = ActionButtonConfig.fields.find((field) => 'name' in field && field.name === 'url')
  const icon = ActionButtonConfig.fields.find((field) => 'name' in field && field.name === 'icon')
  if (url?.type !== 'text' || icon?.type !== 'upload') throw new Error('Missing button fields')
  const urlVisible = url.admin?.condition as (
    data: unknown,
    siblings: Record<string, unknown>,
  ) => boolean
  const iconVisible = icon.admin?.condition as (
    data: unknown,
    siblings: Record<string, unknown>,
  ) => boolean
  type Validator = (
    value: unknown,
    options: { siblingData: Record<string, unknown> },
  ) => true | string
  const validateURL = url.validate as Validator
  const validateIcon = icon.validate as Validator

  it('hides the URL only when previous-page navigation is checked', () => {
    expect(urlVisible({}, { goBack: true })).toBe(false)
    expect(urlVisible({}, { goBack: false })).toBe(true)
    expect(urlVisible({}, {})).toBe(true)
  })

  it('requires a URL for normal navigation but not for previous-page navigation', () => {
    expect(validateURL(undefined, { siblingData: { goBack: true } })).toBe(true)
    expect(validateURL(undefined, { siblingData: {} })).toBe('Enter a button URL.')
    expect(validateURL('   ', { siblingData: {} })).toBe('Enter a button URL.')
    expect(validateURL('/welkom', { siblingData: {} })).toBe(true)
  })

  it('shows and requires the upload only when the icon option is checked', () => {
    expect(iconVisible({}, {})).toBe(false)
    expect(iconVisible({}, { showIcon: false })).toBe(false)
    expect(iconVisible({}, { showIcon: true })).toBe(true)
    expect(validateIcon(undefined, { siblingData: {} })).toBe(true)
    expect(validateIcon(undefined, { siblingData: { showIcon: true } })).toBe(
      'Upload a button icon.',
    )
    expect(validateIcon(1, { siblingData: { showIcon: true } })).toBe(true)
  })
})
