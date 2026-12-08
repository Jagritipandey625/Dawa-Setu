// Photo -> small JPEG for /api/ocr (issue #24; reused by the strip check #45). Owner: Manoj.
// The photo stays in memory only: it is never written to localStorage, the store or any cache.

/** Longest side after compression (PLAN §4.3 S2). */
export const MAX_SIDE_PX = 1600
export const JPEG_QUALITY = 0.8
/** The server rejects images over 2 MB; stay well under it. */
export const MAX_JPEG_BYTES = 1.8 * 1024 * 1024

/** Scales (w, h) down so the longest side is at most `max`; never scales up. */
export function fitWithin(width: number, height: number, max = MAX_SIDE_PX): { width: number; height: number } {
  const longest = Math.max(width, height)
  if (!(longest > max)) return { width: Math.max(1, Math.round(width)), height: Math.max(1, Math.round(height)) }
  const k = max / longest
  return { width: Math.max(1, Math.round(width * k)), height: Math.max(1, Math.round(height * k)) }
}

/** Bytes of the data behind a base64 string. */
export function base64Bytes(b64: string): number {
  const pad = b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0
  return Math.floor((b64.length * 3) / 4) - pad
}

async function decode(file: Blob): Promise<{ source: CanvasImageSource; width: number; height: number; close: () => void }> {
  if (typeof createImageBitmap === 'function') {
    // Phone photos carry an EXIF rotation; 'from-image' applies it so the text is upright.
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' })
    return { source: bmp, width: bmp.width, height: bmp.height, close: () => bmp.close() }
  }
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    return { source: img, width: img.naturalWidth, height: img.naturalHeight, close: () => URL.revokeObjectURL(url) }
  } catch (e) {
    URL.revokeObjectURL(url)
    throw e
  }
}

function toJpegBase64(canvas: HTMLCanvasElement, quality: number): Promise<string> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) return reject(new Error('encode_failed'))
        const reader = new FileReader()
        reader.onload = () => resolve(String(reader.result).replace(/^data:image\/[a-z]+;base64,/, ''))
        reader.onerror = () => reject(reader.error ?? new Error('read_failed'))
        reader.readAsDataURL(blob)
      },
      'image/jpeg',
      quality,
    )
  })
}

/**
 * Any image the phone gives us -> base64 JPEG (no data: prefix), longest side <= 1600 px, quality 0.8,
 * lowered step by step if it is still over the size limit. Throws on an unreadable file; the caller
 * then shows the type-ahead fallback.
 */
export async function compressPhoto(file: Blob): Promise<string> {
  const img = await decode(file)
  try {
    const size = fitWithin(img.width, img.height)
    const canvas = document.createElement('canvas')
    canvas.width = size.width
    canvas.height = size.height
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('no_canvas')
    ctx.fillStyle = '#fff' // transparent PNGs become white paper, not black
    ctx.fillRect(0, 0, size.width, size.height)
    ctx.drawImage(img.source, 0, 0, size.width, size.height)
    let out = ''
    for (const q of [JPEG_QUALITY, 0.65, 0.5]) {
      out = await toJpegBase64(canvas, q)
      if (base64Bytes(out) <= MAX_JPEG_BYTES) break
    }
    canvas.width = canvas.height = 0 // free the pixels now
    return out
  } finally {
    img.close()
  }
}
