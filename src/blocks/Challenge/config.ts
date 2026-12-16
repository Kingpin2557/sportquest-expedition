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
      type: 'relationship',
      relationTo: 'challenges',
      required: true,
    },
  ],
}

export default Challenge
