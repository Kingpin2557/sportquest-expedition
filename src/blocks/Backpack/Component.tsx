'use client'

import Image from 'next/image'
import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import type { BackpackBlock } from '@/payload-types'
import { refreshEarnedHints, useBackpack } from '@/utilities/earnedHints'
import styles from './Backpack.module.css'

const subscribe = () => () => {}
const getClientSnapshot = () => true
const getServerSnapshot = () => false

export function Backpack({ image }: BackpackBlock) {
  // Wait for hydration before portaling outside the page grid (including map-only layouts).
  const mounted = useSyncExternalStore(subscribe, getClientSnapshot, getServerSnapshot)
  const { hints: earnedHints, loading, error } = useBackpack()
  const [isOpen, setIsOpen] = useState(false)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const dialogRef = useRef<HTMLDialogElement>(null)
  const dialogId = useId()
  const titleId = useId()
  const countId = useId()
  const hintCount = earnedHints.length

  useEffect(() => {
    if (!isOpen) return

    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previousOverflow
    }
  }, [isOpen])

  useEffect(() => {
    if (isOpen) void refreshEarnedHints().catch(() => {})
  }, [isOpen])

  if (!mounted || typeof image !== 'object' || !image?.url) return null

  return createPortal(
    <>
      <button
        ref={buttonRef}
        type="button"
        className={styles.trigger}
        aria-label="Open de verdiende hints"
        aria-describedby={countId}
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
        {hintCount > 0 && (
          <span className={styles.badge} aria-hidden="true">
            {hintCount}
          </span>
        )}
      </button>
      <span
        id={countId}
        className={styles.srOnly}
        role="status"
        aria-live="polite"
        aria-atomic="true"
      >
        {hintCount === 1 ? '1 verdiende hint' : `${hintCount} verdiende hints`}
      </span>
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
          <div className={styles.content} aria-busy={loading}>
            {loading && <p role="status">Hints laden…</p>}
            {error && (
              <div role="alert">
                <p>{error}</p>
                <button
                  type="button"
                  className={styles.retry}
                  disabled={loading}
                  onClick={() => void refreshEarnedHints().catch(() => {})}
                >
                  Opnieuw proberen
                </button>
              </div>
            )}
            {!loading && !error && earnedHints.length === 0 && (
              <p>Er zijn nog geen hints verdiend.</p>
            )}
            {earnedHints.length > 0 && (
              <ul className={styles.hints}>
                {earnedHints.map(({ challengeId, title, hint, image: hintImage }) => (
                  <li key={challengeId} className={styles.hint}>
                    {hintImage && (
                      <Image
                        src={hintImage.url}
                        alt={hintImage.alt}
                        width={64}
                        height={64}
                        className={styles.hintImage}
                      />
                    )}
                    <div className={styles.hintBody}>
                      <h3 className={styles.hintTitle}>{title}</h3>
                      <p className={styles.hintText}>{hint}</p>
                    </div>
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
