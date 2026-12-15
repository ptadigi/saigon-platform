import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import { preview } from 'vite'

const server = await preview({ preview: { host: '127.0.0.1', port: 5374, strictPort: true } })
const errors = []
const warnings = []
let browser

async function waitReady(page, label) {
  const t0 = Date.now()
  const deadline = t0 + 150000
  let lastProgress = ''
  while (Date.now() < deadline) {
    const state = await page.evaluate(() => ({
      ready: document.body.classList.contains('ready'),
      failed: document.getElementById('loading')?.classList.contains('failed'),
      status: document.getElementById('status')?.textContent,
      progress: document.querySelector('.line')?.getAttribute('aria-valuenow')
    }))
    const tag = `${state.progress}%`
    if (tag !== lastProgress) {
      console.log(`[${label} ${Date.now() - t0}ms]`, tag)
      lastProgress = tag
    }
    if (state.failed) throw new Error(`${label} startup failed: ` + state.status)
    if (state.ready) {
      console.log(`${label} ready in ${Date.now() - t0}ms`)
      return
    }
    await page.waitForTimeout(400)
  }
  throw new Error(`${label} timed out. Last progress: ${lastProgress}`)
}

async function waitFrames(page, n) {
  await page.evaluate(
    count =>
      new Promise(resolve => {
        let i = 0
        function step() {
          if (++i >= count) resolve(null)
          else requestAnimationFrame(step)
        }
        requestAnimationFrame(step)
      }),
    n
  )
}

async function capturePose(page, x, z, yaw, pitch, outPath, frames = 2) {
  await page.evaluate(
    ([px, pz, pyaw, ppitch]) => {
      window.__setPose?.(px, pz, pyaw, ppitch)
    },
    [x, z, yaw, pitch]
  )
  await waitFrames(page, frames)
  await page.screenshot({ path: outPath, timeout: 90000 })
  console.log('Saved', outPath)
}

try {
  await mkdir('previews', { recursive: true })
  browser = await chromium.launch({
    executablePath: '/usr/bin/google-chrome',
    headless: true,
    args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
  })

  // Single loaded Chromium session covering both 2026 and 2126 (SSR + Planar) across 8 HD angles
  const page = await browser.newPage({ locale: 'vi-VN', viewport: { width: 1280, height: 720 } })
  page.on('pageerror', e => {
    console.error('[PAGEERROR]', e)
    errors.push('pageerror: ' + String(e))
  })
  page.on('console', m => {
    if (m.type() === 'error') {
      console.error('[CONSOLE ERROR]', m.text())
      errors.push('console.error: ' + m.text())
    } else if (m.type() === 'warning') {
      warnings.push(m.text())
    }
  })
  page.on('response', r => {
    if (r.status() >= 400) errors.push(`HTTP ${r.status()} ${r.url()}`)
  })

  await page.goto('http://127.0.0.1:5374/?perf=1')
  await waitReady(page, '2026+2126')
  await waitFrames(page, 1)

  console.log(
    '2026 title:',
    await page.title(),
    '| mode:',
    await page.locator('#perfMode').textContent(),
    '| draws:',
    await page.locator('#perfDraws').textContent()
  )

  await page.mouse.click(640, 360)
  await waitFrames(page, 2)
  await page.screenshot({ path: 'previews/qa-1-2026-platform-overview.png', timeout: 90000 })
  console.log('Saved previews/qa-1-2026-platform-overview.png')

  await capturePose(page, -2.85, 29.0, 0.36, -0.02, 'previews/qa-2-2026-hitachi-cab-closeup.png', 2)
  await capturePose(page, -2.1, -26.2, -1.15, -0.02, 'previews/qa-3-2026-poster-furniture.png', 2)
  await capturePose(page, 3.28, 45.5, -1.92, -0.19, 'previews/qa-4-2026-city-boulevard-bridge.png', 2)
  await capturePose(page, -3.1, -46.5, 0.99, 0.38, 'previews/qa-5-2026-landmark81-skyline.png', 2)

  // Switch instantaneously to 2126 on the same compiled WebGL 2 session
  await page.evaluate(() => window.__setEra?.(true))
  await capturePose(page, 2.15, 27.5, 0.42, 0.03, 'previews/qa-6-2126-platform-puddles-ssr.png', 2)

  const yearText = (await page.locator('#year').textContent())?.trim()
  const ssrPressed = await page.locator('#ssr').getAttribute('aria-pressed')
  console.log(
    '2126 year:',
    yearText,
    '| SSR pressed:',
    ssrPressed,
    '| mode:',
    await page.locator('#perfMode').textContent(),
    '| draws:',
    await page.locator('#perfDraws').textContent()
  )
  if (yearText !== '2126') throw new Error('Expected #year 2126, got ' + yearText)
  if (ssrPressed !== 'true') throw new Error('Expected #ssr aria-pressed=true in 2126')

  // Switch reflection mode from SSR to Planar
  await page.keyboard.press('KeyF')
  await waitFrames(page, 1)
  const ssrAfterToggle = await page.locator('#ssr').getAttribute('aria-pressed')
  const planarAfterToggle = await page.locator('#planar').getAttribute('aria-pressed')
  console.log('After KeyF -> SSR:', ssrAfterToggle, '| Planar:', planarAfterToggle, '| mode:', await page.locator('#perfMode').textContent())
  if (ssrAfterToggle !== 'false' || planarAfterToggle !== 'true') {
    throw new Error('Expected KeyF to switch water reflection to Planar')
  }

  await capturePose(page, -3.25, 14.5, 1.15, -0.25, 'previews/qa-7-2126-canal-lotus-planar.png', 1)
  await capturePose(page, 3.28, 45.5, -1.92, -0.18, 'previews/qa-8-2126-overgrown-city.png', 1)
  await page.close()

  if (warnings.length) {
    console.log(`Warnings (${warnings.length}):`)
    for (const w of [...new Set(warnings)].slice(0, 8)) console.log(' -', w.slice(0, 160))
  }
  if (errors.length) {
    throw new Error('Runtime errors detected:\n' + errors.join('\n'))
  }
  console.log('ALL VERIFICATION CHECKS PASSED')
} finally {
  if (browser) await browser.close()
  await server.httpServer.close()
}
