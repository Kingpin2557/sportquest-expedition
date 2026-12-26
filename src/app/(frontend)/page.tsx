import { notFound } from 'next/navigation'
import { getPayload } from 'payload'
import config from '@payload-config'
import { RenderBlocks } from '@/blocks'

export default async function HomePage() {
  const payload = await getPayload({ config })

  const result = await payload.find({
    collection: 'pages',
    where: {
      slug: { equals: 'welkom' },
    },
    limit: 1,
    depth: 2,
  })

  const page = result.docs[0]

  if (!page) {
    notFound()
  }

  const hasMapBlock = page.pageLayout?.some((block) => block.blockType === 'mapBlock') ?? false

  return (
    <>
      {page.showTitle !== false && !hasMapBlock && (
        <h1 className="frontend-grid__title">{page.title}</h1>
      )}
      <RenderBlocks
        blocks={page.pageLayout}
        pageSlug="welkom"
        startingPoint={{
          title: page.startTitle,
          latitude: page.startLatitude,
          longitude: page.startLongitude,
        }}
      />
    </>
  )
}
