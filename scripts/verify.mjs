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

async function capturePose(page, x, z, yaw, pitch, floorY, outPath, frames = 1) {
  await page.evaluate(
    ([px, pz, pyaw, ppitch, fy]) => {
      window.__setPose?.(px, pz, pyaw, ppitch, fy)
    },
    [x, z, yaw, pitch, floorY]
  )
  await waitFrames(page, frames)
  await page.screenshot({ path: outPath, timeout: 90000 })
  console.log('Saved', outPath)
}

function parseDrawsTris(raw) {
  const m = String(raw || '').match(/(\d+)\s*\/\s*([\d.]+)\s*([KM]?)/i)
  if (!m) return { draws: NaN, tris: NaN }
  const draws = Number(m[1])
  const val = Number(m[2])
  const unit = (m[3] || '').toUpperCase()
  const tris = unit === 'M' ? val * 1_000_000 : unit === 'K' ? val * 1_000 : val
  return { draws, tris }
}

try {
  await mkdir('previews', { recursive: true })
  browser = await chromium.launch({
    executablePath: '/usr/bin/google-chrome',
    headless: true,
    args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
  })

  // Single loaded Chromium session covering 2026 (Morning/Sunset/Night + 2F/1F/Skybridge/G) & 2126 (SSR + Planar)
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
  await page.waitForTimeout(260)

  // Click to engage 2026 simulation (~1-2s so Train A rests at Platform A with synced doors open)
  await page.mouse.click(640, 360)
  await waitFrames(page, 2)

  const perfText2026 = await page.locator('#perfDraws').textContent()
  const { draws, tris } = parseDrawsTris(perfText2026)
  console.log(
    '2026 title:',
    await page.title(),
    '| mode:',
    await page.locator('#perfMode').textContent(),
    '| draws/tris:',
    perfText2026,
    `(${draws} / ${tris})`
  )
  if (!Number.isFinite(draws) || draws > 460) {
    throw new Error(`Expected 2026 draws <= 460, got ${perfText2026}`)
  }
  if (!Number.isFinite(tris) || tris > 800_000) {
    throw new Error(`Expected 2026 tris <= 800K, got ${perfText2026}`)
  }

  // QA 1: 2026 Sunset (17:26) 2F Platform A — sculpted commuters w/ backpacks, ATAD canopy, Hitachi train w/ open doors
  await capturePose(page, -2.55, 19.5, -0.28, 0.03, 0, 'previews/qa-1.png', 1)

  // QA 2: 2026 Morning (07:30) North River Panorama — Parallel Cau Metro V-piers & flat box-girder Cau Sai Gon 1/2 + 110kV pylons
  await page.evaluate(() => window.__setTime?.('morning'))
  await capturePose(page, 32.0, 74.0, 2.64, 0.11, -11.2, 'previews/qa-2.png', 1)

  // QA 3: 2026 Night (20:30) Skybridge & Skyline — ~106m illuminated planted Skybridge, shophouses, Vinhomes & night traffic
  await page.evaluate(() => window.__setTime?.('night'))
  await capturePose(page, 18.5, -14.2, -2.18, 0.07, -5.4, 'previews/qa-3.png', 1)

  // QA 4: 2026 Sunset (17:26) 1F Concourse Ticket Hall — Ticket Office, 6 TVMs, 10 AFC flap-gates, sculpted walkers, route map
  await page.evaluate(() => window.__setTime?.('sunset'))
  await capturePose(page, -6.2, -32.0, 3.05, 0.01, -5.4, 'previews/qa-4.png', 1)

  // QA 5: 2026 Night (20:30) Ground G Street Life — Vendors in Non La, sculpted carts/stools, string bulbs, scooters & crosswalk
  await page.evaluate(() => window.__setTime?.('night'))
  await capturePose(page, 37.8, -29.5, 2.32, 0.02, -11.2, 'previews/qa-5.png', 1)

  // QA 6: 2026 Morning (07:30) Exterior Architectural Elevation, Sculpted Vehicles & Nguyen Huu Canh Traffic
  await page.evaluate(() => window.__setTime?.('morning'))
  await capturePose(page, 31.2, -26.5, 2.74, 0.08, -11.2, 'previews/qa-6.png', 1)

  // Switch instantaneously to 2126 on the same compiled WebGL 2 session
  await page.evaluate(() => {
    window.__setTime?.('sunset')
    window.__setEra?.(true)
  })
  // QA 7: 2126 Flooded Ruin (SSR water)
  await capturePose(page, 2.15, 27.5, 0.42, 0.03, 0, 'previews/qa-7.png', 1)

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

  // QA 8: 2126 Skybridge Planters (alpha-cutout bougainvillea) & Submerged Ground G Reflective Floodwater (-7.85m, Planar mode)
  await capturePose(page, 16.5, -15.3, 1.32, -0.26, -5.4, 'previews/qa-8.png', 1)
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
