import type { Block } from 'payload'

export const Challenge: Block = {
  slug: 'challengeBlock',
  interfaceName: 'ChallengeBlock',
  labels: {
    singular: 'Challenge',
    plural: 'Challenges',
  },
  fields: [
    {
      name: 'challenge',
      label: 'Challenge',
      type: 'relationship',
      relationTo: 'challenges',
      hasMany: true,
      required: true,
    },
  ],
}

export default Challenge
