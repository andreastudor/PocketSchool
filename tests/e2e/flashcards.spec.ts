import { expect, test } from '@playwright/test'
import { demoSamples } from '../../src/features/generate/demoSamples'
import { cardsFor } from '../../src/features/flashcards/state'

test('saved lesson flashcards support keyboard flip, repeat missed only and finish offline', async ({ context,page }, info) => {
  const {lesson} = demoSamples[0]
  const cards = cardsFor(lesson)
  await page.goto('/')
  await expect(page.getByText('Ready offline')).toBeVisible()
  await page.getByText(lesson.title,{exact:true}).click()
  await expect(page.locator('.reader')).toBeVisible()
  await context.setOffline(true)
  await page.reload()
  await page.getByRole('button',{name:'My library'}).click()
  await page.locator('.saved-lesson').click()
  await page.getByRole('button',{name:'Study flashcards'}).click()
  const known = page.getByRole('button',{name:'I knew it'})
  const again = page.getByRole('button',{name:'Review again',exact:true})
  const card = page.locator('.flip-card')
  await expect(known).toBeDisabled()
  for (const [width,height] of [[360,800],[1280,800]]) {
    await page.setViewportSize({width,height})
    await page.screenshot({path:info.outputPath(`flashcards-${width}.png`),fullPage:true})
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  }
  for (const [index,item] of cards.entries()) {
    await expect(card).toContainText(item.front)
    if (index===0) {
      await card.focus()
      await page.keyboard.press('Space')
    } else await card.click()
    await expect(card).toContainText(item.back)
    await expect(known).toBeEnabled()
    await (index===1 || index===3 ? again : known).click()
  }
  await expect(page.locator('.flashcards [role=status]')).toContainText('Round 2')
  for (const item of [cards[1],cards[3]]) {
    await expect(card).toContainText(item.front)
    await card.click()
    await known.click()
  }
  await expect(page.getByText('Review complete')).toBeVisible()
  await expect(page.locator('.result strong')).toHaveText(`${cards.length} / ${cards.length}`)
  await page.getByRole('button',{name:'Review all cards again'}).click()
  await expect(card).toContainText(cards[0].front)
})
