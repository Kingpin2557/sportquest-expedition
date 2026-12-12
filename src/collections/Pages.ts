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
      type: 'tabs',
      tabs: [
        {
          label: 'Title',
          fields: [
            {
              label: 'Title',
              name: 'title',
              type: 'text',
              required: true,
            },
            {
              label: 'Show page title',
              name: 'showTitle',
              type: 'checkbox',
              defaultValue: true,
            },
            slugField({ useAsSlug: 'title' }),
          ],
        },
        {
          label: 'Starting Point',
          admin: {
            condition: (data) => data?.slug === 'de-kaart',
          },
          fields: [
            {
              label: 'Start Location Title',
              name: 'startTitle',
              type: 'text',
            },
            {
              type: 'row',
              fields: [
                {
                  name: 'startLatitude',
                  label: 'Latitude',
                  type: 'number',
                  admin: { width: '50%' },
                },
                {
                  name: 'startLongitude',
                  label: 'Longitude',
                  type: 'number',
                  admin: { width: '50%' },
                },
              ],
            },
            {
              name: 'startLocationPicker',
              type: 'ui',
              admin: {
                components: {
                  Field: '/components/LocationPicker/PageLocationPicker',
                },
              },
            },
          ],
        },
        {
          label: 'Page Layout',
          fields: [
            {
              type: 'blocks',
              name: 'pageLayout',
              blocks: [ContentBlock, ActionButton, MapBlock],
            },
          ],
        },
      ],
    },
  ],
}
