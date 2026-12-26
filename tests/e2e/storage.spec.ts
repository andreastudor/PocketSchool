import { expect, test, type Page } from '@playwright/test'
import { samples } from '../../src/features/generate/samples'
import { databaseName } from '../../src/lib/db'

// Keep the mock API route visible to Playwright.
test.use({ serviceWorkers: 'block' })

async function upload(page: Page, path: string, language = 'ro') {
  await page.locator('#file-photo').setInputFiles(path)
  await page.getByLabel('Lesson language').selectOption(language)
  await page.getByRole('checkbox').check()
  await page.getByText('Generate lesson').click()
  await expect(page.locator('.reader')).toBeVisible()
}

test('saved photo alias survives reload and reuses the canonical lesson', async ({page}) => {
  const lesson = samples[0].lesson
  let calls = 0
  await page.route('**/api/lesson', route => {
    calls++
    return route.fulfill({ json: { lesson: calls === 1 ? lesson : { ...lesson, title: 'Alternative title' } } })
  })
  await page.goto('/')
  await upload(page, 'public/samples/ro-water.jpg')
  await expect(page.locator('.reader h1')).toHaveText(lesson.title)
  await page.reload()
  await expect(page.locator('.reader h1')).toHaveText(lesson.title)
  await page.locator('.brand').click()
  await upload(page, 'public/samples/ro-water.jpg')
  expect(calls).toBe(1)

  await page.reload()
  await page.locator('.brand').click()
  // Another prepared photo can generate the same source ID.
  await upload(page, 'tests/fixtures/ro-water-blur.jpg')
  expect(calls).toBe(2)
  await expect(page.locator('.reader h1')).toHaveText(lesson.title)
  await page.reload()
  await page.locator('.brand').click()
  await upload(page, 'tests/fixtures/ro-water-blur.jpg')
  expect(calls).toBe(2)

  const records = await page.evaluate(async dbName => {
    const request = indexedDB.open(dbName)
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    const tx = db.transaction(['aliases','lessons'])
    const aliases = tx.objectStore('aliases').getAll()
    const lessons = tx.objectStore('lessons').getAll()
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })
    db.close()
    return { aliases: aliases.result, lessons: lessons.result }
  }, databaseName)
  expect(records.lessons).toHaveLength(1)
  expect(records.aliases).toHaveLength(2)
  expect(records.aliases.map(alias => alias.lessonId)).toEqual([lesson.id, lesson.id])
  for (const alias of records.aliases) {
    expect(alias.hash).toMatch(/^[a-f0-9]{64}$/)
    expect(Object.keys(alias).sort()).toEqual(['hash','lessonId'])
  }
  expect(JSON.stringify(records)).not.toContain('sourceText')
  expect(JSON.stringify(records)).not.toContain('/9j/')

  await page.getByRole('button', {name:'Start quiz'}).click()
  await page.getByRole('button', {name:'Report this question'}).click()
  await expect(page.getByRole('button', {name:/Question reported/})).toBeVisible()
  await page.getByRole('button', {name:'My library'}).click()
  await page.getByRole('button', {name:'Delete ' + lesson.title}).click()
  await page.getByRole('button', {name:'Delete lesson', exact:true}).click()
  await expect(page.getByText('No saved lessons yet')).toBeVisible()
  await page.reload()
  await page.locator('.brand').click()
  await upload(page, 'public/samples/ro-water.jpg')
  expect(calls).toBe(3)
  await page.getByRole('button', {name:'Start quiz'}).click()
  await expect(page.getByRole('button', {name:'Report this question'})).toHaveAttribute('aria-pressed','false')
  await page.getByRole('button', {name:'My library'}).click()
  await page.getByRole('button', {name:'Delete Alternative title'}).click()
  await page.getByRole('button', {name:'Delete lesson', exact:true}).click()
  await expect(page.getByText('No saved lessons yet')).toBeVisible()
  await page.reload()
  await page.locator('.brand').click()
  await upload(page, 'tests/fixtures/ro-water-blur.jpg')
  expect(calls).toBe(4)
})

test('quota failure keeps the generated quiz accessible', async ({page}) => {
  await page.addInitScript(() => {
    const add = IDBObjectStore.prototype.add
    IDBObjectStore.prototype.add = function (...args) {
      if (this.name === 'lessons') throw new DOMException('Storage full', 'QuotaExceededError')
      return add.apply(this, args)
    }
  })
  await page.route('**/api/lesson', route => route.fulfill({ json: { lesson: samples[0].lesson } }))
  await page.goto('/')
  await upload(page, 'public/samples/ro-water.jpg')
  await expect(page.getByText(/could not be saved/i)).toBeVisible()
  await page.getByRole('button', {name:'Start quiz'}).click()
  await expect(page.locator('.option')).toHaveCount(4)
})
