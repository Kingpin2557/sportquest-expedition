import { act, createElement, Fragment, type ImgHTMLAttributes } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AnimalSelectionForm } from '../../src/blocks/AnimalSelectionForm/Component'
import { Backpack } from '../../src/blocks/Backpack/Component'
import type { Animal, AnimalSelectionFormBlock, Challenge, Media } from '../../src/payload-types'
import {
  refreshEarnedHints,
  useEarnedHints,
  type EarnedHint,
} from '../../src/utilities/earnedHints'

vi.mock('next/image', () => ({
  default: (props: ImgHTMLAttributes<HTMLImageElement>) => createElement('img', props),
}))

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
    root: { type: 'root', children: [], direction: null, format: '', indent: 0, version: 1 },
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
const expectedHint: EarnedHint = {
  challengeId: challenge.id,
  title: challenge.title,
  hint: challenge.hint!.trim(),
  image: { url: '/media/tree.png', alt: 'Een grote boom' },
  solvedAt: '2026-01-02T12:00:00.000Z',
}
const expectedSecondHint: EarnedHint = {
  challengeId: secondChallenge.id,
  title: secondChallenge.title,
  hint: secondChallenge.hint!.trim(),
  solvedAt: null,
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
let serverHints: EarnedHint[]
let postFailure: 'http' | 'network' | null
let getFailure: boolean
let getGate: Promise<void> | undefined
let postGate: Promise<void> | undefined
let fetchMock: ReturnType<typeof vi.fn<typeof fetch>>
let storageSpies: ReturnType<typeof vi.spyOn>[]

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}
function deferred() {
  let resolve!: () => void
  const promise = new Promise<void>((done) => {
    resolve = done
  })
  return { promise, resolve }
}
function HintsObserver() {
  const hints = useEarnedHints()
  return createElement('output', { 'data-earned-hints': true }, JSON.stringify(hints))
}
async function renderPage(activeChallenge: Challenge | null = challenge) {
  await act(async () => {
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
        createElement(HintsObserver),
      ),
    )
  })
  // jsdom does not implement the native dialog lifecycle.
  Object.defineProperties(getDialog(), {
    showModal: { configurable: true, value: showModal },
    close: { configurable: true, value: close },
  })
}
function getDialog() {
  return document.body.querySelector('dialog')!
}
function getTrigger() {
  return document.body.querySelector<HTMLButtonElement>('button[aria-haspopup="dialog"]')!
}
async function click(element: HTMLElement) {
  await act(async () => element.click())
}
async function openBackpack() {
  await click(getTrigger())
}
async function selectAnimal(form: HTMLFormElement, id: number) {
  await click(form.querySelector<HTMLInputElement>(`input[type="checkbox"][value="${id}"]`)!)
}
async function submit(form: HTMLFormElement) {
  const button = form.querySelector<HTMLButtonElement>('button[type="submit"]')!
  expect(button.disabled).toBe(false)
  await click(button)
}
async function selectCorrect(form: HTMLFormElement, ids = [animals[0].id, animals[2].id]) {
  for (const id of ids) await selectAnimal(form, id)
}
async function poll() {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(5_000)
  })
}
function getRequests() {
  return fetchMock.mock.calls.filter(([url]) => String(url) === '/api/challenges/backpack')
}
function postRequests() {
  return fetchMock.mock.calls.filter(([, options]) => options?.method === 'POST')
}
function observedHints(): EarnedHint[] {
  return JSON.parse(container.querySelector('[data-earned-hints]')!.textContent!)
}
function expectHints(hints: EarnedHint[]) {
  expect(observedHints()).toEqual(hints)
  expect(Array.from(getDialog().querySelectorAll('li h3'), (node) => node.textContent)).toEqual(
    hints.map(({ title }) => title),
  )
  const count = document.getElementById(getTrigger().getAttribute('aria-describedby')!)!
  expect(count.textContent).toBe(
    hints.length === 1 ? '1 verdiende hint' : `${hints.length} verdiende hints`,
  )
  expect(getTrigger().querySelector('span[aria-hidden="true"]')?.textContent ?? null).toBe(
    hints.length ? String(hints.length) : null,
  )
}

