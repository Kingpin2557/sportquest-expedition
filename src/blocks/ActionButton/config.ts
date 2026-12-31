import type { Block } from 'payload'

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
      name: 'goBack',
      label: 'Go to previous page',
      type: 'checkbox',
      defaultValue: false,
    },
    {
      label: 'Button URL',
      name: 'url',
      type: 'text',
      admin: {
        condition: (_data, siblingData) => siblingData?.goBack !== true,
      },
      validate: (value: unknown, { siblingData }: { siblingData?: Record<string, unknown> }) => {
        if (siblingData?.goBack === true) return true
        return (typeof value === 'string' && value.trim().length > 0) || 'Enter a button URL.'
      },
    },
    {
      name: 'showIcon',
      label: 'Show icon before text',
      type: 'checkbox',
      defaultValue: false,
    },
    {
      name: 'icon',
      label: 'Button icon',
      type: 'upload',
      relationTo: 'media',
      admin: {
        condition: (_data, siblingData) => siblingData?.showIcon === true,
      },
      validate: (value: unknown, { siblingData }: { siblingData?: Record<string, unknown> }) => {
        if (siblingData?.showIcon !== true) return true
        return Boolean(value) || 'Upload a button icon.'
      },
    },
  ],
}
