import { expect,test } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { gzipSync } from 'node:zlib'
import { demoSamples } from '../../src/features/generate/demoSamples'
import { decodeLesson, encodeLesson, MAX_COMPRESSED, MAX_INFLATED } from '../../src/features/transfer/codec'

const {lesson} = demoSamples[0]

test('two isolated offline contexts transfer a real file and preserve local reports on re-import', async ({ browser, baseURL }, info) => {
  const a = await browser.newContext({acceptDownloads:true})
  const b = await browser.newContext()
  try {
    const sender = await a.newPage()
    const receiver = await b.newPage()
    for (const page of [sender,receiver]) {
      await page.goto(baseURL!)
      await expect(page.getByText('Ready offline')).toBeVisible()
    }
    await sender.getByText(lesson.title,{exact:true}).click()
    await sender.getByText('Start quiz').click()
    await sender.getByRole('button',{name:'Report this question'}).click()
    await expect(sender.getByRole('button',{name:/Question reported/})).toBeVisible()
    await sender.getByRole('button',{name:'My library'}).click()
    await receiver.getByRole('button',{name:'My library'}).click()
    await expect(receiver.getByText('No saved lessons yet')).toBeVisible()
    await a.setOffline(true)
    await b.setOffline(true)
    for (const [width,height] of [[360,800],[1280,800]]) {
      await sender.setViewportSize({width,height})
      await sender.screenshot({path:info.outputPath(`library-${width}.png`),fullPage:true})
      expect(await sender.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    }
    const download = sender.waitForEvent('download')
    await sender.getByRole('button',{name:'Download '+lesson.title+' as .psl'}).click()
    const file = await download
    expect(file.suggestedFilename()).toMatch(/\.psl$/)
    const path = info.outputPath('from-sender.psl')
    await file.saveAs(path)
    const bytes = await readFile(path)
    expect(await decodeLesson(bytes)).toEqual(lesson)
    expect(bytes.length).toBeLessThan(MAX_COMPRESSED)
    await receiver.locator('#import-lesson').setInputFiles(path)
    await expect(receiver.locator('.saved-lesson')).toHaveCount(1)
    await receiver.reload()
    await receiver.getByRole('button',{name:'My library'}).click()
    await receiver.locator('.saved-lesson').click()
    await receiver.getByText('Start quiz').click()
    // The sender's local report never traveled.
    await expect(receiver.getByRole('button',{name:'Report this question'})).toHaveAttribute('aria-pressed','false')
    await receiver.getByRole('button',{name:'Report this question'}).click()
    await expect(receiver.getByRole('button',{name:/Question reported/})).toBeVisible()
    for (const q of lesson.questions) {
      await receiver.locator('.option').nth(q.correctIndex).click()
      await receiver.locator('main .primary').click()
    }
    await expect(receiver.locator('.result strong')).toHaveText('5 / 5')
    await receiver.getByRole('button',{name:'My library'}).click()
    const changed = await encodeLesson({...lesson,title:'Different title with same ID'})
    await receiver.locator('#import-lesson').setInputFiles({name:'duplicate.psl', mimeType:'application/gzip',buffer:Buffer.from(changed)})
    await expect(receiver.getByText(/original and your reports were kept/)).toBeVisible()
    await expect(receiver.locator('.saved-lesson')).toHaveCount(1)
    await expect(receiver.locator('.saved-lesson')).toContainText(lesson.title)
    await receiver.locator('.saved-lesson').click()
    await receiver.getByText('Start quiz').click()
    await expect(receiver.getByRole('button',{name:/Question reported/})).toHaveAttribute('aria-pressed','true')
    await receiver.getByRole('button',{name:'My library'}).click()
    await expect(receiver.locator('.saved-lesson')).toHaveCount(1)
    const badFiles = [
      {name:'corrupt.psl',bytes:Buffer.from([1,2,3])},
      {name:'oversize.psl',bytes:Buffer.alloc(MAX_COMPRESSED+1)},
      {name:'bomb.psl',bytes:gzipSync('x'.repeat(MAX_INFLATED+1))},
    ]
    for (const invalid of badFiles) {
      await receiver.locator('#import-lesson').setInputFiles({name:invalid.name,mimeType:'application/gzip',buffer:invalid.bytes})
      await expect(receiver.locator('.file-import [role=alert]')).toBeVisible()
      await expect(receiver.locator('.saved-lesson')).toHaveCount(1)
    }
    await receiver.reload()
    await receiver.getByRole('button',{name:'My library'}).click()
    await expect(receiver.locator('.saved-lesson')).toHaveCount(1)
  } finally { await a.close(); await b.close() }
})

test('imported text is rendered literally and mock native share receives only a validated .psl file', async ({ context,page }) => {
  await context.addInitScript(() => {
    Object.defineProperty(navigator,'canShare',{value:() => true, configurable:true})
    Object.defineProperty(navigator,'share',{value:async (data:ShareData) => {
      const file = data.files![0]
      const result = {name:file.name,bytes:Array.from(new Uint8Array(await file.arrayBuffer()))}
      sessionStorage.setItem('test-share',JSON.stringify(result))
    },configurable:true})
  })
  await page.goto('/')
  await expect(page.getByText('Ready offline')).toBeVisible()
  await context.setOffline(true)
  await page.getByRole('button',{name:'My library'}).click()
  await expect(page.getByText('No saved lessons yet')).toBeVisible()
  const maliciousTitle = '<img src=x onerror=alert(1)>'
  const imported = {...lesson,id:'f'.repeat(64),title:maliciousTitle}
  await page.locator('#import-lesson').setInputFiles({
    name:'text.psl',mimeType:'application/gzip',buffer:Buffer.from(await encodeLesson(imported)),
  })
  await expect(page.locator('.saved-lesson')).toContainText(maliciousTitle)
  await page.locator('.saved-lesson').click()
  await expect(page.locator('.reader h1')).toHaveText(maliciousTitle)
  await expect(page.locator('.reader h1 img')).toHaveCount(0)
  await page.getByRole('button',{name:'My library'}).click()
  await page.getByRole('button',{name:'Share file'}).click()
  await page.getByRole('button',{name:'Open share sheet'}).click()
  await expect.poll(() => page.evaluate(() => !!sessionStorage.getItem('test-share'))).toBe(true)
  const shared = await page.evaluate(() => JSON.parse(sessionStorage.getItem('test-share')!))
  expect(shared.name).toMatch(/\.psl$/)
  expect(await decodeLesson(Uint8Array.from(shared.bytes))).toEqual(imported)
})
