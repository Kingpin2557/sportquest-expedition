import { beforeEach, describe, expect, it, vi } from 'vitest'

const { find, getPayload, notFound } = vi.hoisted(() => ({
  find: vi.fn(),
  getPayload: vi.fn(),
  notFound: vi.fn((): never => {
    throw new Error('NEXT_NOT_FOUND')
  }),
}))

vi.mock('next/navigation', () => ({ notFound }))
vi.mock('payload', () => ({ getPayload }))
vi.mock('@payload-config', () => ({ default: {} }))
vi.mock('@/blocks', () => ({ RenderBlocks: () => null }))

import Page from '../../src/app/(frontend)/[slug]/page'

function renderPage(slug: string, opdracht?: string | string[]) {
  return Page({
    params: Promise.resolve({ slug }),
    searchParams: Promise.resolve(opdracht === undefined ? {} : { opdracht }),
  })
}

beforeEach(() => {
  vi.clearAllMocks()
  getPayload.mockResolvedValue({ find })
  find.mockResolvedValue({ docs: [{ title: 'Page', pageLayout: [] }] })
})

describe('Challenge page query validation', () => {
  it.each(['opdracht', 'opdrachten'])('returns 404 for /%s without a query', async (slug) => {
    await expect(renderPage(slug)).rejects.toThrow('NEXT_NOT_FOUND')
    expect(getPayload).not.toHaveBeenCalled()
  })

  it.each([{ opdracht: '' }, { opdracht: '   ' }, { opdracht: ['first', 'second'] }])(
    'returns 404 for an invalid opdracht value $opdracht',
    async ({ opdracht }) => {
      await expect(renderPage('opdrachten', opdracht)).rejects.toThrow('NEXT_NOT_FOUND')
      expect(getPayload).not.toHaveBeenCalled()
    },
  )

  it('returns 404 for an empty opdracht query on another page', async () => {
    await expect(renderPage('welkom', '')).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it('allows a challenge page with a non-empty opdracht query', async () => {
    await expect(renderPage('opdrachten', 'first-challenge')).resolves.toBeTruthy()
    expect(notFound).not.toHaveBeenCalled()
    expect(find).toHaveBeenCalledOnce()
  })

  it('allows other pages without an opdracht query', async () => {
    await expect(renderPage('welkom')).resolves.toBeTruthy()
    expect(notFound).not.toHaveBeenCalled()
  })
})
