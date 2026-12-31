import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Challenge, MapBlock as MapBlockType, Media } from '../../src/payload-types'
import { MapBlock } from '../../src/blocks/MapBlock/Component'
import { isValidLocation } from '../../src/blocks/MapBlock/liveLocation'
import styles from '../../src/blocks/MapBlock/MapBlock.module.css'

const mocks = vi.hoisted(() => {
  class FakeMap {
    options: Record<string, unknown>
    addControl = vi.fn()
    removeControl = vi.fn()
    remove = vi.fn()
    constructor(options: Record<string, unknown>) {
      this.options = options
      maps.push(this)
    }
  }
  class FakeControl {
    options: Record<string, unknown>
    listeners = new globalThis.Map<string, Set<(event: unknown) => void>>()
    on = vi.fn((name: string, handler: (event: unknown) => void) => {
      if (!this.listeners.has(name)) this.listeners.set(name, new Set())
      this.listeners.get(name)!.add(handler)
      return this
    })
    off = vi.fn((name: string, handler: (event: unknown) => void) => {
      this.listeners.get(name)?.delete(handler)
      return this
    })
    emit(name: string, event: unknown = {}) {
      this.listeners.get(name)?.forEach((handler) => handler(event))
    }
    constructor(options: Record<string, unknown>) {
      this.options = options
      controls.push(this)
    }
  }
  class FakeMarker {
    options: { element: HTMLElement }
    setLngLat = vi.fn((_coordinates: [number, number]) => this)
    addTo = vi.fn((_map: unknown) => this)
    remove = vi.fn()
    constructor(options: { element: HTMLElement }) {
      this.options = options
      markers.push(this)
    }
  }
  const maps: FakeMap[] = []
  const controls: FakeControl[] = []
  const markers: FakeMarker[] = []
  const router = { push: vi.fn() }
  return { FakeMap, FakeControl, FakeMarker, maps, controls, markers, router }
})

vi.mock('maplibre-gl', () => ({
  Map: mocks.FakeMap,
  Marker: mocks.FakeMarker,
  GeolocateControl: mocks.FakeControl,
  setWorkerUrl: vi.fn(),
}))
vi.mock('next/navigation', () => ({ useRouter: () => mocks.router }))

const image: Media = {
  id: 1,
  url: '/api/media/file/conductor.png',
  alt: 'Conducteur',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
}
const liveImage: Media = { ...image, id: 2, url: '/api/media/file/walker.png', alt: 'Wandelaar' }
const challenge: Challenge = {
  id: 3,
  title: 'Vind de vriendjes',
  latitude: 51.05,
  longitude: 3.73,
  description: {
    root: { type: 'root', children: [], direction: null, format: '', indent: 0, version: 1 },
  },
  createdAt: image.createdAt,
  updatedAt: image.updatedAt,
}
const block: MapBlockType = {
  blockType: 'mapBlock',
  selectedChallenges: [challenge],
  startMarkerImage: image,
  challengeMarkerImage: image,
  locationMarkerImage: liveImage,
}
const startingPoint = { title: 'Start', latitude: 51.054, longitude: 3.725 }
let container: HTMLDivElement
let root: Root | undefined

function renderMap(overrides: Partial<MapBlockType> = {}, start = startingPoint) {
  act(() => root!.render(createElement(MapBlock, { ...block, ...overrides, startingPoint: start })))
  return mocks.controls.at(-1)!
}
function position(timestamp = 100, latitude = 51.056, longitude = 3.726, accuracy = 8.2) {
  return { timestamp, coords: { latitude, longitude, accuracy } }
}
function status() {
  return container.querySelector('[role="status"]')!.textContent
}

beforeEach(() => {
  vi.clearAllMocks()
  mocks.maps.length = 0
  mocks.controls.length = 0
  mocks.markers.length = 0
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('isSecureContext', true)
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false }))
  vi.stubGlobal('navigator', {
    userAgent: 'test',
    geolocation: { watchPosition: vi.fn(), clearWatch: vi.fn() },
  })
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root?.unmount())
  root = undefined
  container.remove()
  vi.unstubAllGlobals()
})

