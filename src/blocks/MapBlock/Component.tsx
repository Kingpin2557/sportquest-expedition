'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Map, Marker, setWorkerUrl } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import type { Challenge, MapBlock as MapBlockType, Media } from '@/payload-types'
import { slugify } from '../../utilities/slugify'
import styles from './MapBlock.module.css'
import { addLiveLocation, initialLocationStatus, isValidLocation } from './liveLocation'
import { getChallengeRoute } from '@/utilities/challengeRoute'
import { useActiveChallenge } from './useActiveChallenge'

setWorkerUrl(new URL('maplibre-gl/dist/maplibre-gl-worker.mjs', import.meta.url).toString())

function isChallengeObject(value: unknown): value is Challenge {
  return typeof value === 'object' && value !== null && 'title' in value
}
function isMediaObject(value: unknown): value is Media {
  return typeof value === 'object' && value !== null && 'url' in value
}

function createCustomMarker(imgSrc: string | null | undefined, alt: string, isStart = false) {
  const marker = document.createElement('div')
  marker.className = styles.marker

  const artwork = document.createElement('div')
  artwork.className = styles.markerArtwork

  const frame = document.createElement('div')
  frame.className = `${styles.markerFrame} ${isStart ? styles.markerFrameStart : ''}`

  const face = document.createElement('div')
  face.className = styles.markerFace

  artwork.append(frame, face)
  if (imgSrc) {
    const img = document.createElement('img')
    img.src = imgSrc
    img.alt = alt
    img.className = styles.markerImage
    artwork.appendChild(img)
  } else {
    const dot = document.createElement('span')
    dot.className = styles.locationDot
    artwork.appendChild(dot)
  }
  marker.appendChild(artwork)
  return marker
}

function styleChallengeMarker(element: HTMLElement, title: string, active: boolean) {
  element.classList.toggle(styles.activeMarker, active)
  element.dataset.active = String(active)
  element.setAttribute('aria-label', active ? `${title} — actieve opdracht` : title)
  const existingLabel = element.querySelector(`.${styles.activeLabel}`)
  if (active) {
    element.setAttribute('aria-current', 'step')
    if (!existingLabel) {
      const label = document.createElement('span')
      label.className = styles.activeLabel
      label.textContent = 'Actieve opdracht'
      label.setAttribute('aria-hidden', 'true')
      element.appendChild(label)
    }
  } else {
    element.removeAttribute('aria-current')
    existingLabel?.remove()
  }
}

export function MapBlock({
  startingPoint,
  selectedChallenges,
  startMarkerImage,
  challengeMarkerImage,
  locationMarkerImage,
  className,
}: MapBlockType & {
  className?: string
  startingPoint?: {
    title?: string | null
    latitude?: number | null
    longitude?: number | null
  }
}) {
  const mapContainer = useRef<HTMLDivElement>(null)
  const router = useRouter()
  const [locationStatus, setLocationStatus] = useState(initialLocationStatus)
  const challengeMarkers = useRef(
    new globalThis.Map<number, { element: HTMLElement; title: string }>(),
  )
  const challenges = (selectedChallenges ?? []).filter(isChallengeObject)
  const initialActiveId =
    challenges.find((challenge) => challenge.active)?.id ??
    getChallengeRoute(challenges).activeChallenge?.id ??
    null
  const activeId = useActiveChallenge(initialActiveId)
  const activeIdRef = useRef(activeId)

  useEffect(() => {
    activeIdRef.current = activeId
    challengeMarkers.current.forEach(({ element, title }, id) => {
      styleChallengeMarker(element, title, id === activeId)
    })
  }, [activeId])

  useEffect(() => {
    if (!mapContainer.current) return

    // Validate start location
    const hasStart =
      startingPoint && isValidLocation(startingPoint.latitude, startingPoint.longitude)

    const validChallenges = (selectedChallenges || []).filter((item): item is Challenge => {
      return isChallengeObject(item) && isValidLocation(item.latitude, item.longitude)
    })

    // Get marker image URLs
    const startMarkerUrl = isMediaObject(startMarkerImage) ? startMarkerImage.url : undefined
    const challengeMarkerUrl = isMediaObject(challengeMarkerImage)
      ? challengeMarkerImage.url
      : undefined

    const initialCenter: [number, number] = hasStart
      ? [startingPoint!.longitude!, startingPoint!.latitude!]
      : validChallenges.length
        ? [validChallenges[0].longitude!, validChallenges[0].latitude!]
        : [0, 0]

    const map = new Map({
      container: mapContainer.current,
      style: 'https://tiles.openfreemap.org/styles/liberty',
      center: initialCenter,
      zoom: hasStart || validChallenges.length ? 14 : 2,
      locale: {
        'GeolocateControl.FindMyLocation': 'Volg mijn locatie',
        'GeolocateControl.LocationNotAvailable': 'Locatie niet beschikbaar',
      },
    })

    // 1. Add Custom Marker for the Starting Point
    if (hasStart && startMarkerUrl) {
      new Marker({
        element: createCustomMarker(startMarkerUrl, 'Start', true),
        anchor: 'center',
      })
        .setLngLat([startingPoint!.longitude!, startingPoint!.latitude!])
        .addTo(map)
    }

    // 2. Add Custom Markers for Route Challenges
    validChallenges.forEach((challenge) => {
      if (!challengeMarkerUrl) return
      const challengeSlug = slugify(challenge.title)
      const markerEl = createCustomMarker(challengeMarkerUrl, challenge.title)
      markerEl.style.cursor = 'pointer'
      markerEl.setAttribute('role', 'link')
      styleChallengeMarker(markerEl, challenge.title, challenge.id === activeIdRef.current)
      challengeMarkers.current.set(challenge.id, { element: markerEl, title: challenge.title })
      markerEl.addEventListener('click', () => {
        router.push(`/opdrachten/?opdracht=${challengeSlug}`)
      })

      new Marker({
        element: markerEl,
        anchor: 'center',
      })
        .setLngLat([challenge.longitude!, challenge.latitude!])
        .addTo(map)
    })

    const locationImage = isMediaObject(locationMarkerImage) ? locationMarkerImage : null
    const removeLiveLocation = addLiveLocation(
      map,
      () => {
        const element = createCustomMarker(
          locationImage?.url,
          locationImage?.alt || 'Je huidige locatie',
          true,
        )
        element.classList.add(styles.locationMarker)
        element.setAttribute('role', 'img')
        element.setAttribute('aria-label', 'Je huidige locatie')
        return element
      },
      setLocationStatus,
    )

    const markers = challengeMarkers.current
    return () => {
      markers.clear()
      removeLiveLocation()
      map.remove()
    }
  }, [
    startingPoint,
    selectedChallenges,
    startMarkerImage,
    challengeMarkerImage,
    locationMarkerImage,
    router,
  ])

  return (
    <div className={`${styles.map} ${className ?? ''}`}>
      <div ref={mapContainer} className={styles.canvas} aria-label="Routekaart met live locatie" />
      <div className={styles.locationStatus} data-state={locationStatus.state}>
        <p role="status" aria-atomic="true">
          {locationStatus.message}
        </p>
        {locationStatus.accuracy !== null && (
          <small>Nauwkeurigheid van de laatste meting: ±{locationStatus.accuracy} m</small>
        )}
      </div>
    </div>
  )
}
