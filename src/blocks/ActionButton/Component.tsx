import Link from 'next/link'
import type { ActionButton as ActionButtonProps } from '@/payload-types'

export function ActionButton({ button, url }: ActionButtonProps) {
  const isExternal = /^https?:\/\//i.test(url)

  if (isExternal) {
    return (
      <a href={url.toLocaleLowerCase()} rel="noopener noreferrer" target="_blank">
        {button}
      </a>
    )
  }

  const href = url.startsWith('/') ? url : `/${url}`

  return <Link href={href}>{button}</Link>
}
