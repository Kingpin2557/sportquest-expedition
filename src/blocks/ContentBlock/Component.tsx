import styles from './ContentBlock.module.css'
import Image from 'next/image'
import type { ContentBlock, Media } from '@/payload-types'

function isMediaObject(value: unknown): value is Media {
  return typeof value === 'object' && value !== null && 'url' in value
}

export function ContentBlock({ imageLeft, imageRight, Content }: ContentBlock) {
  const leftMedia = isMediaObject(imageLeft) ? imageLeft : null
  const rightMedia = isMediaObject(imageRight) ? imageRight : null

  return (
    <section className={styles.content}>
      <div className={styles.image}>
        {leftMedia?.url && (
          <Image
            src={leftMedia?.url}
            alt={leftMedia.alt ?? ''}
            width={leftMedia.width ?? 600}
            height={leftMedia.height ?? 400}
            loading="eager"
          />
        )}

        {rightMedia?.url && (
          <Image
            src={rightMedia?.url}
            alt={rightMedia.alt ?? ''}
            width={rightMedia.width ?? 600}
            height={rightMedia.height ?? 400}
            loading="eager"
          />
        )}
      </div>

      <p>{Content}</p>
    </section>
  )
}
