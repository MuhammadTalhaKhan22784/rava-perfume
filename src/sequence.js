/* Image-sequence loading and cover-fit drawing for scroll-scrubbed video. */

export function loadSequence(dir, count, onProgress) {
  const frames = new Array(count).fill(null)
  let loaded = 0
  const promises = []
  for (let i = 0; i < count; i++) {
    const img = new Image()
    img.decoding = 'async'
    const src = `${dir}/${String(i + 1).padStart(3, '0')}.webp`
    promises.push(new Promise((res) => {
      img.onload = () => { frames[i] = img; loaded++; onProgress && onProgress(loaded / count); res() }
      img.onerror = () => { loaded++; onProgress && onProgress(loaded / count); res() }
      img.src = src
    }))
  }
  return { frames, done: Promise.all(promises) }
}

/* nearest loaded frame at or before idx, so a half-loaded sequence never flashes blank */
export function pickFrame(frames, idx) {
  for (let i = idx; i >= 0; i--) if (frames[i]) return frames[i]
  for (let i = idx + 1; i < frames.length; i++) if (frames[i]) return frames[i]
  return null
}

/* draw img to canvas with object-fit: cover; focusX shifts the crop window (0.5 = centred) */
export function drawCover(ctx, img, w, h, focusX = 0.5, zoom = 1) {
  const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height
  const scale = Math.max(w / iw, h / ih) * zoom
  const dw = iw * scale, dh = ih * scale
  const fx = focusX + (0.5 - focusX) * Math.min(1, (1 - zoom) / 0.14)
  const dx = (w - dw) * fx
  const dy = (h - dh) * 0.5
  ctx.drawImage(img, dx, dy, dw, dh)
}

/* draw a fractional frame: blend frame floor(f) and ceil(f) so 12 fps reads as continuous motion */
export function drawBlend(ctx, frames, f, w, h, focusX = 0.5, zoom = 1) {
  const i = Math.floor(f), t = f - i
  const a = pickFrame(frames, i), b = pickFrame(frames, Math.min(frames.length - 1, i + 1))
  if (!a) return null
  drawCover(ctx, a, w, h, focusX, zoom)
  if (b && b !== a && t > 0.02) { ctx.globalAlpha = t; drawCover(ctx, b, w, h, focusX, zoom); ctx.globalAlpha = 1 }
  return a
}
