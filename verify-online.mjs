// Two browsers, one race.
//
// This is the only test that proves the thing actually works: it opens two
// independent browser contexts, has one open a room and the other follow the
// invite link, races them against each other through the deployed room server,
// and checks that both screens agreed on the passage, the grid and the result.
//
//   npm run dev        (in one terminal)
//   node verify-online.mjs
import { chromium } from 'playwright-core'

const URL = process.env.URL ?? 'http://localhost:5173/'
const NBSP = String.fromCharCode(160)

let failures = 0
const check = (name, ok, detail = '') => {
  console.log(`${ok ? '  PASS' : '  FAIL'}  ${name}${detail && !ok ? ' - ' + detail : ''}`)
  if (!ok) failures++
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const browser = await chromium.launch({
  executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  args: ['--use-gl=angle', '--use-angle=d3d11', '--enable-unsafe-swiftshader'],
})

const open = async (label) => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 780 } })
  const page = await context.newPage()
  page.setDefaultTimeout(60000)
  page.on('pageerror', (e) => console.log(`PAGEERROR[${label}]:`, e.message))
  page.on('console', (m) => m.type() === 'error' && console.log(`CONSOLE[${label}]:`, m.text()))
  return page
}

const host = await open('host')
const guest = await open('guest')

console.log('\n== Opening a room ==')
await host.goto(URL, { waitUntil: 'networkidle' })
await host.locator('.consent__btn', { hasText: 'Reject' }).click()
await host.locator('.btn', { hasText: 'Race other people' }).click()
await host.locator('.field__input').first().fill('Jay')
await host.locator('.btn--play', { hasText: 'Open a room' }).click()

await host.waitForSelector('.roomcode')
const code = (await host.locator('.roomcode').innerText()).trim()
check('a room opens with a code', /^[A-Z2-9]{4}$/.test(code), code)
await host.screenshot({ path: 'shots/online-lobby.png' })

console.log('\n== Joining by invite link ==')
await guest.goto(`${URL}#/play/${code}`, { waitUntil: 'networkidle' })
await guest.locator('.consent__btn', { hasText: 'Reject' }).click()
await guest.locator('.field__input').first().fill('Rival')
// The code box, specifically: the open-rooms list has Join buttons too.
await guest.locator('.online__join .btn').click()
await guest.waitForSelector('.roomcode')
check('the link drops you into the same room', (await guest.locator('.roomcode').innerText()).trim() === code)

await host.waitForFunction(() => document.querySelectorAll('.grid-list__row').length === 2)
const names = await host.locator('.grid-list__name').allInnerTexts()
check('the host sees both racers', names.length === 2, names.join())
check('names are what was typed', names.join(' ').includes('Jay') && names.join(' ').includes('Rival'))

// A third player with no code at all should still be able to find the room.
const finder = await open('finder')
await finder.goto(URL, { waitUntil: 'networkidle' })
await finder.locator('.consent__btn', { hasText: 'Reject' }).click()
await finder.locator('.btn', { hasText: 'Race other people' }).click()
await finder.waitForSelector('.roomlist, .online__note')
await finder.locator('.online__refresh').click()
await finder.waitForFunction(
  (wanted) => [...document.querySelectorAll('.roomlist__code')].some((e) => e.textContent.trim() === wanted),
  code,
  { timeout: 25000 },
)
check('an open room is listed without needing a code', true)
const listing = await finder.locator('.roomlist__row', { hasText: code }).innerText()
check('the listing names the host', listing.includes('Jay'), listing)
await finder.screenshot({ path: 'shots/online-lobbies.png' })
await finder.close()

// A shorter race than the default, so the test is not a two-minute wait.
console.log('\n== Host settings ==')
await host.locator('.slider__input').first().fill('500')
// Slow the bots right down: this test is about two humans racing each other,
// and a bot winning makes that comparison meaningless.
await host.locator('.slider__input').nth(2).fill('6')
await guest.waitForFunction(() =>
  [...document.querySelectorAll('.online__note')].some((n) => n.textContent.includes('500 m')),
)
check('settings reach the other player', true)

// The test itself is the host's to pick, same as the weather. Switched and
// switched back, so the rest of this file still races the type test.
check('the host picks the test', (await host.locator('.hostset__modes .modetab').count()) === 2)
await host.locator('.hostset__modes .modetab', { hasText: 'Click test' }).click()
await guest.waitForFunction(() =>
  [...document.querySelectorAll('.online__note')].some((n) => n.textContent.includes('Click test')),
)
check('and everyone else is told which it is', true)
check(
  'the text tiers go away with it',
  (await host.locator('.hostset__tiers').count()) === 0,
)
await host.locator('.hostset__modes .modetab', { hasText: 'Type test' }).click()
await host.waitForSelector('.hostset__tiers')
check('and come back', (await host.locator('.minitier').count()) === 6)

