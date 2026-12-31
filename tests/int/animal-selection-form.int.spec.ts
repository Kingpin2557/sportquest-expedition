import { act, createElement, type ImgHTMLAttributes } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Animal, AnimalSelectionFormBlock, Challenge, Media } from '../../src/payload-types'
import { AnimalSelectionForm } from '../../src/blocks/AnimalSelectionForm/Component'
import styles from '../../src/blocks/AnimalSelectionForm/AnimalSelectionForm.module.css'

const { addEarnedHint, recordChallengeSolved } = vi.hoisted(() => ({
  addEarnedHint: vi.fn(),
  recordChallengeSolved: vi.fn(),
}))

vi.mock('@/utilities/earnedHints', () => ({ addEarnedHint }))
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
const earnedHint = {
  challengeId: challenge.id,
  title: challenge.title,
  hint: 'Zoek bij de grote boom.',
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

function click(element: HTMLElement) {
  act(() => element.click())
}

function submitDirectly(form: HTMLFormElement) {
  const event = new Event('submit', { bubbles: true, cancelable: true })
  act(() => {
    form.dispatchEvent(event)
  })
  return event
}

beforeEach(() => {
  addEarnedHint.mockClear()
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
    expect(addEarnedHint).not.toHaveBeenCalled()
  })

  it('derives the initial target from challenge answers and starts with no selection or feedback', () => {
    const form = renderForm()

    expect(getCounter(form).textContent).toBe('0/2 geselecteerd')
    expect(getCounter(form).getAttribute('role')).toBe('status')
    expect(getCheckboxes(form).every((checkbox) => !checkbox.checked && !checkbox.disabled)).toBe(
      true,
    )
    expect(getSubmit(form).disabled).toBe(true)
    expect(getFeedback(form).textContent).toBe(block.heading)
    expect(form.querySelectorAll(`.${styles.resultIcon}`)).toHaveLength(0)
    expect(form.querySelector('p')).toBeNull()
    expect(getFeedback(form).getAttribute('aria-atomic')).toBe('true')
    expect(addEarnedHint).not.toHaveBeenCalled()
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
    expect(form.querySelectorAll(`.${styles.resultIcon}`)).toHaveLength(0)
    expect(form.hasAttribute('data-result')).toBe(false)
    expect(getFeedback(form).textContent).toBe(block.heading)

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
    expect(addEarnedHint).not.toHaveBeenCalled()
  })

  it.each([0, 1])('rejects a direct submit with only %i of the required selections', (count) => {
    const form = renderForm()
    if (count === 1) click(getLabels(form)[0])

    click(getSubmit(form))
    expect(getFeedback(form).textContent).toBe(block.heading)
    const event = submitDirectly(form)

    expect(event.defaultPrevented).toBe(true)
    expect(getSubmit(form).disabled).toBe(true)
    expect(getCounter(form).textContent).toBe(`${count}/2 geselecteerd`)
    expect(getFeedback(form).textContent).toBe(block.heading)
    expect(getFeedback(form).hasAttribute('data-result')).toBe(false)
    expect(addEarnedHint).not.toHaveBeenCalled()
  })

  it.each([
    { name: 'one correct animal and one distractor', indices: [0, 1] },
    { name: 'the other correct animal and a distractor', indices: [2, 3] },
    { name: 'only distractors', indices: [1, 3] },
  ])('reports the configured error without awarding a hint for $name', ({ indices }) => {
    const form = renderForm()
    indices.forEach((index) => click(getLabels(form)[index]))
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
    expect(addEarnedHint).not.toHaveBeenCalled()
    expect(recordChallengeSolved).not.toHaveBeenCalled()
  })

  it.each([
    { name: 'numeric', correctAnimals: [animals[0].id, animals[2].id] },
    { name: 'populated', correctAnimals: [animals[0], animals[2]] },
    { name: 'mixed', correctAnimals: [animals[0].id, animals[2]] },
  ])(
    'awards only the challenge hint for the exact $name answer set in reverse order',
    ({ correctAnimals }) => {
      const form = renderForm({ challenge: { ...challenge, correctAnimals } })
      click(getLabels(form)[2])
      click(getLabels(form)[0])
      expect(addEarnedHint).not.toHaveBeenCalled()
      const event = submitDirectly(form)

      expect(event.defaultPrevented).toBe(true)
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
      expect(addEarnedHint).toHaveBeenCalledExactlyOnceWith(earnedHint)
      expect(recordChallengeSolved).toHaveBeenCalledExactlyOnceWith(challenge.id, [
        animals[2].id,
        animals[0].id,
      ])
    },
  )

  it.each([
    { name: 'error', indices: [0, 1], remove: 1, replace: 2 },
    { name: 'success', indices: [0, 2], remove: 2, replace: 1 },
  ])('clears $name feedback when toggled and allows a different answer on retry', (testCase) => {
    const form = renderForm()
    testCase.indices.forEach((index) => click(getLabels(form)[index]))
    click(getSubmit(form))
    expect(getFeedback(form).getAttribute('data-result')).toBe(testCase.name)
    expect(addEarnedHint).toHaveBeenCalledTimes(testCase.name === 'success' ? 1 : 0)

    click(getLabels(form)[testCase.remove])
    expect(getFeedback(form).textContent).toBe(block.heading)
    expect(form.hasAttribute('data-result')).toBe(false)
    expect(form.querySelectorAll(`.${styles.resultIcon}`)).toHaveLength(0)
    expect(getFeedback(form).hasAttribute('data-result')).toBe(false)
    expect(getSubmit(form).hasAttribute('aria-describedby')).toBe(false)
    expect(getSubmit(form).disabled).toBe(true)

    click(getLabels(form)[testCase.replace])
    expect(getFeedback(form).textContent).toBe(block.heading)
    click(getSubmit(form))
    expect(getFeedback(form).textContent).toBe(
      testCase.name === 'error' ? block.successMessage : block.errorMessage,
    )
    expect(addEarnedHint).toHaveBeenCalledExactlyOnceWith(earnedHint)
  })

  it('includes the uploaded hint image when awarding a correct answer', () => {
    const form = renderForm({ challenge: { ...challenge, hintImage: image } })
    click(getLabels(form)[0])
    click(getLabels(form)[2])
    click(getSubmit(form))
    expect(addEarnedHint).toHaveBeenCalledExactlyOnceWith({
      ...earnedHint,
      image: { url: image.url, alt: image.alt },
    })
  })

  it.each([undefined, null, image.id, { ...image, url: null }])(
    'keeps hints usable without a populated image URL (%j)',
    (hintImage) => {
      const form = renderForm({ challenge: { ...challenge, hintImage } })
      click(getLabels(form)[0])
      click(getLabels(form)[2])
      click(getSubmit(form))
      expect(addEarnedHint).toHaveBeenCalledExactlyOnceWith(earnedHint)
    },
  )

  it('keeps the hint and success feedback when admin sync fails, and retries on resubmit', async () => {
    recordChallengeSolved.mockResolvedValueOnce(false)
    const form = renderForm()
    click(getLabels(form)[0])
    click(getLabels(form)[2])
    await act(async () => click(getSubmit(form)))
    expect(getFeedback(form).textContent).toBe(block.successMessage)
    expect(form.querySelector('small[role="status"]')?.textContent).toContain(
      'Je hint staat in je rugzak.',
    )
    expect(addEarnedHint).toHaveBeenCalledExactlyOnceWith(earnedHint)
    await act(async () => click(getSubmit(form)))
    expect(recordChallengeSolved).toHaveBeenCalledTimes(2)
    expect(form.querySelector('small[role="status"]')).toBeNull()
  })

  it('ignores a stale sync failure after the selection changes', async () => {
    let finish: (recorded: boolean) => void = () => {}
    recordChallengeSolved.mockReturnValueOnce(
      new Promise<boolean>((resolve) => {
        finish = resolve
      }),
    )
    const form = renderForm()
    click(getLabels(form)[0])
    click(getLabels(form)[2])
    click(getSubmit(form))
    click(getLabels(form)[0])
    await act(async () => finish(false))
    expect(getFeedback(form).textContent).toBe(block.heading)
    expect(form.querySelector('small[role="status"]')).toBeNull()
  })

  it('tracks duplicate animal names independently by ID', () => {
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
    expect(addEarnedHint).not.toHaveBeenCalled()

    click(labels[0])
    click(labels[1])
    expect(checkboxes.map((checkbox) => checkbox.checked)).toEqual([false, true])
    click(getSubmit(form))
    expect(getFeedback(form).textContent).toBe(block.successMessage)
    expect(addEarnedHint).toHaveBeenCalledExactlyOnceWith(earnedHint)
  })

  it('dedupes displayed animals and correct IDs without counting repeated selections twice', () => {
    const form = renderForm({
      animals: [animals[0], animals[0].id, { ...animals[0] }, animals[1], animals[2]],
      challenge: {
        ...challenge,
        correctAnimals: [animals[0].id, animals[0], animals[2], animals[2].id],
      },
    })
    const labels = getLabels(form)
    expect(getCheckboxes(form).map((checkbox) => checkbox.value)).toEqual(['11', '22', '33'])
    expect(getCounter(form).textContent).toBe('0/2 geselecteerd')

    click(labels[0])
    click(labels[0])
    expect(getCounter(form).textContent).toBe('0/2 geselecteerd')
    click(labels[0])
    expect(getCounter(form).textContent).toBe('1/2 geselecteerd')
    submitDirectly(form)
    expect(getFeedback(form).textContent).toBe(block.heading)
    expect(addEarnedHint).not.toHaveBeenCalled()

    click(labels[2])
    expect(getCounter(form).textContent).toBe('2/2 geselecteerd')
    click(getSubmit(form))
    expect(getFeedback(form).textContent).toBe(block.successMessage)
    expect(addEarnedHint).toHaveBeenCalledExactlyOnceWith(earnedHint)
  })

  it('ignores unresolved display references when every correct animal is also populated', () => {
    const form = renderForm({ animals: [animals[0].id, ...animals, 999] })
    expect(getCheckboxes(form).map((checkbox) => checkbox.value)).toEqual(['11', '22', '33', '44'])
    click(getLabels(form)[0])
    click(getLabels(form)[2])
    click(getSubmit(form))
    expect(getFeedback(form).textContent).toBe(block.successMessage)
    expect(addEarnedHint).toHaveBeenCalledExactlyOnceWith(earnedHint)
  })

  it('isolates selections, feedback, accessible IDs, and challenge awards across multiple forms', () => {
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

    click(getLabels(first)[0])
    click(getLabels(first)[2])
    click(getSubmit(first))
    expect(addEarnedHint).toHaveBeenCalledExactlyOnceWith(earnedHint)
    expect(getCounter(second).textContent).toBe('0/1 geselecteerd')
    expect(getCheckboxes(second).every((checkbox) => !checkbox.checked && !checkbox.disabled)).toBe(
      true,
    )
    expect(getSubmit(second).disabled).toBe(true)
    expect(getFeedback(second).textContent).toBe('Andere vriendjes')

    click(getLabels(second)[1])
    click(getSubmit(second))
    expect(getFeedback(second).textContent).toBe('Probeer het tweede formulier opnieuw.')
    expect(getCounter(first).textContent).toBe('2/2 geselecteerd')
    expect(getFeedback(first).textContent).toBe(block.successMessage)
    expect(addEarnedHint).toHaveBeenCalledTimes(1)

    click(getLabels(first)[0])
    expect(getFeedback(first).textContent).toBe(block.heading)
    expect(getCounter(second).textContent).toBe('1/1 geselecteerd')
    expect(getFeedback(second).textContent).toBe('Probeer het tweede formulier opnieuw.')

    click(getLabels(second)[1])
    click(getLabels(second)[0])
    click(getSubmit(second))
    expect(getFeedback(second).textContent).toBe(block.successMessage)
    expect(getCounter(first).textContent).toBe('1/2 geselecteerd')
    expect(addEarnedHint).toHaveBeenCalledTimes(2)
    expect(addEarnedHint).toHaveBeenNthCalledWith(2, {
      challengeId: secondChallenge.id,
      title: secondChallenge.title,
      hint: 'Kijk bij het water.',
    })
  })

  it.each([
    { name: 'an unresolved numeric media ID', media: image.id },
    { name: 'a missing image URL', media: { ...image, url: undefined } },
    { name: 'a null image URL', media: { ...image, url: null } },
    { name: 'an empty image URL', media: { ...image, url: '' } },
  ])('keeps the labelled option usable with $name', ({ media }) => {
    const form = renderForm({
      animals: [{ ...animals[0], image: media }],
      challenge: { ...challenge, correctAnimals: [animals[0].id] },
    })

    expect(getLabels(form)).toHaveLength(1)
    expect(form.querySelector('img')).toBeNull()
    expect(form.querySelector(`.${styles.name}`)?.textContent).toBe('Leeuw')
    expect(getCheckboxes(form)[0].disabled).toBe(false)
    click(getLabels(form)[0])
    expect(getCounter(form).textContent).toBe('1/1 geselecteerd')
    click(getSubmit(form))
    expect(getFeedback(form).textContent).toBe(block.successMessage)
    expect(addEarnedHint).toHaveBeenCalledExactlyOnceWith(earnedHint)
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
    'disables a form with $name without awarding even on direct submit',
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
      expect(addEarnedHint).not.toHaveBeenCalled()
    },
  )
})