describe('MapBlock live location', () => {
  it('adds an opt-in high-accuracy tracking control without requesting location automatically', () => {
    const control = renderMap()
    expect(control.options).toMatchObject({
      trackUserLocation: true,
      showUserLocation: false,
      positionOptions: { enableHighAccuracy: true, maximumAge: 0, timeout: 15_000 },
      fitBoundsOptions: { maxZoom: 16, duration: 700 },
    })
    expect(mocks.maps[0].addControl).toHaveBeenCalledWith(control, 'top-right')
    expect(navigator.geolocation.watchPosition).not.toHaveBeenCalled()
    expect(mocks.markers).toHaveLength(2)
    expect(status()).toContain('Tik op de locatieknop')
  })

  it('uses the separate upload in a green live marker and updates that same marker as the device moves', () => {
    const control = renderMap()
    act(() => control.emit('trackuserlocationstart'))
    expect(status()).toContain('Je locatie wordt gezocht')
    act(() => control.emit('geolocate', position()))
    const marker = mocks.markers.at(-1)!
    expect(mocks.markers).toHaveLength(3)
    expect(marker.options.element.classList.contains(styles.locationMarker)).toBe(true)
    expect(marker.options.element.querySelector('img')?.getAttribute('src')).toBe(liveImage.url)
    expect(marker.options.element.querySelector(`.${styles.markerFrameStart}`)).not.toBeNull()
    expect(marker.options.element.getAttribute('aria-label')).toBe('Je huidige locatie')
    expect(marker.setLngLat).toHaveBeenLastCalledWith([3.726, 51.056])
    expect(status()).toBe('De kaart volgt je live locatie.')
    expect(container.querySelector('small')?.textContent).toContain('±8 m')
    act(() => control.emit('geolocate', position(200, 51.057, 3.727, 5)))
    expect(mocks.markers).toHaveLength(3)
    expect(marker.setLngLat).toHaveBeenLastCalledWith([3.727, 51.057])
    expect(container.querySelector('small')?.textContent).toContain('±5 m')
  })

  it.each([undefined, null, liveImage.id, { ...liveImage, url: null }])(
    'keeps live tracking usable with a green fallback when the image is unresolved (%j)',
    (locationMarkerImage) => {
      const control = renderMap({ locationMarkerImage })
      act(() => control.emit('geolocate', position()))
      const element = mocks.markers.at(-1)!.options.element
      expect(element.querySelector('img')).toBeNull()
      expect(element.querySelector(`.${styles.locationDot}`)).not.toBeNull()
      expect(element.querySelector(`.${styles.markerFrameStart}`)).not.toBeNull()
    },
  )

  it('keeps updating after panning away and supports resuming camera-follow mode', () => {
    const control = renderMap()
    act(() => {
      control.emit('trackuserlocationstart')
      control.emit('geolocate', position())
      control.emit('trackuserlocationend')
      control.emit('userlocationlostfocus')
      control.emit('geolocate', position(200, 51.06, 3.74))
    })
    expect(status()).toContain('Je locatie wordt live bijgewerkt')
    expect(mocks.markers.at(-1)!.setLngLat).toHaveBeenLastCalledWith([3.74, 51.06])
    expect(mocks.markers.at(-1)!.options.element.dataset.stale).toBe('false')
    act(() => control.emit('trackuserlocationstart'))
    expect(status()).toBe('De kaart volgt je live locatie.')
  })

  it('marks the last known location as stale when tracking is switched off', () => {
    const control = renderMap()
    act(() => {
      control.emit('geolocate', position())
      control.emit('trackuserlocationend')
    })
    expect(status()).toContain('Je laatste locatie blijft zichtbaar')
    expect(mocks.markers.at(-1)!.options.element.dataset.stale).toBe('true')
  })

  it.each([
    { code: 1, message: 'Locatietoegang geweigerd' },
    { code: 2, message: 'Je locatie is tijdelijk niet beschikbaar' },
    { code: 3, message: 'Nog geen GPS-signaal' },
  ])('explains location errors and marks an existing fix stale ($code)', ({ code, message }) => {
    const control = renderMap()
    act(() => {
      control.emit('geolocate', position())
      control.emit('error', { code })
    })
    expect(status()).toContain(message)
    expect(mocks.markers.at(-1)!.options.element.dataset.stale).toBe('true')
    act(() => control.emit('geolocate', position(200)))
    expect(mocks.markers.at(-1)!.options.element.dataset.stale).toBe('false')
  })

  it.each([
    { secure: false, geolocation: {}, message: 'HTTPS' },
    { secure: true, geolocation: undefined, message: 'ondersteunt geen locatiebepaling' },
  ])('explains unavailable browser support ($message)', ({ secure, geolocation, message }) => {
    vi.stubGlobal('isSecureContext', secure)
    vi.stubGlobal('navigator', { geolocation })
    renderMap()
    expect(mocks.controls).toHaveLength(0)
    expect(status()).toContain(message)
    expect(mocks.maps).toHaveLength(1)
  })

  it('explains a previously denied permission even when the browser disables the location button', async () => {
    vi.stubGlobal('navigator', {
      geolocation: { watchPosition: vi.fn(), clearWatch: vi.fn() },
      permissions: { query: vi.fn().mockResolvedValue({ state: 'denied' }) },
    })
    await act(async () => {
      renderMap()
    })
    expect(status()).toContain('Locatietoegang geweigerd')
    expect(navigator.geolocation.watchPosition).not.toHaveBeenCalled()
  })

  it('ignores invalid or out-of-order fixes instead of moving the marker backwards', () => {
    const control = renderMap()
    act(() => {
      control.emit('geolocate', position(200))
      control.emit('geolocate', position(100, 51.05, 3.72))
      control.emit('geolocate', position(300, NaN, 3.72))
      control.emit('geolocate', position(300, 91, 3.72))
      control.emit('geolocate', position(300, 51.05, 181))
    })
    expect(mocks.markers.at(-1)!.setLngLat).toHaveBeenCalledTimes(1)
  })

  it('cleans up the location control and marker before removing the map', () => {
    const control = renderMap()
    act(() => control.emit('geolocate', position()))
    const marker = mocks.markers.at(-1)!
    act(() => root!.unmount())
    root = undefined
    expect(control.off).toHaveBeenCalledTimes(5)
    expect(marker.remove).toHaveBeenCalledOnce()
    expect(mocks.maps[0].removeControl).toHaveBeenCalledExactlyOnceWith(control)
    expect(mocks.maps[0].remove).toHaveBeenCalledOnce()
    control.emit('geolocate', position(200))
    expect(marker.setLngLat).toHaveBeenCalledTimes(1)
  })

  it('can track on a map without configured route locations or old marker uploads', () => {
    const control = renderMap(
      { selectedChallenges: [], startMarkerImage: 1, challengeMarkerImage: 1 },
      { title: 'Start', latitude: NaN, longitude: NaN },
    )
    expect(mocks.maps[0].options.center).toEqual([0, 0])
    act(() => control.emit('geolocate', position()))
    expect(mocks.markers).toHaveLength(1)
  })

  it('highlights the fixed-route target with a label and moves the highlight without restarting GPS', async () => {
    const route = [
      { ...challenge, id: 11, title: 'De volgorde' },
      { ...challenge, id: 22, title: 'De Afstand' },
      { ...challenge, id: 33, title: 'De bestemming' },
    ]
    await act(async () => {
      renderMap({ selectedChallenges: route })
    })
    const first = mocks.markers[1].options.element
    const second = mocks.markers[2].options.element
    expect(first.classList.contains(styles.activeMarker)).toBe(true)
    expect(first.querySelector(`.${styles.activeLabel}`)?.textContent).toBe('Actieve opdracht')
    expect(first.getAttribute('aria-current')).toBe('step')
    expect(first.getAttribute('aria-label')).toContain('actieve opdracht')
    expect(second.classList.contains(styles.activeMarker)).toBe(false)
    act(() => mocks.controls[0].emit('geolocate', position()))
    const gpsMarker = mocks.markers.at(-1)!
    vi.mocked(fetch).mockResolvedValue({
      ok: true,
      json: async () => ({ activeChallenge: { id: 22 } }),
    } as Response)
    await act(async () => {
      window.dispatchEvent(new Event('focus'))
    })
    expect(first.classList.contains(styles.activeMarker)).toBe(false)
    expect(first.querySelector(`.${styles.activeLabel}`)).toBeNull()
    expect(first.hasAttribute('aria-current')).toBe(false)
    expect(second.classList.contains(styles.activeMarker)).toBe(true)
    expect(mocks.maps).toHaveLength(1)
    expect(mocks.controls).toHaveLength(1)
    expect(gpsMarker.remove).not.toHaveBeenCalled()
    vi.mocked(fetch).mockResolvedValue({
      ok: true,
      json: async () => ({ activeChallenge: null }),
    } as Response)
    await act(async () => {
      window.dispatchEvent(new Event('focus'))
    })
    expect(second.classList.contains(styles.activeMarker)).toBe(false)
  })

  it('uses the server-provided active flag when only part of the route is on the map', () => {
    renderMap({ selectedChallenges: [{ ...challenge, active: true }] })
    expect(mocks.markers[1].options.element.classList.contains(styles.activeMarker)).toBe(true)
  })

  it('preserves the starting point and challenge navigation', () => {
    renderMap()
    expect(mocks.maps[0].options.center).toEqual([startingPoint.longitude, startingPoint.latitude])
    mocks.markers[1].options.element.click()
    expect(mocks.router.push).toHaveBeenCalledExactlyOnceWith(
      '/opdrachten/?opdracht=vind-de-vriendjes',
    )
  })
})

describe('coordinate validation', () => {
  it.each([
    [0, 0],
    [90, 180],
    [-90, -180],
  ])('accepts valid coordinates %j, %j', (lat, lng) => {
    expect(isValidLocation(lat, lng)).toBe(true)
  })
  it.each([
    [null, 0],
    [0, undefined],
    ['51', 3],
    [Infinity, 3],
    [51, NaN],
    [91, 0],
    [0, -181],
  ])('rejects invalid coordinates %j, %j', (lat, lng) => {
    expect(isValidLocation(lat, lng)).toBe(false)
  })
})
