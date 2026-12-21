import { packetizeRaptorQ } from '@raptorqr/core/sender/raptorq_packetizer'
import { createRaptorQPlaybackOrders } from '@raptorqr/core/sender/raptorq_playback'
import { parsePacket } from '@raptorqr/core/protocol/packet'
import { RAPTORQ_SYMBOL_INDEX } from '@raptorqr/core/protocol/constants'
import { ensureRaptorQWasm } from '@raptorqr/core/fec/raptorq_wasm'
import { RaptorQDecoder } from '@raptorqr/raptorq-wasm'
export {decodeQRFromCanvas} from '@raptorqr/core/qr/qr_decode'
import { MAX_COMPRESSED } from './codec'

// QR version 10 M: 200 packet payload bytes, 196 source bytes, plus 12-byte transport header/CRC.
const transportSize=200
const maxFrames=400
export async function makeFrames(bytes:Uint8Array){
  if(!bytes.length||bytes.length>MAX_COMPRESSED)throw new Error('Invalid lesson size')
  const result=await packetizeRaptorQ(bytes,false,false,undefined,undefined,{maxTransportPayloadSize:transportSize,repairPercent:20})
  if(result.packets.length>maxFrames)throw new Error('Too many frames')
  const order=createRaptorQPlaybackOrders(result.sourcePacketIndices,result.repairPacketIndices,'even-spread').loopOrder
  return order.map(i=>result.packets[i])
}

export class AnimatedReceiver {
  private decoder?:RaptorQDecoder
  private geometry=''
  private seen=new Map<number,Uint8Array>()
  private closed=false
  get count(){return this.seen.size}
  get needed(){return this.geometry?Math.ceil(Number(this.geometry.split(':')[0])/(transportSize-4)):0}
  close(){this.closed=true;this.decoder?.free();this.decoder=undefined;this.seen.clear()}
  async push(bytes:Uint8Array):Promise<Uint8Array|undefined>{
    if(this.closed||bytes.length!==transportSize+12)throw new Error('Invalid frame size')
    const {header:h,payload}=parsePacket(bytes)
    if(h.compressed||h.isText||h.generationIndex!==0||h.symbolIndex!==RAPTORQ_SYMBOL_INDEX||h.dataLength<1||h.dataLength>MAX_COMPRESSED||h.totalGenerations<Math.ceil(h.dataLength/(transportSize-4))||h.totalGenerations>maxFrames)throw new Error('Invalid frame metadata')
    const geometry=h.dataLength+':'+h.totalGenerations
    if(this.geometry&&this.geometry!==geometry)throw new Error('Different transfer')
    const id=new DataView(payload.buffer,payload.byteOffset,4).getUint32(0)
    if(payload[0]!==0||id>maxFrames+100)throw new Error('Invalid packet ID')
    const previous=this.seen.get(id)
    if(previous){
      if(previous.some((v,i)=>payload[i]!==v))throw new Error('Conflicting frame')
      return
    }
    if(this.seen.size>=maxFrames)throw new Error('Too many frames')
    if(!this.decoder){await ensureRaptorQWasm();if(this.closed)return;this.decoder=new RaptorQDecoder(h.dataLength,transportSize);this.geometry=geometry}
    this.seen.set(id,payload)
    const result=this.decoder.push(payload)
    if(result)return new Uint8Array(result)
  }
}
