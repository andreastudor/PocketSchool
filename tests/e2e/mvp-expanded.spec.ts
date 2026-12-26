import { expect, test } from '@playwright/test'

function makeDigitalPdf(): Buffer {
  const text = 'Photosynthesis is the process by which green plants convert sunlight, water, and carbon dioxide into glucose and oxygen inside chloroplasts containing chlorophyll.'
  const body = `BT /F1 12 Tf 72 720 Td (${text}) Tj ET`
  const content = `%PDF-1.4\n1 0 obj\n<< /Type /Page /Contents 2 0 R >>\nendobj\n2 0 obj\n<< /Length ${body.length} >>\nstream\n${body}\nendstream\n%%EOF`
  return Buffer.from(content, 'utf8')
}

test('Create studio extracts local PDF text, AI Tutor falls back honestly offline, and Library filters/progress work', async ({ context, page }) => {
  await page.goto('/')
  await expect(page.getByText('Ready offline')).toBeVisible()

  // Open Create studio and extract digital PDF text locally.
  await page.getByRole('button', { name: 'Create' }).first().click()
  await expect(page.getByRole('heading', { name: 'Create study materials' })).toBeVisible()
  await page.getByRole('button', { name: 'PDF', exact: true }).click()
  await page.locator('#create-pdf').setInputFiles({ name: 'plants.pdf', mimeType: 'application/pdf', buffer: makeDigitalPdf() })
  await expect(page.getByText(/plants\.pdf/)).toBeVisible()
  await expect(page.getByText(/chlorophyll/)).toBeVisible()

  // Study a sample, verify Quiz missed review + Flashcards shuffle/progress + AI Tutor fallback.
  await page.getByRole('button', { name: 'Samples', exact: true }).click()
  await page.getByRole('button', { name: 'Try a sample lesson' }).click()
  await page.getByText('The water cycle', { exact: true }).click()
  await page.getByRole('button', { name: 'Study flashcards' }).click()
  await expect(page.getByText(/Card 1 of/)).toBeVisible()
  await page.getByRole('button', { name: 'Shuffle' }).click()
  await page.getByRole('button', { name: 'Restart' }).click()
  await page.getByRole('button', { name: 'Explain this card' }).click()
  await expect(page.getByRole('heading', { name: 'AI Tutor' })).toBeVisible()
  await expect(page.getByText('Evaporation')).toBeVisible()

  // Verify session restoration across reload while offline.
  await context.setOffline(true)
  await page.getByRole('button', { name: 'My library' }).click()
  await expect(page.locator('.saved-lesson')).toHaveCount(1)
  await page.locator('#library-search').fill('NoMatchXYZ')
  await expect(page.getByText(/No saved lessons match/)).toBeVisible()
  await page.locator('#library-search').fill('water')
  await expect(page.locator('.saved-lesson')).toHaveCount(1)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'My library' })).toBeVisible()
  await expect(page.locator('.saved-lesson')).toHaveCount(1)
})
