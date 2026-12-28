import type { JSX } from 'react'
import { notFound } from 'next/navigation'
import { getPayload } from 'payload'
import config from '@payload-config'
import { RenderBlocks } from '@/blocks'

type PageProps = {
  params: Promise<{ slug: string }>
  searchParams: Promise<{ opdracht?: string | string[] }>
}

export default async function Page({ params, searchParams }: PageProps): Promise<JSX.Element> {
  const { slug } = await params
  const { opdracht } = await searchParams
  const isChallengePage = slug === 'opdracht' || slug === 'opdrachten'

  if (
    (isChallengePage || opdracht !== undefined) &&
    (typeof opdracht !== 'string' || opdracht.trim() === '')
  ) {
    notFound()
  }

  const activeOpdracht = typeof opdracht === 'string' ? opdracht : undefined
  const payload = await getPayload({ config })

  const result = await payload.find({
    collection: 'pages',
    where: {
      slug: { equals: slug },
    },
    limit: 1,
    depth: 2,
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
        activeOpdracht={activeOpdracht}
        startingPoint={{
          title: page.startTitle,
          latitude: page.startLatitude,
          longitude: page.startLongitude,
        }}
      />
    </>
  )
}
