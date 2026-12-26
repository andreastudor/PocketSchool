import { expect, test } from '@playwright/test'
import { writeFile } from 'node:fs/promises'
import { responseSchema } from '../../src/lib/schema'
import { digitalPdf } from '../fixtures/digitalPdf'

const fixtures = [
  'public/samples/ro-water.jpg',
  'public/samples/en-plants.jpg',
  'public/samples/fr-volcano.jpg',
  'tests/fixtures/ro-water-blur.jpg',
  'tests/fixtures/en-plants-angle.jpg',
]

for (const path of fixtures) {
  test(path, async ({ page }, testInfo) => {
    const lang = path.split('/').pop()!.slice(0, 2)
    await page.goto('/')
    await page.locator('#file-photo').setInputFiles(path)
    await page.getByLabel('Lesson language').selectOption(lang)
    await page.getByRole('checkbox').check()
    const result = page.waitForResponse(response => response.url().endsWith('/api/lesson') && response.request().method() === 'POST')
    const start = Date.now()
    await page.getByRole('button', { name: 'Generate lesson' }).click()
    const response = await result
    const data = responseSchema.parse(await response.json())
    if ('error' in data) {
      console.info(path, Date.now() - start, 'ms', data.error)
      throw new Error(data.error)
    }
    await expect(page.locator('.reader')).toBeVisible()
    const elapsed = Date.now() - start
    await page.setViewportSize({ width: 390, height: 844 })
    await page.screenshot({ path: testInfo.outputPath('reader.png'), fullPage:true })
    console.info(path, elapsed, 'ms')
    // Educational test fixtures are original, non-personal pages. Retain the
    // validated lesson for independent review of the answer keys.
    await writeFile(testInfo.outputPath('generated-lesson.json'), JSON.stringify(data.lesson, null, 2))
    expect(data.lesson.lang).toBe(lang)
    await page.getByText('Start quiz').click()
    for (const q of data.lesson.questions) {
      await page.locator('.option').nth(q.correctIndex).click()
      await expect(page.locator('.feedback strong')).toHaveText('Correct!')
      if (q === data.lesson.questions[0]) {
        await page.screenshot({ path: testInfo.outputPath('quiz.png'), fullPage:true })
      }
      await page.locator('main .primary').click()
    }
    await expect(page.locator('.result strong')).toHaveText('5 / 5')
  })
}

test('digital PDF generates flashcards and the local tutor handles a follow-up', async ({ page }) => {
  test.setTimeout(85_000)
  const paragraph = [
    'A rain garden is a shallow planted basin that captures runoff from a roof or pavement.',
    'Water flows into the basin during a storm. A layer of mulch slows surface flow and catches sediment.',
    'The soil below the mulch absorbs water. Plant roots create channels that help water enter the soil.',
    'A shallow overflow carries excess water away when the basin fills during a heavy storm.',
    'Plants at the bottom must tolerate brief flooding. Plants at the edge experience drier soil.',
    'The basin should drain within a day or two so water does not remain standing.',
    'Keeping leaves out of the inlet allows water to reach the basin. Weeding helps young plants establish.',
    'A healthy rain garden reduces the volume of runoff that reaches the street.',
  ].join(' ')
  await page.goto('/')
  await page.getByRole('button', { name: 'Create', exact: true }).first().click()
  await page.getByRole('button', { name: 'PDF', exact: true }).click()
  await page.locator('#create-pdf').setInputFiles({
    name: 'rain-garden.pdf', mimeType: 'application/pdf', buffer: Buffer.from(digitalPdf([paragraph])),
  })
  await expect(page.getByText(/shallow planted basin/)).toBeVisible()
  await page.getByRole('checkbox').check()
  const generation = page.waitForResponse(response => response.url().endsWith('/api/lesson') && response.request().method() === 'POST')
  const start = Date.now()
  await page.getByRole('button', { name: 'Generate study pack' }).click()
  const generated = await generation
  expect(generated.status()).toBe(200)
  const result = responseSchema.parse(await generated.json())
  if ('error' in result || result.lesson.schemaVersion !== 2) throw new Error('Expected a Lesson v2')
  expect(result.lesson.source.kind).toBe('pdf')
  expect(result.lesson.flashcards?.length ?? 0).toBeGreaterThanOrEqual(3)
  console.info('Digital PDF generation', Date.now() - start, 'ms')
  await page.getByRole('button', { name: 'Ask AI Tutor' }).click()

  for (const prompt of ['What is the role of mulch in this garden?', 'How does that help during a storm?']) {
    await page.locator('#tutor-input').fill(prompt)
    const chat = page.waitForResponse(response => response.url().endsWith('/api/chat') && response.request().method() === 'POST')
    const sentAt = Date.now()
    await page.getByRole('button', { name: 'Send', exact: true }).click()
    const reply = await chat
    expect(reply.status()).toBe(200)
    expect(await reply.json()).toMatchObject({ reply: expect.any(String) })
    await expect(page.getByRole('button', { name: 'Send', exact: true })).toBeVisible()
    console.info('Tutor reply', Date.now() - sentAt, 'ms')
  }
  await expect(page.getByRole('log')).toContainText('How does that help during a storm?')
})
