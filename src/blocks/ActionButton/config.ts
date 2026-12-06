import { Block } from 'payload'

export const ActionButton: Block = {
  slug: 'actionButton',
  interfaceName: 'ActionButton',
  labels: {
    singular: 'Action button',
    plural: 'Action buttons',
  },
  fields: [
    {
      label: 'Button Name',
      name: 'button',
      type: 'text',
      required: true,
    },
    {
      label: 'Button URL',
      name: 'url',
      type: 'text',
      required: true,
    },
  ],
}
