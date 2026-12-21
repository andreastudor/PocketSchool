import { MAX_COMPRESSED } from './codec'

export const STATIC_LIMIT = 2048
const prefix = 'psl:1:'

export function staticPayload(bytes: Uint8Array) {
  if (!bytes.length || bytes.length > MAX_COMPRESSED) throw new Error('Invalid lesson size')
  const body = btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')
  return prefix + body
}

export function readStaticPayload(value: string) {
  if (value.length > STATIC_LIMIT || !value.startsWith(prefix)) throw new Error('Unsupported or oversized QR')
  const body = value.slice(prefix.length)
  if (!/^[\w-]+$/.test(body) || body.length % 4 === 1) throw new Error('Invalid QR payload')
  const decoded = Uint8Array.from(atob(body.replace(/-/g,'+').replace(/_/g,'/')), c => c.charCodeAt(0))
  if (staticPayload(decoded) !== value) throw new Error('Noncanonical QR payload')
  return decoded
}
