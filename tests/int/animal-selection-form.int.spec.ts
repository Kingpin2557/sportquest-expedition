import { act, createElement, type ImgHTMLAttributes } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Animal, AnimalSelectionFormBlock, Challenge, Media } from '../../src/payload-types'
import { AnimalSelectionForm } from '../../src/blocks/AnimalSelectionForm/Component'
import styles from '../../src/blocks/AnimalSelectionForm/AnimalSelectionForm.module.css'

const { refreshEarnedHints, recordChallengeSolved } = vi.hoisted(() => ({
  refreshEarnedHints: vi.fn<() => Promise<void>>(),
  recordChallengeSolved: vi.fn<(challengeId: number, animalIds: number[]) => Promise<boolean>>(),
}))

vi.mock('@/utilities/earnedHints', () => ({ refreshEarnedHints }))
vi.mock('@/utilities/recordChallengeSolved', () => ({ recordChallengeSolved }))
vi.mock('next/image', () => ({
  default: (props: ImgHTMLAttributes<HTMLImageElement>) => createElement('img', props),
}))

const timestamps = {
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
}
const image: Media = {
  id: 1,
  alt: 'This media description must not duplicate the animal label',
  url: '/media/animal.png',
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
  title: 'Vind de vriendjes',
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
  hint: '  Zoek bij de grote boom. \n ',
  ...timestamps,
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

let container: HTMLDivElement
let root: Root | undefined

function renderForm(overrides: Partial<AnimalSelectionFormBlock> = {}) {
  act(() => {
    root!.render(createElement(AnimalSelectionForm, { ...block, ...overrides }))
  })
  return container.querySelector('form')!
}

function getCheckboxes(form: HTMLFormElement) {
  return Array.from(form.querySelectorAll<HTMLInputElement>('input[type="checkbox"]'))
}

function getLabels(form: HTMLFormElement) {
  return Array.from(form.querySelectorAll('label'))
}

function getSubmit(form: HTMLFormElement) {
  return form.querySelector<HTMLButtonElement>('button[type="submit"]')!
}

function getCounter(form: HTMLFormElement) {
  return form.querySelector(`.${styles.counter}`)!
}

function getFeedback(form: HTMLFormElement) {
  return form.querySelector('h2[aria-live="polite"]')!
}

function getWarning(form: HTMLFormElement) {
  return form.querySelector('small[role="status"]')
}

function click(element: HTMLElement) {
  act(() => element.click())
}

function select(form: HTMLFormElement, ...indices: number[]) {
  indices.forEach((index) => click(getLabels(form)[index]))
}

function submitDirectly(form: HTMLFormElement) {
  const event = new Event('submit', { bubbles: true, cancelable: true })
  act(() => {
    form.dispatchEvent(event)
  })
  return event
}

async function submitAndWait(form: HTMLFormElement) {
  await act(async () => getSubmit(form).click())
}

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason: Error) => void
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise
    reject = rejectPromise
  })
  return { promise, resolve, reject }
}

function expectNoResult(form: HTMLFormElement) {
  expect(getFeedback(form).textContent).toBe(block.heading)
  expect(form.hasAttribute('data-result')).toBe(false)
  expect(getFeedback(form).hasAttribute('data-result')).toBe(false)
  expect(form.querySelectorAll(`.${styles.resultIcon}`)).toHaveLength(0)
}

