import Link from 'next/link'
import type { ActionButton as ActionButtonProps } from '@/payload-types'

export function ActionButton({
  button,
  url,
  className,
}: ActionButtonProps & { className?: string }) {
  const isExternal = /^https?:\/\//i.test(url)

  if (isExternal) {
    return (
      <a
        className={className}
        href={url.toLocaleLowerCase()}
        rel="noopener noreferrer"
        target="_blank"
      >
        {button}
      </a>
    )
  }

  const href = url.startsWith('/') ? url : `/${url}`

  return (
    <Link className={className} href={href}>
      {button}
    </Link>
  )
}
