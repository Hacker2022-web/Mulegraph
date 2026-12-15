import { test, expect } from '@playwright/test'
import { readFile } from 'node:fs/promises'

test('play both split cases, check evidence and export, delay a branch, then restore', async ({
  page,
}) => {
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  const click = (name) => page.getByRole('button', { name, exact: true }).click()
  const dialog = page.getByRole('dialog')
  await page.goto('/')
  await click('Flow cases')
  await expect(dialog).toContainText('62 of 62')
  await expect(dialog).toContainText('fictional transfers')
  await page.getByLabel('Search flow cases').fill('HUB-01')
  await page.locator('.flow-row').click()
  await click('Pause')
  await expect(page.locator('.node')).toHaveCount(5)
  await expect(page.locator('.flow-inspector')).toContainText('99%')
  await expect(page.locator('.flow-inspector')).toContainText('V1 flagged no accounts')
  await expect(page.locator('.summary')).toContainText('₹29,700 received')
  await click('View 5 transfers')
  await expect(dialog.locator('tbody tr')).toHaveCount(5)
  await expect(dialog).toContainText('F-104')
  await click('Close')
  const download = page.waitForEvent('download')
  await click('Export case')
  const result = JSON.parse(await readFile(await (await download).path(), 'utf8'))
  expect(result.replay.branches).toEqual([
    ['F-101', 'F-103'],
    ['F-102', 'F-104'],
  ])
  expect(result.replay.received).toBe(2970000)
  for (let i = 0; i < 4; i++) await click('Next transfer')
  await expect(page.locator('.event-time')).toHaveAttribute('title', 'F-104')
  await click('Simulate a delay')
  await click('Run simulation')
  await expect(page.locator('.scenario-note')).toContainText('62 → 61 flow cases')
  await click('Compare simulation scores')
  await expect(dialog).toContainText('from 62 to 61')
  await click('Close')
  await click('Restore original')
  await click('All cases')
  await page.getByLabel('Search flow cases').fill('HUB-02')
  await page.locator('.flow-row').click()
  await expect(page.locator('.node')).toHaveCount(6)
  await expect(page.locator('.flow-leg')).toHaveCount(3)
  await expect(page.locator('.flow-inspector')).toContainText('VIA-04 → VIA-06')
  await click('Flow cases')
  await click('Close')
  await page.locator('.path-scope').click()
  await expect(page.locator('.identity')).toContainText('HUB-02')
  await expect(page.locator('.ledger')).toContainText('7,037')
  expect(errors).toEqual([])
})

test('mobile import finds a new diamond without an opening credit', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const click = (name) => page.getByRole('button', { name, exact: true }).click()
  await page.goto('/')
  await click('Import CSV')
  await page.locator('input[type=file]').setInputFiles({
    name: 'new.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(
      'transaction_id,source,target,amount,timestamp\na,Origin,L,100,2026-01-01T00:00:00Z\nb,Origin,R,150,2026-01-01T00:01:00Z\nc,R,End,148,2026-01-01T00:02:00Z\nd,L,End,99,2026-01-01T00:03:00Z',
    ),
  })
  await click('Analyze CSV')
  await expect(page.locator('.flow-tab')).toContainText('1')
  await click('Flow cases')
  await page.locator('.flow-row').click()
  await expect(page.locator('.node')).toHaveCount(4)
  await expect(page.locator('.flow-inspector')).toContainText('₹247')
  await click('2D')
  await click('3D')
  expect(await page.evaluate(() => document.body.scrollWidth)).toBe(390)
  await click('Inspect End')
  await expect(page.locator('.identity')).toContainText('End')
})
