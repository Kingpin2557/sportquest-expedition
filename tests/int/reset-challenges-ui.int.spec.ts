import { act, createElement, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import ResetChallenges from '../../src/components/ResetChallenges/ResetChallenges'

const admin = vi.hoisted(() => ({
  user: { id: 1, collection: 'users' } as { id: number; collection: string } | null,
  modified: false,
  processing: false,
  backgroundProcessing: false,
  initializing: false,
  disabled: false,
  setDisabled: vi.fn(),
  api: '/api',
}))

vi.mock('@payloadcms/ui', () => ({
  Button: ({
    children,
    buttonStyle: _style,
    ...props
  }: ButtonHTMLAttributes<HTMLButtonElement> & { buttonStyle?: string; children?: ReactNode }) =>
    createElement('button', props, children),
  useAuth: () => ({ user: admin.user }),
  useConfig: () => ({ config: { routes: { api: admin.api } } }),
  useForm: () => ({ disabled: admin.disabled, setDisabled: admin.setDisabled }),
  useFormModified: () => admin.modified,
  useFormProcessing: () => admin.processing,
  useFormBackgroundProcessing: () => admin.backgroundProcessing,
  useFormInitializing: () => admin.initializing,
}))

const fetchMock = vi.fn()
const reload = vi.fn()
let container: HTMLDivElement
let root: Root

function response(body: unknown, status = 200) {
  return { ok: status >= 200 && status < 300, status, json: async () => body }
}

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

function renderUI() {
  act(() => root.render(createElement(ResetChallenges)))
}

function button(name: string) {
  const result = [...container.querySelectorAll('button')].find((node) => node.textContent === name)
  if (!result) throw new Error(`Missing button: ${name}`)
  return result
}

function click(name: string) {
  act(() => button(name).click())
}

async function confirmReset() {
  click('Reset all challenges')
  await act(async () => button('Yes, reset all challenges').click())
}

function alertText() {
  return container.querySelector('[role="alert"]')?.textContent
}

beforeEach(() => {
  vi.clearAllMocks()
  admin.user = { id: 1, collection: 'users' }
  admin.modified = false
  admin.processing = false
  admin.backgroundProcessing = false
  admin.initializing = false
  admin.disabled = false
  admin.api = '/api'
  admin.setDisabled.mockImplementation((disabled: boolean) => {
    admin.disabled = disabled
  })
  fetchMock.mockReset()
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('fetch', fetchMock)
  // jsdom's native Location is non-configurable; replace only the window view used by the component.
  vi.stubGlobal(
    'window',
    new Proxy(window, {
      get(target, property) {
        return property === 'location' ? { reload } : Reflect.get(target, property, target)
      },
    }),
  )
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
  vi.unstubAllGlobals()
})

describe('ResetChallenges admin UI', () => {
  it('warns about every global effect and requires explicit confirmation and supports cancellation', () => {
    renderUI()
    expect(container.textContent).toContain(
      'all Challenges have Solved unchecked and Solved At cleared',
    )
    expect(container.textContent).toContain(
      'Backpack is emptied, and De volgorde becomes active again',
    )
    expect(container.textContent).toContain('This cannot be undone')
    expect(fetchMock).not.toHaveBeenCalled()
    expect(button('Reset all challenges').type).toBe('button')
    click('Reset all challenges')
    expect(container.querySelector('[role="group"]')?.getAttribute('aria-label')).toBe(
      'Confirm global challenge reset',
    )
    expect(button('Yes, reset all challenges').type).toBe('button')
    expect(button('Cancel').type).toBe('button')
    expect(fetchMock).not.toHaveBeenCalled()
    click('Cancel')
    expect(container.querySelector('[role="group"]')).toBeNull()
    expect(fetchMock).not.toHaveBeenCalled()
    expect(admin.setDisabled).not.toHaveBeenCalled()
  })

  it.each([null, { id: 1, collection: 'players' }])('hides reset for non-admin user %j', (user) => {
    admin.user = user
    renderUI()
    expect(container.textContent).toBe('')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('blocks reset for unsaved edits and enables confirmation after they are saved or discarded', () => {
    admin.modified = true
    renderUI()
    expect(button('Reset all challenges').disabled).toBe(true)
    expect(container.querySelector('[role="status"]')?.textContent).toMatch(
      /Save or discard unsaved changes/,
    )
    click('Reset all challenges')
    expect(container.querySelector('[role="group"]')).toBeNull()
    admin.modified = false
    renderUI()
    expect(button('Reset all challenges').disabled).toBe(false)
    click('Reset all challenges')
    expect(button('Yes, reset all challenges').disabled).toBe(false)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('rechecks unsaved edits introduced after opening confirmation', () => {
    renderUI()
    click('Reset all challenges')
    admin.modified = true
    renderUI()
    expect(button('Yes, reset all challenges').disabled).toBe(true)
    click('Yes, reset all challenges')
    expect(fetchMock).not.toHaveBeenCalled()
    expect(reload).not.toHaveBeenCalled()
    click('Cancel')
    expect(button('Reset all challenges').disabled).toBe(true)
  })

  it.each(['processing', 'backgroundProcessing', 'initializing', 'disabled'] as const)(
    'blocks reset while the current form is %s',
    (state) => {
      admin[state] = true
      renderUI()
      expect(button('Reset all challenges').disabled).toBe(true)
      click('Reset all challenges')
      expect(fetchMock).not.toHaveBeenCalled()
    },
  )

  it('posts confirmed JSON once, locks the form, and reloads only after verified success', async () => {
    const request = deferred<ReturnType<typeof response>>()
    fetchMock.mockReturnValue(request.promise)
    renderUI()
    click('Reset all challenges')
    const confirm = button('Yes, reset all challenges')
    act(() => {
      confirm.click()
      confirm.click()
    })
    expect(fetchMock).toHaveBeenCalledExactlyOnceWith('/api/challenges/reset-progress', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ confirm: true }),
    })
    expect(admin.setDisabled).toHaveBeenCalledWith(true)
    expect(button('Resetting challenges…').disabled).toBe(true)
    expect(button('Cancel').disabled).toBe(true)
    expect(reload).not.toHaveBeenCalled()
    await act(async () => request.resolve(response({ success: true, resetCount: 8 })))
    expect(reload).toHaveBeenCalledOnce()
    expect(container.querySelector('[role="status"]')?.textContent).toMatch(/8 challenges reset/)
    expect(container.textContent).not.toContain('Yes, reset all challenges')
    expect(admin.setDisabled).not.toHaveBeenCalledWith(false)
  })

  it('supports a zero-count success and the configured API route', async () => {
    admin.api = '/custom-api'
    fetchMock.mockResolvedValue(response({ success: true, resetCount: 0 }))
    renderUI()
    await confirmReset()
    expect(reload).toHaveBeenCalledOnce()
    expect(fetchMock.mock.calls[0][0]).toBe('/custom-api/challenges/reset-progress')
    expect(container.querySelector('[role="status"]')?.textContent).toMatch(/0 challenges reset/)
  })

  it.each([401, 403])(
    'shows an authentication error for HTTP %i without refreshing',
    async (status) => {
      fetchMock.mockResolvedValue(response({}, status))
      renderUI()
      await confirmReset()
      expect(alertText()).toMatch(/Sign in as an administrator/)
      expect(button('Retry reset').disabled).toBe(false)
      expect(admin.setDisabled).toHaveBeenLastCalledWith(false)
      expect(reload).not.toHaveBeenCalled()
    },
  )

  it('shows server errors as plain text and permits cancellation after an error', async () => {
    fetchMock.mockResolvedValue(response({ error: '<b>Reset denied</b>' }, 403))
    renderUI()
    await confirmReset()
    expect(alertText()).toBe('<b>Reset denied</b>')
    expect(container.querySelector('b')).toBeNull()
    click('Cancel')
    expect(alertText()).toBeUndefined()
    expect(button('Reset all challenges').disabled).toBe(false)
    expect(reload).not.toHaveBeenCalled()
  })

  it('shows network errors, unlocks the form, and permits retry', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('Network unavailable'))
    fetchMock.mockResolvedValueOnce(response({ success: true, resetCount: 3 }))
    renderUI()
    await confirmReset()
    expect(alertText()).toBe('Network unavailable')
    expect(admin.disabled).toBe(false)
    expect(reload).not.toHaveBeenCalled()
    await act(async () => button('Retry reset').click())
    expect(reload).toHaveBeenCalledOnce()
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(alertText()).toBeUndefined()
  })

  it.each([
    null,
    { success: false, resetCount: 2 },
    { success: true },
    { success: true, resetCount: -1 },
    { success: true, resetCount: 1.5 },
    { success: true, resetCount: '2' },
  ])('never reloads an unconfirmed HTTP success response: %j', async (body) => {
    fetchMock.mockResolvedValue(response(body))
    renderUI()
    await confirmReset()
    expect(alertText()).toMatch(/server did not confirm/)
    expect(admin.disabled).toBe(false)
    expect(reload).not.toHaveBeenCalled()
  })

  it('handles a non-JSON server failure with a useful retry state', async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      status: 500,
      json: async () => {
        throw new SyntaxError()
      },
    })
    renderUI()
    await confirmReset()
    expect(alertText()).toMatch(/Could not reset challenges/)
    expect(button('Retry reset').disabled).toBe(false)
    expect(reload).not.toHaveBeenCalled()
  })

  it('does not automatically discard edits introduced programmatically while reset was pending', async () => {
    const request = deferred<ReturnType<typeof response>>()
    fetchMock.mockReturnValue(request.promise)
    renderUI()
    click('Reset all challenges')
    click('Yes, reset all challenges')
    admin.modified = true
    renderUI()
    await act(async () => request.resolve(response({ success: true, resetCount: 4 })))
    expect(reload).not.toHaveBeenCalled()
    expect(alertText()).toMatch(/Copy any draft text/)
    expect(admin.disabled).toBe(true)
    click('Discard unsaved edits and reload')
    expect(reload).toHaveBeenCalledOnce()
    expect(fetchMock).toHaveBeenCalledOnce()
  })
})
