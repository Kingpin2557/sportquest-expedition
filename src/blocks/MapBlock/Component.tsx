'use client'

import React, { useEffect, useRef } from 'react'
import { Map, Marker, Popup, setWorkerUrl } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import type { Challenge, MapBlock as MapBlockType, Media } from '@/payload-types'
import styles from './MapBlock.module.css'

setWorkerUrl(new URL('maplibre-gl/dist/maplibre-gl-worker.mjs', import.meta.url).toString())

function isChallengeObject(value: unknown): value is Challenge {
  return typeof value === 'object' && value !== null && 'title' in value
}
function isMediaObject(value: unknown): value is Media {
  return typeof value === 'object' && value !== null && 'url' in value
}

function createCustomMarker(imgSrc: string, alt: string) {
  const el = document.createElement('div')
  el.className = styles.marker

  const img = document.createElement('img')
  img.src = imgSrc
  img.alt = alt
  img.className = styles.markerImage

  el.appendChild(img)
  return el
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
        element: createCustomMarker(startMarkerUrl, 'Start'),
      })
        .setLngLat([startingPoint.longitude!, startingPoint.latitude!])
        .setPopup(new Popup().setHTML(`<h3>🚀 Start: ${startingPoint.title || 'Start'}</h3>`))
        .addTo(map)
    }

    // 2. Add Custom Markers for Route Challenges
    validChallenges.forEach((challenge) => {
      new Marker({
        element: createCustomMarker(challengeMarkerUrl, 'Challenge'),
      })
        .setLngLat([challenge.longitude!, challenge.latitude!])
        .setPopup(new Popup().setHTML(`<h3>📍 ${challenge.title}</h3>`))
        .addTo(map)
    })

    return () => map.remove()
  }, [startingPoint, selectedChallenges, startMarkerImage, challengeMarkerImage])

  return <div ref={mapContainer} className={`${styles.map} ${className ?? ''}`} />
}
