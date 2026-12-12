import { test, expect } from '@playwright/test'
import { readFile } from 'node:fs/promises'

test('explore evidence, change depth, open a neighbor, review, export and reload', async ({
  page,
}) => {
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/')
  const click = (name) =>
    page.getByRole('button', { name, exact: true }).click()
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
  const report = JSON.parse(
    await readFile(await (await pending).path(), 'utf8'),
  )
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
  await expect(page.locator('.identity')).toContainText('Low risk')
  expect(errors).toEqual([])
})

test('mobile CSV validation and analysis work with previously unseen account IDs', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await page.getByText('Import CSV').click()
  async function submit(text) {
    await page
      .locator('input[type=file]')
      .setInputFiles({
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
  await expect(page.locator('.signalList')).toContainText(
    'Circular transactions',
  )
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  )
  await page.getByText('Imported CSV').click()
  await page.getByText('Restore demo').click()
  await expect(page.locator('.identity')).toContainText('ACC-1042')
})
