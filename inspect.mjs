import { chromium } from 'playwright-core'
const b = await chromium.launch({
  executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  args: ['--enable-unsafe-swiftshader'],
})
const p = await b.newPage({ viewport: { width: 900, height: 620 } })
p.on('pageerror', (e) => console.log('PAGEERROR:', e.message))
p.on('console', (m) => m.type() === 'error' && console.log('CONSOLE:', m.text()))
const angles = process.env.ANGLES?.split(',') ?? ['rear', 'three-quarter', 'side', 'front-quarter']
for (const a of angles) {
  await p.goto(`http://localhost:5173/inspect.html?angle=${a}`, { waitUntil: 'networkidle' })
  await p.waitForFunction(() => window.__ready, { timeout: 30000 })
  await p.screenshot({ path: `shots/car-${a}.png` })
  console.log('shot', a)
}
await b.close()
