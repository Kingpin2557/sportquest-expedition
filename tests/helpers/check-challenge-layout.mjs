// Browser-only CSS fixture: no running app, database, or uploaded media required.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'

const root = new URL('../../', import.meta.url)
const styles = (
  await Promise.all(
    [
      'src/app/(frontend)/styles.css',
      'src/app/(frontend)/components/Navbar/Navbar.css',
      'src/blocks/Challenge/Challenge.module.css',
      'src/blocks/AnimalSelectionForm/AnimalSelectionForm.module.css',
    ].map((path) => readFile(new URL(path, root), 'utf8')),
  )
).join('\n')

const artwork =
  'data:image/svg+xml,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="160" height="80"><rect width="160" height="80" fill="green"/></svg>',
  )
const brandLogo =
  'data:image/svg+xml;base64,' +
  (await readFile(new URL('public/logos/sportquest.svg', root))).toString('base64')
const partnerLogo =
  'data:image/png;base64,' +
  (await readFile(new URL('public/logos/schattenvanvlieg.png', root))).toString('base64')
const names = ['Vogel', 'Uil', 'Egel', 'Slak', 'Schaap', 'Kuiken', 'Worm', 'Kameleon', 'Egel']
const cards = names
  .map(
    (name, index) => `
  <label class="option">
    <input type="checkbox" class="checkbox" value="${index}">
    <span class="card">
      <span class="artwork"><img class="image" src="${artwork}" width="96" height="96" alt=""></span>
      <span class="name">${name}</span>
    </span>
  </label>`,
  )
  .join('')
const paragraphs =
  '<p>Selecteer de vriendjes die je tijdens deze opdracht hebt gevonden.</p>'.repeat(20)

const browser = await chromium.launch(
  process.env.LAYOUT_BROWSER_PATH
    ? { executablePath: process.env.LAYOUT_BROWSER_PATH }
    : { channel: 'chrome' },
)