beforeEach(() => {
  refreshEarnedHints.mockReset().mockResolvedValue(undefined)
  recordChallengeSolved.mockReset().mockResolvedValue(true)
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root?.unmount())
  root = undefined
  container.remove()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('AnimalSelectionForm', () => {
  it('renders a labelled grid of native checkbox cards with decorative images and animal ID values', () => {
    const form = renderForm()
    const heading = form.querySelector('h2')!
    const fieldset = form.querySelector('fieldset')!
    const grid = form.querySelector(`.${styles.grid}`)!
    const labels = getLabels(form)
    const checkboxes = getCheckboxes(form)

    expect(form.dataset.blockType).toBe('animal-selection-form')
    expect(heading.textContent).toBe(block.heading)
    expect(form.getAttribute('aria-labelledby')).toBe(heading.id)
    expect(fieldset.getAttribute('aria-labelledby')).toBe(heading.id)
    expect(fieldset.getAttribute('aria-describedby')).toBe(getCounter(form).id)
    expect(grid.children).toHaveLength(animals.length)
    expect(labels).toHaveLength(animals.length)
    expect(checkboxes).toHaveLength(animals.length)

    labels.forEach((label, index) => {
      const checkbox = checkboxes[index]
      const img = label.querySelector('img')!
      expect(label.parentElement).toBe(grid)
      expect(checkbox.labels?.[0]).toBe(label)
      expect(checkbox.name).toBe('animals')
      expect(checkbox.value).toBe(String(animals[index].id))
      expect(label.querySelector(`.${styles.card}`)).not.toBeNull()
      expect(label.querySelector(`.${styles.name}`)?.textContent).toBe(animals[index].name)
      expect(img.getAttribute('src')).toBe(image.url)
      expect(img.getAttribute('alt')).toBe('')
      expect(img.getAttribute('width')).toBe('96')
      expect(img.getAttribute('height')).toBe('96')
      expect(img.getAttribute('sizes')).toBe('64px')
      expect(img.classList.contains(styles.image)).toBe(true)
    })
    expect(getSubmit(form).textContent).toBe(block.submitLabel)
    expect(getSubmit(form).classList.contains(styles.submit)).toBe(true)
    expect(recordChallengeSolved).not.toHaveBeenCalled()
    expect(refreshEarnedHints).not.toHaveBeenCalled()
  })

  it('derives the initial target from challenge answers and starts with no selection or feedback', () => {
    const form = renderForm()

    expect(getCounter(form).textContent).toBe('0/2 geselecteerd')
    expect(getCounter(form).getAttribute('role')).toBe('status')
    expect(getCheckboxes(form).every((checkbox) => !checkbox.checked && !checkbox.disabled)).toBe(
      true,
    )
    expect(getSubmit(form).disabled).toBe(true)
    expectNoResult(form)
    expect(form.querySelector('p')).toBeNull()
    expect(getFeedback(form).getAttribute('aria-atomic')).toBe('true')
    expect(form.getAttribute('aria-busy')).toBe('false')
    expect(getWarning(form)).toBeNull()
    expect(recordChallengeSolved).not.toHaveBeenCalled()
    expect(refreshEarnedHints).not.toHaveBeenCalled()
  })

  it('selects through labels, limits selection to the target, and reopens options on deselection', () => {
    const form = renderForm()
    const labels = getLabels(form)
    const checkboxes = getCheckboxes(form)

    click(labels[0])
    expect(checkboxes[0].checked).toBe(true)
    expect(getCounter(form).textContent).toBe('1/2 geselecteerd')
    expect(getSubmit(form).disabled).toBe(true)
    expect(checkboxes.every((checkbox) => !checkbox.disabled)).toBe(true)

    click(labels[1])
    expect(getCounter(form).textContent).toBe('2/2 geselecteerd')
    expect(getSubmit(form).disabled).toBe(false)
    expect(checkboxes.map((checkbox) => checkbox.disabled)).toEqual([false, false, true, true])
    expectNoResult(form)

    click(labels[2])
    expect(checkboxes.map((checkbox) => checkbox.checked)).toEqual([true, true, false, false])
    expect(getCounter(form).textContent).toBe('2/2 geselecteerd')

    click(labels[0])
    expect(getCounter(form).textContent).toBe('1/2 geselecteerd')
    expect(getSubmit(form).disabled).toBe(true)
    expect(checkboxes.every((checkbox) => !checkbox.disabled)).toBe(true)

    click(labels[2])
    expect(checkboxes.map((checkbox) => checkbox.checked)).toEqual([false, true, true, false])
    expect(getSubmit(form).disabled).toBe(false)
    expect(recordChallengeSolved).not.toHaveBeenCalled()
    expect(refreshEarnedHints).not.toHaveBeenCalled()
  })

  it.each([0, 1])('rejects a direct submit with only %i of the required selections', (count) => {
    const form = renderForm()
    if (count === 1) select(form, 0)

    click(getSubmit(form))
    const event = submitDirectly(form)

    expect(event.defaultPrevented).toBe(true)
    expect(getSubmit(form).disabled).toBe(true)
    expect(getCounter(form).textContent).toBe(`${count}/2 geselecteerd`)
    expectNoResult(form)
    expect(recordChallengeSolved).not.toHaveBeenCalled()
    expect(refreshEarnedHints).not.toHaveBeenCalled()
  })

  it.each([
    { name: 'one correct animal and one distractor', indices: [0, 1] },
    { name: 'the other correct animal and a distractor', indices: [2, 3] },
    { name: 'only distractors', indices: [1, 3] },
  ])('reports the configured error without recording or refreshing for $name', ({ indices }) => {
    const form = renderForm()
    select(form, ...indices)
    click(getSubmit(form))

    const feedback = getFeedback(form)
    expect(feedback.textContent).toBe(block.errorMessage)
    expect(feedback.getAttribute('data-result')).toBe('error')
    expect(form.dataset.result).toBe('error')
    expect(
      Array.from(form.querySelectorAll(`.${styles.resultIcon}`), (icon) => icon.textContent),
    ).toEqual(['×', '×'])
    expect(getLabels(form).filter((label) => label.querySelector(`.${styles.resultIcon}`))).toEqual(
      indices.map((index) => getLabels(form)[index]),
    )
    expect(getSubmit(form).getAttribute('aria-describedby')).toBe(feedback.id)
    expect(getCounter(form).textContent).toBe('2/2 geselecteerd')
    expect(form.getAttribute('aria-busy')).toBe('false')
    expect(getWarning(form)).toBeNull()
    expect(recordChallengeSolved).not.toHaveBeenCalled()
    expect(refreshEarnedHints).not.toHaveBeenCalled()
  })

  it.each([
    { name: 'numeric', correctAnimals: [animals[0].id, animals[2].id] },
    { name: 'populated', correctAnimals: [animals[0], animals[2]] },
    { name: 'mixed', correctAnimals: [animals[0].id, animals[2]] },
  ])(
    'records the exact $name answer set in reverse order before success',
    async ({ correctAnimals }) => {
      const form = renderForm({ challenge: { ...challenge, correctAnimals } })
      select(form, 2, 0)
      expect(recordChallengeSolved).not.toHaveBeenCalled()
      expect(refreshEarnedHints).not.toHaveBeenCalled()
      const event = submitDirectly(form)

      expect(event.defaultPrevented).toBe(true)
      expectNoResult(form)
      expect(getSubmit(form).disabled).toBe(true)
      expect(refreshEarnedHints).not.toHaveBeenCalled()
      await act(async () => {})

      expect(getFeedback(form).textContent).toBe(block.successMessage)
      expect(getFeedback(form).getAttribute('data-result')).toBe('success')
      expect(form.dataset.result).toBe('success')
      expect(getCounter(form).textContent).toBe('2/2 geselecteerd')
      expect(
        Array.from(form.querySelectorAll(`.${styles.resultIcon}`), (icon) => icon.textContent),
      ).toEqual(['✓', '✓'])
      expect(
        getLabels(form).filter((label) => label.querySelector(`.${styles.resultIcon}`)),
      ).toEqual([getLabels(form)[0], getLabels(form)[2]])
      expect(getSubmit(form).getAttribute('aria-describedby')).toBe(getFeedback(form).id)
      expect(getCheckboxes(form).map((checkbox) => checkbox.checked)).toEqual([
        true,
        false,
        true,
        false,
      ])
      expect(recordChallengeSolved).toHaveBeenCalledExactlyOnceWith(challenge.id, [
        animals[2].id,
        animals[0].id,
      ])
      expect(refreshEarnedHints).toHaveBeenCalledExactlyOnceWith()
      expect(form.getAttribute('aria-busy')).toBe('false')
      expect(getSubmit(form).disabled).toBe(false)
    },
  )

  it('stays pending until both server recording and Backpack refresh finish, guarding duplicate submits', async () => {
    const recording = deferred<boolean>()
    const refresh = deferred<void>()
    recordChallengeSolved.mockReturnValueOnce(recording.promise)
    refreshEarnedHints.mockReturnValueOnce(refresh.promise)
    const form = renderForm()
    select(form, 0, 2)

    act(() => {
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })
    expect(recordChallengeSolved).toHaveBeenCalledExactlyOnceWith(challenge.id, [11, 33])
    expect(refreshEarnedHints).not.toHaveBeenCalled()
    expectNoResult(form)
    expect(getSubmit(form).disabled).toBe(true)
    expect(form.getAttribute('aria-busy')).toBe('true')
    expect(getSubmit(form).textContent).toBe(block.submitLabel)
    click(getSubmit(form))
    submitDirectly(form)
    expect(recordChallengeSolved).toHaveBeenCalledTimes(1)

    await act(async () => recording.resolve(true))
    expect(refreshEarnedHints).toHaveBeenCalledExactlyOnceWith()
    expectNoResult(form)
    expect(getSubmit(form).disabled).toBe(true)
    expect(form.getAttribute('aria-busy')).toBe('true')
    submitDirectly(form)
    expect(recordChallengeSolved).toHaveBeenCalledTimes(1)

    await act(async () => refresh.resolve())
    expect(getFeedback(form).textContent).toBe(block.successMessage)
    expect(getSubmit(form).disabled).toBe(false)
    expect(form.getAttribute('aria-busy')).toBe('false')
  })

  it.each([
    { name: 'error', indices: [0, 1], remove: 1, replace: 2 },
    { name: 'success', indices: [0, 2], remove: 2, replace: 1 },
  ])(
    'clears $name feedback when toggled and allows a different answer on retry',
    async (testCase) => {
      const form = renderForm()
      select(form, ...testCase.indices)
      await submitAndWait(form)
      expect(getFeedback(form).getAttribute('data-result')).toBe(testCase.name)
      expect(recordChallengeSolved).toHaveBeenCalledTimes(testCase.name === 'success' ? 1 : 0)
      expect(refreshEarnedHints).toHaveBeenCalledTimes(testCase.name === 'success' ? 1 : 0)

      select(form, testCase.remove)
      expectNoResult(form)
      expect(getSubmit(form).hasAttribute('aria-describedby')).toBe(false)
      expect(getSubmit(form).disabled).toBe(true)

      select(form, testCase.replace)
      expectNoResult(form)
      await submitAndWait(form)
      expect(getFeedback(form).textContent).toBe(
        testCase.name === 'error' ? block.successMessage : block.errorMessage,
      )
      expect(recordChallengeSolved).toHaveBeenCalledExactlyOnceWith(challenge.id, [11, 33])
      expect(refreshEarnedHints).toHaveBeenCalledExactlyOnceWith()
    },
  )

  it.each([undefined, null, image.id, image, { ...image, url: null }])(
    'refreshes CMS hints without constructing local hint data for hint image %j',
    async (hintImage) => {
      const form = renderForm({ challenge: { ...challenge, hintImage } })
      select(form, 0, 2)
      await submitAndWait(form)
      expect(getFeedback(form).textContent).toBe(block.successMessage)
      expect(recordChallengeSolved).toHaveBeenCalledExactlyOnceWith(challenge.id, [11, 33])
      expect(refreshEarnedHints).toHaveBeenCalledExactlyOnceWith()
    },
  )

  it('does not read or write browser hint storage, even when storage is unavailable', async () => {
    const readStorage = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('Storage unavailable')
    })
    const writeStorage = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('Storage unavailable')
    })
    const form = renderForm()
    select(form, 0, 2)
    await submitAndWait(form)
    expect(getFeedback(form).textContent).toBe(block.successMessage)
    expect(recordChallengeSolved).toHaveBeenCalledExactlyOnceWith(challenge.id, [11, 33])
    expect(refreshEarnedHints).toHaveBeenCalledExactlyOnceWith()
    expect(readStorage).not.toHaveBeenCalled()
    expect(writeStorage).not.toHaveBeenCalled()
  })

  it.each(['false response', 'rejected request', 'rejected refresh'])(
    'shows a retryable warning and no success for a %s',
    async (failure) => {
      if (failure === 'false response') recordChallengeSolved.mockResolvedValueOnce(false)
      if (failure === 'rejected request') {
        recordChallengeSolved.mockRejectedValueOnce(new Error('Offline'))
      }
      if (failure === 'rejected refresh') {
        refreshEarnedHints.mockRejectedValueOnce(new Error('Backpack unavailable'))
      }
      const form = renderForm()
      select(form, 0, 2)
      await submitAndWait(form)

      expectNoResult(form)
      expect(getWarning(form)?.textContent).toContain(
        'Je antwoord kon niet met je rugzak worden gesynchroniseerd.',
      )
      expect(getWarning(form)?.textContent).toContain('Dien opnieuw in')
      expect(getWarning(form)?.textContent).not.toContain('Je hint staat in je rugzak')
      expect(getCounter(form).textContent).toBe('2/2 geselecteerd')
      expect(getSubmit(form).disabled).toBe(false)
      expect(form.getAttribute('aria-busy')).toBe('false')
      expect(recordChallengeSolved).toHaveBeenCalledExactlyOnceWith(challenge.id, [11, 33])
      expect(refreshEarnedHints).toHaveBeenCalledTimes(failure === 'rejected refresh' ? 1 : 0)

      await submitAndWait(form)
      expect(recordChallengeSolved).toHaveBeenCalledTimes(2)
      expect(refreshEarnedHints).toHaveBeenCalledTimes(failure === 'rejected refresh' ? 2 : 1)
      expect(getWarning(form)).toBeNull()
      expect(getFeedback(form).textContent).toBe(block.successMessage)
      expect(form.dataset.result).toBe('success')
      expect(form.querySelectorAll(`.${styles.resultIcon}`)).toHaveLength(2)
    },
  )

  it('clears a sync warning when selections change and still handles a wrong retry locally', async () => {
    recordChallengeSolved.mockResolvedValueOnce(false)
    const form = renderForm()
    select(form, 0, 2)
    await submitAndWait(form)
    expect(getWarning(form)).not.toBeNull()
    select(form, 2)
    expect(getWarning(form)).toBeNull()
    expectNoResult(form)
    select(form, 1)
    click(getSubmit(form))
    expect(getFeedback(form).textContent).toBe(block.errorMessage)
    expect(recordChallengeSolved).toHaveBeenCalledTimes(1)
    expect(refreshEarnedHints).not.toHaveBeenCalled()
  })

  it.each([true, false])(
    'ignores a stale recorded=%s result after selection changes, but refreshes saved server state',
    async (recorded) => {
      const recording = deferred<boolean>()
      recordChallengeSolved.mockReturnValueOnce(recording.promise)
      const form = renderForm()
      select(form, 0, 2)
      click(getSubmit(form))
      select(form, 2, 1)
      expect(getCounter(form).textContent).toBe('2/2 geselecteerd')
      expect(getCheckboxes(form).map((checkbox) => checkbox.checked)).toEqual([
        true,
        true,
        false,
        false,
      ])
      expect(getSubmit(form).disabled).toBe(true)
      submitDirectly(form)
      expectNoResult(form)
      expect(recordChallengeSolved).toHaveBeenCalledExactlyOnceWith(challenge.id, [11, 33])

      await act(async () => recording.resolve(recorded))
      expectNoResult(form)
      expect(getWarning(form)).toBeNull()
      expect(refreshEarnedHints).toHaveBeenCalledTimes(recorded ? 1 : 0)
      expect(getSubmit(form).disabled).toBe(false)
      expect(form.getAttribute('aria-busy')).toBe('false')

      click(getSubmit(form))
      expect(getFeedback(form).textContent).toBe(block.errorMessage)
      expect(recordChallengeSolved).toHaveBeenCalledTimes(1)
      expect(refreshEarnedHints).toHaveBeenCalledTimes(recorded ? 1 : 0)
      select(form, 1, 2)
      await submitAndWait(form)
      expect(getFeedback(form).textContent).toBe(block.successMessage)
      expect(recordChallengeSolved).toHaveBeenCalledTimes(2)
      expect(refreshEarnedHints).toHaveBeenCalledTimes(recorded ? 2 : 1)
    },
  )

  it('ignores a stale request rejection even if the original selection is restored', async () => {
    const recording = deferred<boolean>()
    recordChallengeSolved.mockReturnValueOnce(recording.promise)
    const form = renderForm()
    select(form, 0, 2)
    click(getSubmit(form))
    select(form, 2, 2)
    await act(async () => recording.reject(new Error('Offline')))
    expectNoResult(form)
    expect(getWarning(form)).toBeNull()
    expect(refreshEarnedHints).not.toHaveBeenCalled()
    expect(getSubmit(form).disabled).toBe(false)
    await submitAndWait(form)
    expect(getFeedback(form).textContent).toBe(block.successMessage)
  })

  it.each(['success', 'failure'])(
    'ignores stale refresh %s feedback after selection changes during refresh',
    async (outcome) => {
      const refresh = deferred<void>()
      refreshEarnedHints.mockReturnValueOnce(refresh.promise)
      const form = renderForm()
      select(form, 0, 2)
      await submitAndWait(form)
      expect(refreshEarnedHints).toHaveBeenCalledExactlyOnceWith()
      expect(getSubmit(form).disabled).toBe(true)
      select(form, 0)
      await act(async () => {
        if (outcome === 'success') refresh.resolve()
        else refresh.reject(new Error('Backpack unavailable'))
      })
      expectNoResult(form)
      expect(getWarning(form)).toBeNull()
      expect(getCounter(form).textContent).toBe('1/2 geselecteerd')
      expect(form.getAttribute('aria-busy')).toBe('false')
    },
  )

  it('still refreshes server state after a successful POST when the form unmounts', async () => {
    const recording = deferred<boolean>()
    recordChallengeSolved.mockReturnValueOnce(recording.promise)
    const form = renderForm()
    select(form, 0, 2)
    click(getSubmit(form))
    act(() => root!.unmount())
    root = undefined
    await act(async () => recording.resolve(true))
    expect(refreshEarnedHints).toHaveBeenCalledExactlyOnceWith()
  })

  it('does not reset an already-solved challenge when a local answer is wrong', () => {
    const form = renderForm({ challenge: { ...challenge, solved: true } })
    select(form, 1, 3)
    click(getSubmit(form))
    expect(getFeedback(form).textContent).toBe(block.errorMessage)
    expect(recordChallengeSolved).not.toHaveBeenCalled()
    expect(refreshEarnedHints).not.toHaveBeenCalled()
  })

  it('tracks duplicate animal names independently by ID', async () => {
    const form = renderForm({
      animals: [animals[1], { ...animals[2], name: animals[1].name }],
      challenge: { ...challenge, correctAnimals: [animals[2].id] },
    })
    const labels = getLabels(form)
    const checkboxes = getCheckboxes(form)
    expect(labels.map((label) => label.querySelector(`.${styles.name}`)?.textContent)).toEqual([
      'Vos',
      'Vos',
    ])
    expect(checkboxes.map((checkbox) => checkbox.value)).toEqual(['22', '33'])

    click(labels[0])
    expect(checkboxes.map((checkbox) => checkbox.checked)).toEqual([true, false])
    click(getSubmit(form))
    expect(getFeedback(form).textContent).toBe(block.errorMessage)
    expect(recordChallengeSolved).not.toHaveBeenCalled()
    expect(refreshEarnedHints).not.toHaveBeenCalled()

    click(labels[0])
    click(labels[1])
    expect(checkboxes.map((checkbox) => checkbox.checked)).toEqual([false, true])
    await submitAndWait(form)
    expect(getFeedback(form).textContent).toBe(block.successMessage)
    expect(recordChallengeSolved).toHaveBeenCalledExactlyOnceWith(challenge.id, [33])
    expect(refreshEarnedHints).toHaveBeenCalledExactlyOnceWith()
  })

  it('dedupes displayed animals and correct IDs without counting repeated selections twice', async () => {
    const form = renderForm({
      animals: [animals[0], animals[0].id, { ...animals[0] }, animals[1], animals[2]],
      challenge: {
        ...challenge,
        correctAnimals: [animals[0].id, animals[0], animals[2], animals[2].id],
      },
    })
    expect(getCheckboxes(form).map((checkbox) => checkbox.value)).toEqual(['11', '22', '33'])
    expect(getCounter(form).textContent).toBe('0/2 geselecteerd')

    select(form, 0, 0)
    expect(getCounter(form).textContent).toBe('0/2 geselecteerd')
    select(form, 0)
    expect(getCounter(form).textContent).toBe('1/2 geselecteerd')
    submitDirectly(form)
    expectNoResult(form)
    expect(recordChallengeSolved).not.toHaveBeenCalled()
    expect(refreshEarnedHints).not.toHaveBeenCalled()

    select(form, 2)
    expect(getCounter(form).textContent).toBe('2/2 geselecteerd')
    await submitAndWait(form)
    expect(getFeedback(form).textContent).toBe(block.successMessage)
    expect(recordChallengeSolved).toHaveBeenCalledExactlyOnceWith(challenge.id, [11, 33])
    expect(refreshEarnedHints).toHaveBeenCalledExactlyOnceWith()
  })

  it('ignores unresolved display references when every correct animal is also populated', async () => {
    const form = renderForm({ animals: [animals[0].id, ...animals, 999] })
    expect(getCheckboxes(form).map((checkbox) => checkbox.value)).toEqual(['11', '22', '33', '44'])
    select(form, 0, 2)
    await submitAndWait(form)
    expect(getFeedback(form).textContent).toBe(block.successMessage)
    expect(recordChallengeSolved).toHaveBeenCalledExactlyOnceWith(challenge.id, [11, 33])
    expect(refreshEarnedHints).toHaveBeenCalledExactlyOnceWith()
  })

  it('isolates selections, feedback, accessible IDs, and submissions across multiple forms', async () => {
    const secondChallenge: Challenge = {
      ...challenge,
      id: 202,
      title: 'Andere opdracht',
      correctAnimals: [animals[0].id],
      hint: '  Kijk bij het water.  ',
    }
    act(() => {
      root!.render([
        createElement(AnimalSelectionForm, { ...block, key: 'first' }),
        createElement(AnimalSelectionForm, {
          ...block,
          key: 'second',
          heading: 'Andere vriendjes',
          animals: animals.slice(0, 2),
          challenge: secondChallenge,
          errorMessage: 'Probeer het tweede formulier opnieuw.',
        }),
      ])
    })
    const [first, second] = Array.from(container.querySelectorAll('form'))
    const ids = Array.from(container.querySelectorAll('[id]'), (element) => element.id)
    expect(new Set(ids).size).toBe(ids.length)

    const recording = deferred<boolean>()
    recordChallengeSolved.mockReturnValueOnce(recording.promise)
    select(first, 0, 2)
    click(getSubmit(first))
    expect(getSubmit(first).disabled).toBe(true)
    expect(getCounter(second).textContent).toBe('0/1 geselecteerd')
    expect(getCheckboxes(second).every((checkbox) => !checkbox.checked && !checkbox.disabled)).toBe(
      true,
    )
    expect(getSubmit(second).disabled).toBe(true)
    expect(getFeedback(second).textContent).toBe('Andere vriendjes')

    select(second, 1)
    click(getSubmit(second))
    expect(getFeedback(second).textContent).toBe('Probeer het tweede formulier opnieuw.')
    expect(getCounter(first).textContent).toBe('2/2 geselecteerd')
    expectNoResult(first)
    expect(recordChallengeSolved).toHaveBeenCalledTimes(1)
    expect(refreshEarnedHints).not.toHaveBeenCalled()

    select(second, 1, 0)
    await submitAndWait(second)
    expect(getFeedback(second).textContent).toBe(block.successMessage)
    expect(recordChallengeSolved).toHaveBeenNthCalledWith(2, secondChallenge.id, [11])
    expect(refreshEarnedHints).toHaveBeenCalledTimes(1)
    expect(getSubmit(first).disabled).toBe(true)
    expectNoResult(first)

    await act(async () => recording.resolve(true))
    expect(getFeedback(first).textContent).toBe(block.successMessage)
    expect(refreshEarnedHints).toHaveBeenCalledTimes(2)
    select(first, 0)
    expectNoResult(first)
    expect(getCounter(first).textContent).toBe('1/2 geselecteerd')
    expect(getCounter(second).textContent).toBe('1/1 geselecteerd')
    expect(getFeedback(second).textContent).toBe(block.successMessage)
  })

  it.each([
    { name: 'an unresolved numeric media ID', media: image.id },
    { name: 'a missing image URL', media: { ...image, url: undefined } },
    { name: 'a null image URL', media: { ...image, url: null } },
    { name: 'an empty image URL', media: { ...image, url: '' } },
  ])('keeps the labelled option usable with $name', async ({ media }) => {
    const form = renderForm({
      animals: [{ ...animals[0], image: media }],
      challenge: { ...challenge, correctAnimals: [animals[0].id] },
    })

    expect(getLabels(form)).toHaveLength(1)
    expect(form.querySelector('img')).toBeNull()
    expect(form.querySelector(`.${styles.name}`)?.textContent).toBe('Leeuw')
    expect(getCheckboxes(form)[0].disabled).toBe(false)
    select(form, 0)
    expect(getCounter(form).textContent).toBe('1/1 geselecteerd')
    await submitAndWait(form)
    expect(getFeedback(form).textContent).toBe(block.successMessage)
    expect(recordChallengeSolved).toHaveBeenCalledExactlyOnceWith(challenge.id, [11])
    expect(refreshEarnedHints).toHaveBeenCalledExactlyOnceWith()
  })

  const unavailableCases: {
    name: string
    overrides: Partial<AnimalSelectionFormBlock>
    target: number
  }[] = [
    { name: 'a missing challenge', overrides: { challenge: undefined }, target: 0 },
    { name: 'a null challenge', overrides: { challenge: null }, target: 0 },
    { name: 'an unresolved challenge ID', overrides: { challenge: challenge.id }, target: 0 },
    ...[undefined, null, []].map((correctAnimals) => ({
      name: `no correct animals (${JSON.stringify(correctAnimals)})`,
      overrides: { challenge: { ...challenge, correctAnimals } },
      target: 0,
    })),
    ...[undefined, null, '', ' \n\t '].map((hint) => ({
      name: `a missing or blank hint (${JSON.stringify(hint)})`,
      overrides: { challenge: { ...challenge, hint } },
      target: 2,
    })),
    { name: 'no displayed animals', overrides: { animals: [] }, target: 2 },
    {
      name: 'only unresolved displayed animals',
      overrides: { animals: animals.map((animal) => animal.id) },
      target: 2,
    },
    {
      name: 'one correct animal absent from the displayed options',
      overrides: { animals: animals.slice(0, 2) },
      target: 2,
    },
    {
      name: 'one correct animal present only as an unresolved display reference',
      overrides: { animals: [animals[0], animals[1], animals[2].id] },
      target: 2,
    },
    {
      name: 'a populated correct animal absent from the displayed options',
      overrides: {
        challenge: { ...challenge, correctAnimals: [animals[0], { ...animals[2], id: 999 }] },
      },
      target: 2,
    },
  ]

  it.each(unavailableCases)(
    'disables a form with $name without recording or refreshing even on direct submit',
    ({ overrides, target }) => {
      const form = renderForm(overrides)
      const feedback = getFeedback(form)

      expect(getCounter(form).textContent).toBe(`0/${target} geselecteerd`)
      expect(getCheckboxes(form).every((checkbox) => checkbox.disabled)).toBe(true)
      expect(getSubmit(form).disabled).toBe(true)
      expect(feedback.textContent).toBe('Dit formulier is nog niet beschikbaar.')
      expect(getSubmit(form).getAttribute('aria-describedby')).toBe(feedback.id)

      getLabels(form).forEach(click)
      click(getSubmit(form))
      expect(submitDirectly(form).defaultPrevented).toBe(true)
      expect(getCheckboxes(form).every((checkbox) => !checkbox.checked)).toBe(true)
      expect(getCounter(form).textContent).toBe(`0/${target} geselecteerd`)
      expect(feedback.textContent).toBe('Dit formulier is nog niet beschikbaar.')
      expect(feedback.hasAttribute('data-result')).toBe(false)
      expect(recordChallengeSolved).not.toHaveBeenCalled()
      expect(refreshEarnedHints).not.toHaveBeenCalled()
    },
  )
})
