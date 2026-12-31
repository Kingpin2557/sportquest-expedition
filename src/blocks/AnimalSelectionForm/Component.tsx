'use client'

import Image from 'next/image'
import { useId, useRef, useState, type FormEvent } from 'react'
import type { Animal, AnimalSelectionFormBlock } from '@/payload-types'
import { refreshEarnedHints } from '@/utilities/earnedHints'
import { recordChallengeSolved } from '@/utilities/recordChallengeSolved'
import styles from './AnimalSelectionForm.module.css'

type Props = AnimalSelectionFormBlock & {
  className?: string
}

export function AnimalSelectionForm({
  heading,
  animals,
  challenge,
  submitLabel,
  successMessage,
  errorMessage,
  className,
}: Props) {
  const [selected, setSelected] = useState<number[]>([])
  const [result, setResult] = useState<'success' | 'error' | null>(null)
  const [syncFailed, setSyncFailed] = useState(false)
  const [isPending, setIsPending] = useState(false)
  const submitting = useRef(false)
  const submissionVersion = useRef(0)
  const formId = useId()
  const headingId = `${formId}-heading`
  const counterId = `${formId}-counter`

  const displayAnimals = Array.from(
    new Map(
      animals
        .filter((animal): animal is Animal => typeof animal === 'object' && animal !== null)
        .map((animal) => [animal.id, animal]),
    ).values(),
  )
  const activeChallenge = typeof challenge === 'object' ? challenge : null
  const correctIds = new Set(
    activeChallenge?.correctAnimals?.map((animal) =>
      typeof animal === 'number' ? animal : animal.id,
    ) ?? [],
  )
  const correctCount = correctIds.size
  const hint = activeChallenge?.hint?.trim()
  const isConfigured = Boolean(
    activeChallenge &&
    hint &&
    correctCount > 0 &&
    [...correctIds].every((id) => displayAnimals.some((animal) => animal.id === id)),
  )
  const canSubmit = isConfigured && selected.length === correctCount
  const headingText = !isConfigured
    ? 'Dit formulier is nog niet beschikbaar.'
    : result === 'success'
      ? successMessage
      : result === 'error'
        ? errorMessage
        : heading

  function toggleAnimal(id: number) {
    submissionVersion.current += 1
    setSyncFailed(false)
    setResult(null)
    setSelected((current) => {
      if (current.includes(id)) return current.filter((value) => value !== id)
      if (current.length >= correctCount) return current
      return [...current, id]
    })
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting.current || !canSubmit || !activeChallenge || !hint) return

    const version = ++submissionVersion.current
    setSyncFailed(false)
    if (!selected.every((id) => correctIds.has(id))) {
      setResult('error')
      return
    }

    submitting.current = true
    setIsPending(true)
    setResult(null)
    try {
      const recorded = await recordChallengeSolved(activeChallenge.id, selected)
      if (!recorded) {
        if (submissionVersion.current === version) setSyncFailed(true)
        return
      }

      // A saved answer must refresh shared state even if the selection has since changed.
      await refreshEarnedHints()
      if (submissionVersion.current === version) setResult('success')
    } catch {
      if (submissionVersion.current === version) setSyncFailed(true)
    } finally {
      submitting.current = false
      setIsPending(false)
    }
  }

  return (
    <form
      data-block-type="animal-selection-form"
      data-result={result ?? undefined}
      className={`${styles.form} ${className ?? ''}`}
      aria-labelledby={headingId}
      aria-busy={isPending}
      onSubmit={handleSubmit}
    >
      <header className={styles.header}>
        <h2
          id={headingId}
          className={styles.heading}
          data-result={result ?? undefined}
          aria-live="polite"
          aria-atomic="true"
        >
          {headingText}
        </h2>
        <span id={counterId} className={styles.counter} role="status" aria-atomic="true">
          <strong>
            {selected.length}/{correctCount}
          </strong>{' '}
          geselecteerd
        </span>
      </header>
      {syncFailed && (
        <small className={styles.syncWarning} role="status">
          Je antwoord kon niet met je rugzak worden gesynchroniseerd. Dien opnieuw in om dit nog
          eens te proberen.
        </small>
      )}
      <fieldset
        className={styles.fieldset}
        aria-labelledby={headingId}
        aria-describedby={counterId}
      >
        <div className={styles.grid}>
          {displayAnimals.map((animal) => {
            const checked = selected.includes(animal.id)
            const image = typeof animal.image === 'object' ? animal.image : null

            return (
              <label key={animal.id} className={styles.option}>
                <input
                  type="checkbox"
                  name="animals"
                  value={animal.id}
                  className={styles.checkbox}
                  checked={checked}
                  disabled={!isConfigured || (!checked && selected.length >= correctCount)}
                  onChange={() => toggleAnimal(animal.id)}
                />
                <span className={styles.card}>
                  <span className={styles.artwork}>
                    {image?.url && (
                      <Image
                        src={image.url}
                        alt=""
                        width={96}
                        height={96}
                        sizes="64px"
                        className={styles.image}
                      />
                    )}
                  </span>
                  <span className={styles.name}>{animal.name}</span>
                  {checked && result && (
                    <span className={styles.resultIcon} aria-hidden="true">
                      {result === 'success' ? '✓' : '×'}
                    </span>
                  )}
                </span>
              </label>
            )
          })}
        </div>
      </fieldset>
      <button
        type="submit"
        className={styles.submit}
        disabled={!canSubmit || isPending}
        aria-describedby={result || !isConfigured ? headingId : undefined}
      >
        {submitLabel}
      </button>
    </form>
  )
}
