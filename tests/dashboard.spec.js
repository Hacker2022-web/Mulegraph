import { test, expect } from '@playwright/test'
import { readFile } from 'node:fs/promises'

test('explore evidence, change depth, open a neighbor, review, export and reload', async ({
  page,
}) => {
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/?demo=classic')
  const click = (name) => page.getByRole('button', { name, exact: true }).click()
  const dialog = page.getByRole('dialog')
  await expect(page.locator('.identity')).toContainText('ACC-1042')
  await click('Circular paths')
  await expect(dialog.locator('details')).toHaveCount(8)
  await dialog.locator('summary').first().click()
  await expect(dialog.locator('table').first()).toBeVisible()
  await click('Close')
  await page.locator('.signal').first().click()
  await expect(dialog).toContainText('TX-012008')
  await expect(dialog.locator('tbody tr')).toHaveCount(3)
  await click('Close')
  await page.locator('.score').click()
  await expect(dialog).toContainText('Isolation Forest')
  await click('Close')
  await page.getByLabel('Network depth').selectOption('1')
  await expect(page.locator('.node')).toHaveCount(8)
  await click('Inspect ACC-7821')
  await expect(page.locator('.identity')).toContainText('ACC-7821')
  await click('Review account')
  await page.getByLabel('Disposition').selectOption('Escalated')
  await page.getByLabel('Analyst notes').fill('Confirm the loop')
  await click('Save review')
  const pending = page.waitForEvent('download')
  await click('Export case')
  const report = JSON.parse(await readFile(await (await pending).path(), 'utf8'))
  expect(report.account.id).toBe('ACC-7821')
  expect(report.review.notes).toBe('Confirm the loop')
  await page.reload()
  await click('Reviews')
  await expect(page.locator('tbody tr')).toHaveCount(1)
  await expect(page.locator('tbody')).toContainText('Escalated')
  await click('Communities')
  await page.locator('tbody tr').first().click()
  await expect(page.locator('h1')).toContainText('Community')
  await click('Accounts')
  await page.getByLabel('Search All accounts').fill('ACC-39001')
  await click('ACC-39001')
  await expect(page.locator('.identity')).toContainText('ACC-39001')
  await expect(page.locator('.score')).toContainText('Low risk')
  expect(errors).toEqual([])
})

test('mobile CSV validation and analysis work with previously unseen account IDs', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await page.getByText('Import CSV').click()
  async function submit(text) {
    await page.locator('input[type=file]').setInputFiles({
      name: 'tiny.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from(text),
    })
    await page.getByText('Analyze CSV').click()
  }
  await submit('bad')
  await expect(page.getByRole('alert')).toContainText('Required CSV columns')
  await submit(
    'transaction_id,source,target,amount,timestamp\nA,one,two,10000,2026-12-01T09:01:00Z\nB,two,three,9800,2026-12-01T09:02:00Z\nC,three,one,9600,2026-12-01T09:03:00Z',
  )
  await expect(page.locator('.node')).toHaveCount(3)
  await expect(page.locator('.source')).toContainText('tiny.csv')
  await expect(page.locator('.signalList')).toContainText('Circular transactions')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
  await page.locator('.source').click()
  await page.getByText('Restore demo').click()
  await expect(page.locator('.identity')).toContainText('ACC-4100')
})

test('rotate in 3D, zoom, reset, replay, pause and step the real ledger', async ({ page }) => {
  const errors = []
  page.on('pageerror', (err) => errors.push(err.message))
  await page.goto('/?demo=classic')
  const click = (name) => page.getByRole('button', { name, exact: true }).click()
  const node = page.getByRole('button', { name: 'Inspect ACC-7821' })
  const canvas = page.locator('canvas')
  await expect(node).toBeVisible()
  const origin = await node.boundingBox()
  const rect = await canvas.boundingBox()
  await page.mouse.move(rect.x + rect.width * 0.38, rect.y + rect.height * 0.57)
  await page.mouse.down()
  await page.mouse.move(rect.x + rect.width * 0.56, rect.y + rect.height * 0.63, { steps: 5 })
  await page.mouse.up()
  const rotated = await node.boundingBox()
  expect(Math.hypot(origin.x - rotated.x, origin.y - rotated.y)).toBeGreaterThan(25)
  await click('Reset view')
  expect((await node.boundingBox()).x).toBeCloseTo(origin.x, 1)
  await click('Zoom in')
  expect((await node.boundingBox()).x).toBeGreaterThan(origin.x)
  await click('2D')
  await expect(page.getByRole('button', { name: '2D' })).toHaveAttribute('aria-pressed', 'true')
  await click('3D')
  await click('Full screen')
  await expect(page.locator('.graph')).toHaveClass(/full/)
  await page.keyboard.press('Escape')
  await expect(page.locator('.graph')).not.toHaveClass(/full/)
  await expect(page.locator('.event-time')).toContainText('10:10:00')
  await click('Next transfer')
  await expect(page.locator('.event-time')).toContainText('10:12:00')
  await click('Previous transfer')
  await expect(page.locator('.transfer-readout')).toContainText('₹30,000')
  await page.locator('.signal').first().click()
  await click('Replay path')
  await expect(page.locator('.node')).toHaveCount(3)
  await click('Pause')
  await page.getByLabel('Replay position').fill('2')
  await expect(page.locator('.transfer-readout')).toContainText('₹29,000')
  await expect(page.locator('.event-time')).toContainText('10:14:00')
  await page.locator('.path-scope').click()
  await expect(page.locator('.node')).toHaveCount(17)
  await page.locator('.signal').last().click()
  await click('Replay path')
  await expect(page.locator('.node')).toHaveCount(6)
  await click('1×')
  await click('2×')
  await expect(page.getByLabel('Replay position')).toHaveValue('4')
  await expect(page.locator('.transfer-readout')).toContainText('₹24,400')
  await expect(page.getByRole('button', { name: 'Play transfers' })).toBeVisible()
  expect(errors).toEqual([])
})

