'use client'

import Image from 'next/image'
import { useId, useState, type FormEvent } from 'react'
import type { Animal, AnimalSelectionFormBlock } from '@/payload-types'
import { addEarnedHint } from '@/utilities/earnedHints'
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
  const formId = useId()
  const headingId = `${formId}-heading`
  const counterId = `${formId}-counter`
  const feedbackId = `${formId}-feedback`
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

  function toggleAnimal(id: number) {
    setResult(null)
    setSelected((current) => {
      if (current.includes(id)) return current.filter((value) => value !== id)
      if (current.length >= correctCount) return current
      return [...current, id]
    })
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!canSubmit || !activeChallenge || !hint) return

    const isCorrect = selected.every((id) => correctIds.has(id))
    if (isCorrect) {
      addEarnedHint({ challengeId: activeChallenge.id, title: activeChallenge.title, hint })
    }
    setResult(isCorrect ? 'success' : 'error')
  }

  return (
    <form
      className={`${styles.form} ${className ?? ''}`}
      aria-labelledby={headingId}
      onSubmit={handleSubmit}
    >
      <header className={styles.header}>
        <h2 id={headingId} className={styles.heading}>
          {heading}
        </h2>
        <span id={counterId} className={styles.counter} role="status" aria-atomic="true">
          <strong>
            {selected.length}/{correctCount}
          </strong>{' '}
          geselecteerd
        </span>
      </header>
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
                        width={160}
                        height={140}
                        sizes="(max-width: 480px) 28vw, 130px"
                        className={styles.image}
                      />
                    )}
                  </span>
                  <span className={styles.name}>{animal.name}</span>
                  <span className={styles.checkmark} aria-hidden="true">
                    ✓
                  </span>
                </span>
              </label>
            )
          })}
        </div>
      </fieldset>
      <button
        type="submit"
        className={styles.submit}
        disabled={!canSubmit}
        aria-describedby={result || !isConfigured ? feedbackId : undefined}
      >
        {submitLabel}
      </button>
      <p
        id={feedbackId}
        className={styles.feedback}
        data-result={result ?? undefined}
        role="status"
        aria-atomic="true"
      >
        {!isConfigured
          ? 'Dit formulier is nog niet beschikbaar.'
          : result === 'success'
            ? successMessage
            : result === 'error'
              ? errorMessage
              : ''}
      </p>
    </form>
  )
}
