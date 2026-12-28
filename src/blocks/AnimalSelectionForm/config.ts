import type { Block } from 'payload'

export const AnimalSelectionForm: Block = {
  slug: 'animalSelectionForm',
  interfaceName: 'AnimalSelectionFormBlock',
  labels: {
    singular: 'Animal Selection Form',
    plural: 'Animal Selection Forms',
  },
  fields: [
    {
      name: 'heading',
      type: 'text',
      required: true,
      defaultValue: 'Selecteer de vriendjes',
    },
    {
      name: 'animals',
      type: 'relationship',
      relationTo: 'animals',
      hasMany: true,
      required: true,
      minRows: 1,
      maxRows: 9,
      admin: {
        description:
          'Select up to nine animals to display. Configure correct answers and the earned hint on the challenge.',
      },
    },
    {
      name: 'challenge',
      label: 'Fallback challenge',
      type: 'relationship',
      relationTo: 'challenges',
      admin: {
        description:
          'The active ?opdracht query parameter chooses the page challenge. This fallback is used when there is no query parameter.',
      },
    },
    {
      name: 'submitLabel',
      label: 'Submit button text',
      type: 'text',
      required: true,
      defaultValue: 'Controleer',
    },
    {
      name: 'successMessage',
      label: 'Correct answer message',
      type: 'text',
      required: true,
      defaultValue: 'Goed gedaan! Je hebt de juiste vriendjes geselecteerd.',
    },
    {
      name: 'errorMessage',
      label: 'Incorrect answer message',
      type: 'text',
      required: true,
      defaultValue: 'Dat is nog niet helemaal juist. Probeer het opnieuw!',
    },
  ],
}
