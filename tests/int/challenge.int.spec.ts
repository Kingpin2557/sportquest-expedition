import { createElement, type ComponentProps } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { Challenge } from '../../src/blocks/Challenge/Component'
import type { Challenge as ChallengeDocument } from '../../src/payload-types'

const makeChallenge = (id: number, title: string): ChallengeDocument => ({
  id,
  title,
  description: {
    root: {
      type: 'root',
      children: [],
      direction: null,
      format: '',
      indent: 0,
      version: 1,
    },
  },
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
})

const challenges = [makeChallenge(1, 'First Challenge'), makeChallenge(2, 'Second Challenge')]

function renderChallenge(props: Omit<ComponentProps<typeof Challenge>, 'blockType'>) {
  const container = document.createElement('div')
  container.innerHTML = renderToStaticMarkup(
    createElement(Challenge, {
      blockType: 'challengeBlock',
      ...props,
    }),
  )
  return container
}

describe('Challenge block', () => {
  it('renders every populated relationship and forwards the class name', () => {
    const container = renderChallenge({ challenge: challenges, className: 'challenge' })

    expect(Array.from(container.querySelectorAll('h2'), (heading) => heading.textContent)).toEqual([
      'First Challenge',
      'Second Challenge',
    ])
    expect(container.querySelector('section')?.classList.contains('challenge')).toBe(true)
    expect(container.querySelector('section')?.dataset.blockType).toBe('challenge')
  })

  it('keeps the description in a labelled keyboard-accessible region', () => {
    const container = renderChallenge({ challenge: [challenges[0]] })
    const description = container.querySelector<HTMLElement>('[role="region"]')

    expect(description?.getAttribute('aria-label')).toBe('Beschrijving: First Challenge')
    expect(description?.tabIndex).toBe(0)
    expect(description?.querySelector('.payload-richtext')).not.toBeNull()
  })

  it('skips unpopulated relationship IDs', () => {
    const container = renderChallenge({ challenge: [3, challenges[0]] })

    expect(container.querySelectorAll('h2')).toHaveLength(1)
    expect(container.querySelector('h2')?.textContent).toBe('First Challenge')
  })

  it('renders only the challenge matching the active opdracht slug', () => {
    const container = renderChallenge({
      challenge: challenges,
      activeOpdracht: 'second-challenge',
    })

    expect(container.querySelectorAll('h2')).toHaveLength(1)
    expect(container.querySelector('h2')?.textContent).toBe('Second Challenge')
  })

  it('renders nothing when no challenge matches', () => {
    const container = renderChallenge({ challenge: challenges, activeOpdracht: 'missing' })

    expect(container.innerHTML).toBe('')
  })

  it('renders nothing for an empty relationship list', () => {
    const container = renderChallenge({ challenge: [] })

    expect(container.innerHTML).toBe('')
  })
})
