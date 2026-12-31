import type { Block } from 'payload'

export const Backpack: Block = {
  slug: 'backpack',
  interfaceName: 'BackpackBlock',
  labels: {
    singular: 'Backpack',
    plural: 'Backpacks',
  },

  fields: [
    {
      name: 'image',
      label: 'Backpack image',
      type: 'upload',
      relationTo: 'media',
      required: true,
      admin: {
        description:
          'Backpack membership is shared and comes from Challenges with Solved checked, not from this image or a separate list. Edit Solved and Solved At on a challenge to manage its contents.',
      },
    },
    {
      name: 'contents',
      label: 'Live Backpack contents',
      type: 'ui',
      admin: {
        components: {
          Field: '/components/BackpackContents/BackpackContents',
        },
      },
    },
  ],
}
