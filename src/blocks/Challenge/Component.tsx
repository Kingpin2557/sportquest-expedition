import Link from 'next/link'
import { RichText } from '@payloadcms/richtext-lexical/react'
import type { ChallengeBlock as ChallengeBlockProps } from '@/payload-types'

export function Challenge({ challenge, className }: ChallengeBlockProps & { className?: string }) {
  if (!challenge || typeof challenge !== 'object') {
    return null
  }

  return (
    <section className={className}>
      <h2>{challenge.title}</h2>
      {challenge.description && <RichText data={challenge.description} />}
      {/*{challenge.slug && <Link href={`/challenge/${challenge.slug}`}>View challenge</Link>}*/}
    </section>
  )
}

export default Challenge
