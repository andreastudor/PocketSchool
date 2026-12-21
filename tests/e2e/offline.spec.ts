import { expect, test } from '@playwright/test'
import { samples } from '../../src/features/generate/samples'

test('installable shell preserves library, quiz reports and deletion across offline cold reopen', async ({ context, page, baseURL }) => {
  const { lesson } = samples[0]
  await page.goto('/')
  await page.evaluate(async () => { await navigator.serviceWorker.ready })
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)
  const manifest = await page.evaluate(async () => {
    const url = document.querySelector<HTMLLinkElement>('link[rel=manifest]')!.href
    return await (await fetch(url)).json()
  })
  expect(manifest.display).toBe('standalone')
  expect(manifest.icons.some((icon: { sizes: string }) => icon.sizes === '192x192')).toBe(true)
  expect(manifest.icons.some((icon: { sizes: string }) => icon.sizes === '512x512')).toBe(true)
  expect(manifest.icons.some((icon: { purpose?: string }) => icon.purpose?.includes('maskable'))).toBe(true)
  await page.getByText(lesson.title, {exact:true}).click()
  await expect(page.locator('.reader')).toBeVisible()
  await page.getByRole('button', {name:'My library'}).click()
  await expect(page.locator('.saved-lesson')).toHaveCount(1)
  await page.getByRole('button', {name:'Protect saved lessons'}).click()
  await expect(page.locator('.library [role=status]')).toBeVisible()
  // Verify a public endpoint call cannot become part of the service worker cache.
  await page.evaluate(() => fetch('/api/lesson', {method:'POST', body:'invalid'}))
  const cached = await page.evaluate(async () =>
    (await Promise.all((await caches.keys()).map(async key => (await (await caches.open(key)).keys()).map(req => req.url)))).flat())
  expect(cached.some(url => new URL(url).pathname.startsWith('/api/'))).toBe(false)
  await context.setOffline(true)
  await page.close()
  const reopened = await context.newPage()
  await reopened.goto(baseURL!)
  await reopened.getByRole('button', {name:'My library'}).click()
  await expect(reopened.locator('.saved-lesson')).toHaveCount(1)
  await reopened.locator('.saved-lesson').click()
  await expect(reopened.locator('.reader h1')).toHaveText(lesson.title)
  await reopened.getByText('Start quiz').click()
  await reopened.getByRole('button', {name:'Report this question'}).click()
  await expect(reopened.getByRole('button', {name:/Question reported/})).toHaveAttribute('aria-pressed','true')
  for (const q of lesson.questions) {
    await reopened.locator('.option').nth(q.correctIndex).click()
    await reopened.locator('main .primary').click()
  }
  await expect(reopened.locator('.result strong')).toHaveText('5 / 5')
  await reopened.getByRole('button', {name:'My library'}).click()
  await reopened.locator('.saved-lesson').click()
  await reopened.getByText('Start quiz').click()
  await expect(reopened.getByRole('button', {name:/Question reported/})).toHaveAttribute('aria-pressed','true')
  await reopened.getByRole('button', {name:'My library'}).click()
  await reopened.getByRole('button', {name:'Delete ' + lesson.title}).click()
  await reopened.getByRole('button', {name:'Cancel', exact:true}).click()
  await expect(reopened.locator('.saved-lesson')).toHaveCount(1)
  await reopened.getByRole('button', {name:'Delete ' + lesson.title}).click()
  await reopened.getByRole('button', {name:'Delete lesson', exact:true}).click()
  await expect(reopened.getByText('No saved lessons yet')).toBeVisible()
  await reopened.reload()
  await reopened.getByRole('button', {name:'My library'}).click()
  await expect(reopened.getByText('No saved lessons yet')).toBeVisible()
  await context.setOffline(false)
})