test('delay changes the loop, score, case export and review scope, then restores', async ({
  page,
}) => {
  await page.goto('/?demo=classic')
  const click = (name) => page.getByRole('button', { name, exact: true }).click()
  await click('Simulate a delay')
  await expect(page.getByRole('dialog')).toContainText('TX-012008')
  await click('Run simulation')
  await expect(page.locator('.scenario-note')).toContainText('+60 min')
  await expect(page.locator('.node.selected .delta')).toHaveText('-32')
  await click('Compare simulation scores')
  await expect(page.locator('.changes tbody tr')).toHaveCount(10)
  await expect(page.locator('.changes tbody tr').filter({ hasText: 'ACC-1042' })).toContainText(
    '-32',
  )
  await click('Close')
  await expect(page.locator('.score')).toContainText('Original score 89 → Simulated 57')
  await expect(page.locator('.signalList')).not.toContainText('Circular transactions')
  await expect(page.locator('.event-time')).toContainText('11:10:00')
  await page.locator('.score').click()
  await expect(page.locator('.impact')).toContainText('Circular transactions no longer detected')
  await click('Close')
  await click('Review account')
  await page.getByLabel('Analyst notes').fill('Scenario note')
  await click('Save review')
  const download = page.waitForEvent('download')
  await click('Export case')
  const result = JSON.parse(await readFile(await (await download).path(), 'utf8'))
  expect(result.simulation.delayMinutes).toBe(60)
  expect(result.review.notes).toBe('Scenario note')
  await click('Restore original')
  await expect(page.locator('.score strong')).toContainText('89')
  await expect(page.locator('.signalList')).toContainText('Circular transactions')
  await expect(page.locator('.review')).toContainText('Review account')
  await click('Simulate a delay')
  await click('+5m')
  await click('Run simulation')
  await expect(page.locator('.score strong')).toContainText('100')
  await expect(page.locator('.signalList')).toContainText('Possible mule activity')
})

test('a delayed payment beyond the current hop filter stays available for inspection', async ({
  page,
}) => {
  await page.goto('/?demo=classic')
  const click = (name) => page.getByRole('button', { name, exact: true }).click()
  await page.getByLabel('Network depth').selectOption('1')
  await expect(page.locator('.node')).toHaveCount(8)
  await page.locator('.signal').last().click()
  await click('Replay path')
  await click('Pause')
  await page.getByLabel('Replay position').fill('4')
  await click('Simulate a delay')
  await expect(page.getByRole('dialog')).toContainText('TX-012016')
  await page.getByLabel('Delay in minutes').fill('41')
  await click('Run simulation')
  await click('Compare simulation scores')
  const impact = page.getByRole('dialog')
  await expect(impact).toContainText('TX-012016')
  await expect(impact).toContainText('outside the current replay')
  await click('Inspect sender ACC-7245')
  await expect(page.locator('.identity')).toContainText('ACC-7245')
  await expect(page.locator('.transfer-readout')).toContainText('ACC-8206')
  await expect(page.locator('.event-time')).toHaveAttribute('title', 'TX-012016')
  await click('Restore original')
  await expect(page.locator('.identity')).toContainText('ACC-7245')
})

