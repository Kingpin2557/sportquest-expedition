import type { Field, PayloadRequest, RelationshipFieldManyValidation } from 'payload'
import { describe, expect, it } from 'vitest'
import { AnimalSelectionForm } from '../../src/blocks/AnimalSelectionForm/config'
import { Animals } from '../../src/collections/Animals'
import { Challenges } from '../../src/collections/Challenges'

function namedField(fields: Field[], name: string) {
  const field = fields.find((field) => 'name' in field && field.name === name)
  if (!field) throw new Error(`Missing field: ${name}`)
  return field
}

const tabs = Challenges.fields.find((field) => field.type === 'tabs')
if (!tabs || tabs.type !== 'tabs') throw new Error('Missing challenge tabs')
const answerFields = tabs.tabs[2].fields
const correctAnimals = namedField(answerFields, 'correctAnimals')
const hint = namedField(answerFields, 'hint')
if (
  correctAnimals.type !== 'relationship' ||
  correctAnimals.hasMany !== true ||
  typeof correctAnimals.validate !== 'function' ||
  hint.type !== 'textarea' ||
  typeof hint.validate !== 'function'
) {
  throw new Error('Expected typed answer and hint validators')
}
const relationshipField = correctAnimals
const hintField = hint
const validateAnimals = correctAnimals.validate
const validateHint = hint.validate

function validationOptions(siblingData: Record<string, unknown> = {}) {
  return {
    ...relationshipField,
    blockData: {},
    data: siblingData,
    siblingData,
    path: ['correctAnimals'],
    preferences: { fields: {} },
    req: {
      payload: { collections: {}, db: { defaultIDType: 'number' } },
      t: (key: string) => key,
    } as unknown as PayloadRequest,
  } satisfies Parameters<RelationshipFieldManyValidation>[1]
}

function hintOptions(siblingData: Record<string, unknown>) {
  const { blockData, data, preferences, req } = validationOptions(siblingData)
  return { ...hintField, blockData, data, preferences, req, siblingData, path: ['hint'] }
}

describe('shared animal collection schema', () => {
  it('defines the Animal interface and required name and image', () => {
    expect(Animals.slug).toBe('animals')
    expect(Animals.typescript?.interface).toBe('Animal')
    expect(Animals.admin?.useAsTitle).toBe('name')
    expect(namedField(Animals.fields, 'name')).toMatchObject({ type: 'text', required: true })
    expect(namedField(Animals.fields, 'image')).toMatchObject({
      type: 'upload',
      relationTo: 'media',
      required: true,
    })
  })

  it('only overrides public read access, leaving authenticated write defaults intact', () => {
    expect(Object.keys(Animals.access ?? {})).toEqual(['read'])
    expect(Animals.access?.read?.({ req: {} as PayloadRequest })).toBe(true)
  })
})

describe('animal selection block schema', () => {
  it('uses one to nine shared animals rather than inline answer records', () => {
    const animals = namedField(AnimalSelectionForm.fields, 'animals')
    expect(animals).toMatchObject({
      type: 'relationship',
      relationTo: 'animals',
      hasMany: true,
      required: true,
      minRows: 1,
      maxRows: 9,
    })
    expect(animals).not.toHaveProperty('fields')
  })

  it('provides an optional fallback challenge and preserves existing presentation fields', () => {
    const challenge = namedField(AnimalSelectionForm.fields, 'challenge')
    expect(challenge).toMatchObject({
      type: 'relationship',
      relationTo: 'challenges',
      label: 'Fallback challenge',
    })
    expect(challenge).not.toHaveProperty('required', true)
    for (const name of ['heading', 'submitLabel', 'successMessage', 'errorMessage']) {
      expect(namedField(AnimalSelectionForm.fields, name)).toMatchObject({
        type: 'text',
        required: true,
      })
    }
  })
})

describe('challenge answer configuration', () => {
  it('retains the first two tabs and adds optional root-level answer fields in the third', () => {
    expect(tabs.tabs.map((tab) => tab.label)).toEqual(['Information', 'Location', 'Answers & Hint'])
    expect(tabs.tabs[2]).not.toHaveProperty('name')
    expect(correctAnimals).toMatchObject({
      relationTo: 'animals',
      hasMany: true,
      maxRows: 9,
    })
    expect(correctAnimals).not.toHaveProperty('required', true)
    expect(hint).not.toHaveProperty('required', true)
  })

  it.each([undefined, null, [], [1], [1, 2, 3, 4, 5, 6, 7, 8, 9]].map((value) => ({ value })))(
    'accepts optional or unique correct animals: $value',
    async ({ value }) => {
      expect(await validateAnimals(value, validationOptions())).toBe(true)
    },
  )

  it('rejects more than nine correct animals using Payload validation', async () => {
    expect(await validateAnimals([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], validationOptions())).not.toBe(
      true,
    )
  })

  it.each([
    [1, 1],
    [1, '1'],
  ])('rejects duplicate animal IDs: %j', async (...value) => {
    expect(await validateAnimals(value, validationOptions())).toBe(
      'Select each correct animal only once.',
    )
  })

  it('retains Payload relationship ID validation', async () => {
    expect(await validateAnimals(['not-a-numeric-id'], validationOptions())).not.toBe(true)
  })

  it.each([undefined, null, [], [1]].map((correctAnimals) => ({ correctAnimals })))(
    'allows nonempty hints with optional correct animals: $correctAnimals',
    ({ correctAnimals }) => {
      expect(validateHint('A useful hint', hintOptions({ correctAnimals }))).toBe(true)
    },
  )

  it.each([undefined, null, []].map((value) => ({ value })))(
    'allows legacy challenges without answers or a hint: $value',
    ({ value }) => {
      expect(validateHint(undefined, hintOptions({ correctAnimals: value }))).toBe(true)
    },
  )

  it.each([undefined, null, '', '  \n\t '])(
    'requires nonempty hint text when correct animals are configured: %j',
    (value) => {
      expect(validateHint(value, hintOptions({ correctAnimals: [1] }))).toBe(
        'Add a hint when correct animals are selected.',
      )
    },
  )
})
