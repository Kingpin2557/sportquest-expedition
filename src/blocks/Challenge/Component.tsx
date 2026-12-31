import { RichText } from '@payloadcms/richtext-lexical/react'
import type { ChallengeBlock as ChallengeBlockProps } from '@/payload-types'
import { slugify } from '../../utilities/slugify'
import styles from './Challenge.module.css'

type Props = ChallengeBlockProps & {
  className?: string
  activeOpdracht?: string
}

export function Challenge({ challenge, className, activeOpdracht }: Props) {
  return (
    <>
      {challenge?.map((item) => {
        if (typeof item !== 'object' || item === null) return null
        if (activeOpdracht && slugify(item.title) !== activeOpdracht) return null

        return (
          <section
            key={item.id}
            data-block-type="challenge"
            className={`${styles.challenge} ${className ?? ''}`}
          >
            <h2 className={styles.title}>{item.title}</h2>
            {item.description && (
              <div
                className={styles.description}
                role="region"
                aria-label={`Beschrijving: ${item.title}`}
                tabIndex={0}
              >
                <RichText data={item.description} />
              </div>
            )}
          </section>
        )
      })}
    </>
  )
}

export default Challenge
