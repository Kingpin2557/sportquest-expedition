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
    },
  ],
}
