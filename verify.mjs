// End-to-end smoke test: plays real races in a headless browser.
// Start the dev server first, then: node verify.mjs
import { chromium } from 'playwright-core'

const URL = process.env.URL ?? 'http://localhost:5173/'
const shot = (n) => `shots/${n}.png`
const NBSP = String.fromCharCode(160)

const log = (...a) => console.log(...a)
let failures = 0
const check = (name, ok, detail = '') => {
  log(`${ok ? '  PASS' : '  FAIL'}  ${name}${detail ? ` - ${detail}` : ''}`)
  if (!ok) failures++
}

const browser = await chromium.launch({
  executablePath:
    process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  args: ['--enable-unsafe-swiftshader'],
})
const page = await browser.newPage({ viewport: { width: 1440, height: 810 } })
page.setDefaultTimeout(180000)

const consoleErrors = []
const badResponses = []
page.on('console', (m) => m.type() === 'error' && consoleErrors.push(m.text()))
page.on('pageerror', (e) => consoleErrors.push(`pageerror: ${e.message}`))
page.on('response', (r) => r.status() >= 400 && badResponses.push(`${r.status()} ${r.url()}`))

const passageText = () =>
  page.evaluate(
    (nbsp) => document.querySelector('.typing__passage').textContent.split(nbsp).join(' '),
    NBSP,
  )
const kmh = () =>
  page.evaluate(() => Number(document.querySelector('.speedo__read strong').textContent))
const tap = async (label, times) => {
  const btn = page.locator(`[aria-label="${label}"]`)
  for (let i = 0; i < times; i++) {
    if (await btn.isDisabled()) break
    await btn.click()
  }
}
const wpmDelay = (wpm) => Math.round(60000 / (wpm * 5))
const typedSoFar = () =>
  page.evaluate(() => document.querySelector('.typing__input')?.value ?? '')

// Type whatever is currently in front of the caret. The stream tops itself up,
// so this reads the passage fresh each time instead of holding a stale copy.
const typeAhead = async (chars, wpm) => {
  let done = 0
  while (done < chars) {
    if (await page.locator('.results').count()) return done
    const passage = await passageText()
    const already = (await typedSoFar()).length
    const chunk = passage.slice(already, already + Math.min(50, chars - done))
    if (!chunk) break
    await page.locator('.typing__input').pressSequentially(chunk, { delay: wpmDelay(wpm) })
    done += chunk.length
  }
  return done
}

const setSlider = async (index, value) => {
  await page.locator('.slider__input').nth(index).fill(String(value))
}
const startRace = async (tier, bots, { level = 30, metres = 1200 } = {}) => {
  await tap('Fewer opponents', 12)
  await tap('More opponents', bots - 2)
  await setSlider(0, level)
  await setSlider(1, metres)
  await page.locator('.tier', { hasText: tier }).click()
  await page.locator('.btn--play').click()
  await page.waitForSelector('.gate', { timeout: 120000 })
  await page.locator('.gate__start').click()
  await page.waitForSelector('.countdown', { timeout: 60000 })
  await page.waitForSelector('.countdown', { state: 'detached', timeout: 20000 })
}

await page.goto(URL, { waitUntil: 'networkidle' })

// Answer the cookie banner so it cannot sit over the controls.
if (await page.locator('.consent').count()) {
  await page.locator('.consent__btn', { hasText: 'Reject' }).click()
}

log('\n== Menu ==')
check('6 difficulty cards', (await page.locator('.tier').count()) === 6)
check('default 3 opponents', (await page.locator('.stepper__value strong').innerText()) === '3')

// --- Music ---
check('every track is offered', (await page.locator('.music__add').count()) === 11)
await page.locator('.music__add', { hasText: 'Gas Gas Gas' }).click()
await page.locator('.music__add', { hasText: 'Metamorphosis' }).click()
const queued = async () =>
  (await page.locator('.music__order .music__title').allInnerTexts()).map((t) => t.split(String.fromCharCode(10))[0])
