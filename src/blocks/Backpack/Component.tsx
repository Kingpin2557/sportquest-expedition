'use client'

import Image from 'next/image'
import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import type { BackpackBlock } from '@/payload-types'
import { useEarnedHints } from '@/utilities/earnedHints'
import styles from './Backpack.module.css'

const subscribe = () => () => {}
const getClientSnapshot = () => true
const getServerSnapshot = () => false

export function Backpack({ image }: BackpackBlock) {
  // Wait for hydration before portaling outside the page grid (including map-only layouts).
  const mounted = useSyncExternalStore(subscribe, getClientSnapshot, getServerSnapshot)
  const earnedHints = useEarnedHints()
  const [isOpen, setIsOpen] = useState(false)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const dialogRef = useRef<HTMLDialogElement>(null)
  const dialogId = useId()
  const titleId = useId()

  useEffect(() => {
    if (!isOpen) return

    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previousOverflow
    }
  }, [isOpen])

  if (!mounted || typeof image !== 'object' || !image?.url) return null

  return createPortal(
    <>
      <button
        ref={buttonRef}
        type="button"
        className={styles.trigger}
        aria-label="Open de verdiende hints"
        aria-haspopup="dialog"
        aria-controls={dialogId}
        aria-expanded={isOpen}
        onClick={() => {
          dialogRef.current?.showModal()
          setIsOpen(true)
        }}
      >
        <Image
          src={image.url}
          alt={image.alt ?? ''}
          width={64}
          height={64}
          className={styles.image}
        />
      </button>
      <dialog
        ref={dialogRef}
        id={dialogId}
        className={styles.modal}
        aria-labelledby={titleId}
        onClose={() => {
          setIsOpen(false)
          buttonRef.current?.focus()
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) dialogRef.current?.close()
        }}
      >
        <div className={styles.panel}>
          <header className={styles.header}>
            <h2 id={titleId} className={styles.title}>
              De verdiende hints
            </h2>
            <button
              type="button"
              className={styles.close}
              aria-label="Sluit de verdiende hints"
              onClick={() => dialogRef.current?.close()}
            >
              <span aria-hidden="true">×</span>
            </button>
          </header>
          <div className={styles.content}>
            {earnedHints.length > 0 && (
              <ul className={styles.hints}>
                {earnedHints.map(({ challengeId, title, hint }) => (
                  <li key={challengeId} className={styles.hint}>
                    <h3 className={styles.hintTitle}>{title}</h3>
                    <p className={styles.hintText}>{hint}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </dialog>
    </>,
    document.body,
  )
}
