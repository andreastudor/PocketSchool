export function fittedSize(width: number, height: number) {
  const scale = Math.min(1, 1600 / Math.max(width, height))
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  }
}

export async function preparePhoto(file: File, signal: AbortSignal) {
  if (!/^image\/(jpeg|png|webp|heic|heif)$/.test(file.type)) throw new Error('Unsupported photo')
  const image = new Image()
  const url = URL.createObjectURL(file)
  const stop = () => image.removeAttribute('src')
  signal.addEventListener('abort', stop, { once: true })
  try {
    image.src = url
    // The browser applies EXIF orientation when decoding and drawing an HTML image.
    await image.decode()
    signal.throwIfAborted()
    const { width, height } = fittedSize(image.naturalWidth, image.naturalHeight)
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Canvas unavailable')
    ctx.fillStyle = 'white'
    ctx.fillRect(0, 0, width, height)
    ctx.drawImage(image, 0, 0, width, height)

    // Preview the exact re-encoded pixels sent to the server, without source metadata.
    const preview = canvas.toDataURL('image/jpeg', 0.8)
    if (!preview.startsWith('data:image/jpeg;base64,')) throw new Error('JPEG encoding failed')
    return preview
  } finally {
    signal.removeEventListener('abort', stop)
    URL.revokeObjectURL(url)
  }
}

export async function rotatePhoto90(dataUrl: string): Promise<string> {
  const image = new Image()
  image.src = dataUrl
  await image.decode()
  const canvas = document.createElement('canvas')
  canvas.width = image.naturalHeight
  canvas.height = image.naturalWidth
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas unavailable')
  ctx.fillStyle = 'white'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.translate(canvas.width / 2, canvas.height / 2)
  ctx.rotate(Math.PI / 2)
  ctx.drawImage(image, -image.naturalWidth / 2, -image.naturalHeight / 2)
  const rotated = canvas.toDataURL('image/jpeg', 0.8)
  if (!rotated.startsWith('data:image/jpeg;base64,')) throw new Error('JPEG encoding failed')
  return rotated
}
