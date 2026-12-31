// Offline fixture using the actual styles, not a running app or database.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'

const root = new URL('../../', import.meta.url)
const styles = (
  await Promise.all(
    ['src/app/(frontend)/styles.css', 'src/blocks/Backpack/Backpack.module.css'].map((path) =>
      readFile(new URL(path, root), 'utf8'),
    ),
  )
).join('\n')
const image =
  'data:image/svg+xml,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="160" height="80"><rect width="160" height="80" fill="green"/></svg>',
  )
const text =
  'De bestemming ziet er als volgt uit: ' + 'Een lange hint blijft volledig leesbaar. '.repeat(20)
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
      <button class="trigger" aria-label="Open de verdiende hints"><img class="image" src="${image}" alt=""><span class="badge">3</span></button>
      <dialog class="modal"><div class="panel">
        <header class="header"><h2 class="title">De verdiende hints</h2><button class="close" aria-label="Sluiten">×</button></header>
        <div class="content"><ul class="hints">
          <li class="hint"><img class="hintImage" src="${image}" alt="Afstand"><div class="hintBody"><h3 class="hintTitle">De afstand</h3><p class="hintText">De totale afstand is 130Km</p></div></li>
          <li class="hint"><div class="hintBody"><h3 class="hintTitle">De volgorde</h3><p class="hintText">1, 2, 3, 4</p></div></li>
          <li class="hint"><img class="hintImage" src="${image}" alt="Bestemming"><div class="hintBody"><h3 class="hintTitle">De bestemming</h3><p class="hintText">${text}</p></div></li>
        </ul></div>
      </div></dialog>
    </body></html>`)
    const badge = await page.locator('.badge').evaluate((element) => {
      const box = element.getBoundingClientRect()
      return {
        visible: box.top >= 0 && box.right <= innerWidth && box.bottom <= innerHeight,
        unclipped: getComputedStyle(element.parentElement).overflow === 'visible',
      }
    })
    assert.equal(badge.visible, true, 'badge must stay within the viewport')
    assert.equal(badge.unclipped, true, 'trigger must not clip the notification badge')
    await page.locator('dialog').evaluate((dialog) => dialog.showModal())
    const result = await page.locator('dialog').evaluate((dialog) => {
      const box = dialog.getBoundingClientRect()
      const icon = dialog.querySelector('.hintImage')
      const iconBox = icon.getBoundingClientRect()
      const bodyBox = dialog.querySelector('.hintBody').getBoundingClientRect()
      return {
        fits: box.top >= 0 && box.left >= 0 && box.right <= innerWidth && box.bottom <= innerHeight,
        noHorizontalScroll: dialog.scrollWidth <= dialog.clientWidth + 1,
        scrolls: dialog.scrollHeight > dialog.clientHeight,
        squareIcon: Math.abs(iconBox.width - iconBox.height) < 1,
        compactIcon: iconBox.width >= 40 && iconBox.width <= 64,
        containedImage: getComputedStyle(icon).objectFit === 'contain',
        iconLeftOfText: iconBox.right <= bodyBox.left,
        iconAlignedWithTitle:
          Math.abs(iconBox.top - dialog.querySelector('.hintTitle').getBoundingClientRect().top) <
          1,
        textSharesColumn: Array.from(dialog.querySelectorAll('.hint')).every(
          (card) =>
            Math.abs(
              card.querySelector('.hintTitle').getBoundingClientRect().left -
                card.querySelector('.hintText').getBoundingClientRect().left,
            ) < 1,
        ),
        imageCardsUseGrid: Array.from(dialog.querySelectorAll('.hint:has(> .hintImage)')).every(
          (card) => getComputedStyle(card).display === 'grid',
        ),
        legacyFullWidth: dialog.querySelectorAll('.hint')[1].children.length === 1,
        fullText: dialog.querySelectorAll('.hintText')[2].textContent,
      }
    })
    for (const [name, value] of Object.entries(result)) {
      if (name !== 'fullText')
        assert.equal(value, true, `${viewport.width}x${viewport.height}: ${name}`)
    }
    assert.equal(result.fullText, text)
    console.log(`PASS Backpack ${viewport.width}x${viewport.height}`)
  }
} finally {
  await browser.close()
}