check('tracks queue in the order picked', (await queued()).length === 2, (await queued()).join(' | '))
await page.locator('[aria-label="Move Metamorphosis earlier"]').click()
check('and can be reordered', (await queued())[0].startsWith('Metamorphosis'), (await queued()).join(' | '))
await page.locator('[aria-label="Remove Metamorphosis"]').click()
check('and removed again', (await queued()).length === 1, (await queued()).join(' | '))
await page.locator('.music__secs').fill('15')
check('rotation accepts an interval', (await page.locator('.music__secs').inputValue()) === '15')
await page.locator('.music__from').first().fill('45')
check(
  'a track can be started partway in',
  (await page.locator('.music__row').first().innerText()).includes('0:45'),
  await page.locator('.music__row').first().innerText(),
)
await tap('Fewer opponents', 12)
check('clamps at 2 opponents', (await page.locator('.stepper__value strong').innerText()) === '2')
await tap('More opponents', 20)
check('clamps at 10 opponents', (await page.locator('.stepper__value strong').innerText()) === '10')
check('plus disabled at the ceiling', await page.locator('[aria-label="More opponents"]').isDisabled())
await page.screenshot({ path: shot('1-menu') })

log('\n== Loading, grid and countdown ==')
await tap('Fewer opponents', 12)
await tap('More opponents', 1) // 3 opponents, 4 cars
// Opponent level, race length, and field of view down in Graphics.
check('three drag sliders on the menu', (await page.locator('.slider__input').count()) === 3)
check('five quality tiers offered', (await page.locator('.gfxopt').count()) === 5)
// Level 5 is about 23 wpm. This run spends ~15s deliberately idle on
// diagnostics, so at level 10 (~34 wpm) the result was a coin flip. The
// check is only meaningful if winning is unambiguous.
await page.locator('.slider__input').nth(0).fill('5')
await page.locator('.slider__input').nth(1).fill('900') // short race
check('level readout updates', (await page.locator('.slider__readout').first().innerText()) === 'Level 5')
check('length readout updates', (await page.locator('.slider__readout').nth(1).innerText()) === '0.9 km')
await page.locator('.tier', { hasText: 'Easy' }).click()
// The sampler has to be armed before Play: the track can finish building in
// less time than a single round-trip from the test runner.
await page.evaluate(() => {
  window.__pcts = []
  const tick = () => {
    const el = document.querySelector('.loader__pct')
    if (el && window.__pcts[window.__pcts.length - 1] !== el.textContent) {
      window.__pcts.push(el.textContent)
    }
    requestAnimationFrame(tick)
  }
  tick()
})
await page.locator('.btn--play').click()
await page.waitForSelector('.race3d', { timeout: 30000 })
await page.waitForSelector('.gate', { timeout: 120000 })
const pcts = await page.evaluate(() => window.__pcts)
log(`  loader showed ${pcts.join(' ') || '(none)'}`)
check('loading bar appears and climbs', pcts.length > 1, pcts.join(','))
check('loading reaches 100%', pcts[pcts.length - 1] === '100%', pcts[pcts.length - 1])

check('webgl canvas is live', await page.evaluate(() => {
  const c = document.querySelector('.race3d')
  return !!(c.getContext('webgl2') || c.getContext('webgl')) && c.width > 0
}))
check('grid offers both cameras', (await page.locator('.camopt').count()) === 2)
check('nothing moves before Start', (await page.locator('.countdown').count()) === 0)
await page.screenshot({ path: shot('2-grid') })

// Camera switching from the grid.
await page.locator('.camopt', { hasText: 'Cockpit' }).click()
await page.waitForTimeout(350)
check('cockpit selectable on the grid', await page.locator('.camopt--on').innerText().then((t) => t.includes('Cockpit')))
await page.screenshot({ path: shot('3-cockpit') })
await page.locator('.camopt', { hasText: 'Chase' }).click()

