import { ActionButton } from '@/blocks/ActionButton/config'
import { ContentBlock } from '@/blocks/ContentBlock/config'
import { MapBlock } from '@/blocks/MapBlock/config' // <--- Added import
import type { CollectionConfig } from 'payload'
import { slugField } from 'payload'

export const Pages: CollectionConfig = {
  slug: 'pages',
  admin: {
    useAsTitle: 'title',
  },
  fields: [
    {
      label: 'Title',
      name: 'title',
      type: 'text',
      required: true,
    },
    slugField({ useAsSlug: 'title' }),
    {
      type: 'blocks',
      blocks: [ContentBlock, ActionButton, MapBlock], // <--- Added MapBlock
      name: 'pageLayout',
    },
  ],
}
