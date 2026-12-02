import * as THREE from 'three'
import { mkCanvas, canvasTex, lerp } from '../util.js'

// Сетка поверхности по функции (i, j) → Vector3; для крыш, стен по дуге и т.п.
export function grid(nu, nv, fn, flip = false) {
  const pos = []
  const uv = []
  for (let i = 0; i <= nu; i++) {
    for (let j = 0; j <= nv; j++) {
      const p = fn(i / nu, j / nv, i, j)
      pos.push(p.x, p.y, p.z)
      uv.push(i / nu, j / nv)
    }
  }
  const idx = []
  const W = nv + 1
  for (let i = 0; i < nu; i++) {
    for (let j = 0; j < nv; j++) {
      const a = i * W + j, b = (i + 1) * W + j, c = (i + 1) * W + j + 1, d = i * W + j + 1
      if (flip) idx.push(a, c, b, a, d, c)
      else idx.push(a, b, c, a, c, d)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

// Ящик с отдельным материалом для боковых граней и крыши
export function faceBox(w, h, d, side, top, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [side, side, top, top, side, side])
  m.position.set(x, y + h / 2, z)
  return m
}

// Реестр ночного свечения: day/night — интенсивность emissive
export function litRegistry() {
  const list = []
  return {
    add(mat, day, night) {
      list.push({ mat, day, night })
      mat.emissiveIntensity = day
      return mat
    },
    set(n) {
      for (const l of list) l.mat.emissiveIntensity = lerp(l.day, l.night, n)
    },
  }
}

// Арочные окна: n арок в ряд. glow=true → карта свечения (чёрное + тёплые окна)
export function archCanvas({ n = 4, w = 1024, h = 512, glow = false, bg = '#efe8d2', glass = '#5f87a6', pointed = true, wf = 0.58, hf = 0.82 } = {}) {
  const c = mkCanvas(w, h)
  const g = c.getContext('2d')
  g.fillStyle = glow ? '#000' : bg
  g.fillRect(0, 0, w, h)
  const cw = w / n
  for (let i = 0; i < n; i++) {
    const cx = cw * (i + 0.5)
    const aw = cw * wf, ah = h * hf
    const top = h * 0.09
    g.beginPath()
    g.moveTo(cx - aw / 2, top + ah)
    g.lineTo(cx - aw / 2, top + ah * 0.35)
    if (pointed) {
      g.quadraticCurveTo(cx - aw / 2, top + ah * 0.1, cx, top)
      g.quadraticCurveTo(cx + aw / 2, top + ah * 0.1, cx + aw / 2, top + ah * 0.35)
    } else {
      g.arc(cx, top + ah * 0.35, aw / 2, Math.PI, 0)
    }
    g.lineTo(cx + aw / 2, top + ah)
    g.closePath()
    if (glow) {
      g.fillStyle = '#ffd08a'
      g.fill()
    } else {
      g.fillStyle = glass
      g.fill()
      g.lineWidth = 6
      g.strokeStyle = 'rgba(120,108,70,0.85)'
      g.stroke()
      g.lineWidth = 3
      g.beginPath()
      g.moveTo(cx, top + 10)
      g.lineTo(cx, top + ah)
      g.moveTo(cx - aw / 2, top + ah * 0.62)
      g.lineTo(cx + aw / 2, top + ah * 0.62)
      g.stroke()
    }
  }
  if (!glow) {
    g.strokeStyle = 'rgba(150,138,100,0.35)'
    g.lineWidth = 2
    for (let y = 0; y < h; y += 32) {
      g.beginPath()
      g.moveTo(0, y)
      g.lineTo(w, y)
      g.stroke()
    }
  }
  return c
}

export function arcTex(opts) {
  return canvasTex(archCanvas(opts), { aniso: 8 })
}
