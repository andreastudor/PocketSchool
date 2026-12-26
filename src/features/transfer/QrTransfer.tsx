import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import QRCode from 'qrcode'
import jsQR from 'jsqr'
import type { Lesson } from '../../lib/schema'
import { saveLesson } from '../../lib/db'
import { decodeLesson, encodeLesson } from './codec'
import { STATIC_LIMIT, staticPayload, readStaticPayload } from './qrPayload'
import './qr.css'

type Props = { close: () => void }

export function SendQr({lesson,close}: Props & {lesson:Lesson}) {
  const { t } = useTranslation()
  const canvas = useRef<HTMLCanvasElement>(null)
  const frame = useRef<HTMLDivElement>(null)
  const [detail,setDetail] = useState<{ kind:'static', bytes:number, chars:number } | { kind:'animated', bytes:number, frames:number }>()
  const [error,setError] = useState('')
  const [frames,setFrames]=useState<Uint8Array[]>([])
  const [playing,setPlaying]=useState(false)
  const [fps,setFps]=useState(4)
  const [index,setIndex]=useState(0)
  useEffect(() => {
    let active=true
    void encodeLesson(lesson).then(async bytes => {
      if (!active) return
      const payload=staticPayload(bytes)
      if (payload.length > STATIC_LIMIT) {
        const {makeFrames}=await import('./raptor')
        const packets=await makeFrames(bytes)
        if(active){setFrames(packets);setDetail({ kind:'animated', bytes:bytes.length, frames:packets.length })}
        return
      }
      await QRCode.toCanvas(canvas.current!,payload,{errorCorrectionLevel:'M',margin:4,width:720,color:{dark:'#000000',light:'#ffffff'}})
      if(active) setDetail({ kind:'static', bytes:bytes.length, chars:payload.length })
    }).catch(err => {if(active) setError(err instanceof Error ? err.message : t('qr.createError'))})
    return () => {active=false}
  },[lesson, t])
  useEffect(()=>{
    if(!frames.length)return
    // Render raw binary QR packets, not a string/base64 layer.
    void QRCode.toCanvas(canvas.current!,[{data:frames[index],mode:'byte'}],{errorCorrectionLevel:'M',version:10,margin:4,width:720}).catch(()=>{
      setPlaying(false);setError(t('qr.renderError'))
    })
  },[frames,index,t])
  useEffect(()=>{
    if(!playing||!frames.length)return
    const timer=window.setInterval(()=>setIndex(i=>(i+1)%frames.length),1000/fps)
    const hide=()=>{if(document.hidden)setPlaying(false)}
    document.addEventListener('visibilitychange',hide)
    return ()=>{window.clearInterval(timer);document.removeEventListener('visibilitychange',hide)}
  },[frames.length,fps,playing])
  return <section className="qr-transfer">
    <h2>{t('qr.shareTitle')}</h2><p>{lesson.title}</p>
    <p>{t('qr.shareIntro')}</p>
    <div ref={frame} className="qr-frame" hidden={!detail}><canvas ref={canvas} aria-label={t('qr.canvasLabel')} /></div>
    {detail && <><p className="meta">{detail.kind === 'static' ? t('qr.staticDetail', { bytes: detail.bytes, chars: detail.chars }) : t('qr.animatedDetail', { bytes: detail.bytes, frames: detail.frames })}</p><button className="link" onClick={()=>void frame.current?.requestFullscreen?.().catch(()=>undefined)}>{t('qr.fullscreen')}</button></>}
    {frames.length>0&&<>
      <p>{t('qr.flashWarning')}</p>
      <p aria-live="off">{t('qr.frameStatus', { current: index + 1, total: frames.length })}</p>
      <label>{t('qr.speed')} <select value={fps} onChange={event=>setFps(Number(event.target.value))}><option value={2}>{t('qr.fpsOption', { count: 2 })}</option><option value={4}>{t('qr.fpsOption', { count: 4 })}</option></select></label>
      <button className="primary" onClick={()=>setPlaying(p=>!p)}>{playing?t('qr.pause'):t('qr.startResume')}</button>
      <button className="link" onClick={()=>{setPlaying(false);setIndex(0)}}>{t('qr.restart')}</button>
    </>}
    {error && <p role="alert">{error}</p>}
    {!error && !detail && <p role="status">{t('qr.preparing')}</p>}
    <button className="primary" onClick={close}>{t('qr.close')}</button>
  </section>
}

type BarcodeReader = { detect(input:HTMLCanvasElement):Promise<{rawValue:string}[]> }
type BarcodeCtor = new(options:{formats:string[]})=>BarcodeReader