beforeEach(async () => {
  vi.clearAllMocks()
  vi.useFakeTimers()
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible')
  storageSpies = [
    vi.spyOn(Storage.prototype, 'getItem'),
    vi.spyOn(Storage.prototype, 'setItem'),
    vi.spyOn(Storage.prototype, 'removeItem'),
    vi.spyOn(Storage.prototype, 'clear'),
  ]
  previousOverflow = document.body.style.overflow
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  serverHints = []
  postFailure = null
  getFailure = false
  getGate = undefined
  postGate = undefined
  fetchMock = vi.fn<typeof fetch>(async (input, options) => {
    const url = String(input)
    if (url === '/api/challenges/backpack' && (!options?.method || options.method === 'GET')) {
      if (getGate) await getGate
      return getFailure
        ? json({ error: 'Backpack unavailable' }, 503)
        : json({ hints: serverHints })
    }
    const submittedChallenge = [challenge, secondChallenge].find(
      ({ id }) => url === `/api/challenges/${id}/submit`,
    )
    if (submittedChallenge && options?.method === 'POST') {
      if (postGate) await postGate
      if (postFailure === 'network') throw new TypeError('Failed to fetch')
      if (postFailure === 'http') return json({ error: 'Saving failed' }, 500)
      const { animalIds } = JSON.parse(String(options.body)) as { animalIds: number[] }
      const correctIds = submittedChallenge.correctAnimals!.map((animal) =>
        typeof animal === 'number' ? animal : animal.id,
      )
      const correct =
        animalIds.length === correctIds.length &&
        new Set(animalIds).size === correctIds.length &&
        animalIds.every((id) => correctIds.includes(id))
      if (correct) {
        const hint = submittedChallenge.id === challenge.id ? expectedHint : expectedSecondHint
        serverHints = [
          ...serverHints.filter(({ challengeId }) => challengeId !== hint.challengeId),
          hint,
        ]
      }
      return json({ correct })
    }
    throw new Error(`Unexpected request: ${options?.method ?? 'GET'} ${url}`)
  })
  vi.stubGlobal('fetch', fetchMock)
  // Reset the module-level snapshot through its public server refresh, not a test-only API.
  await refreshEarnedHints()
  fetchMock.mockClear()
})
afterEach(() => {
  act(() => root?.unmount())
  root = undefined
  container.remove()
  document.body.style.overflow = previousOverflow
  const storageCalls = storageSpies.map((spy) => spy.mock.calls.length)
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  expect(storageCalls).toEqual([0, 0, 0, 0])
})

