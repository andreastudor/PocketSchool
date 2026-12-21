import {test, expect, type Page, type BrowserContext} from '@playwright/test'
import {demoSamples} from '../../src/features/generate/demoSamples'
import {encodeLesson} from '../../src/features/transfer/codec'

const lesson=demoSamples[0].lesson
async function simulatedCamera(context:BrowserContext){
  await context.addInitScript(()=>{
    const canvas=document.createElement('canvas');canvas.width=720;canvas.height=720
    const ctx=canvas.getContext('2d')!
    ctx.fillStyle='white';ctx.fillRect(0,0,720,720)
    const streams:MediaStream[]=[]
    Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async()=>{
      const stream=canvas.captureStream(12);streams.push(stream);return stream
    }})
    Object.defineProperty(window,'testQrFrame',{value:async(data:string)=>{
      const img=new Image()
      img.src='data:image/png;base64,'+data
      await img.decode()
      ctx.fillStyle='white';ctx.fillRect(0,0,720,720)
      ctx.drawImage(img,0,0,720,720)
    }})
    Object.defineProperty(window,'testQrStopped',{value:()=>streams.every(s=>s.getTracks().every(t=>t.readyState==='ended'))})
  })
}
async function passFrame(sender:Page,receiver:Page){
  const png=await sender.locator('.qr-frame canvas').screenshot()
  await receiver.evaluate(async data=>await (window as unknown as {testQrFrame(data:string):Promise<void>}).testQrFrame(data),png.toString('base64'))
}
test('real static QR image travels between isolated offline contexts and camera stops',async({browser,baseURL},info)=>{
  const a=await browser.newContext(),b=await browser.newContext()
  try{
    await simulatedCamera(b)
    const sender=await a.newPage(),receiver=await b.newPage()
    for(const page of [sender,receiver]){await page.goto(baseURL!);await expect(page.getByText('Ready offline')).toBeVisible()}
    await sender.getByText(lesson.title,{exact:true}).click()
    await sender.getByText('Start quiz').click()
    await sender.getByRole('button',{name:'Report this question'}).click()
    await expect(sender.getByRole('button',{name:/Question reported/})).toBeVisible()
    await sender.getByRole('button',{name:'My library'}).click()
    await receiver.getByRole('button',{name:'My library'}).click()
    await expect(receiver.getByText('No saved lessons yet')).toBeVisible()
    await a.setOffline(true);await b.setOffline(true)
    await sender.getByRole('button',{name:'Show QR code'}).click()
    await expect(sender.locator('.qr-frame canvas')).toBeVisible()
    for(const width of [320,360,390,768,1024,1280]){
      await sender.setViewportSize({width,height:800})
      expect(await sender.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)
      if(width===360||width===1280)await sender.screenshot({path:info.outputPath(`qr-${width}.png`)})
    }
    await receiver.getByRole('button',{name:'Scan QR code',exact:true}).click()
    const started=Date.now()
    await receiver.getByRole('button',{name:'Start camera'}).click()
    await passFrame(sender,receiver)
    await expect(receiver.getByRole('button',{name:'Confirm import'})).toBeVisible({timeout:15000})
    expect(await receiver.evaluate(()=>(window as unknown as {testQrStopped():boolean}).testQrStopped())).toBe(true)
    await receiver.getByRole('button',{name:'Confirm import'}).click()
    await expect(receiver.getByRole('button',{name:'Open imported lesson'})).toBeVisible()
    console.info('Static QR image transfer ms',Date.now()-started)
    await receiver.reload();await receiver.getByRole('button',{name:'My library'}).click()
    await receiver.locator('.saved-lesson').click()
    await receiver.getByText('Start quiz').click()
    await expect(receiver.getByRole('button',{name:'Report this question'})).toHaveAttribute('aria-pressed','false')
    for(const q of lesson.questions){await receiver.locator('.option').nth(q.correctIndex).click();await receiver.locator('main .primary').click()}
    await expect(receiver.locator('.result strong')).toHaveText('5 / 5')
    // Verify actual receiver export bytes after QR import.
    await receiver.getByRole('button',{name:'My library'}).click()
    const download=receiver.waitForEvent('download')
    await receiver.getByRole('button',{name:'Download '+lesson.title+' as .psl'}).click()
    const file=await download
    const saved=await file.path()
    const fs=await import('node:fs/promises')
    const {decodeLesson}=await import('../../src/features/transfer/codec')
    expect(await decodeLesson(await fs.readFile(saved))).toEqual(lesson)
  }finally{await a.close();await b.close()}
})
test('camera denial preserves file import fallback',async({context,page})=>{
  await context.addInitScript(()=>Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async()=>{throw new DOMException('Denied','NotAllowedError')}}))
  await page.goto('/');await page.getByRole('button',{name:'My library'}).click()
  await page.getByRole('button',{name:'Scan QR code',exact:true}).click()
  await page.getByRole('button',{name:'Start camera'}).click()
  await expect(page.getByText(/Camera permission denied/)).toBeVisible()
  await page.getByRole('button',{name:/Cancel scanning/}).click()
  await page.locator('#import-lesson').setInputFiles({name:'lesson.psl',mimeType:'application/gzip',buffer:Buffer.from(await encodeLesson(lesson))})
  await expect(page.locator('.saved-lesson')).toHaveCount(1)
})

