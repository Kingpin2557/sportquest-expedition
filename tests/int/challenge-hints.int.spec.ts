import { act, createElement, Fragment, type ImgHTMLAttributes } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AnimalSelectionForm } from '../../src/blocks/AnimalSelectionForm/Component'
import { Backpack } from '../../src/blocks/Backpack/Component'
import type { Animal, AnimalSelectionFormBlock, Challenge, Media } from '../../src/payload-types'

vi.mock('next/image', () => ({
  default: (props: ImgHTMLAttributes<HTMLImageElement>) => createElement('img', props),
}))

const storageKey = 'sportquest-earned-hints-v1'
const timestamps = {
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
}
const image: Media = {
  id: 1,
  alt: 'Een groene rugzak',
  url: '/media/backpack.png',
  ...timestamps,
}
const animals: Animal[] = [
  { id: 11, name: 'Leeuw', image, ...timestamps },
  { id: 22, name: 'Vos', image, ...timestamps },
  { id: 33, name: 'Beer', image, ...timestamps },
  { id: 44, name: 'Wolf', image, ...timestamps },
]
const challenge: Challenge = {
  id: 101,
  title: 'De grote boom',
  description: {
    root: {
      type: 'root',
      children: [],
      direction: null,
      format: '',
      indent: 0,
      version: 1,
    },
  },
  correctAnimals: [animals[0].id, animals[2].id],
  hint: '  Zoek bij de grote boom.\n  Kijk onder de takken.  ',
  hintImage: { ...image, id: 2, url: '/media/tree.png', alt: 'Een grote boom' },
  ...timestamps,
}
const secondChallenge: Challenge = {
  ...challenge,
  id: 202,
  title: 'De oude brug',
  correctAnimals: [animals[1].id, animals[3].id],
  hint: 'Zoek onder de middelste boog.',
  hintImage: null,
}
const block: AnimalSelectionFormBlock = {
  blockType: 'animalSelectionForm',
  heading: 'Selecteer de vriendjes',
  animals,
  challenge,
  submitLabel: 'Controleer je keuze',
  successMessage: 'Alle vriendjes gevonden!',
  errorMessage: 'Deze dieren zijn niet de juiste vriendjes.',
}
const expectedHint = {
  challengeId: challenge.id,
  title: challenge.title,
  hint: challenge.hint!.trim(),
  image: { url: '/media/tree.png', alt: 'Een grote boom' },
}
const expectedSecondHint = {
  challengeId: secondChallenge.id,
  title: secondChallenge.title,
  hint: secondChallenge.hint!.trim(),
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

function renderPage(activeChallenge: Challenge | null = challenge) {
  act(() => {
    root!.render(
      createElement(
        Fragment,
        null,
        activeChallenge &&
          createElement(AnimalSelectionForm, {
            ...block,
            key: activeChallenge.id,
            challenge: activeChallenge,
          }),
        createElement(Backpack, { key: 'backpack', blockType: 'backpack', image }),
      ),
    )
  })
  const dialog = getDialog()
  // jsdom does not implement the native dialog lifecycle.
  Object.defineProperties(dialog, {
    showModal: { configurable: true, value: showModal },
    close: { configurable: true, value: close },
  })
}

function getDialog() {
  return document.body.querySelector('dialog')!
}

function openBackpack() {
  click(document.body.querySelector<HTMLButtonElement>('button[aria-haspopup="dialog"]')!)
}

function click(element: HTMLElement) {
  act(() => element.click())
}

function selectAnimal(form: HTMLFormElement, id: number) {
  click(form.querySelector<HTMLInputElement>(`input[type="checkbox"][value="${id}"]`)!)
}

function submit(form: HTMLFormElement) {
  const button = form.querySelector<HTMLButtonElement>('button[type="submit"]')!
  expect(button.disabled).toBe(false)
  click(button)
}

function clearProgress() {
  act(() => {
    window.localStorage.clear()
    window.dispatchEvent(
      new StorageEvent('storage', { key: null, storageArea: window.localStorage }),
    )
  })
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue({ ok: true, json: async () => ({ correct: true }) }),
  )
  clearProgress()
  previousOverflow = document.body.style.overflow
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(() => {
  // Resync the real store while Backpack is still subscribed, before releasing the root.
  clearProgress()
  act(() => root?.unmount())
  root = undefined
  container.remove()
  document.body.style.overflow = previousOverflow
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('challenge hints integration', () => {
  it('awards only an exact correct answer, updates the mounted Backpack, and persists without duplicates', () => {
    renderPage()
    openBackpack()
    const dialog = getDialog()
    const form = container.querySelector('form')!

    expect(dialog.open).toBe(true)
    expect(dialog.querySelector('h2')?.textContent).toBe('De verdiende hints')
    expect(dialog.querySelector('ul')).toBeNull()
    expect(window.localStorage.getItem(storageKey)).toBeNull()

    selectAnimal(form, animals[0].id)
    selectAnimal(form, animals[1].id)
    expect(form.querySelectorAll('input:checked')).toHaveLength(2)
    submit(form)

    expect(form.querySelector('h2[data-result="error"]')?.textContent).toBe(block.errorMessage)
    expect(window.localStorage.getItem(storageKey)).toBeNull()
    expect(dialog.querySelectorAll('li')).toHaveLength(0)
    expect(dialog.querySelector('ul')).toBeNull()

    selectAnimal(form, animals[1].id)
    selectAnimal(form, animals[2].id)
    expect(window.localStorage.getItem(storageKey)).toBeNull()
    submit(form)

    expect(form.querySelector('h2[data-result="success"]')?.textContent).toBe(block.successMessage)
    expect(getDialog()).toBe(dialog)
    expect(dialog.open).toBe(true)
    expect(showModal).toHaveBeenCalledOnce()
    expect(dialog.querySelectorAll('ul > li')).toHaveLength(1)
    expect(dialog.querySelector('li h3')?.textContent).toBe(challenge.title)
    expect(dialog.querySelector('li p')?.textContent).toBe(expectedHint.hint)
    expect(dialog.querySelector('li img')?.getAttribute('src')).toBe(expectedHint.image.url)
    expect(dialog.querySelector('li img')?.getAttribute('alt')).toBe(expectedHint.image.alt)
    const trigger = document.body.querySelector('button[aria-haspopup="dialog"]')!
    expect(trigger.querySelector('span[aria-hidden="true"]')?.textContent).toBe('1')
    expect(fetch).toHaveBeenCalledWith(
      `/api/challenges/${challenge.id}/submit`,
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ animalIds: [animals[0].id, animals[2].id] }),
      }),
    )
    expect(JSON.parse(window.localStorage.getItem(storageKey)!)).toEqual([expectedHint])

    submit(form)
    expect(dialog.querySelectorAll('ul > li')).toHaveLength(1)
    expect(JSON.parse(window.localStorage.getItem(storageKey)!)).toEqual([expectedHint])

    act(() => root!.unmount())
    root = undefined
    expect(document.body.querySelector('dialog')).toBeNull()
    expect(JSON.parse(window.localStorage.getItem(storageKey)!)).toEqual([expectedHint])

    const readStorage = vi.spyOn(Storage.prototype, 'getItem')
    root = createRoot(container)
    renderPage(null)
    openBackpack()

    expect(readStorage).toHaveBeenCalledWith(storageKey)
    expect(container.querySelector('form')).toBeNull()
    expect(getDialog()).not.toBe(dialog)
    expect(getDialog().querySelectorAll('ul > li')).toHaveLength(1)
    expect(getDialog().querySelector('li h3')?.textContent).toBe(challenge.title)
    expect(getDialog().querySelector('li p')?.textContent).toBe(expectedHint.hint)
    expect(getDialog().querySelector('li img')?.getAttribute('src')).toBe(expectedHint.image.url)
  })

  it('keeps hints from two challenges separate in the same mounted Backpack', () => {
    renderPage()
    openBackpack()
    const dialog = getDialog()
    const firstForm = container.querySelector('form')!
    selectAnimal(firstForm, animals[2].id)
    selectAnimal(firstForm, animals[0].id)
    submit(firstForm)
    expect(JSON.parse(window.localStorage.getItem(storageKey)!)).toEqual([expectedHint])

    renderPage(secondChallenge)
    const secondForm = container.querySelector('form')!
    expect(secondForm).not.toBe(firstForm)
    expect(getDialog()).toBe(dialog)
    expect(secondForm.querySelectorAll('input:checked')).toHaveLength(0)
    selectAnimal(secondForm, animals[3].id)
    selectAnimal(secondForm, animals[1].id)
    submit(secondForm)
    submit(secondForm)

    expect(secondForm.querySelector('h2[data-result="success"]')?.textContent).toBe(
      block.successMessage,
    )
    expect(getDialog()).toBe(dialog)
    expect(dialog.open).toBe(true)
    expect(dialog.querySelectorAll('ul > li')).toHaveLength(2)
    expect(Array.from(dialog.querySelectorAll('li h3'), (heading) => heading.textContent)).toEqual([
      challenge.title,
      secondChallenge.title,
    ])
    expect(
      Array.from(dialog.querySelectorAll('li p'), (paragraph) => paragraph.textContent),
    ).toEqual([expectedHint.hint, expectedSecondHint.hint])
    expect(JSON.parse(window.localStorage.getItem(storageKey)!)).toEqual([
      expectedHint,
      expectedSecondHint,
    ])
  })
})