await page.locator('.gate__start').click()
await page.waitForSelector('.countdown', { timeout: 60000 })
const seen = new Set()
for (let i = 0; i < 12; i++) {
  const v = await page.evaluate(() => document.querySelector('.countdown__value')?.textContent)
  if (v) seen.add(v)
  await page.waitForTimeout(320)
  if (!(await page.locator('.countdown').count())) break
}
check('full 3-2-1-GO plays', ['3', '2', '1', 'GO'].every((v) => seen.has(v)), [...seen].join(','))
await page.waitForSelector('.board__row', { timeout: 20000 })
check('4 cars on the leaderboard', (await page.locator('.board__row').count()) === 4)

log('\n== Bots settle in rather than launching ==')
const botPcts = () =>
  page.evaluate(() =>
    [...document.querySelectorAll('.board__row')]
      .filter((r) => !r.classList.contains('board__row--you'))
      .map((r) => Number(r.querySelector('.board__pct').textContent.replace('%', ''))),
  )
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length

// The player types nothing through this stretch, so it measures bots alone.
const ramp = [mean(await botPcts())]
for (let i = 0; i < 3; i++) {
  await page.waitForTimeout(2000)
  ramp.push(mean(await botPcts()))
}
const legs = ramp.slice(1).map((v, i) => Number((v - ramp[i]).toFixed(2)))
log(`  average bot progress ${ramp.join(' -> ')}%  (per 2s: ${legs.join(', ')})`)
check('nobody boosts off the line', ramp[0] <= 3, `${ramp[0]}% at GO`)
check('bots build speed as they settle in', legs[legs.length - 1] > legs[0] * 1.25, legs.join(','))
// The leaderboard rounds progress to whole percent, and six seconds in the
// bots are all on 4% whatever their speed - so this used to fail about half
// the time on rounding alone. Wait until they have covered enough ground for
// a percent to mean something, then compare.
let spread = await botPcts()
for (let i = 0; i < 12 && Math.max(...spread) < 12; i++) {
  await page.waitForTimeout(1000)
  spread = await botPcts()
}
check('bots are not in lockstep', new Set(spread).size > 1, spread.join('/'))

log('\n== Driving ==')
const input = page.locator('.typing__input')
const openingLength = (await passageText()).length
check('starts stationary', (await kmh()) === 0)

await typeAhead(40, 90)
const driving = await kmh()
check('typing accelerates the car', driving > 60, `${driving} km/h`)
await page.screenshot({ path: shot('4-racing') })

// Wrong keys earn no road. The car still carries its momentum - it is a car,
// not a progress bar - but with nothing being banked it must bleed off speed
// exactly as if you had stopped typing.
const beforeBad = await kmh()
const nextChar = (await passageText())[(await typedSoFar()).length]
for (let i = 0; i < 10; i++) {
  await input.press(nextChar === 'Z' ? 'q' : 'Z')
  await page.waitForTimeout(180)
}
const afterBad = await kmh()
check(
  'hammering wrong keys does not drive the car',
  afterBad < beforeBad * 0.5,
  `${beforeBad} -> ${afterBad} km/h`,
)
check('wrong chars marked red', (await page.locator('.ch--bad').count()) > 0)
for (let i = 0; i < 10; i++) await input.press('Backspace')
check('backspacing clears the error', (await page.locator('.ch--bad').count()) === 0)

// Paste and caret-moving keys stay blocked.
await page.evaluate(() => {
  const dt = new DataTransfer()
  dt.setData('text/plain', 'CHEAT')
  document
    .querySelector('.typing__input')
    .dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }))
})
check('paste blocked', !(await input.inputValue()).includes('CHEAT'))
await input.press('ArrowLeft')
check(
  'arrow key cannot move the caret',
  (await page.evaluate(() => document.querySelector('.typing__input').selectionStart)) === 40,
)


