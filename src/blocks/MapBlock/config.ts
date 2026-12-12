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
      label: 'Starting Point of Walk',
      name: 'startingPoint',
      type: 'relationship',
      relationTo: 'challenges',
      hasMany: false,
      required: true,
    },
    {
      label: 'Route Challenges',
      name: 'selectedChallenges',
      type: 'relationship',
      relationTo: 'challenges',
      hasMany: true,
    },
  ],
}