export function ScanQr({close, imported,open}: Props & {imported:(lesson:Lesson)=>void,open:(lesson:Lesson)=>void}) {
  const { t } = useTranslation()
  const video=useRef<HTMLVideoElement>(null)
  const stream=useRef<MediaStream>()
  const token=useRef(0)
  const timer=useRef<number>()
  const [active,setActive]=useState(false)
  const [error,setError]=useState('')
  const [candidate,setCandidate]=useState<Lesson>()
  const [saved,setSaved]=useState<Lesson>()
  const [busy,setBusy]=useState(false)
  const [progress,setProgress]=useState('')
  const receiver=useRef<import('./raptor').AnimatedReceiver>()

  function stop() {
    token.current++
    window.clearTimeout(timer.current)
    stream.current?.getTracks().forEach(track=>track.stop())
    stream.current=undefined
    receiver.current?.close();receiver.current=undefined
    if(video.current) video.current.srcObject=null
  }
  useEffect(()=>{
    const hidden=()=>{if(document.hidden){stop();setActive(false)}}
    document.addEventListener('visibilitychange',hidden)
    window.addEventListener('pagehide',stop)
    return ()=>{stop();document.removeEventListener('visibilitychange',hidden);window.removeEventListener('pagehide',stop)}
  },[])

  async function start() {
    stop()
    const generation=token.current
    setCandidate(undefined);setSaved(undefined);setError('');setProgress('');setActive(true)
    try {
      if(!navigator.mediaDevices?.getUserMedia) throw new Error(t('qr.cameraUnavailable'))
      const camera=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1280},height:{ideal:720}},audio:false})
      if(token.current!==generation){camera.getTracks().forEach(track=>track.stop());return}
      stream.current=camera
      video.current!.srcObject=camera
      await video.current!.play()
      if(token.current!==generation) return
      let native:BarcodeReader|undefined
      try {
        const ctor=(globalThis as typeof globalThis & {BarcodeDetector?:BarcodeCtor}).BarcodeDetector
        if(ctor) native=new ctor({formats:['qr_code']})
      }catch{/* fallback */}
      const canvas=document.createElement('canvas'), ctx=canvas.getContext('2d',{willReadFrequently:true})!
      const deadline=Date.now()+120000
      async function tick() {
        if(token.current!==generation) return
        if(Date.now()>deadline){stop();setActive(false);setError(t('qr.scanTimeout'));return}
        try {
        const source=video.current
        if(source && source.readyState>=2 && source.videoWidth && source.videoHeight){
          const scale=Math.min(1,1280/Math.max(source.videoWidth,source.videoHeight))
          canvas.width=Math.round(source.videoWidth*scale);canvas.height=Math.round(source.videoHeight*scale)
          ctx.drawImage(source,0,0,canvas.width,canvas.height)
          let value=''
          let detected=false
          let pixels:ImageData|undefined
          try{value=(await native?.detect(canvas))?.[0]?.rawValue??'';detected=!!value}catch{native=undefined}
          if(!value){
            pixels=ctx.getImageData(0,0,canvas.width,canvas.height)
            const scanned=jsQR(pixels.data,pixels.width,pixels.height,{inversionAttempts:'attemptBoth'})
            if(scanned){detected=true;value=scanned.data}
          }
          if(detected){
            try{
              let bytes:Uint8Array|undefined
              if(value.startsWith('psl:'))bytes=readStaticPayload(value)
              else {
                const {AnimatedReceiver,decodeQRFromCanvas}=await import('./raptor')
                if(token.current!==generation)return
                pixels??=ctx.getImageData(0,0,canvas.width,canvas.height)
                const decoded=await decodeQRFromCanvas(pixels)
                if(token.current!==generation)return
                if(decoded?.bytes[0]!==0x51)throw new Error('Unsupported code')
                receiver.current??=new AnimatedReceiver()
                bytes=await receiver.current.push(decoded.bytes)
                if(token.current!==generation)return
                setError('')
                setProgress(t('qr.progress', { count: receiver.current.count, needed: receiver.current.needed }))
              }
              if(!bytes){if(token.current===generation)timer.current=window.setTimeout(()=>void tick(),125);return}
              const lesson=await decodeLesson(bytes)
              if(token.current===generation){stop();setActive(false);setError('');setCandidate(lesson);return}
            }catch{if(token.current===generation){receiver.current?.close();receiver.current=undefined;setProgress('');setError(t('qr.invalidQr'))}}
          }
        }
        }catch{if(token.current===generation){stop();setActive(false);setError(t('qr.scanStopped'));return}}
        if(token.current===generation)timer.current=window.setTimeout(()=>void tick(),125)
      }
      await tick()
    }catch(err){
      if(token.current===generation){stop();setActive(false);setError(err instanceof DOMException && err.name==='NotAllowedError'?t('qr.cameraDenied'):err instanceof Error?err.message:t('qr.cameraUnavailable'))}
    }
  }
  async function confirm(){
    if(!candidate||busy)return
    setBusy(true)
    try{const item=await saveLesson(candidate);imported(item);setSaved(item);setCandidate(undefined)}
    catch{setError(t('qr.saveError'))}
    finally{setBusy(false)}
  }
  return <section className="qr-transfer">
    <h2>{t('qr.scanTitle')}</h2><p>{t('qr.scanIntro')}</p>
    <video ref={video} className="qr-video" playsInline muted hidden={!active} />
    {active?<p role="status">{t('qr.looking')}</p>:!candidate&&!saved&&<button className="primary" onClick={()=>void start()}>{t('qr.startCamera')}</button>}
    {active&&progress&&<p role="status">{progress}</p>}
    {error&&<p role="alert">{error}</p>}
    {candidate&&<><p>{t('qr.confirmPrompt', { title: candidate.title })}</p><button className="primary" disabled={busy} onClick={()=>void confirm()}>{t('qr.confirmImport')}</button><button className="link" onClick={()=>void start()}>{t('qr.scanAnother')}</button></>}
    {saved&&<><p role="status">{t('qr.savedNotice')}</p><button className="primary" onClick={()=>open(saved)}>{t('qr.openImported')}</button></>}
    <button className="link" onClick={()=>{stop();close()}}>{t('qr.cancelScan')}</button>
  </section>
}
