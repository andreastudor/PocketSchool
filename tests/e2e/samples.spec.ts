import { expect, test } from '@playwright/test'
import { samples } from '../../src/features/generate/samples'
import { demoSamples } from '../../src/features/generate/demoSamples'

test('judge can open and finish all three prepared English lessons offline', async ({ context, page, baseURL }, info) => {
  const unexpected: string[] = []
  context.on('request', request => {
    if (new URL(request.url()).pathname.startsWith('/api/')) unexpected.push(request.url())
  })
  await page.goto('/')
  await expect(page.getByText('Ready offline')).toBeVisible()
  await context.setOffline(true)
  await page.reload()
  for (const [width,height] of [[360,800],[1280,800]]) {
    await page.setViewportSize({width,height})
    await page.screenshot({path:info.outputPath(`demo-${width}.png`),fullPage:true})
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  }
  await page.getByRole('button',{name:'Try a sample lesson'}).click()
  await expect(page.locator('#sample-lessons')).toBeFocused()
  for (const {lesson} of demoSamples) {
    await page.getByText(lesson.title,{exact:true}).click()
    await expect(page.getByText(/Prepared sample/)).toBeVisible()
    await page.getByText('Start quiz').click()
    for (const question of lesson.questions) {
      await page.locator('.option').nth(question.correctIndex).click()
      await page.locator('main .primary').click()
    }
    await expect(page.locator('.result strong')).toHaveText('5 / 5')
    await page.locator('.brand').click()
  }
  await page.getByRole('button',{name:'My library'}).click()
  await expect(page.locator('.saved-lesson')).toHaveCount(3)
  await context.setOffline(false)
  expect(unexpected).toEqual([])
  expect(baseURL).toBeTruthy()
})

test('public demo is usable without uploads, secrets or an enabled API', async ({page,request}) => {
  const calls: string[] = []
  page.on('request', req => {
    if (req.url().includes('/api/') || new URL(req.url()).hostname !== '127.0.0.1') calls.push(req.url())
  })
  await page.goto('/')
  const scripts = await page.locator('script[src]').evaluateAll(nodes => nodes.map(n => (n as HTMLScriptElement).src))
  for (const script of scripts) {
    const bundle = await (await request.get(script)).text()
    expect(bundle).not.toContain('test-secret-placeholder')
    expect(bundle).not.toContain('11434/api/chat')
  }
  await expect(page.locator('input[type=file]')).toHaveCount(0)
  await page.getByRole('button', {name:'How it works'}).click()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toBeHidden()
  for (const [i, { lesson }] of samples.entries()) {
    await page.setViewportSize({width: [320,390,1280][i], height: 800})
    await page.getByText(lesson.title).click()
    await page.locator('summary').click()
    await expect(page.locator('.source p')).toContainText(samples[i].sourceText.slice(0,40))
    await expect(page.locator('dt')).toHaveCount(lesson.glossary.length)
    await page.getByText('Start quiz').click()
    for (const [n,q] of lesson.questions.entries()) {
      await page.locator('.option').nth((q.correctIndex + Number(n < i)) % 4).click()
      await expect(page.locator('.option:disabled')).toHaveCount(4)
      await expect(page.locator('.feedback p')).toHaveText(q.explanation)
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
      await page.locator('main .primary').click()
    }
    await expect(page.locator('.result > strong')).toHaveText(`${5-i} / 5`)
    await page.getByText('Try again', {exact:true}).click()
    await expect(page.locator('.option:enabled')).toHaveCount(4)
    await page.locator('.brand').click()
  }
  expect(calls).toEqual([])
  expect((await request.post('/api/lesson', {data:'invalid'})).status()).toBe(503)
})
