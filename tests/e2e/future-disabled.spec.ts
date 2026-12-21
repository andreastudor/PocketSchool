import {test,expect} from '@playwright/test'
import {demoSamples} from '../../src/features/generate/demoSamples'
test('disabled GradBuddy feature makes no catalog calls',async({page})=>{
  const calls:string[]=[]
  page.on('request',req=>{if(req.url().includes('/api/future'))calls.push(req.url())})
  const {lesson}=demoSamples[1]
  await page.goto('/')
  await page.getByText(lesson.title,{exact:true}).click()
  await page.getByText('Start quiz').click()
  for(const q of lesson.questions){
    await page.locator('.option').nth(q.correctIndex).click()
    await page.locator('main .primary').click()
  }
  await expect(page.locator('.result strong')).toHaveText('5 / 5')
  await expect(page.getByRole('button',{name:'Explore your future'})).toHaveCount(0)
  expect(calls).toEqual([])
})