log('\n== Lift off: the car coasts to a stop ==')
// Get back up to speed first - the mistyping test above left the car crawling.
// Enough to push the caret inside the lookahead window whatever length the
// random opening block happened to be: typing exactly to the boundary used
// to leave this a character or two short.
await typeAhead(90, 95)

// By now the caret is inside the lookahead window, so the stream must have
// topped itself up rather than running out of words.
const grownLength = (await passageText()).length
check(
  'the passage keeps topping itself up',
  grownLength > openingLength,
  `${openingLength} -> ${grownLength} chars`,
)
const roll = [await kmh()]
check('back up to speed', roll[0] > 60, `${roll[0]} km/h`)

// The hotkeys are exercised here, inside the roll-down, so checking them
// costs no extra track against the bots.
const keyLog = []
const waits = [900, 1200, 1500, 2500]
for (let i = 0; i < waits.length; i++) {
  if (i === 0) await page.keyboard.press('F2')
  if (i === 1) await page.keyboard.press('F5')
  if (i === 3) await page.keyboard.press('F5')
  await page.waitForTimeout(waits[i])
  roll.push(await kmh())
  keyLog.push(await page.locator('.viewkeys').innerText())
  if (i === 2) await page.screenshot({ path: shot('5b-cockpit-mirror') })
}
check('F2 turns the mirror on', keyLog[0].includes('mirror on'), keyLog[0])
check('F5 switches to the cockpit', keyLog[1].includes('cockpit'), keyLog[1])
check('F5 switches back to chase', keyLog[3].includes('chase'), keyLog[3])
check('page did not reload on F5', await page.evaluate(() => !!document.querySelector('.race3d')))
log(`  ${roll.join(' -> ')} km/h`)
check('does not stop instantly', roll[1] > 8, `${roll[1]} km/h after 0.9s`)
check('speed decays steadily', roll[1] > roll[2] && roll[2] > roll[3], roll.join(','))
check('rolls to a complete stop', roll[4] <= 3, `${roll[4]} km/h`)
check('prompts you to type', await page.locator('.speedo__hint').isVisible())
await page.screenshot({ path: shot('5-coasting') })

log('\n== Finish line ends the race ==')
const beforeFinish = (await passageText()).length
await typeAhead(4000, 110)
await page.waitForSelector('.results', { timeout: 60000 })
check('typing panel is gone once the line is crossed', (await page.locator('.typing').count()) === 0)
check('3D view torn down', (await page.locator('.race3d').count()) === 0)

const place = await page.locator('.verdict__place').innerText()
const stat = (n) => page.locator(`.statgrid .stat:nth-child(${n}) .stat__value`).innerText()
const net = Number(await page.locator('.stat--hero .stat__value').innerText())
const topSpeed = Number(await stat(4))
log(`  place=${place} net=${net} wpm, top speed=${topSpeed} km/h`)
check('placed 1st against level 5 bots', place === '1st', `got ${place}`)
check('net wpm is sane', net > 20 && net < 400)
check('top speed recorded', topSpeed > 80, `${topSpeed} km/h`)
// 900 m of road at five metres a character is about 180 characters.
const correctChars = Number(await stat(6))
log(`  typed ${correctChars} characters (900 m ~= 180); stream reached ${beforeFinish}`)
check(
  'race length matched the slider',
  correctChars > 150 && correctChars < 230,
  String(correctChars),
)
check('standings list all 4 racers', (await page.locator('.standing').count()) === 4)
check('chart rendered', (await page.locator('.chart__line').count()) === 1)
check('chart has error markers', (await page.locator('.chart__err').count()) > 0)
check('mistake breakdown present', (await page.locator('.miss').count()) > 0)
const row = page.locator('.miss').first()
check(
  'mistake row shows a visible difference',
  (await row.locator('.miss__typed').innerText()) !== (await row.locator('.miss__want').innerText()),
)
await page.screenshot({ path: shot('6-results'), fullPage: true })

