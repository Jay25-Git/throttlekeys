// Drives a race and grabs frames of the 3D view, for eyeballing the scene.
import { chromium } from 'playwright-core'

const URL = process.env.URL ?? 'http://localhost:5173/'
const TIER = process.env.TIER ?? 'Medium'
const BOTS = Number(process.env.BOTS ?? 3)
const NBSP = String.fromCharCode(160)

const browser = await chromium.launch({
  executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  args: ['--use-gl=angle', '--use-angle=d3d11', '--enable-unsafe-swiftshader'],
})
const page = await browser.newPage({ viewport: { width: 1440, height: 810 } })
page.setDefaultTimeout(180000)
page.on('pageerror', (e) => console.log('PAGEERROR:', e.message))
page.on('console', (m) => m.type() === 'error' && console.log('CONSOLE:', m.text()))

await page.goto(URL, { waitUntil: 'networkidle' })

// Answer the cookie banner so it cannot sit over the controls.
if (await page.locator('.consent').count()) {
  await page.locator('.consent__btn', { hasText: 'Reject' }).click()
}

const tap = async (label, times) => {
  const btn = page.locator(`[aria-label="${label}"]`)
  for (let i = 0; i < times; i++) {
    if (await btn.isDisabled()) break
    await btn.click()
  }
}
await tap('Fewer opponents', 5)
await tap('More opponents', BOTS - 2)
await page.locator('.tier', { hasText: TIER }).click()
await page.locator('.btn--play').click()

// Through the loading bar and the start gate.
await page.waitForSelector('.gate', { timeout: 120000 })
await page.screenshot({ path: 'shots/3d-grid.png' })
if (process.env.CAMERA === 'cockpit') {
  await page.locator('.camopt', { hasText: 'Cockpit' }).click()
}
if (process.env.MIRROR) await page.locator('.gate__toggle input').check()
await page.locator('.gate__start').click()

await page.waitForSelector('.countdown', { timeout: 20000 })
await page.waitForTimeout(600)
await page.screenshot({ path: 'shots/3d-countdown.png' })

await page.waitForSelector('.countdown', { state: 'detached', timeout: 10000 })
const input = page.locator('.typing__input')
const wpmDelay = (wpm) => Math.round(60000 / (wpm * 5))

// The passage tops itself up as you type, so read it fresh each chunk.
const passageText = () =>
  page.evaluate(
    (nbsp) => document.querySelector('.typing__passage')?.textContent.split(nbsp).join(' ') ?? '',
    NBSP,
  )
const typeAhead = async (chars, wpm) => {
  let done = 0
  while (done < chars) {
    if (await page.locator('.results').count()) return
    const passage = await passageText()
    const already = (await page.evaluate(() => document.querySelector('.typing__input')?.value ?? ''))
      .length
    const chunk = passage.slice(already, already + Math.min(50, chars - done))
    if (!chunk) break
    await input.pressSequentially(chunk, { delay: wpmDelay(wpm) })
    done += chunk.length
  }
}

// Accelerate hard, then lift off entirely to watch the car coast down.
await typeAhead(55, 95)
await page.screenshot({ path: 'shots/3d-racing.png' })

const speedAt = () => page.evaluate(() => Number(document.querySelector('.speedo__read strong').textContent))
const atSpeed = await speedAt()
await page.waitForTimeout(900)
const coast1 = await speedAt()
await page.waitForTimeout(1200)
const coast2 = await speedAt()
await page.waitForTimeout(2500)
const stopped = await speedAt()
console.log(`speed while typing ${atSpeed} -> +0.9s ${coast1} -> +2.1s ${coast2} -> +4.6s ${stopped} km/h`)
await page.screenshot({ path: 'shots/3d-coasting.png' })

// Back on the throttle to the finish.
await typeAhead(4000, 105)
await page.waitForSelector('.results', { timeout: 30000 })
await page.screenshot({ path: 'shots/3d-results.png', fullPage: true })

await browser.close()