try {
  const page = await browser.newPage()
  await page.route('**/*', (route) => route.abort())
  for (const viewport of [
    { width: 478, height: 793 },
    { width: 375, height: 667 },
    { width: 320, height: 568 },
    { width: 667, height: 375 },
  ]) {
    await page.setViewportSize(viewport)
    await page.setContent(`<!doctype html><html><head><style>${styles}</style></head><body>
      <nav><img src="${brandLogo}" alt="Logo"><img src="${partnerLogo}" alt="Logo"></nav>
      <main class="frontend-grid">
        <h1 class="frontend-grid__title">Opdrachten</h1>
        <section class="challenge page-grid__block" data-block-type="challenge">
          <h2 class="title">De volgorde</h2>
          <div class="description" role="region" tabindex="0" aria-label="Beschrijving">${paragraphs}</div>
        </section>
        <form class="form page-grid__block" data-block-type="animal-selection-form">
          <header class="header"><h2 class="heading">Selecteer de vriendjes</h2><span class="counter"><strong>0/3</strong> geselecteerd</span></header>
          <fieldset class="fieldset"><div class="grid">${cards}</div></fieldset>
          <button type="submit" class="submit">Controleer</button>

        </form>
      </main>
    </body></html>`)

    const measure = () =>
      page.evaluate(() => {
        const main = document.querySelector('main')
        const description = document.querySelector('.description')
        const button = document.querySelector('.submit')
        const artwork = document.querySelector('.artwork')
        const image = document.querySelector('.image')
        const box = artwork.getBoundingClientRect()
        return {
          documentFits: document.documentElement.scrollHeight <= innerHeight + 1,
          mainFits: main.scrollHeight <= main.clientHeight + 1,
          mainIsScrollable: getComputedStyle(main).overflowY === 'auto',
          descriptionScrolls: description.scrollHeight > description.clientHeight,
          buttonReachable: button.getBoundingClientRect().bottom <= innerHeight + 1,
          square: Math.abs(box.width - box.height) < 1,
          small: box.width <= 64 && box.width >= 39,
          objectFit: getComputedStyle(image).objectFit,
          heights: {
            main: main.clientHeight,
            mainScroll: main.scrollHeight,
            nav: document.querySelector('nav').getBoundingClientRect().height,
            form: document.querySelector('form').getBoundingClientRect().height,
            challenge: document.querySelector('.challenge').getBoundingClientRect().height,
            description: description.clientHeight,
            grid: document.querySelector('.grid').getBoundingClientRect().height,
            card: document.querySelector('.card').getBoundingClientRect().height,
            header: document.querySelector('.header').getBoundingClientRect().height,
            button: button.getBoundingClientRect().height,

            pageTitle: document.querySelector('h1').getBoundingClientRect().height,
          },
        }
      })

    for (const state of ['initial', 'success', 'error']) {
      await page.locator('form').evaluate((form, state) => {
        const heading = form.querySelector('.heading')
        heading.textContent =
          state === 'success'
            ? 'Goed gedaan! Je hebt de juiste vriendjes geselecteerd.'
            : state === 'error'
              ? 'Deze dieren zijn niet de juiste vriendjes. Probeer het opnieuw.'
              : 'Selecteer de vriendjes'
        if (state === 'initial') {
          delete form.dataset.result
          delete heading.dataset.result
        } else {
          form.dataset.result = state
          heading.dataset.result = state
        }
        form.querySelector('.counter strong').textContent = '3/3'
        form.querySelectorAll('.option').forEach((option, index) => {
          option.querySelector('input').checked = index < 3
          option.querySelector('.resultIcon')?.remove()
          if (state !== 'initial' && index < 3) {
            const icon = document.createElement('span')
            icon.className = 'resultIcon'
            icon.textContent = state === 'success' ? '✓' : '×'
            option.querySelector('.card').append(icon)
          }
        })
      }, state)
      const selected = await page.locator('form').evaluate((form) => {
        const card = form.querySelector('.card')
        const icon = form.querySelector('.resultIcon')
        return {
          border: getComputedStyle(card).borderColor,
          shadow: getComputedStyle(card).boxShadow,
          background: getComputedStyle(card).backgroundColor,
          iconBackground: icon ? getComputedStyle(icon).backgroundColor : null,
          icons: Array.from(form.querySelectorAll('.resultIcon'), (icon) => icon.textContent),
          counter: form.querySelector('.counter').textContent,
        }
      })
      assert.equal(selected.counter, '3/3 geselecteerd')
      assert.deepEqual(
        selected.icons,
        state === 'initial' ? [] : Array(3).fill(state === 'success' ? '✓' : '×'),
      )
      if (state === 'initial') {
        assert.equal(selected.background, 'rgba(0, 0, 0, 0)')
        assert.notEqual(selected.shadow, 'none')
      } else if (state === 'error') {
        assert.equal(selected.border, 'rgb(180, 35, 24)')
        assert.equal(selected.iconBackground, selected.border)
        assert.ok(selected.shadow.includes(selected.border))
      } else {
        assert.equal(selected.iconBackground, selected.border)
      }
      const result = await measure()
      const label = `${viewport.width}x${viewport.height} ${state}`
      assert.equal(result.documentFits, true, `${label}: document must stay within viewport`)
      assert.equal(result.square, true, `${label}: image area must be square`)
      assert.equal(result.small, true, `${label}: artwork must remain compact`)
      assert.equal(result.objectFit, 'contain', `${label}: images must not stretch or crop`)
      if (viewport.height >= 568) {
        assert.equal(
          result.mainFits,
          true,
          `${label}: content must fit without main scrolling ${JSON.stringify(result.heights)}`,
        )
        assert.equal(result.buttonReachable, true, `${label}: submit must remain visible`)
        assert.equal(result.descriptionScrolls, true, `${label}: long descriptions must scroll`)
      } else {
        assert.equal(result.mainIsScrollable, true, `${label}: short screens must retain scrolling`)
      }
      console.log(`PASS ${label}`)
    }
  }
} finally {
  await browser.close()
}
