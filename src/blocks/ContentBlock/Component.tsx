import Image from 'next/image'
import type { ContentBlock as ContentBlockType, Media } from '@/payload-types'

function isMediaObject(value: unknown): value is Media {
  return typeof value === 'object' && value !== null && 'url' in value
}

export function ContentBlock({ imageLeft, imageRight, Content }: ContentBlockType) {
  const leftMedia = isMediaObject(imageLeft) ? imageLeft : null
  const rightMedia = isMediaObject(imageRight) ? imageRight : null

  return (
    <section>
      {leftMedia?.url && (
        <Image
          src={leftMedia?.url}
          alt={leftMedia.alt ?? ''}
          width={leftMedia.width ?? 600}
          height={leftMedia.height ?? 400}
        />
      )}

      {rightMedia?.url && (
        <Image
          src={rightMedia?.url}
          alt={rightMedia.alt ?? ''}
          width={rightMedia.width ?? 600}
          height={rightMedia.height ?? 400}
        />
      )}

      <p>{Content}</p>
    </section>
  )
}
