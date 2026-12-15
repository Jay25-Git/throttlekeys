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
check('four footer links', (await p.locator('.site-footer__links a').count()) === 4)

// Credits names the one model whose origin is documented, and is honest
// about the ones that are not.
await p.locator('.site-footer__links a', { hasText: 'Credits' }).click()
await p.waitForSelector('.legal__title')
const credits = await p.locator('.legal').innerText()
check('credits page loads', (await p.locator('.legal__title').innerText()) === 'Credits')
check('credits name the Veneno author', credits.includes('drummyfish'))
check('credits link Blend Swap', (await p.locator('.legal a[href*="blendswap"]').count()) > 0)
check('credits point unattributed models at their source', credits.includes('reference taken from Blend Swap'))
const suggest = await p.locator('.shell__tools a', { hasText: 'Suggest improvements' })
check('suggest improvements is offered', (await suggest.count()) === 1)
const suggestHref = await suggest.getAttribute('href')
// The address is percent-encoded in the query string, so decode before looking.
check('it composes to the game address', decodeURIComponent(suggestHref).includes('throttlekeysgame@gmail.com'), suggestHref)
check('and opens in a new tab', (await suggest.getAttribute('target')) === '_blank')
await p.goto('http://localhost:5173/', { waitUntil: 'networkidle' })
await p.screenshot({ path: 'shots/legal-menu.png', fullPage: true })

console.log('\n== Privacy policy ==')
await p.locator('.site-footer__links a', { hasText: 'Privacy' }).click()
await p.waitForSelector('.legal')
check('url is deep-linkable', p.url().endsWith('#/privacy'), p.url())
check('title', (await p.locator('.legal__title').innerText()) === 'Privacy policy')
check('mentions no tracking', (await p.locator('.legal').innerText()).toLowerCase().includes('no account'))
check('contact email on page', (await p.locator('.legal a[href^="mailto:"]').count()) > 0)

// The policy's central claim is that nothing from Google loads before
// consent. Verify it against the live page rather than trusting the prose.
const privacy = await p.locator('.legal').innerText()
check('policy discloses the ad cookies', privacy.includes('AdSense') && privacy.toLowerCase().includes('cookie'))
check('policy covers UK/EEA', privacy.includes('GDPR'))
check('policy covers California', privacy.includes('CPRA'))
check('policy explains the stored consent key', privacy.includes('throttlekeys.consent'))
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

console.log('\n== Consent gate ==')
const googleRequests = []
p.on('request', (r) => {
  if (/googlesyndication|doubleclick|googletagservices/.test(r.url())) googleRequests.push(r.url())
})

const fresh = await b.newPage({ viewport: { width: 1100, height: 900 } })
const freshGoogle = []
fresh.on('request', (r) => {
  if (/googlesyndication|doubleclick|googletagservices/.test(r.url())) freshGoogle.push(r.url())
})
await fresh.goto('http://localhost:5173/', { waitUntil: 'networkidle' })
check('banner shown on a first visit', await fresh.locator('.consent').isVisible())
check('Reject is offered as plainly as Accept', (await fresh.locator('.consent__btn').count()) === 2)
check('no ad script before a choice', (await fresh.locator('script[data-ads]').count()) === 0)
check('nothing requested from Google before consent', freshGoogle.length === 0, freshGoogle.join(' '))

await fresh.locator('.consent__btn', { hasText: 'Reject' }).click()
await fresh.waitForTimeout(600)
check('banner dismissed on reject', (await fresh.locator('.consent').count()) === 0)
check('still no ad script after reject', (await fresh.locator('script[data-ads]').count()) === 0)
check('still nothing from Google after reject', freshGoogle.length === 0, freshGoogle.join(' '))

await fresh.reload({ waitUntil: 'networkidle' })
check('choice remembered across a reload', (await fresh.locator('.consent').count()) === 0)
check('consent key stored', await fresh.evaluate(() => localStorage.getItem('throttlekeys.consent')) === 'denied')

// Change of mind, via the footer.
await fresh.locator('.site-footer__linkbtn', { hasText: 'Cookie choices' }).click()
await fresh.waitForTimeout(300)
check('footer re-opens the banner', await fresh.locator('.consent').isVisible())
await fresh.locator('.consent__btn', { hasText: 'Accept' }).click()
await fresh.waitForTimeout(1500)
check('ad script injected only after accept', (await fresh.locator('script[data-ads]').count()) === 1)
await fresh.screenshot({ path: 'shots/legal-consent.png' })
await fresh.close()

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