log('\n== Eleven cars, level 95 opponents ==')
await page.locator('.btn--ghost', { hasText: 'Change settings' }).click()
await page.waitForSelector('.menu')
await startRace('God', 10, { level: 95, metres: 1600 })
await page.waitForSelector('.board__row', { timeout: 20000 })
check('11 cars on the leaderboard', (await page.locator('.board__row').count()) === 11)

const godPassage = await passageText()
check('god text is symbol-heavy', /[|&{}<>$~^]/.test(godPassage), godPassage.slice(0, 40))
const godOpening = godPassage.length
await typeAhead(140, 70)
const godGrown = (await passageText()).length
check(
  'the stream keeps feeding on the longest tier',
  godGrown > godOpening,
  `${godOpening} -> ${godGrown} chars`,
)
const standings = await page.evaluate(() =>
  [...document.querySelectorAll('.board__row')].map((r) => ({
    you: r.classList.contains('board__row--you'),
    pct: Number(r.querySelector('.board__pct').textContent.replace('%', '')),
  })),
)
const me = standings.find((r) => r.you)
const bots = standings.filter((r) => !r.you)
log(`  you ${me.pct}% vs bots ${bots.map((b) => b.pct).join('/')}%`)
check('level 95 bots are ahead of a 70 wpm human', bots.every((b) => b.pct > me.pct))
await page.screenshot({ path: shot('7-god-grid') })

log('\n== Pausing, and the graphics that go with it ==')
// Done on the eleven-car grid: switching tiers rebuilds the city, and this
// is the heaviest one there is.
const renderInfo = () =>
  page.evaluate(() => {
    // Render once on demand before reading the counters. The mirror draws
    // after the scene does, and it is the last pass that info describes.
    window.__renderer.render(window.__scene, window.__camera)
    return {
      calls: window.__renderer.info.render.calls,
      pixelRatio: window.__renderer.getPixelRatio(),
      shadows: window.__renderer.shadowMap.enabled,
      fov: Math.round(window.__camera.fov),
    }
  })

const extreme = await renderInfo()
await page.keyboard.press('Escape')
await page.waitForSelector('.pause', { timeout: 5000 })
check('Escape stops the race rather than ending it', (await page.locator('.race3d').count()) === 1)

const clockAt = () => page.locator('.pill', { hasText: 'time' }).locator('.pill__value').innerText()
const frozen = await clockAt()
await page.waitForTimeout(1500)
check('the clock stops with it', (await clockAt()) === frozen, `${frozen} -> ${await clockAt()}`)

await page.locator('.pause .gfxopt', { hasText: 'Low' }).click()
await page.waitForTimeout(2500)
const low = await renderInfo()
log(`  extreme ${extreme.calls} draw calls -> low ${low.calls}`)
check('Low draws less of the world', low.calls < extreme.calls, `${extreme.calls} -> ${low.calls}`)
check('Low turns the shadow pass off', !low.shadows)
check('Low renders below the display resolution', low.pixelRatio < extreme.pixelRatio)

await page.locator('.pause .gfx__fov input').fill('95')
await page.waitForTimeout(900)
const wide = await renderInfo()
check('the field of view follows the slider', wide.fov > extreme.fov + 10, `${extreme.fov} -> ${wide.fov}`)

await page.locator('.pause .btn--play').click()
await page.waitForSelector('.pause', { state: 'detached' })
await page.waitForTimeout(900)
check('the clock runs again on resume', (await clockAt()) !== frozen, `${frozen} -> ${await clockAt()}`)
check('the typing box is live again', await page.locator('.typing__input').isEnabled())

log('\n== The click test ==')
// The last race is still running: leave it the only way out of an offline
// race now that the corner button pauses rather than quits.
await page.keyboard.press('Escape')
await page.waitForSelector('.pause')
await page.locator('.pause .btn--ghost', { hasText: 'Forfeit' }).click()
await page.waitForSelector('.menu')
check('two tests to choose from', (await page.locator('.modetab').count()) === 2)
check('six text tiers in the type test', (await page.locator('.tier').count()) === 6)

