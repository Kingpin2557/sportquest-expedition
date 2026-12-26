import { RichText } from '@payloadcms/richtext-lexical/react'
import type { ChallengeBlock as ChallengeBlockProps } from '@/payload-types'
import { slugify } from '../../utilities/slugify'

export function Challenge(
  query: string,
  challenge: ChallengeBlockProps & { className?: string; activeOpdracht?: string },
) {
  if (!challenge || typeof challenge !== 'object') {
    return null
  }

  const slug = slugify(query)
  if (activeOpdracht && slug !== activeOpdracht) {
    return null
  }

  return (
    <section className={className}>
      <h2>{challenge.title}</h2>
      {challenge.description && <RichText data={challenge.description} />}
    </section>
  )
}

export default Challenge
