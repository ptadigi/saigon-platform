import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import { preview } from 'vite'

const server = await preview({ preview: { host: '127.0.0.1', port: 5374, strictPort: true } })
const errors = []
const warnings = []
let browser

async function waitReady(page, label) {
  const t0 = Date.now()
  const deadline = t0 + 90000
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

try {
  await mkdir('previews', { recursive: true })
  browser = await chromium.launch({
    executablePath: '/usr/bin/google-chrome',
    headless: true,
    args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
  })

  // 1) Verify 2026 Sunset, Hitachi Train, WASD movement, and KeyT transition wave
  const page = await browser.newPage({ locale: 'vi-VN', viewport: { width: 960, height: 540 } })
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
  await waitReady(page, '2026')
  await waitFrames(page, 2)

  console.log(
    '2026 title:',
    await page.title(),
    '| mode:',
    await page.locator('#perfMode').textContent(),
    '| draws:',
    await page.locator('#perfDraws').textContent()
  )

  await page.mouse.click(480, 270)
  await waitFrames(page, 2)
  await page.screenshot({ path: 'previews/2026-sunset-landmark81.png' })
  console.log('Saved previews/2026-sunset-landmark81.png')

  await page.keyboard.down('KeyW')
  await waitFrames(page, 4)
  await page.keyboard.up('KeyW')
  await page.screenshot({ path: 'previews/2026-hitachi-train.png' })
  console.log('Saved previews/2026-hitachi-train.png')

  await page.keyboard.press('KeyT')
  await waitFrames(page, 2)
  await page.screenshot({ path: 'previews/2026-to-2126-wave.png' })
  console.log('Saved previews/2026-to-2126-wave.png')
  await page.close()

  // 2) Verify 2126 Flooded station (?year=2126&perf=1) + SSR vs Planar toggle (KeyF)
  const page2126 = await browser.newPage({ locale: 'vi-VN', viewport: { width: 960, height: 540 } })
  page2126.on('pageerror', e => errors.push('pageerror(2126): ' + String(e)))
  page2126.on('console', m => {
    if (m.type() === 'error') errors.push('console.error(2126): ' + m.text())
  })
  page2126.on('response', r => {
    if (r.status() >= 400) errors.push(`HTTP ${r.status()} ${r.url()}`)
  })

  await page2126.goto('http://127.0.0.1:5374/?year=2126&perf=1')
  await waitReady(page2126, '2126')
  await waitFrames(page2126, 2)

  await page2126.mouse.click(480, 270)
  await page2126.keyboard.down('ArrowDown')
  await waitFrames(page2126, 3)
  await page2126.keyboard.up('ArrowDown')
  await waitFrames(page2126, 2)

  const yearText = await page2126.locator('#year').textContent()
  const ssrPressed = await page2126.locator('#ssr').getAttribute('aria-pressed')
  console.log(
    '2126 year:',
    yearText,
    '| SSR pressed:',
    ssrPressed,
    '| mode:',
    await page2126.locator('#perfMode').textContent(),
    '| draws:',
    await page2126.locator('#perfDraws').textContent()
  )
  await page2126.screenshot({ path: 'previews/2126-flooded-ssr.png' })
  console.log('Saved previews/2126-flooded-ssr.png')

  await page2126.keyboard.press('KeyF')
  await waitFrames(page2126, 2)
  const planarPressed = await page2126.locator('#planar').getAttribute('aria-pressed')
  console.log(
    '2126 Planar pressed:',
    planarPressed,
    '| mode:',
    await page2126.locator('#perfMode').textContent()
  )
  await page2126.screenshot({ path: 'previews/2126-flooded-planar.png' })
  console.log('Saved previews/2126-flooded-planar.png')

  if (errors.length) throw new Error('Browser errors detected:\n' + errors.join('\n'))
  if (yearText !== '2126' || ssrPressed !== 'true' || planarPressed !== 'true') {
    throw new Error(`State check failed: year=${yearText}, ssr=${ssrPressed}, planar=${planarPressed}`)
  }
  console.log('ALL VERIFICATION CHECKS PASSED. Warnings count:', warnings.length)
} finally {
  await browser?.close()
  await server.close()
}
