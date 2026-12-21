import { expect, test } from '@playwright/test'
import { allSamples } from '../../src/features/generate/demoSamples'

const uiChecks = [
  { code: 'en', library: 'My library', study: 'Study flashcards', quiz: 'Start quiz', sampleTitle: 'The water cycle' },
  { code: 'ro', library: 'Biblioteca mea', study: 'Învață cu flashcarduri', quiz: 'Începe quizul', sampleTitle: 'Photosynthesis' },
  { code: 'fr', library: 'Ma bibliothèque', study: 'Réviser avec les cartes', quiz: 'Commencer le quiz', sampleTitle: 'Circuitul apei' },
] as const

test('UI language persists offline, stays independent of lesson language, and fits 320-1280px', async ({ context, page }) => {
  await page.goto('/')
  await expect(page.getByText('Ready offline')).toBeVisible()
  await context.setOffline(true)

  for (const check of uiChecks) {
    await page.getByRole('combobox', { name: /Interface language|Limba interfeței|Langue de l’interface/ }).selectOption(check.code)
    await expect(page.getByRole('button', { name: check.library })).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.lang)).toBe(check.code)

    for (const width of [320, 360, 390, 768, 1024, 1280]) {
      await page.setViewportSize({ width, height: 800 })
      const ok = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)
      expect(ok, `Overflow at ${width}px in ${check.code}`).toBe(true)
    }

    await page.getByText(check.sampleTitle, { exact: true }).click()
    await expect(page.getByRole('button', { name: check.quiz })).toBeVisible()
    await page.getByRole('button', { name: check.study }).click()
    await expect(page.locator('.flip-card')).toBeVisible()
    await page.locator('.brand').click()
  }

  // Persistence across offline reload.
  await page.reload()
  await expect(page.getByRole('button', { name: 'Ma bibliothèque' })).toBeVisible()
  await expect(page.getByText('Les volcans')).toBeVisible()
  expect(allSamples.length).toBeGreaterThanOrEqual(5)
})