async function largeLesson(target:number){
  let seed=1234567
  function random(length:number){
    let value=''
    for(let i=0;i<length;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;value+='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'[(seed>>>24)%62]}
    return value
  }
  // Use deterministic synthetic test content, distributed across bounded schema fields.
  function candidate(n:number){
    seed=1234567
    return {...lesson,id:'e'.repeat(64),title:'Synthetic transfer fixture '+target,
      glossary:Array.from({length:8},(_,i)=>({term:'Term '+i,definition:random(Math.min(600,n))})),
      questions:lesson.questions.map((q,i)=>({...q,prompt:'Question '+i+' '+random(Math.min(480,n)),options:q.options.map((_,j)=>'Choice '+j+' '+random(Math.min(385,n))) as [string,string,string,string],explanation:random(Math.min(900,n*2))}))
    }
  }
  let low=1,high=900
  while(low<high){const mid=Math.floor((low+high)/2);if((await encodeLesson(candidate(mid))).length<target)low=mid+1;else high=mid}
  return candidate(low)
}

test('animated QR reconstructs a 6 KiB lesson from reordered frames with loss and duplicates offline',async({browser,baseURL},info)=>{
  test.setTimeout(120000)
  const large=await largeLesson(6144)
  const bytes=await encodeLesson(large)
  expect(bytes.length).toBeGreaterThan(6000)
  const a=await browser.newContext(),b=await browser.newContext()
  try{
    await simulatedCamera(b)
    const sender=await a.newPage(),receiver=await b.newPage()
    for(const page of [sender,receiver]){await page.goto(baseURL!);await expect(page.getByText('Ready offline')).toBeVisible();await page.getByRole('button',{name:'My library'}).click()}
    await sender.locator('#import-lesson').setInputFiles({name:'large.psl',mimeType:'application/gzip',buffer:Buffer.from(bytes)})
    await expect(sender.locator('.saved-lesson')).toContainText(large.title)
    await a.setOffline(true);await b.setOffline(true)
    await sender.getByRole('button',{name:'Show QR code'}).click()
    await expect(sender.getByRole('button',{name:'Start or resume animation'})).toBeVisible({timeout:15000})
    await sender.clock.install()
    await sender.getByRole('button',{name:'Start or resume animation'}).click()
    const count=Number((await sender.getByText(/Transmitting frame/).innerText()).match(/of (\d+)/)![1])
    const frames:Buffer[]=[]
    for(let i=0;i<count;i++){
      frames.push(await sender.locator('.qr-frame canvas').screenshot())
      await sender.clock.runFor(250)
    }
    await sender.getByRole('button',{name:'Pause animation'}).click()
    await receiver.getByRole('button',{name:'Scan QR code',exact:true}).click()
    await receiver.getByRole('button',{name:'Start camera'}).click()
    const start=Date.now()
    // Drop every tenth rendered frame, reverse order, duplicate periodic frames.
    const kept=frames.filter((_,i)=>i%10!==0).reverse()
    for(const [i,png] of kept.entries()){
      if(await receiver.getByRole('button',{name:'Confirm import'}).isVisible())break
      await receiver.evaluate(async data=>await (window as unknown as {testQrFrame(data:string):Promise<void>}).testQrFrame(data),png.toString('base64'))
      await receiver.waitForTimeout(i%10===0?550:280)
    }
    await expect(receiver.getByRole('button',{name:'Confirm import'})).toBeVisible({timeout:10000})
    await receiver.getByRole('button',{name:'Confirm import'}).click()
    await expect(receiver.getByRole('button',{name:'Open imported lesson'})).toBeVisible()
    console.info('Animated transfer:',bytes.length,'bytes,',count,'frames;',Date.now()-start,'ms, simulated loss/reorder')
    await receiver.screenshot({path:info.outputPath('animated-import.png')})
    await receiver.reload();await receiver.getByRole('button',{name:'My library'}).click()
    await expect(receiver.locator('.saved-lesson')).toContainText(large.title)
    const download=receiver.waitForEvent('download')
    await receiver.getByRole('button',{name:'Download '+large.title+' as .psl'}).click()
    const {decodeLesson}=await import('../../src/features/transfer/codec')
    const fs=await import('node:fs/promises')
    expect(await decodeLesson(await fs.readFile(await (await download).path()))).toEqual(large)
  }finally{await a.close();await b.close()}
})