test('a compact touch display keeps controls clear and supports reduced motion', async ({
  browser,
  baseURL,
}) => {
  const page = await browser.newPage({
    baseURL,
    viewport: { width: 320, height: 568 },
    hasTouch: true,
    isMobile: true,
    reducedMotion: 'reduce',
  })
  const tap = (name) => page.getByRole('button', { name, exact: true }).tap()
  await page.goto('/?demo=classic')
  await expect(page.locator('.node')).toHaveCount(17)
  const width = page.viewportSize().width
  const rect = async (name) => page.getByRole('button', { name, exact: true }).boundingBox()
  const control = await rect('Reset view')
  expect(control.x + control.width).toBeLessThanOrEqual(width)
  const paths = await rect('Circular paths')
  const toggle = await rect('3D')
  expect(paths.y + paths.height).toBeLessThanOrEqual(toggle.y + 2)
  await tap('View settings')
  const start = await rect('Inspect ACC-7821')
  await tap('Orbit right')
  const moved = await rect('Inspect ACC-7821')
  expect(Math.abs(start.x - moved.x)).toBeGreaterThan(5)
  await tap('Close settings')
  await tap('Reset view')
  await tap('Play transfers')
  await expect(page.locator('.event-time')).toContainText('10:12:00')
  await tap('Pause')
  await tap('2D')
  await tap('Inspect ACC-7821')
  await expect(page.locator('.identity')).toContainText('ACC-7821')
  await page.close()
})

test('select a directed curve and use the keyboard to move and restore the camera', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/?demo=classic')
  const inspect = (id) => page.getByRole('button', { name: 'Inspect ' + id, exact: true })
  await expect(inspect('ACC-7821')).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  const a = await inspect('ACC-3356').boundingBox()
  const b = await inspect('ACC-7821').boundingBox()
  // At the home bearing the upper arc peaks just above its right endpoint.
  const x = (a.x + a.width / 2 + b.x + b.width / 2) / 2
  const y = b.y + b.height / 2 - 16
  await page.mouse.move(x, y)
  await expect(page.locator('.hover-hint')).toContainText('₹29,500 total')
  await page.mouse.click(x, y)
  await expect(page.locator('.transfer-readout')).toContainText('₹29,500')
  await expect(page.locator('.event-time')).toHaveAttribute('title', 'TX-012009')
  const canvas = page.locator('canvas')
  await canvas.press('Shift+ArrowRight')
  expect((await inspect('ACC-3356').boundingBox()).x).toBeGreaterThan(a.x + 10)
  await canvas.press('Home')
  expect((await inspect('ACC-3356').boundingBox()).x).toBeCloseTo(a.x, 1)
  await canvas.press('ArrowLeft')
  expect((await inspect('ACC-3356').boundingBox()).x).not.toBeCloseTo(a.x, 1)
  await page.keyboard.press('/')
  await expect(page.getByLabel('Find account by ID')).toBeVisible()
})

test('audio starts on replay, follows payments and honors mute across reloads', async ({
  page,
}) => {
  await page.addInitScript(() => {
    window.tones = []
    const start = OscillatorNode.prototype.start
    OscillatorNode.prototype.start = function (...args) {
      window.tones.push(this.frequency.value)
      return start.apply(this, args)
    }
  })
  await page.goto('/?demo=classic')
  const click = (name) => page.getByRole('button', { name, exact: true }).click()
  await page.locator('.signal').first().click()
  const tones = () => page.evaluate(() => window.tones)
  expect(await tones()).toEqual([])
  await click('Replay path')
  await expect.poll(tones).toHaveLength(4)
  await click('Mute transfer sounds')
  const muted = await tones()
  await click('Next transfer')
  await click('Play transfers')
  await click('Pause')
  expect(await tones()).toEqual(muted)
  await page.reload()
  await click('Play transfers')
  expect(await tones()).toEqual([])
  await click('Enable transfer sounds')
  await expect.poll(async () => (await tones()).length).toBeGreaterThan(0)
})

test('risk and account labels keep the theme foreground on hover', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' })
  await page.goto('/')
  for (const theme of ['light', 'dark']) {
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme)
    const foreground = await page.locator('body').evaluate(el => getComputedStyle(el).color)
    for (const level of ['High', 'Medium', 'Low']) {
      const label = page.locator('.ledger-risk .' + level)
      await label.hover()
      await expect(label).toHaveCSS('color', foreground)
    }
    const account = page.locator('.node.selected')
    await account.hover()
    await expect(account.locator('span').first()).toHaveCSS('color', foreground)
    if (theme === 'light') await page.getByRole('button', { name: 'Switch to dark mode' }).click()
  }
})

test('opening screen respects reduced motion and can retry a failed ledger request', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'light' })
  const pending = new Promise(resolve => page.route('**/api/demo', route => resolve(route), { times: 1 }))
  await page.goto('/')
  const request = await pending
  await expect(page.locator('.loading .route').first()).toHaveCSS('animation-name', 'none')
  await page.getByRole('button', { name: 'Switch to dark mode' }).click()
  await request.fulfill({ status: 503, json: { detail: 'Ledger unavailable' } })
  await expect(page.getByRole('alert')).toContainText('Ledger unavailable')
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.locator('.identity')).toContainText('ACC-4100')
  await expect(page.locator('.loading')).toHaveCount(0)
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
})
