import { expect, test } from '@playwright/test'
import { samples } from '../../src/features/generate/samples'

test('cancelling generation restores the form and ignores the cancelled response', async ({page}) => {
  let release!: () => void
  const pending = new Promise<void>(resolve => { release = resolve })
  await page.route('**/api/lesson', async route => {
    await pending
    await route.fulfill({ json: { lesson: samples[0].lesson } }).catch(() => undefined)
  })
  await page.goto('/')
  await page.locator('#file-photo').setInputFiles('public/samples/ro-water.jpg')
  await page.getByLabel('Lesson language').selectOption('ro')
  await page.getByRole('checkbox').check()
  const requested = page.waitForRequest('**/api/lesson')
  await page.getByText('Generate lesson').click()
  await requested
  await page.getByRole('button', {name:'Cancel'}).click()
  await expect(page.getByText('Generate lesson')).toBeEnabled()
  release()
  await expect(page.locator('.reader')).toHaveCount(0)
})

test('upload interface remains hidden on a non-loopback host', async ({page, baseURL}) => {
  const remote = 'http://pocketdrop.example'
  await page.route(remote + '/**', async route => {
    const url = new URL(route.request().url())
    const response = await route.fetch({ url: new URL(url.pathname + url.search, baseURL).href })
    await route.fulfill({ response })
  })
  await page.goto(remote)
  await expect(page.getByText('Sample lessons')).toBeVisible()
  await expect(page.locator('input[type=file]')).toHaveCount(0)
})

test('local upload requires consent, handles a retake and opens a validated lesson', async ({page}) => {
  await page.setViewportSize({width: 360, height: 800})
  let calls = 0
  await page.route('**/api/lesson', route => {
    const { image, lessonLang } = route.request().postDataJSON()
    expect(image.startsWith('/9j/')).toBe(true)
    expect(lessonLang).toBe('ro')
    calls++
    return calls === 1 ? route.fulfill({ status:422, json:{error:'unreadable_source'} })
      : route.fulfill({json:{lesson:{...samples[0].lesson, createdAt:'2026-12-21T09:00:00Z'}}})
  })
  await page.goto('/')
  await page.locator('#file-photo').setInputFiles('tests/fixtures/ro-water-blur.jpg')
  await page.getByLabel('Lesson language').selectOption('ro')
  const generate = page.getByText('Generate lesson')
  await expect(generate).toBeDisabled()
  expect(calls).toBe(0)
  await page.getByRole('checkbox').check()
  await generate.click()
  await expect(page.getByRole('alert')).toContainText('Retake')
  await page.locator('#camera-photo').setInputFiles('public/samples/ro-water.jpg')
  await expect(generate).toBeDisabled()
  await page.getByRole('checkbox').check()
  await generate.click()
  await expect(page.locator('h1')).toHaveText('Circuitul apei')
  await expect(page.locator('details')).toHaveCount(0)
  expect(calls).toBe(2)
})

test('normalizes large and rotated images, handles a platform error, and removes preview', async ({page}) => {
  await page.goto('/')
  const jpeg = await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 2400
    canvas.height = 1200
    return canvas.toDataURL('image/jpeg').split(',')[1]
  })
  const raw = Buffer.from(jpeg,'base64')
  // EXIF orientation 6, 90 degrees clockwise.
  const exif = Buffer.from('ffe100224578696600004d4d002a00000008000101120003000000010006000000000000','hex')
  await page.locator('#file-photo').setInputFiles({
    name:'rotated.jpg', mimeType:'image/jpeg', buffer:Buffer.concat([raw.subarray(0,2),exif,raw.subarray(2)]),
  })
  const preview = page.getByAltText('Page preview')
  await expect(preview).toHaveJSProperty('naturalHeight',1600)
  await expect(preview).toHaveJSProperty('naturalWidth',800)
  await page.route('**/api/lesson', route => route.fulfill({status:413,body:'Too large'}))
  await page.getByRole('checkbox').check()
  await page.getByText('Generate lesson').click()
  await expect(page.getByRole('alert')).toContainText('too large')
  await page.getByText('Remove photo').click()
  await expect(preview).toHaveCount(0)
})