describe('server-authoritative challenge hints integration', () => {
  it('rejects an incorrect selection, then refreshes the mounted Backpack after a saved exact answer', async () => {
    await renderPage()
    await openBackpack()
    const dialog = getDialog()
    const form = container.querySelector('form')!
    expectHints([])
    expect(dialog.textContent).toContain('Er zijn nog geen hints verdiend.')
    await selectAnimal(form, animals[0].id)
    await selectAnimal(form, animals[1].id)
    await submit(form)
    expect(form.querySelector('h2[data-result="error"]')?.textContent).toBe(block.errorMessage)
    expect(postRequests()).toHaveLength(0)
    expectHints([])

    await selectAnimal(form, animals[1].id)
    await selectAnimal(form, animals[2].id)
    await submit(form)
    expect(form.querySelector('h2[data-result="success"]')?.textContent).toBe(block.successMessage)
    expect(getDialog()).toBe(dialog)
    expect(dialog.open).toBe(true)
    expect(showModal).toHaveBeenCalledOnce()
    expectHints([expectedHint])
    expect(dialog.querySelector('li p')?.textContent).toBe(expectedHint.hint)
    expect(dialog.querySelector('li img')?.getAttribute('src')).toBe(expectedHint.image!.url)
    expect(dialog.querySelector('li img')?.getAttribute('alt')).toBe(expectedHint.image!.alt)
    expect(fetchMock).toHaveBeenCalledWith(
      `/api/challenges/${challenge.id}/submit`,
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ animalIds: [animals[0].id, animals[2].id] }),
      }),
    )
    await submit(form)
    expect(postRequests()).toHaveLength(2)
    expectHints([expectedHint])
  })

  it('waits for POST and the authoritative GET before showing success, without an optimistic hint', async () => {
    await renderPage()
    await openBackpack()
    const form = container.querySelector('form')!
    await selectCorrect(form)
    const saved = deferred()
    const refreshed = deferred()
    postGate = saved.promise
    getGate = refreshed.promise
    const initialGets = getRequests().length
    await submit(form)
    expect(form.getAttribute('aria-busy')).toBe('true')
    expect(form.querySelector<HTMLButtonElement>('button[type="submit"]')!.disabled).toBe(true)
    expect(form.querySelector('[data-result="success"]')).toBeNull()
    expectHints([])
    expect(getRequests()).toHaveLength(initialGets)
    await act(async () => saved.resolve())
    expect(serverHints).toEqual([expectedHint])
    expect(getRequests()).toHaveLength(initialGets + 1)
    expect(form.querySelector('[data-result="success"]')).toBeNull()
    expect(form.getAttribute('aria-busy')).toBe('true')
    expect(observedHints()).toEqual([])
    const authoritativeHint = {
      ...expectedHint,
      title: 'De actuele titel van de server',
      hint: 'Deze aanwijzing staat niet in het formulier.',
    }
    serverHints = [authoritativeHint]
    await act(async () => refreshed.resolve())
    expect(form.getAttribute('aria-busy')).toBe('false')
    expect(form.querySelector('h2[data-result="success"]')?.textContent).toBe(block.successMessage)
    expectHints([authoritativeHint])
    expect(getDialog().querySelector('li p')?.textContent).toBe(authoritativeHint.hint)
  })

  it.each(['http', 'network'] as const)(
    'does not award a local hint on %s POST failure and supports resubmission',
    async (failure) => {
      await renderPage()
      await openBackpack()
      const form = container.querySelector('form')!
      await selectCorrect(form)
      postFailure = failure
      const initialGets = getRequests().length
      await submit(form)
      expect(form.querySelector('[data-result="success"]')).toBeNull()
      expect(form.textContent).toContain(
        'Je antwoord kon niet met je rugzak worden gesynchroniseerd.',
      )
      expect(form.getAttribute('aria-busy')).toBe('false')
      expect(getRequests()).toHaveLength(initialGets)
      expect(serverHints).toEqual([])
      expectHints([])
      postFailure = null
      await submit(form)
      expect(form.querySelector('h2[data-result="success"]')?.textContent).toBe(
        block.successMessage,
      )
      expectHints([expectedHint])
    },
  )

  it('keeps two challenges separate while the same modal remains open', async () => {
    await renderPage()
    await openBackpack()
    const dialog = getDialog()
    const firstForm = container.querySelector('form')!
    await selectCorrect(firstForm)
    await submit(firstForm)
    await renderPage(secondChallenge)
    const secondForm = container.querySelector('form')!
    expect(secondForm).not.toBe(firstForm)
    expect(secondForm.querySelectorAll('input:checked')).toHaveLength(0)
    await selectCorrect(secondForm, [animals[1].id, animals[3].id])
    await submit(secondForm)
    await submit(secondForm)
    expect(getDialog()).toBe(dialog)
    expect(dialog.open).toBe(true)
    expectHints([expectedHint, expectedSecondHint])
    expect(Array.from(dialog.querySelectorAll('li p'), (node) => node.textContent)).toEqual([
      expectedHint.hint,
      expectedSecondHint.hint,
    ])
    expect(dialog.querySelectorAll('li')[1].querySelector('img')).toBeNull()
  })

  it('polls one shared store every 5 seconds and replaces admin-added, edited, removed and reset progress', async () => {
    await renderPage(null)
    await openBackpack()
    const dialog = getDialog()
    const initialGets = getRequests().length
    serverHints = [expectedHint, expectedSecondHint]
    await act(async () => {
      await vi.advanceTimersByTimeAsync(4_999)
    })
    expect(getRequests()).toHaveLength(initialGets)
    expectHints([])
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1)
    })
    expect(getRequests()).toHaveLength(initialGets + 1)
    expectHints(serverHints)
    const edited = {
      ...expectedHint,
      title: 'De bijgewerkte boom',
      hint: 'De beheerder heeft de aanwijzing aangepast.',
      image: { url: '/media/new-tree.png', alt: 'Een nieuwe boom' },
    }
    serverHints = [edited]
    await poll()
    expectHints([edited])
    expect(dialog.querySelector('li p')?.textContent).toBe(edited.hint)
    expect(dialog.querySelector('li img')?.getAttribute('src')).toBe(edited.image.url)
    serverHints = []
    await poll()
    expectHints([])
    expect(dialog.textContent).toContain('Er zijn nog geen hints verdiend.')
    expect(getDialog()).toBe(dialog)
    expect(dialog.open).toBe(true)
    expect(postRequests()).toHaveLength(0)
    expect(getRequests()).toHaveLength(initialGets + 3)
  })

  it('refreshes closed backpacks on opening and remounting rather than restoring stale progress', async () => {
    await renderPage(null)
    serverHints = [expectedHint]
    await openBackpack()
    expectHints([expectedHint])
    await click(getDialog().querySelector<HTMLButtonElement>('button')!)
    serverHints = [expectedSecondHint]
    await openBackpack()
    expectHints([expectedSecondHint])
    act(() => root!.unmount())
    root = undefined
    serverHints = []
    root = createRoot(container)
    await renderPage(null)
    await openBackpack()
    expectHints([])
    expect(getDialog().textContent).toContain('Er zijn nog geen hints verdiend.')
  })

  it('does not poll while hidden and stops polling after the final subscriber unmounts', async () => {
    await renderPage(null)
    const visibility = vi.spyOn(document, 'visibilityState', 'get')
    visibility.mockReturnValue('hidden')
    await act(async () => document.dispatchEvent(new Event('visibilitychange')))
    const hiddenGets = getRequests().length
    serverHints = [expectedHint]
    await act(async () => {
      await vi.advanceTimersByTimeAsync(15_000)
    })
    expect(getRequests()).toHaveLength(hiddenGets)
    visibility.mockReturnValue('visible')
    await act(async () => document.dispatchEvent(new Event('visibilitychange')))
    await poll()
    expect(observedHints()).toEqual([expectedHint])
    act(() => root!.unmount())
    root = undefined
    const unmountedGets = getRequests().length
    await act(async () => {
      await vi.advanceTimersByTimeAsync(15_000)
    })
    expect(getRequests()).toHaveLength(unmountedGets)
  })

  it('shows an authoritative GET failure and recovers through the retry button', async () => {
    await renderPage(null)
    getFailure = true
    await openBackpack()
    const dialog = getDialog()
    const retry = Array.from(dialog.querySelectorAll('button')).find(
      (button) => button.textContent === 'Opnieuw proberen',
    )!
    expect(retry).toBeDefined()
    getFailure = false
    serverHints = [expectedSecondHint]
    const failedGets = getRequests().length
    await click(retry)
    expect(getRequests()).toHaveLength(failedGets + 1)
    expectHints([expectedSecondHint])
    expect(getDialog()).toBe(dialog)
    expect(dialog.open).toBe(true)
    expect(dialog.textContent).not.toContain('Opnieuw proberen')
  })
})
