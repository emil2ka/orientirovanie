import * as THREE from 'three'

export const PI = Math.PI
export const TAU = Math.PI * 2
export const rad = d => (d * PI) / 180
export const deg = r => (r * 180) / PI
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x))
export const lerp = (a, b, t) => a + (b - a) * t
export const sstep = t => {
  t = clamp(t, 0, 1)
  return t * t * t * (t * (t * 6 - 15) + 10)
}
export const wrap360 = a => ((a % 360) + 360) % 360
export const norm180 = a => {
  a = wrap360(a)
  return a > 180 ? a - 360 : a
}

// Азимут → вектор на земле: север = −Z, восток = +X
export const brg = (b, r = 1, y = 0) => new THREE.Vector3(Math.sin(rad(b)) * r, y, -Math.cos(rad(b)) * r)

export function rng(seed) {
  let s = seed >>> 0
  return () => {
    s += 0x6d2b79f5
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function noise(seed) {
  const r = rng(seed)
  const N = 256
  const p = new Float32Array(N * N)
  for (let i = 0; i < N * N; i++) p[i] = r()
  const s = t => t * t * (3 - 2 * t)
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y)
    const xf = x - xi, yf = y - yi
    const a = p[(yi & 255) * N + (xi & 255)]
    const b = p[(yi & 255) * N + ((xi + 1) & 255)]
    const c = p[((yi + 1) & 255) * N + (xi & 255)]
    const d = p[((yi + 1) & 255) * N + ((xi + 1) & 255)]
    const u = s(xf), v = s(yf)
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v
  }
}

export function fbm(n, x, y, oct = 4) {
  let a = 0.5, f = 1, s = 0, t = 0
  for (let i = 0; i < oct; i++) {
    s += a * n(x * f, y * f)
    t += a
    f *= 2
    a *= 0.5
  }
  return s / t
}

export const mkCanvas = (w, h) => {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c
}

export function canvasTex(c, { srgb = true, wrap = false, aniso = 8 } = {}) {
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace
  t.anisotropy = aniso
  if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.needsUpdate = true
  return t
}

export const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.75, metalness: 0, ...o })
export const phys = (color, o = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.5, metalness: 0, ...o })

export function shade(obj, cast = true, recv = true) {
  obj.traverse(o => {
    if (o.isMesh || o.isInstancedMesh) {
      o.castShadow = cast
      o.receiveShadow = recv
    }
  })
  return obj
}

export function box(w, h, d, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat)
  m.position.set(x, y + h / 2, z)
  return m
}

export function cyl(rt, rb, h, mat, seg = 24, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat)
  m.position.set(x, y + h / 2, z)
  return m
}

// Цилиндр между двумя точками
export function strut(a, b, r, mat, seg = 8) {
  const d = new THREE.Vector3().subVectors(b, a)
  const len = d.length()
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, seg), mat)
  m.position.copy(a).addScaledVector(d, 0.5)
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())
  return m
}

// Подпись для 3D-текста на табличках
export function textPlane(w, h, draw, { px = 512, mat = {} } = {}) {
  const c = mkCanvas(Math.round(px * (w / h > 1 ? 1 : w / h)), Math.round(px * (w / h > 1 ? h / w : 1)))
  const g = c.getContext('2d')
  draw(g, c.width, c.height)
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: canvasTex(c), transparent: true, roughness: 0.6, ...mat }))
  return m
}
