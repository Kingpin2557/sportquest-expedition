import {
  GeolocateControl,
  Marker,
  type GeolocateErrorEvent,
  type GeolocatePositionEvent,
  type Map,
} from 'maplibre-gl'

export type LocationStatus = {
  state: 'idle' | 'locating' | 'tracking' | 'background' | 'paused' | 'error'
  message: string
  accuracy: number | null
}

export const initialLocationStatus: LocationStatus = {
  state: 'idle',
  message: 'Tik op de locatieknop om je live locatie te volgen.',
  accuracy: null,
}

export function isValidLocation(latitude: unknown, longitude: unknown): boolean {
  return (
    typeof latitude === 'number' &&
    Number.isFinite(latitude) &&
    Math.abs(latitude) <= 90 &&
    typeof longitude === 'number' &&
    Number.isFinite(longitude) &&
    Math.abs(longitude) <= 180
  )
}

export function addLiveLocation(
  map: Map,
  createMarker: () => HTMLElement,
  onStatus: (status: LocationStatus) => void,
): () => void {
  if (window.isSecureContext === false || !navigator.geolocation) {
    onStatus({
      state: 'error',
      message:
        window.isSecureContext === false
          ? 'Open deze pagina via HTTPS om je locatie te gebruiken.'
          : 'Dit apparaat of deze browser ondersteunt geen locatiebepaling.',
      accuracy: null,
    })
    return () => {}
  }

  const control = new GeolocateControl({
    positionOptions: { enableHighAccuracy: true, maximumAge: 0, timeout: 15_000 },
    trackUserLocation: true,
    showUserLocation: false,
    showAccuracyCircle: false,
    zoomToUserAccuracy: true,
    fitBoundsOptions: { maxZoom: 16, duration: 700, linear: true },
  })
  let marker: Marker | null = null
  let element: HTMLElement | null = null
  let following = false
  let active = true
  let lastTimestamp = -Infinity
  let accuracy: number | null = null

  const updateStatus = (state: LocationStatus['state'], message: string) => {
    if (active) onStatus({ state, message, accuracy })
  }
  const onPosition = ({ coords, timestamp }: GeolocatePositionEvent) => {
    if (!active || !isValidLocation(coords.latitude, coords.longitude)) return
    if (!Number.isFinite(timestamp) || timestamp <= lastTimestamp) return
    lastTimestamp = timestamp
    accuracy =
      Number.isFinite(coords.accuracy) && coords.accuracy >= 0 ? Math.round(coords.accuracy) : null
    if (!marker) {
      element = createMarker()
      marker = new Marker({ element, anchor: 'center', subpixelPositioning: true })
        .setLngLat([coords.longitude, coords.latitude])
        .addTo(map)
    } else {
      marker.setLngLat([coords.longitude, coords.latitude])
    }
    if (element) element.dataset.stale = 'false'
    updateStatus(
      following ? 'tracking' : 'background',
      following
        ? 'De kaart volgt je live locatie.'
        : 'Je locatie wordt live bijgewerkt. Tik op de locatieknop om je opnieuw te volgen.',
    )
  }
  const onStart = () => {
    following = true
    updateStatus(
      marker ? 'tracking' : 'locating',
      marker
        ? 'De kaart volgt je live locatie.'
        : 'Je locatie wordt gezocht. Dit kan buiten zonder wifi even duren.',
    )
  }
  const onEnd = () => {
    following = false
    if (element) element.dataset.stale = 'true'
    updateStatus(
      'paused',
      'Je laatste locatie blijft zichtbaar. Tik op de locatieknop om je opnieuw te volgen.',
    )
  }
  // MapLibre also emits trackuserlocationend when panning, but keeps the GPS watch active.
  const onLostFocus = () => {
    following = false
    if (element) element.dataset.stale = 'false'
    updateStatus(
      'background',
      'Je locatie wordt live bijgewerkt. Tik op de locatieknop om je opnieuw te volgen.',
    )
  }
  const showError = (code: number) => {
    if (element) element.dataset.stale = 'true'
    updateStatus(
      'error',
      code === 1
        ? 'Locatietoegang geweigerd. Sta locatie toe in je browserinstellingen en laad de pagina opnieuw.'
        : code === 3
          ? 'Nog geen GPS-signaal. Ga naar buiten; we blijven je locatie zoeken. Een bestaande marker toont je laatste locatie.'
          : 'Je locatie is tijdelijk niet beschikbaar. Controleer of locatievoorzieningen aanstaan. Een bestaande marker toont je laatste locatie.',
    )
  }

  const onError = ({ code }: GeolocateErrorEvent) => showError(code)

  onStatus(initialLocationStatus)
  // A previously denied permission disables MapLibre's button without firing a watch error.
  void navigator.permissions
    ?.query({ name: 'geolocation' })
    .then((permission) => {
      if (active && permission.state === 'denied') showError(1)
    })
    .catch(() => {})
  control.on('geolocate', onPosition)
  control.on('trackuserlocationstart', onStart)
  control.on('trackuserlocationend', onEnd)
  control.on('userlocationlostfocus', onLostFocus)
  control.on('error', onError)
  map.addControl(control, 'top-right')

  return () => {
    if (!active) return
    active = false
    control.off('geolocate', onPosition)
    control.off('trackuserlocationstart', onStart)
    control.off('trackuserlocationend', onEnd)
    control.off('userlocationlostfocus', onLostFocus)
    control.off('error', onError)
    marker?.remove()
    // Removing the control clears MapLibre's navigator.geolocation.watchPosition subscription.
    map.removeControl(control)
  }
}