console.log('\n== Ready, and the lights ==')
await guest.locator('.btn', { hasText: 'Ready' }).click()
await host.locator('.btn', { hasText: 'Ready' }).click()

await Promise.all([
  host.waitForSelector('.typing__passage', { timeout: 90000 }),
  guest.waitForSelector('.typing__passage', { timeout: 90000 }),
])
check('both are on the grid', true)

const passageOf = (page) =>
  page.evaluate(
    (nbsp) => document.querySelector('.typing__passage')?.textContent.split(nbsp).join(' ') ?? '',
    NBSP,
  )
const [textA, textB] = await Promise.all([passageOf(host), passageOf(guest)])
check('both get the identical passage', textA.length > 0 && textA === textB, `${textA.slice(0, 40)} | ${textB.slice(0, 40)}`)

const carsOf = (page) => page.evaluate(() => document.querySelectorAll('.board__row').length)
const [carsA, carsB] = await Promise.all([carsOf(host), carsOf(guest)])
check('both see the same grid size', carsA === carsB && carsA > 2, `${carsA} vs ${carsB}`)

// Wait for the lights. Both inputs are focused first so the first keystroke
// lands the instant racing begins.
await Promise.all([host.locator('.typing__input').focus(), guest.locator('.typing__input').focus()])
await Promise.all([
  host.waitForFunction(() => !document.querySelector('.countdown')),
  guest.waitForFunction(() => !document.querySelector('.countdown')),
])
await host.screenshot({ path: 'shots/online-racing.png' })

// The passage is already on screen during the countdown, so it is read BEFORE
// the lights. Fetching it afterwards costs a couple of seconds of round trips
// and the bots do not wait - which is a handicap on the test, not the game.
const drive = async (page, text, wpm) => {
  const input = page.locator('.typing__input')
  const delay = Math.round(60000 / (wpm * 5))
  await input.pressSequentially(text.slice(0, 260), { delay })
}

await Promise.all([drive(host, textA, 150), drive(guest, textB, 85)])

console.log('\n== Results ==')
await host.waitForSelector('.results', { timeout: 60000 })
await guest.waitForSelector('.results', { timeout: 60000 })
await sleep(1500) // let the server's final standings land

const standingsOf = (page) => page.locator('.standing__name').allInnerTexts()
const [standA, standB] = await Promise.all([standingsOf(host), standingsOf(guest)])
check('the host sees the rival in the standings', standA.some((n) => n.includes('Rival')), standA.join())
check('the rival sees the host', standB.some((n) => n.includes('Jay')), standB.join())
check('both boards are the same size', standA.length === standB.length, `${standA.length} vs ${standB.length}`)

// Your own car is always labelled "You", so each screen names the same racer
// differently. What matters is not who won outright - a bot may well - but
// that both screens agree the quicker human finished ahead of the slower one.
const placeOf = (page, who) =>
  page.evaluate(
    (name) => {
      const rows = [...document.querySelectorAll('.standings__list li')]
      return rows.findIndex((li) => li.querySelector('.standing__name')?.textContent.trim() === name)
    },
    who,
  )
const [hostOnOwn, rivalOnHost] = await Promise.all([placeOf(host, 'You'), placeOf(host, 'Rival')])
const [rivalOnOwn, hostOnRival] = await Promise.all([placeOf(guest, 'You'), placeOf(guest, 'Jay')])
check('both humans are on the host board', hostOnOwn >= 0 && rivalOnHost >= 0, `${hostOnOwn}/${rivalOnHost}`)
check('both humans are on the rival board', rivalOnOwn >= 0 && hostOnRival >= 0, `${rivalOnOwn}/${hostOnRival}`)
check('the quicker human is ahead on their own board', hostOnOwn < rivalOnHost, `${hostOnOwn} vs ${rivalOnHost}`)
check('and the rival agrees', hostOnRival < rivalOnOwn, `${hostOnRival} vs ${rivalOnOwn}`)

await host.screenshot({ path: 'shots/online-results.png', fullPage: true })

console.log('\n== Back to the room ==')
await host.locator('.btn', { hasText: 'Back to the room' }).click()
await host.waitForSelector('.roomcode')
check('the room is still there afterwards', (await host.locator('.roomcode').innerText()).trim() === code)

await browser.close()
console.log(failures ? `\n${failures} CHECK(S) FAILED\n` : '\nALL CHECKS PASSED\n')
process.exit(failures ? 1 : 0)