await page.locator('.modetab', { hasText: 'Click test' }).click()
check('nothing to read, so nothing to pick', (await page.locator('.tier').count()) === 0)
const levelCaption = await page.locator('.slider__caption').first().innerText()
check('the opponent dial is quoted in clicks', /cps/.test(levelCaption), levelCaption)
const lengthCaption = await page.locator('.slider__caption').nth(1).innerText()
check('and so is the race length', /clicks/.test(lengthCaption), lengthCaption)

await tap('Fewer opponents', 12)
await tap('More opponents', 1)
await setSlider(0, 20)
await setSlider(1, 600)
await page.locator('.btn--play').click()
await page.waitForSelector('.gate', { timeout: 120000 })
check('the grid says what the throttle is', (await page.locator('.gate__prompt').innerText()).includes('Click'))
await page.locator('.gate__start').click()
await page.waitForSelector('.countdown', { state: 'detached', timeout: 60000 })

check('a click surface instead of a passage', (await page.locator('.clickpad').count()) === 1)
check('and no typing box at all', (await page.locator('.typing__input').count()) === 0)

const pad = await page.locator('.clickpad').boundingBox()
const tapRoad = () => page.mouse.click(pad.x + pad.width / 2, pad.y + pad.height * 0.42)
for (let i = 0; i < 14; i++) {
  await tapRoad()
  await page.waitForTimeout(110)
}
check('clicks are counted', (await page.locator('.clickpad__count').innerText()) === '14')
const clickPills = (await page.locator('.pill').allInnerTexts()).join(' ')
check('the HUD counts in clicks, not words', /cps/i.test(clickPills) && !/wpm/i.test(clickPills), clickPills)
check('clicking moves the car', (await kmh()) > 30, `${await kmh()} km/h`)

// The Pause button has a click surface laid over the whole window; it still
// has to be reachable, and the race still has to stop.
await page.locator('.forfeit').click()
await page.waitForSelector('.pause', { timeout: 5000 })
const heldAt = await page.locator('.clickpad__count').innerText()
await page.mouse.click(300, 300)
await page.waitForTimeout(300)
check('a paused race banks nothing', (await page.locator('.clickpad__count').innerText()) === heldAt)
await page.locator('.pause .btn--play').click()
await page.waitForSelector('.pause', { state: 'detached' })

while ((await page.locator('.clickpad').count()) > 0) {
  await tapRoad()
  await page.waitForTimeout(95)
}
await page.waitForSelector('.results', { timeout: 60000 })
const clickStats = await page.locator('.statgrid').innerText()
log(`  ${clickStats.split(String.fromCharCode(10)).join(' | ')}`)
check('results lead on clicks per second', /CLICKS PER SECOND/i.test(clickStats), clickStats.slice(0, 40))
check('no accuracy, because a click cannot be wrong', !/ACCURACY/i.test(clickStats))
check('and no mistake breakdown', (await page.locator('.mistakes').count()) === 0)
check('the pace chart is still drawn', (await page.locator('.chart__svg').count()) === 1)
await page.screenshot({ path: shot('8-click-results') })

// Back to the type test, and the passage comes back with it.
await page.locator('.btn--ghost', { hasText: 'Change settings' }).click()
await page.waitForSelector('.menu')
await page.locator('.modetab', { hasText: 'Type test' }).click()
check('the text tiers return', (await page.locator('.tier').count()) === 6)

log('\n== God level ==')
await page.locator('.modetab', { hasText: 'Type test' }).click()

// Nothing of God level should have been fetched by anyone who has not asked
// for it. The chunk is named after the module that dominates it.
const godRequests = []
page.on('request', (r) => /livingTrees|grassVerge|roadDust|twentyTrees/.test(r.url()) && godRequests.push(r.url()))
check('nothing of it is loaded until it is picked', godRequests.length === 0, godRequests.join())

