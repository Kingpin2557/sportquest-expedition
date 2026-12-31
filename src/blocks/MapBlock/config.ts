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
      label: 'Live Location Marker Image',
      name: 'locationMarkerImage',
      type: 'upload',
      relationTo: 'media',
      filterOptions: { mimeType: { contains: 'image/' } },
      admin: {
        description:
          'Image inside the green marker showing this device’s live location. Visitors tap the location button and grant permission to start tracking. GPS can work without Wi-Fi; map tiles still require an internet connection unless cached.',
      },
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
