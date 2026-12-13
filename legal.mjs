import { chromium } from 'playwright-core'
const b = await chromium.launch({
  executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  args: ['--enable-unsafe-swiftshader'],
})
const p = await b.newPage({ viewport: { width: 1100, height: 900 } })
p.setDefaultTimeout(60000)
const errs = []
p.on('pageerror', (e) => errs.push(e.message))
p.on('console', (m) => m.type() === 'error' && errs.push(m.text()))

let fails = 0
const check = (n, ok, d = '') => { console.log(`${ok ? '  PASS' : '  FAIL'}  ${n}${d ? ' - ' + d : ''}`); if (!ok) fails++ }

await p.goto('http://localhost:5173/', { waitUntil: 'networkidle' })

console.log('\n== Footer on the menu ==')
check('footer present', await p.locator('.site-footer').isVisible())
check('credits Nokto', (await p.locator('.site-footer__made').innerText()).includes('Nokto'))
check('links to www.nokto.in', (await p.locator('.site-footer__made a').getAttribute('href')) === 'https://www.nokto.in')
check('nokto link opens safely', (await p.locator('.site-footer__made a').getAttribute('rel'))?.includes('noopener'))
const mailto = await p.locator('.site-footer__links a[href^="mailto:"]').getAttribute('href')
check('contact us mailto', mailto === 'mailto:throttlekeysgame@gmail.com', mailto)
check('three footer links', (await p.locator('.site-footer__links a').count()) === 3)
await p.screenshot({ path: 'shots/legal-menu.png', fullPage: true })

console.log('\n== Privacy policy ==')
await p.locator('.site-footer__links a', { hasText: 'Privacy' }).click()
await p.waitForSelector('.legal')
check('url is deep-linkable', p.url().endsWith('#/privacy'), p.url())
check('title', (await p.locator('.legal__title').innerText()) === 'Privacy policy')
check('mentions no tracking', (await p.locator('.legal').innerText()).toLowerCase().includes('no account'))
check('contact email on page', (await p.locator('.legal a[href^="mailto:"]').count()) > 0)

// The page loads AdSense, so the policy must say so. These two must never
// drift apart.
const privacy = await p.locator('.legal').innerText()
const adsLoaded = await p.evaluate(() =>
  [...document.querySelectorAll('script[src]')].some((s) => s.src.includes('adsbygoogle')),
)
check('AdSense script is on the page', adsLoaded)
check('policy discloses the ad cookies', privacy.toLowerCase().includes('cookie') && privacy.includes('AdSense'))
check('policy does not claim to be cookie-free', !privacy.includes('No cookies are set by the game'))
check('game is hidden', (await p.locator('.menu').count()) === 0)
await p.screenshot({ path: 'shots/legal-privacy.png', fullPage: true })

console.log('\n== Terms ==')
await p.locator('.site-footer__links a', { hasText: 'Terms' }).click()
await p.waitForSelector('.legal')
check('url is deep-linkable', p.url().endsWith('#/terms'), p.url())
check('title', (await p.locator('.legal__title').innerText()) === 'Terms & conditions')
const terms = await p.locator('.legal').innerText()
check('carries the trademark disclaimer', terms.includes('not affiliated with'))
check('discloses advertising', terms.toLowerCase().includes('adsense'))
await p.screenshot({ path: 'shots/legal-terms.png', fullPage: true })

console.log('\n== Navigation ==')
await p.goBack()
await p.waitForTimeout(300)
check('browser back returns to privacy', p.url().endsWith('#/privacy'), p.url())
await p.locator('.legal__back').click()
await p.waitForTimeout(300)
check('back link returns to the game', (await p.locator('.menu').count()) === 1)

await p.goto('http://localhost:5173/#/terms', { waitUntil: 'networkidle' })
check('direct deep link works', await p.locator('.legal__title').isVisible())

console.log('\n== During a race ==')
await p.goto('http://localhost:5173/', { waitUntil: 'networkidle' })
await p.locator('.btn--play').click()
await p.waitForSelector('.gate', { timeout: 120000 })
check('footer hidden on the grid', (await p.locator('.site-footer').count()) === 0)

console.log('\n== Health ==')
check('no console errors', errs.length === 0, errs.join(' / '))

await p.setViewportSize({ width: 390, height: 844 })
await p.goto('http://localhost:5173/#/privacy', { waitUntil: 'networkidle' })
const overflow = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
check('no overflow at 390px', overflow <= 1, `${overflow}px`)
await p.screenshot({ path: 'shots/legal-mobile.png', fullPage: true })

await b.close()
console.log(`\n${fails === 0 ? 'ALL CHECKS PASSED' : fails + ' CHECK(S) FAILED'}`)
process.exit(fails === 0 ? 0 : 1)
