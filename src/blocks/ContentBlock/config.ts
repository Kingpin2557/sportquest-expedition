import { Block } from 'payload'

export const ContentBlock: Block = {
  slug: 'contentBlock',
  interfaceName: 'ContentBlock',
  labels: {
    singular: 'Content block',
    plural: "Content block's",
  },
  fields: [
    {
      label: 'Image Left',
      name: 'imageLeft',
      type: 'upload',
      relationTo: 'media',
      required: true,
    },
    {
      label: 'Image Right',
      name: 'imageRight',
      type: 'upload',
      relationTo: 'media',
      required: true,
    },
    {
      name: 'Content',
      type: 'textarea',
      required: true,
    },
  ],
}
