'use client'

import React, { useEffect, useRef } from 'react'
import { Map, Marker, Popup, setWorkerUrl } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import type { Challenge, MapBlock as MapBlockType } from '@/payload-types'

setWorkerUrl(new URL('maplibre-gl/dist/maplibre-gl-worker.mjs', import.meta.url).toString())

function isChallengeObject(value: unknown): value is Challenge {
  return typeof value === 'object' && value !== null && 'title' in value
}

export function MapBlock({ startingPoint, selectedChallenges }: MapBlockType) {
  const mapContainer = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!mapContainer.current) return

    const start = isChallengeObject(startingPoint) ? startingPoint : null
    const validStart =
      start && typeof start.latitude === 'number' && typeof start.longitude === 'number'
        ? start
        : null

    const validChallenges = (selectedChallenges || []).filter((item): item is Challenge => {
      return (
        isChallengeObject(item) &&
        typeof item.latitude === 'number' &&
        typeof item.longitude === 'number' &&
        item.id !== validStart?.id
      )
    })

    if (!validStart && !validChallenges.length) return

    const initialCenter: [number, number] = validStart
      ? [validStart.longitude!, validStart.latitude!]
      : [validChallenges[0].longitude!, validChallenges[0].latitude!]

    const map = new Map({
      container: mapContainer.current,
      style: 'https://tiles.openfreemap.org/styles/liberty',
      center: initialCenter,
      zoom: 14,
    })

    // 1. Add Green Marker for the Starting Point
    if (validStart) {
      new Marker({ color: '#22c55e' }) // Green start marker
        .setLngLat([validStart.longitude!, validStart.latitude!])
        .setPopup(new Popup().setHTML(`<h3>🚀 Start: ${validStart.title}</h3>`))
        .addTo(map)
    }

    // 2. Add Standard Blue Markers for Route Challenges
    validChallenges.forEach((challenge) => {
      new Marker()
        .setLngLat([challenge.longitude!, challenge.latitude!])
        .setPopup(new Popup().setHTML(`<h3>📍 ${challenge.title}</h3>`))
        .addTo(map)
    })

    return () => map.remove()
  }, [startingPoint, selectedChallenges])

  return (
    <div
      ref={mapContainer}
      style={{
        width: '100%',
        height: 'calc(100vh - 60px)',
        minHeight: '500px',
      }}
    />
  )
}
