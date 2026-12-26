'use client'

import { useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { Map, Marker, setWorkerUrl } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import type { Challenge, MapBlock as MapBlockType, Media } from '@/payload-types'
import { slugify } from '../../utilities/slugify'
import styles from './MapBlock.module.css'

setWorkerUrl(new URL('maplibre-gl/dist/maplibre-gl-worker.mjs', import.meta.url).toString())

function isChallengeObject(value: unknown): value is Challenge {
  return typeof value === 'object' && value !== null && 'title' in value
}
function isMediaObject(value: unknown): value is Media {
  return typeof value === 'object' && value !== null && 'url' in value
}

function createCustomMarker(imgSrc: string, alt: string, isStart = false) {
  const marker = document.createElement('div')
  marker.className = styles.marker

  const artwork = document.createElement('div')
  artwork.className = styles.markerArtwork

  const frame = document.createElement('div')
  frame.className = `${styles.markerFrame} ${isStart ? styles.markerFrameStart : ''}`

  const face = document.createElement('div')
  face.className = styles.markerFace

  const img = document.createElement('img')
  img.src = imgSrc
  img.alt = alt
  img.className = styles.markerImage

  artwork.append(frame, face, img)
  marker.appendChild(artwork)
  return marker
}

export function MapBlock({
  startingPoint,
  selectedChallenges,
  startMarkerImage,
  challengeMarkerImage,
  className,
}: MapBlockType & {
  className?: string
  startingPoint?: {
    title?: string | null
    latitude?: number | null
    longitude?: number | null
  }
  startMarkerImage?: Media | string
  challengeMarkerImage?: Media | string
}) {
  const mapContainer = useRef<HTMLDivElement>(null)
  const router = useRouter()

  useEffect(() => {
    if (!mapContainer.current) return

    // Validate start location
    const hasStart =
      startingPoint &&
      typeof startingPoint.latitude === 'number' &&
      typeof startingPoint.longitude === 'number' &&
      !isNaN(startingPoint.latitude) &&
      !isNaN(startingPoint.longitude)

    const validChallenges = (selectedChallenges || []).filter((item): item is Challenge => {
      return (
        isChallengeObject(item) &&
        typeof item.latitude === 'number' &&
        typeof item.longitude === 'number'
      )
    })

    // Get marker image URLs
    const startMarkerUrl = isMediaObject(startMarkerImage) ? startMarkerImage.url : undefined
    const challengeMarkerUrl = isMediaObject(challengeMarkerImage)
      ? challengeMarkerImage.url
      : undefined

    if ((!hasStart && !validChallenges.length) || !startMarkerUrl || !challengeMarkerUrl) return

    const initialCenter: [number, number] = hasStart
      ? [startingPoint.longitude!, startingPoint.latitude!]
      : [validChallenges[0].longitude!, validChallenges[0].latitude!]

    const map = new Map({
      container: mapContainer.current,
      style: 'https://tiles.openfreemap.org/styles/liberty',
      center: initialCenter,
      zoom: 14,
    })

    // 1. Add Custom Marker for the Starting Point
    if (hasStart) {
      new Marker({
        element: createCustomMarker(startMarkerUrl, 'Start', true),
        anchor: 'center',
      })
        .setLngLat([startingPoint.longitude!, startingPoint.latitude!])
        .addTo(map)
    }

    // 2. Add Custom Markers for Route Challenges
    validChallenges.forEach((challenge) => {
      const challengeSlug = slugify(challenge.title)
      const markerEl = createCustomMarker(challengeMarkerUrl, challenge.title)
      markerEl.style.cursor = 'pointer'
      markerEl.setAttribute('role', 'link')
      markerEl.setAttribute('aria-label', challenge.title)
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

    return () => map.remove()
  }, [startingPoint, selectedChallenges, startMarkerImage, challengeMarkerImage, router])

  return <div ref={mapContainer} className={`${styles.map} ${className ?? ''}`} />
}
