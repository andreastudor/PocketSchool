import { expect,test,type Page } from '@playwright/test'
import { demoSamples } from '../../src/features/generate/demoSamples'

const {lesson}=demoSamples[1]
const major={cip_code:'26.01',name:'Biology, General',pay:{amount:41307,basis:{source:'national_major',data_year:2022,projected_to_year:2031}}}
const school={unit_id:'174066',name:'University of Minnesota-Twin Cities',city:'Minneapolis',state:'MN',degrees:['bachelors']}
async function finish(page:Page){
  await page.goto('/')
  await page.getByText(lesson.title,{exact:true}).click()
  await page.getByText('Start quiz').click()
  for(const q of lesson.questions){
    await page.locator('.option').nth(q.correctIndex).click()
    await page.locator('main .primary').click()
  }
  await expect(page.locator('.result strong')).toHaveText('5 / 5')
}
test('explicit exploration, school search and estimated earnings preserve quiz result',async({page},info)=>{
  const calls:string[]=[]
  await page.route('**/api/future?*',async route=>{
    const url=new URL(route.request().url())
    calls.push(url.search)
    const op=url.searchParams.get('op')
    if(op==='majors')return route.fulfill({json:[major]})
    if(op==='colleges')return route.fulfill({json:[school]})
    return route.fulfill({json:{college:{unit_id:school.unit_id,name:school.name},degree_type:'bachelors',majors:[{...major,at_school:true,pay:{...major.pay,amount:47149,basis:{...major.pay.basis,source:'school_major'}}}]}})
  })
  await finish(page)
  expect(calls).toEqual([])
  await expect(page.getByText('Botany / Plant Biology')).toBeVisible()
  await page.getByRole('button',{name:'Explore your future'}).click()
  await expect(page.getByText('$41,307 USD').first()).toBeVisible()
  await page.getByRole('button',{name:'Find colleges'}).click()
  await page.getByLabel('Search college').fill('Nothing here')
  await expect(page.getByText('No colleges match this search and degree.')).toBeVisible()
  await page.getByLabel('Search college').fill('Minnesota')
  await page.getByRole('combobox',{name:'College',exact:true}).selectOption(school.unit_id)
  await expect(page.getByText('$47,149 USD')).toBeVisible()
  for(const width of [320,360,390,768,1024,1280]){
    await page.setViewportSize({width,height:800})
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)
    if(width===360||width===1280)await page.screenshot({path:info.outputPath('future-'+width+'.png'),fullPage:true})
  }
  expect(calls.every(call=>/^\?op=(majors&degree=bachelors|colleges&state=MN|programs&college=174066&degree=bachelors)$/.test(call))).toBe(true)
  await page.getByRole('button',{name:'Back to quiz result'}).click()
  await expect(page.locator('.result strong')).toHaveText('5 / 5')
})
test('offline local suggestions and unavailable API do not block scores',async({context,page})=>{
  let calls=0
  await page.route('**/api/future?*',route=>{calls++;return route.fulfill({status:503,json:{error:'unavailable'}})})
  await finish(page)
  await expect(page.getByText('Ready offline')).toBeVisible()
  await context.setOffline(true)
  await page.getByRole('button',{name:'Explore your future'}).click()
  await expect(page.getByText(/You are offline/)).toBeVisible()
  expect(calls).toBe(0)
  await context.setOffline(false)
  await expect(page.getByRole('alert')).toContainText('GradBuddy data is unavailable')
  await page.getByRole('button',{name:'Back to quiz result'}).click()
  await expect(page.locator('.result strong')).toHaveText('5 / 5')
})
