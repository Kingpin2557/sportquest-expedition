import { Block } from 'payload'

export const MapBlock: Block = {
  slug: 'mapBlock',
  interfaceName: 'MapBlock',
  labels: {
    singular: 'Map block',
    plural: 'Map blocks',
  },
  fields: [
    {
      label: 'Route Challenges',
      name: 'selectedChallenges',
      type: 'relationship',
      relationTo: 'challenges',
      hasMany: true,
    },
    {
      label: 'Start Marker Image',
      name: 'startMarkerImage',
      type: 'upload',
      relationTo: 'media',
      required: true,
    },
    {
      label: 'Challenge Marker Image',
      name: 'challengeMarkerImage',
      type: 'upload',
      relationTo: 'media',
      required: true,
    },
  ],
}
