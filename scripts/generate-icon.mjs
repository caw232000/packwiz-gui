#!/usr/bin/env node
/**
 * Generate the placeholder app icon: an isometric block on a dark rounded
 * square, in the app's own palette.
 *
 * It replaces the electron-vite template icon, which was the Electron logo - a
 * trademark that made the app look like an official Electron product. Replace
 * build/icon.* and resources/icon.png with real artwork whenever it exists.
 *
 * No image libraries: shapes are rasterised with 4x4 supersampling and written
 * as PNG and PNG-in-ICO.
 */
import fs from 'fs'
import path from 'path'
import zlib from 'zlib'
import { fileURLToPath } from 'url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
const BG_TOP = hex('#1e293b')
const BG_BOTTOM = hex('#0f172a')
const FACE_TOP = hex('#7dd3fc')
const FACE_LEFT = hex('#38bdf8')
const FACE_RIGHT = hex('#0284c7')

// Geometry in unit space, [0, 1] on both axes.
const INSET = 0.06
const RADIUS = 0.2
const CX = 0.5
const CY = 0.53
const S = 0.27
const K = Math.sqrt(3) / 2

const T = [CX, CY - S]
const L = [CX - S * K, CY - S / 2]
const R = [CX + S * K, CY - S / 2]
const C = [CX, CY]
const BL = [CX - S * K, CY + S / 2]
const BR = [CX + S * K, CY + S / 2]
const B = [CX, CY + S]

/** Pull a face toward its centre so the background shows through as seams. */
function shrink(poly, amount) {
  const cx = poly.reduce((a, p) => a + p[0], 0) / poly.length
  const cy = poly.reduce((a, p) => a + p[1], 0) / poly.length
  return poly.map(([x, y]) => [x + (cx - x) * amount, y + (cy - y) * amount])
}

const FACES = [
  { poly: shrink([T, R, C, L], 0.06), color: FACE_TOP },
  { poly: shrink([L, C, B, BL], 0.06), color: FACE_LEFT },
  { poly: shrink([C, R, BR, B], 0.06), color: FACE_RIGHT }
]

function insideConvex(poly, x, y) {
  let sign = 0
  for (let i = 0; i < poly.length; i++) {
    const [x1, y1] = poly[i]
    const [x2, y2] = poly[(i + 1) % poly.length]
    const cross = (x2 - x1) * (y - y1) - (y2 - y1) * (x - x1)
    if (cross === 0) continue
    const s = Math.sign(cross)
    if (sign === 0) sign = s
    else if (s !== sign) return false
  }
  return true
}

function insideRoundedRect(x, y) {
  const min = INSET
  const max = 1 - INSET
  if (x < min || x > max || y < min || y > max) return false
  const dx = Math.max(min + RADIUS - x, 0, x - (max - RADIUS))
  const dy = Math.max(min + RADIUS - y, 0, y - (max - RADIUS))
  return dx * dx + dy * dy <= RADIUS * RADIUS
}

function render(size) {
  const SS = 4
  const rgba = Buffer.alloc(size * size * 4)

  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      let r = 0
      let g = 0
      let b = 0
      let covered = 0

      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const x = (px + (sx + 0.5) / SS) / size
          const y = (py + (sy + 0.5) / SS) / size
          if (!insideRoundedRect(x, y)) continue

          const t = (y - INSET) / (1 - 2 * INSET)
          let color = BG_TOP.map((top, i) => top + (BG_BOTTOM[i] - top) * t)
          for (const face of FACES) {
            if (insideConvex(face.poly, x, y)) {
              color = face.color
              break
            }
          }

          r += color[0]
          g += color[1]
          b += color[2]
          covered++
        }
      }

      if (covered === 0) continue
      const i = (py * size + px) * 4
      rgba[i] = Math.round(r / covered)
      rgba[i + 1] = Math.round(g / covered)
      rgba[i + 2] = Math.round(b / covered)
      rgba[i + 3] = Math.round((covered / (SS * SS)) * 255)
    }
  }
  return rgba
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})

function crc32(buf) {
  let c = 0xffffffff
  for (const byte of buf) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function pngChunk(type, data) {
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length)
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body))
  return Buffer.concat([length, body, crc])
}

const pngCache = new Map()
function png(size) {
  if (pngCache.has(size)) return pngCache.get(size)

  const rgba = render(size)
  const stride = size * 4
  const raw = Buffer.alloc((stride + 1) * size)
  for (let y = 0; y < size; y++) {
    raw[y * (stride + 1)] = 0 // filter: none
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride)
  }

  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 6 // RGBA

  const file = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    pngChunk('IEND', Buffer.alloc(0))
  ])
  pngCache.set(size, file)
  return file
}

function ico(sizes) {
  const images = sizes.map(png)
  const header = Buffer.alloc(6 + 16 * sizes.length)
  header.writeUInt16LE(1, 2) // type: icon
  header.writeUInt16LE(sizes.length, 4)

  let offset = header.length
  sizes.forEach((size, i) => {
    const e = 6 + 16 * i
    header[e] = size >= 256 ? 0 : size
    header[e + 1] = size >= 256 ? 0 : size
    header.writeUInt16LE(1, e + 4) // planes
    header.writeUInt16LE(32, e + 6) // bits per pixel
    header.writeUInt32LE(images[i].length, e + 8)
    header.writeUInt32LE(offset, e + 12)
    offset += images[i].length
  })
  return Buffer.concat([header, ...images])
}

const outputs = [
  ['build/icon.png', () => png(1024)],
  ['resources/icon.png', () => png(512)],
  ['build/icon.ico', () => ico([16, 24, 32, 48, 64, 128, 256])]
]

for (const [file, make] of outputs) {
  const data = make()
  fs.writeFileSync(path.join(root, file), data)
  console.log(`[generate-icon] ${file}  ${(data.length / 1024).toFixed(1)} KB`)
}
