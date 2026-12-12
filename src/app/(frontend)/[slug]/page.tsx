import { notFound } from 'next/navigation'
import { getPayload } from 'payload'
import config from '@payload-config'
import { RenderBlocks } from '@/blocks'

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const payload = await getPayload({ config })

  const result = await payload.find({
    collection: 'pages',
    where: {
      slug: { equals: slug },
    },
    limit: 1,
  })

  const page = result.docs[0]

  if (!page) notFound()

  const hasMapBlock = page.pageLayout?.some((block) => block.blockType === 'mapBlock') ?? false

  return (
    <>
      {page.showTitle !== false && !hasMapBlock && (
        <h1 className="frontend-grid__title">{page.title}</h1>
      )}
      <RenderBlocks
        blocks={page.pageLayout}
        pageSlug={slug}
        startingPoint={{
          title: page.startTitle,
          latitude: page.startLatitude,
          longitude: page.startLongitude,
        }}
      />
    </>
  )
}
