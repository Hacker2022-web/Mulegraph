import { test, expect } from '@playwright/test'
import { readFile } from 'node:fs/promises'

test('case board opens the measured trigger and both report downloads', async ({ page }) => {
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/')
  await page.getByRole('link', { name: /CBI case/ }).click()
  await expect(page.locator('.case-board h1')).toContainText('₹3.81 crore')
  await expect(page.locator('.case-board figure')).toContainText('2,341 accounts')
  await expect(page.locator('.case-story a')).toHaveAttribute('href', /2149124/)
  await page.getByRole('button', { name: 'Play 3D replay' }).click()
  await expect(page.getByRole('button', { name: '3D', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await page.getByRole('button', { name: 'Before alert' }).click()
  await expect(page.locator('.case-running')).toContainText('79.5%')
  await page.getByRole('button', { name: 'Next transfer' }).click()
  await expect(page.locator('.case-running')).toContainText(
    '89.2% forwarded · Rule met at SIM-0014',
  )
  await expect(page.locator('.transfer-readout')).toContainText('₹3,06,000')
  await page.getByRole('button', { name: 'Three hops' }).click()
  await expect(page.locator('.case-running')).toHaveText('P-01 → COL-01 → R-007 → D-0007')
  await page.getByRole('button', { name: 'Generate report' }).click()
  for (const [name, ext, prefix] of [
    ['Download PDF', 'pdf', '%PDF'],
    ['Download full report ZIP', 'zip', 'PK'],
  ]) {
    const downloading = page.waitForEvent('download')
    await page.getByRole('button', { name: new RegExp(name) }).click()
    const file = await downloading
    expect(file.suggestedFilename()).toBe('Velora-cbi-COL-01.' + ext)
    expect((await readFile(await file.path())).subarray(0, prefix.length).toString()).toBe(prefix)
  }
  await page.keyboard.press('Escape')
  await page.goBack()
  await expect(page.locator('.case-board')).toBeVisible()
  await page.getByRole('link', { name: 'Network demo' }).click()
  await expect(page.locator('.ledger')).toContainText('50,000')
  expect(errors).toEqual([])
})

test('the direct replay and checkpoints fit a narrow phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto('/?case=cbi#replay')
  await page.getByRole('button', { name: 'Mule alert' }).click()
  await expect(page.locator('.case-running')).toContainText('SIM-0014')
  expect(await page.evaluate(() => document.body.scrollWidth)).toBe(360)
  await page.getByRole('button', { name: 'Accounts', exact: true }).click()
  await expect(page.locator('.library')).toContainText('COL-01')
})

test('CBI playback advances when the first frame predates the audio start', async ({ page }) => {
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  await page.addInitScript(() => {
    const frame = window.requestAnimationFrame.bind(window)
    window.requestAnimationFrame = callback => frame(time => callback(time - 80))
  })
  await page.goto('/?case=cbi#replay')
  await expect(page.locator('.event-time')).toHaveAttribute('title', 'SIM-0002')
  expect(errors).toEqual([])
})
