import type { CollectionConfig } from 'payload'
import { relationship } from 'payload/shared'
import { submitChallenge } from '../endpoints/submitChallenge'
import { activeChallenge, readActiveFlag } from '../endpoints/activeChallenge'
import { backpack } from '../endpoints/backpack'
import { resetChallenges } from '../endpoints/resetChallenges'
import { challengeCompletion, isChallengeAdmin } from './hooks/challengeCompletion'

export const Challenges: CollectionConfig = {
  slug: 'challenges',
  admin: {
    useAsTitle: 'title',
    defaultColumns: ['title', 'active', 'solved', 'solvedAt', 'updatedAt'],
  },
  hooks: { beforeChange: [challengeCompletion] },
  endpoints: [
    {
      path: '/backpack',
      method: 'get',
      handler: backpack,
    },
    {
      path: '/reset-progress',
      method: 'post',
      handler: resetChallenges,
    },
    {
      path: '/active-route',
      method: 'get',
      handler: activeChallenge,
    },
    {
      path: '/:id/submit',
      method: 'post',
      handler: submitChallenge,
    },
  ],
  fields: [
    {
      name: 'active',
      type: 'checkbox',
      virtual: true,
      admin: {
        position: 'sidebar',
        readOnly: true,
        disableListFilter: true,
        description:
          'The current shared route target: De volgorde → De Afstand → De bestemming. Updates automatically from solved status.',
      },
      access: { create: () => false, update: () => false },
      hooks: { afterRead: [readActiveFlag] },
    },
    {
      name: 'solved',
      type: 'checkbox',
      defaultValue: false,
      admin: {
        position: 'sidebar',
        description: 'Solved at least once by any visitor. This status is global, not per visitor.',
      },
      access: { create: isChallengeAdmin, update: isChallengeAdmin },
    },
    {
      name: 'solvedAt',
      type: 'date',
      admin: {
        position: 'sidebar',
        description: 'When a visitor last submitted a correct answer (global timestamp).',
      },
      access: { create: isChallengeAdmin, update: isChallengeAdmin },
    },
    {
      name: 'resetProgress',
      type: 'ui',
      admin: {
        position: 'sidebar',
        components: { Field: '/components/ResetChallenges/ResetChallenges' },
      },
    },
    {
      type: 'tabs',
      tabs: [
        {
          label: 'Information',
          fields: [
            {
              label: 'Title',
              name: 'title',
              type: 'text',
              required: true,
            },
            {
              label: 'Description',
              name: 'description',
              type: 'richText',
              required: true,
            },
          ],
        },
        {
          label: 'Location',
          fields: [
            {
              type: 'row',
              fields: [
                { name: 'latitude', type: 'number', admin: { width: '50%' } },
                { name: 'longitude', type: 'number', admin: { width: '50%' } },
              ],
            },
            {
              name: 'picker',
              type: 'ui',
              admin: {
                components: {
                  Field: '/components/LocationPicker/LocationPicker',
                },
              },
            },
          ],
        },
        {
          label: 'Answers & Hint',
          fields: [
            {
              name: 'correctAnimals',
              type: 'relationship',
              relationTo: 'animals',
              hasMany: true,
              maxRows: 9,
              admin: {
                description:
                  'Select every animal required for a correct answer. Leave empty for challenges without an animal selection form.',
              },
              validate: (value, options) => {
                if (Array.isArray(value)) {
                  const ids = value.map((animal) =>
                    String(typeof animal === 'object' ? animal.value : animal),
                  )
                  if (new Set(ids).size !== ids.length) {
                    return 'Select each correct animal only once.'
                  }
                }
                return relationship(value, options)
              },
            },
            {
              name: 'hint',
              type: 'textarea',
              admin: {
                description:
                  'The hint earned after a correct answer. Required when correct animals are selected.',
              },
              validate: (value, { siblingData }) => {
                if (
                  siblingData &&
                  typeof siblingData === 'object' &&
                  'correctAnimals' in siblingData &&
                  Array.isArray(siblingData.correctAnimals) &&
                  siblingData.correctAnimals.length > 0 &&
                  (typeof value !== 'string' || value.trim().length === 0)
                ) {
                  return 'Add a hint when correct animals are selected.'
                }
                return true
              },
            },
            {
              name: 'hintImage',
              type: 'upload',
              relationTo: 'media',
              filterOptions: { mimeType: { contains: 'image/' } },
              admin: {
                description: 'Optional image displayed beside the earned hint in Backpack.',
              },
            },
          ],
        },
      ],
    },
  ],
  access: {
    read: () => true,
    update: () => true,
  },
}
