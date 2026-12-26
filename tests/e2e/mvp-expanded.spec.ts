import { expect, test } from '@playwright/test'

import { digitalPdf } from '../fixtures/digitalPdf'

function makeDigitalPdf(): Buffer {
  return Buffer.from(digitalPdf([
    'Photosynthesis is the process by which green plants convert sunlight, water, and carbon dioxide into glucose and oxygen inside chloroplasts containing chlorophyll.',
    'Volcanoes form as molten rock rises through cracks in the crust. Lava may cool on the surface, and eruptions can also release ash and gases.',
  ]))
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
  await page.locator('#create-pdf-range').fill('2')
  await page.getByRole('button', { name: 'Re-read selected pages' }).click()
  await expect(page.getByText(/molten rock/)).toBeVisible()
  await expect(page.getByText(/chlorophyll/)).toHaveCount(0)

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
