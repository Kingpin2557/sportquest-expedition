// Real MapLibre control with simulated device GPS and no network after page load.
// This checks the browser integration, not the availability of physical GPS hardware.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import ts from 'typescript'
import { chromium } from 'playwright'

const root = new URL('../../', import.meta.url)
const [mapScript, sharedScript, workerScript, mapStyles, source, globalStyles, blockStyles] =
  await Promise.all([
    readFile(new URL('node_modules/maplibre-gl/dist/maplibre-gl.mjs', root), 'utf8'),
    readFile(new URL('node_modules/maplibre-gl/dist/maplibre-gl-shared.mjs', root), 'utf8'),
    readFile(new URL('node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs', root), 'utf8'),
    readFile(new URL('node_modules/maplibre-gl/dist/maplibre-gl.css', root), 'utf8'),
    readFile(new URL('src/blocks/MapBlock/liveLocation.ts', root), 'utf8'),
    readFile(new URL('src/app/(frontend)/styles.css', root), 'utf8'),
    readFile(new URL('src/blocks/MapBlock/MapBlock.module.css', root), 'utf8'),
  ])
const compiled = ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
}).outputText
const browser = await chromium.launch({
  ...(process.env.LAYOUT_BROWSER_PATH
    ? { executablePath: process.env.LAYOUT_BROWSER_PATH }
    : { channel: 'chrome' }),
  args: ['--enable-unsafe-swiftshader'],
})

