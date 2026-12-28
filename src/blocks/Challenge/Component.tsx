import { RichText } from '@payloadcms/richtext-lexical/react'
import type { ChallengeBlock as ChallengeBlockProps } from '@/payload-types'
import { slugify } from '../../utilities/slugify'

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
          <section key={item.id} className={className}>
            <h2>{item.title}</h2>
            {item.description && <RichText data={item.description} />}
          </section>
        )
      })}
    </>
  )
}

export default Challenge