// Whatever the earlier sections left it on.
const tierBefore = await page.locator('.gfxopt--on .gfxopt__label').innerText()
await page.locator('.gfxopt', { hasText: 'God level' }).click()
check('picking it asks first', (await page.locator('.warnbox').count()) === 1)
const warning = await page.locator('.warnbox__card').innerText()
check('the warning says what it costs', /frame rate|not hold/i.test(warning), warning.slice(0, 60))
await page.locator('.warnbox .btn--ghost').click()
check(
  'declining leaves the setting alone',
  (await page.locator('.gfxopt--on .gfxopt__label').innerText()) === tierBefore,
  tierBefore,
)

await page.locator('.gfxopt', { hasText: 'God level' }).click()
await page.locator('.warnbox .btn--play').click()
check('accepting turns it on', (await page.locator('.gfxopt--on').innerText()).includes('God level'))
check('and it says so afterwards', (await page.locator('.gfx__warned').count()) === 1)

await tap('Fewer opponents', 12)
await setSlider(0, 20)
await setSlider(1, 600)
const buildStarted = Date.now()
await page.locator('.btn--play').click()
await page.waitForSelector('.gate', { timeout: 180000 })
log(`  track built in ${((Date.now() - buildStarted) / 1000).toFixed(1)}s`)
check('its own code is fetched once it is', godRequests.length > 0, String(godRequests.length))

await page.locator('.gate__start').click()
await page.waitForSelector('.countdown', { state: 'detached', timeout: 60000 })
await typeAhead(90, 90)

const god = await page.evaluate(() => {
  let blades = 0
  let grown = 0
  let dust = 0
  let lights = 0
  // Render once on demand: the mirror draws after the scene does, and the
  // counters describe whichever pass went last.
  window.__renderer.render(window.__scene, window.__camera)
  window.__scene.traverse((o) => {
    if (o.isPointLight) lights++
    if (o.isInstancedMesh && o.geometry.attributes.aAlpha) dust = o.count
    else if (o.isInstancedMesh && o.geometry.attributes.color && o.count > 400) blades += o.count
    if (o.userData?.tree) grown++
  })
  return { blades, grown, dust, lights, tris: window.__renderer.info.render.triangles }
})
log(`  ${god.grown} grown trees, ${god.blades} grass blades, ${god.tris.toLocaleString()} triangles on screen`)
check('the verge is planted with grown trees', god.grown > 20, String(god.grown))
check('there is grass in it', god.blades > 20000, String(god.blades))
check('and grit coming off the road', god.dust > 0, String(god.dust))
check('the pipes throw a light', god.lights === 1, String(god.lights))
// Distance falloff is the difference between this running and not: without
// it the crowns alone are fifteen million triangles.
check('distant crowns are thinned out', god.tris < 9000000, god.tris.toLocaleString())

await page.keyboard.press('Escape')
await page.waitForSelector('.pause')
await page.locator('.pause .gfxopt', { hasText: 'High' }).click()
await page.waitForTimeout(2500)
const backToHigh = await page.evaluate(() => {
  let grown = 0
  window.__scene.traverse((o) => {
    if (o.userData?.tree) grown++
  })
  return grown
})
check('dropping back puts the ordinary world back', backToHigh === 0, String(backToHigh))
await page.locator('.pause .btn--ghost', { hasText: 'Forfeit' }).click()
await page.waitForSelector('.menu')

log('\n== Health ==')
check('no console errors', consoleErrors.length === 0, consoleErrors.join(' / '))
check('no failed requests', badResponses.length === 0, badResponses.join(' / '))

await page.setViewportSize({ width: 390, height: 844 })
await page.waitForTimeout(500)
const overflow = await page.evaluate(
  () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
)
check('no horizontal overflow at 390px', overflow <= 1, `${overflow}px`)
await page.screenshot({ path: shot('8-mobile') })

await browser.close()
log(`\n${failures === 0 ? 'ALL CHECKS PASSED' : `${failures} CHECK(S) FAILED`}`)
process.exit(failures === 0 ? 0 : 1)
