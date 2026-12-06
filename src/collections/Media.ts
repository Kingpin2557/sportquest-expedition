import type { CollectionConfig } from 'payload'

export const Media: CollectionConfig = {
  slug: 'media',
  access: {
    // Allow anyone (including your Next.js frontend) to view uploaded images
    read: () => true,
  },
  upload: {
    // Directory where uploaded files are stored locally (if not using S3/Vercel Blob)
    staticDir: 'media',
    // Restrict uploads to common web image formats
    mimeTypes: ['image/*'],
    // Automatically generate optimized responsive sizes for mobile & desktop
    imageSizes: [
      {
        name: 'thumbnail',
        width: 400,
        height: 300,
        position: 'centre',
      },
      {
        name: 'card',
        width: 768,
        height: 1024,
        position: 'centre',
      },
      {
        name: 'tablet',
        width: 1024,
        height: undefined,
        position: 'centre',
      },
    ],
    adminThumbnail: 'thumbnail',
  },
  fields: [
    {
      name: 'alt',
      type: 'text',
      required: true,
      label: 'Alt tekst (beschrijving van de afbeelding)',
    },
  ],
}
