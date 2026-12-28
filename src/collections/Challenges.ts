import type { CollectionConfig } from 'payload'
import { relationship } from 'payload/shared'

export const Challenges: CollectionConfig = {
  slug: 'challenges',
  admin: {
    useAsTitle: 'title',
  },
  fields: [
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