try {
  const context = await browser.newContext({
    permissions: ['geolocation'],
    geolocation: { latitude: 51.054, longitude: 3.725, accuracy: 5 },
    viewport: { width: 375, height: 667 },
  })
  const page = await context.newPage()
  page.setDefaultTimeout(15_000)
  const scripts = new Map([
    ['/maplibre-gl.mjs', mapScript],
    ['/maplibre-gl-shared.mjs', sharedScript],
    ['/maplibre-gl-worker.mjs', workerScript],
  ])
  await page.route('**/*', (route) => {
    const script = scripts.get(new URL(route.request().url()).pathname)
    return route.fulfill(
      script
        ? { contentType: 'text/javascript', body: script }
        : {
            contentType: 'text/html',
            body: '<!doctype html><html><head></head><body style="margin:0"><div id="map" class="map" style="height:100vh;width:100%"></div><div id="gps-status" class="locationStatus" role="status"></div></body></html>',
          },
    )
  })
  await page.goto('https://sportquest.test/')
  await page.addStyleTag({ content: mapStyles })
  await page.addStyleTag({
    content: globalStyles + '\n' + blockStyles.replace(/:global\(([^)]+)\)/g, '$1'),
  })
  await page.evaluate(async () => {
    window.maplibregl = await import('/maplibre-gl.mjs')
    window.maplibregl.setWorkerUrl('/maplibre-gl-worker.mjs')
  })
  await page.evaluate((compiled) => {
    window.locationFeature = {}
    new Function('require', 'exports', compiled)(() => window.maplibregl, window.locationFeature)
    const watch = navigator.geolocation.watchPosition.bind(navigator.geolocation)
    const clear = navigator.geolocation.clearWatch.bind(navigator.geolocation)
    window.watchCalls = 0
    window.clearedWatches = 0
    navigator.geolocation.watchPosition = (success, error, options) => {
      window.watchCalls++
      window.watchOptions = options
      return watch(success, error, options)
    }
    navigator.geolocation.clearWatch = (id) => {
      window.clearedWatches++
      clear(id)
    }
    window.map = new window.maplibregl.Map({
      container: 'map',
      style: { version: 8, sources: {}, layers: [] },
      center: [3.725, 51.054],
      zoom: 14,
      attributionControl: false,
    })
    window.removeLocation = window.locationFeature.addLiveLocation(
      window.map,
      () => {
        const element = document.createElement('div')
        element.id = 'live-marker'
        element.style.cssText =
          'width:32px;height:32px;background:var(--primary-color);border-radius:50%'
        return element
      },
      (status) => {
        window.gpsStatus = status
        document.getElementById('gps-status').textContent = status.message
      },
    )
  }, compiled)
  await page.waitForFunction(() => window.map.loaded())
  const button = page.locator('.maplibregl-ctrl-geolocate')
  await page.waitForFunction(() => !document.querySelector('.maplibregl-ctrl-geolocate').disabled)
  const layout = await button.evaluate((element) => {
    const box = element.getBoundingClientRect()
    const status = document.getElementById('gps-status')
    return {
      topRight: box.top < 60 && innerWidth - box.right < 30,
      touchSize: box.width >= 48 && box.height >= 48,
      background: getComputedStyle(element).backgroundColor,
      tokenBackground: getComputedStyle(document.documentElement).backgroundColor,
      hiddenStatus:
        getComputedStyle(status).clipPath === 'inset(50%)' &&
        status.clientWidth === 1 &&
        status.clientHeight === 1,
    }
  })
  assert.equal(layout.topRight, true, 'locate must remain in the original top-right position')
  assert.equal(layout.touchSize, true, 'locate must have a comfortable touch target')
  assert.equal(
    layout.background,
    layout.tokenBackground,
    'idle button must use the background token',
  )
  assert.equal(layout.hiddenStatus, true, 'remove the visible lower-left status panel')
  assert.equal(await page.evaluate(() => window.watchCalls), 0, 'must wait for user opt-in')
  await context.setOffline(true)
  await button.click()
  await page.waitForFunction(() => window.gpsStatus.state === 'tracking')
  const contrast = await button.evaluate((element) => {
    const luminance = (color) => {
      const channels = color
        .match(/[\d.]+/g)
        .slice(0, 3)
        .map(Number)
        .map((value) => {
          const normalized = value / 255
          return normalized <= 0.04045 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4
        })
      return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722
    }
    const background = getComputedStyle(element).backgroundColor
    const icon = getComputedStyle(element.querySelector('.maplibregl-ctrl-icon'))
    const backgroundLuminance = luminance(background)
    const iconLuminance = luminance(icon.backgroundColor)
    return {
      ratio:
        (Math.max(backgroundLuminance, iconLuminance) + 0.05) /
        (Math.min(backgroundLuminance, iconLuminance) + 0.05),
      tokenIcon:
        icon.backgroundColor === getComputedStyle(document.documentElement).backgroundColor,
      maskedIcon: icon.maskImage !== 'none',
    }
  })
  assert.ok(
    contrast.ratio >= 4.5,
    `active token colors must have at least 4.5:1 contrast, got ${contrast.ratio}`,
  )
  assert.equal(contrast.tokenIcon, true, 'active icon must use the background token on dark green')
  assert.equal(contrast.maskedIcon, true, 'locate icon must use a token-colored SVG mask')
  console.log('PASS top-right placement, removed status panel, and high-contrast locate styling')
  assert.deepEqual(await page.evaluate(() => window.watchOptions), {
    enableHighAccuracy: true,
    maximumAge: 0,
    timeout: 15_000,
  })
  assert.equal(await page.locator('#live-marker').count(), 1)
  await context.setGeolocation({ latitude: 51.055, longitude: 3.727, accuracy: 7 })
  await page.waitForFunction(() => window.gpsStatus.accuracy === 7)
  await page.waitForFunction(() => Math.abs(window.map.getCenter().lng - 3.727) < 0.00001)
  assert.equal(await page.locator('#live-marker').count(), 1, 'must move the same marker')
  console.log('PASS opt-in high-accuracy GPS updates and camera following while offline')

  await page.evaluate(() => {
    window.map.stop()
    window.map.jumpTo({ center: [3.7, 51.04] })
  })
  await page.waitForFunction(() => window.gpsStatus.state === 'background')
  await context.setGeolocation({ latitude: 51.056, longitude: 3.729, accuracy: 9 })
  await page.waitForFunction(() => window.gpsStatus.accuracy === 9)
  assert.ok(Math.abs((await page.evaluate(() => window.map.getCenter().lng)) - 3.7) < 0.00001)
  await button.click()
  await page.waitForFunction(() => window.gpsStatus.state === 'tracking')
  await page.waitForFunction(() => Math.abs(window.map.getCenter().lng - 3.729) < 0.00001)
  console.log('PASS panning leaves live updates active and recenter resumes following')

  await button.click()
  await page.waitForFunction(() => window.gpsStatus.state === 'paused')
  assert.equal(await page.locator('#live-marker').getAttribute('data-stale'), 'true')
  assert.equal(await page.evaluate(() => window.clearedWatches), 1)
  await button.click()
  await page.waitForFunction(() => window.gpsStatus.state === 'tracking')
  await page.evaluate(() => {
    window.removeLocation()
    window.map.remove()
  })
  assert.equal(await page.locator('#live-marker').count(), 0)
  assert.equal(await page.evaluate(() => window.clearedWatches), 2)
  console.log('PASS stopping and leaving the map both clear the device GPS watch')
} finally {
  await browser.close()
}
