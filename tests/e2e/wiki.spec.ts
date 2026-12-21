import { expect, test } from '@playwright/test'

const article = {
  lang: 'ro',
  title: 'Circuitul apei',
  extract: 'Apa din natură se află într-o mișcare continuă între oceane, atmosferă și uscat. '.repeat(12).trim(),
  wordCount: 144,
  truncated: false,
  attribution: {
    sourceUrl: 'https://ro.wikipedia.org/wiki/Circuitul_apei',
    revisionId: 16200123,
    revisionUrl: 'https://ro.wikipedia.org/w/index.php?oldid=16200123',
    contributorsUrl: 'https://ro.wikipedia.org/w/index.php?title=Circuitul_apei&action=history',
    licenseName: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    adaptationNotice: 'Adapted from Wikipedia (RO) contributors under CC BY-SA 4.0.',
  },
}

test('Wikipedia preview shows CC BY-SA attribution and handles offline/errors honestly', async ({ context, page }) => {
  const calls: string[] = []
  await page.route('**/api/wiki?*', async route => {
    const url = new URL(route.request().url())
    calls.push(url.search)
    if (url.searchParams.get('query') === 'Missing') {
      return route.fulfill({ status: 404, json: { error: 'not_found' } })
    }
    return route.fulfill({ json: { article } })
  })

  await page.goto('/')
  await expect(page.getByText('Ready offline')).toBeVisible()
  await page.getByRole('button', { name: 'Preview a Wikipedia article' }).click()
  await page.getByLabel('Article language').selectOption('ro')
  await page.getByLabel('Article title or URL').fill('Circuitul apei')
  await page.getByRole('button', { name: 'Fetch article' }).click()
  await expect(page.getByRole('heading', { name: 'Circuitul apei', level: 3 })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Original article' })).toHaveAttribute('href', article.attribution.sourceUrl)
  await expect(page.getByRole('link', { name: /Exact revision/ })).toHaveAttribute('href', article.attribution.revisionUrl)
  await expect(page.getByRole('link', { name: 'History / contributors' })).toHaveAttribute('href', article.attribution.contributorsUrl)
  await expect(page.getByRole('link', { name: 'CC BY-SA 4.0' })).toHaveAttribute('href', article.attribution.licenseUrl)
  await expect(page.getByText(/Lesson v1 and \.psl v1/)).toBeVisible()

  await page.getByLabel('Article title or URL').fill('Missing')
  await page.getByRole('button', { name: 'Fetch article' }).click()
  await expect(page.getByRole('alert')).toContainText('No Wikipedia article')

  await context.setOffline(true)
  await expect(page.getByRole('button', { name: 'Fetch article' })).toBeDisabled()
  await expect(page.getByText(/requires an internet connection/i)).toBeVisible()
  expect(calls.length).toBe(2)
})
