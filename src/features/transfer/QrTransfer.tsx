import { useEffect, useRef, useState } from 'react'
import QRCode from 'qrcode'
import jsQR from 'jsqr'
import type { Lesson } from '../../lib/schema'
import { saveLesson } from '../../lib/db'
import { decodeLesson, encodeLesson } from './codec'
import { STATIC_LIMIT, staticPayload, readStaticPayload } from './qrPayload'
import './qr.css'

type Props = { close: () => void }

export function SendQr({lesson,close}: Props & {lesson:Lesson}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const frame = useRef<HTMLDivElement>(null)
  const [detail,setDetail] = useState('')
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
        if(active){setFrames(packets);setDetail(`${bytes.length} bytes · ${packets.length} animated frames`)}
        return
      }
      await QRCode.toCanvas(canvas.current!,payload,{errorCorrectionLevel:'M',margin:4,width:720,color:{dark:'#000000',light:'#ffffff'}})
      if(active) setDetail(`${bytes.length} bytes · ${payload.length} characters`)
    }).catch(err => {if(active) setError(err instanceof Error ? err.message : 'Could not create QR. Use the file instead.')})
    return () => {active=false}
  },[lesson])
  useEffect(()=>{
    if(!frames.length)return
    // Render raw binary QR packets, not a string/base64 layer.
    void QRCode.toCanvas(canvas.current!,[{data:frames[index],mode:'byte'}],{errorCorrectionLevel:'M',version:10,margin:4,width:720}).catch(()=>{
      setPlaying(false);setError('Could not render animated QR. Use the .psl file instead.')
    })
  },[frames,index])
  useEffect(()=>{
    if(!playing||!frames.length)return
    const timer=window.setInterval(()=>setIndex(i=>(i+1)%frames.length),1000/fps)
    const hide=()=>{if(document.hidden)setPlaying(false)}
    document.addEventListener('visibilitychange',hide)
    return ()=>{window.clearInterval(timer);document.removeEventListener('visibilitychange',hide)}
  },[frames.length,fps,playing])
  return <section className="qr-transfer">
    <h2>Share lesson</h2><p>{lesson.title}</p>
    <p>Ask the other device to open My library and choose Scan QR code. Both devices can stay offline.</p>
    <div ref={frame} className="qr-frame" hidden={!detail}><canvas ref={canvas} aria-label="Lesson QR code" /></div>
    {detail && <><p className="meta">{detail}</p><button className="link" onClick={()=>void frame.current?.requestFullscreen?.().catch(()=>undefined)}>Fullscreen</button></>}
    {frames.length>0&&<>
      <p>Animated codes change rapidly and may affect people with photosensitivity. You can download a non-flashing file instead.</p>
      <p aria-live="off">Transmitting frame {index+1} of {frames.length}. The receiver shows its own progress.</p>
      <label>Speed <select value={fps} onChange={event=>setFps(Number(event.target.value))}><option value={2}>2 frames/s</option><option value={4}>4 frames/s</option></select></label>
      <button className="primary" onClick={()=>setPlaying(p=>!p)}>{playing?'Pause animation':'Start or resume animation'}</button>
      <button className="link" onClick={()=>{setPlaying(false);setIndex(0)}}>Restart animation</button>
    </>}
    {error && <p role="alert">{error}</p>}
    {!error && !detail && <p role="status">Preparing QR…</p>}
    <button className="primary" onClick={close}>Close QR</button>
  </section>
}

type BarcodeReader = { detect(input:HTMLCanvasElement):Promise<{rawValue:string}[]> }
type BarcodeCtor = new(options:{formats:string[]})=>BarcodeReader

export function ScanQr({close, imported,open}: Props & {imported:(lesson:Lesson)=>void,open:(lesson:Lesson)=>void}) {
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
      if(!navigator.mediaDevices?.getUserMedia) throw new Error('Camera access is not available in this browser. Import a lesson file instead.')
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
        if(Date.now()>deadline){stop();setActive(false);setError('Scanning timed out. Try again or import the file.');return}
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
            const scanned=jsQR(pixels.data,pixels.width,pixels.height,{inversionAttempts:'dontInvert'})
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
                setProgress(`${receiver.current.count} frames received · approx. ${receiver.current.needed} needed`)
              }
              if(!bytes){if(token.current===generation)timer.current=window.setTimeout(()=>void tick(),125);return}
              const lesson=await decodeLesson(bytes)
              if(token.current===generation){stop();setActive(false);setCandidate(lesson);return}
            }catch{if(token.current===generation){receiver.current?.close();receiver.current=undefined;setProgress('');setError('This QR code is invalid, mixed or unsupported. Try a PocketSchool code or file.')}}
          }
        }
        }catch{if(token.current===generation){stop();setActive(false);setError('Camera scanning stopped. Try again or import the file.');return}}
        if(token.current===generation)timer.current=window.setTimeout(()=>void tick(),125)
      }
      await tick()
    }catch(err){
      if(token.current===generation){stop();setActive(false);setError(err instanceof DOMException && err.name==='NotAllowedError'?'Camera permission denied. Import the .psl file instead.':err instanceof Error?err.message:'Could not open camera. Import the file instead.')}
    }
  }
  async function confirm(){
    if(!candidate||busy)return
    setBusy(true)
    try{const item=await saveLesson(candidate);imported(item);setSaved(item);setCandidate(undefined)}
    catch{setError('Could not save this lesson. Try again.')}
    finally{setBusy(false)}
  }
  return <section className="qr-transfer">
    <h2>Scan QR code</h2><p>Hold the whole QR code inside the camera view. No images leave your device.</p>
    <video ref={video} className="qr-video" playsInline muted hidden={!active} />
    {active?<p role="status">Looking for a lesson QR…</p>:!candidate&&!saved&&<button className="primary" onClick={()=>void start()}>Start camera</button>}
    {active&&progress&&<p role="status">{progress}</p>}
    {error&&<p role="alert">{error}</p>}
    {candidate&&<><p>Import <strong>{candidate.title}</strong>?</p><button className="primary" disabled={busy} onClick={()=>void confirm()}>Confirm import</button><button className="link" onClick={()=>void start()}>Scan another</button></>}
    {saved&&<><p role="status">Lesson available in your library. Existing copies and local reports are kept.</p><button className="primary" onClick={()=>open(saved)}>Open imported lesson</button></>}
    <button className="link" onClick={()=>{stop();close()}}>Cancel scanning · use file instead</button>
  </section>
}
