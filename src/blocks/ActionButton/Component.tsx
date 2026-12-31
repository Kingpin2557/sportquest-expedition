'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import type { ActionButton as ActionButtonProps } from '@/payload-types'
import styles from './ActionButton.module.css'

export function ActionButton({
  button,
  url,
  goBack,
  showIcon,
  icon,
  className,
}: ActionButtonProps & { className?: string }) {
  const router = useRouter()
  const iconMedia = typeof icon === 'object' ? icon : null
  const buttonClassName = `${styles.control} ${className ?? ''}`
  const content = (
    <>
      {showIcon && iconMedia?.url && (
        <Image src={iconMedia.url} alt="" width={32} height={32} className={styles.icon} />
      )}
      <span>{button}</span>
    </>
  )

  if (goBack) {
    return (
      <div className={`${styles.previousWrapper} ${className ?? ''}`}>
        <button
          type="button"
          className={`${styles.control} ${styles.previous}`}
          onClick={() => router.back()}
        >
          {content}
        </button>
      </div>
    )
  }

  if (!url?.trim()) return null
  const isExternal = /^https?:\/\//i.test(url)

  if (isExternal) {
    return (
      <a
        className={buttonClassName}
        href={url.toLocaleLowerCase()}
        rel="noopener noreferrer"
        target="_blank"
      >
        {content}
      </a>
    )
  }

  const href = url.startsWith('/') ? url : `/${url}`

  return (
    <Link className={buttonClassName} href={href}>
      {content}
    </Link>
  )
}
