import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { mkCanvas, canvasTex, noise, fbm, rng, rad, brg, std, phys, shade } from '../util.js'

export const GROUND_Y = -1.0
export const LM_SCALE = 1.4
// Расстояния от точки стояния до ориентиров: пропорциональны реальным (Нацбанк ≈ 0,3 км, Hilton ≈ 0,55 км, театр ≈ 0,9 км, мечеть ≈ 2,1 км)
export const LM_DIST = { N: 38, E: 27, S: 60, W: 32 }
export const LM_BEARING = { N: 0, E: 90, S: 180, W: 270 }
export const NATURE_R = 27
export const NATURE_BEARINGS = [45, 135, 225, 315]
const EDGE = 15.8 // край ступеней вокруг платформы

const AREA = 210 // сторона квадрата текстуры земли (единиц)
const TS = 4096
const PPU = TS / AREA

// ── деревья ─────────────────────────────────────────────────────────────────
function paint(geo, fn) {
  const g = geo.index ? geo.toNonIndexed() : geo
  const p = g.attributes.position
  const col = new Float32Array(p.count * 3)
  const c = new THREE.Color()
  for (let i = 0; i < p.count; i++) {
    fn(p.getX(i), p.getY(i), p.getZ(i), c)
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  g.deleteAttribute('uv')
  return g
}
const lerpC = (a, b, t, out) => out.set(a).lerp(new THREE.Color(b), Math.min(1, Math.max(0, t)))

export function trunkGeo(h = 1, r0 = 0.09, r1 = 0.05, color = '#5b4330') {
  const g = new THREE.CylinderGeometry(r1, r0, h, 8)
  g.translate(0, h / 2, 0)
  return paint(g, (x, y, z, c) => c.set(color).multiplyScalar(0.8 + 0.2 * (y / h)))
}

// лиственное дерево — крона из нескольких мягких шаров, светлее к макушке
export function deciduousGeo(bottom = '#3c6b2e', top = '#8ec24f', seed = 1, detail = 2) {
  const r = rng(seed)
  const parts = [trunkGeo(0.85, 0.085, 0.05)]
  const blobs = [[0, 1.45, 0, 0.62], [0.38, 1.2, 0.12, 0.46], [-0.34, 1.26, -0.18, 0.5], [0.08, 1.9, 0.04, 0.44], [-0.12, 1.12, 0.38, 0.42], [0.2, 1.5, -0.36, 0.4]]
  for (const [x, y, z, rr] of blobs) {
    const s = new THREE.IcosahedronGeometry(rr, detail)
    s.scale(1, 0.88 + r() * 0.2, 1)
    s.translate(x, y, z)
    parts.push(paint(s, (px, py, pz, c) => lerpC(bottom, top, (py - 0.95) / 1.1 + (r() - 0.5) * 0.05, c)))
  }
  return mergeGeometries(parts)
}

export function spruceGeo(base = '#1f4a2d', tip = '#3f7a45', seg = 16) {
  const parts = [trunkGeo(0.5, 0.07, 0.05)]
  const tiers = [[0.62, 0.8, 0.45], [0.52, 0.76, 0.95], [0.42, 0.7, 1.4], [0.32, 0.62, 1.8], [0.2, 0.5, 2.15]]
  for (const [rr, h, y] of tiers) {
    const c = new THREE.ConeGeometry(rr, h, seg, 1)
    c.translate(0, y + h / 2 - 0.1, 0)
    parts.push(paint(c, (px, py, pz, col) => lerpC(base, tip, (py - 0.4) / 2.0, col)))
  }
  return mergeGeometries(parts)
}

export function poplarGeo(bottom = '#3b6a30', top = '#7fb44e', detail = 2) {
  const parts = [trunkGeo(0.7, 0.07, 0.045)]
  for (const [y, rx, ry] of [[1.2, 0.34, 0.62], [1.8, 0.3, 0.6], [2.4, 0.22, 0.5]]) {
    const s = new THREE.IcosahedronGeometry(1, detail)
    s.scale(rx, ry, rx)
    s.translate(0, y, 0)
    parts.push(paint(s, (px, py, pz, c) => lerpC(bottom, top, (py - 0.6) / 2.2, c)))
  }
  return mergeGeometries(parts)
}

const treeMat = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0 })

function scatter(geo, items, { castShadow = true, hue = 0.04 } = {}) {
  const m = new THREE.InstancedMesh(geo, treeMat(), items.length)
  const mx = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3()
  const col = new THREE.Color()
  items.forEach((it, i) => {
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), it.rot)
    s.set(it.s * it.sx, it.s, it.s * it.sx)
    p.set(it.x, GROUND_Y, it.z)
    mx.compose(p, q, s)
    m.setMatrixAt(i, mx)
    col.setHSL(0.0, 0.0, 1 - it.v * 0.18)
    col.offsetHSL(0, 0, 0)
    m.setColorAt(i, col)
  })
  m.castShadow = castShadow
  m.receiveShadow = true
  m.instanceMatrix.needsUpdate = true
  if (m.instanceColor) m.instanceColor.needsUpdate = true
  return m
}

// ── земля: газоны, проспекты, площади ───────────────────────────────────────
function groundTexture() {
  const c = mkCanvas(TS, TS)
  const g = c.getContext('2d')
  const cx = TS / 2, cy = TS / 2
  const P = (r, b) => [cx + r * PPU * Math.sin(rad(b)), cy - r * PPU * Math.cos(rad(b))]

  // газон: мягкие пятна светлее и темнее
  const sm = mkCanvas(512, 512)
  const sg = sm.getContext('2d')
  const img = sg.createImageData(512, 512)
  const n = noise(23), n2 = noise(5)
  for (let y = 0; y < 512; y++) for (let x = 0; x < 512; x++) {
    const v = fbm(n, x / 70, y / 70, 4)
    const w = fbm(n2, x / 14, y / 14, 3)
    const t = Math.min(1, Math.max(0, (v - 0.35) * 2.1))
    const r = 120 + t * 44 + (w - 0.5) * 14
    const gr = 142 + t * 36 + (w - 0.5) * 16
    const b = 78 + t * 28
    const i = (y * 512 + x) * 4
    img.data[i] = r; img.data[i + 1] = gr; img.data[i + 2] = b; img.data[i + 3] = 255
  }
  sg.putImageData(img, 0, 0)
  g.imageSmoothingEnabled = true
  g.imageSmoothingQuality = 'high'
  g.drawImage(sm, 0, 0, TS, TS)

  const road = (b, r0, r1, w) => {
    g.save()
    g.translate(cx, cy)
    g.rotate(rad(b))
    // газонная кайма, тёмная
    g.fillStyle = 'rgba(70,96,48,0.38)'
    g.fillRect(-(w / 2 + 1.7) * PPU, -r1 * PPU, (w + 3.4) * PPU, (r1 - r0) * PPU)
    // покрытие
    g.fillStyle = '#ded7b0'
    g.fillRect(-(w / 2) * PPU, -r1 * PPU, w * PPU, (r1 - r0) * PPU)
    g.strokeStyle = '#a9a072'
    g.lineWidth = 0.12 * PPU
    g.strokeRect(-(w / 2) * PPU, -r1 * PPU, w * PPU, (r1 - r0) * PPU)
    // плиточный шов по центру
    g.setLineDash([0.5 * PPU, 0.5 * PPU])
    g.strokeStyle = 'rgba(150,140,98,0.6)'
    g.lineWidth = 0.07 * PPU
    g.beginPath()
    g.moveTo(0, -r0 * PPU)
    g.lineTo(0, -r1 * PPU)
    g.stroke()
    g.setLineDash([])
    g.restore()
  }
  const disc = (x, y, r, fill, stroke) => {
    g.beginPath()
    g.arc(x, y, r * PPU, 0, Math.PI * 2)
    g.fillStyle = fill
    g.fill()
    if (stroke) {
      g.strokeStyle = stroke
      g.lineWidth = 0.14 * PPU
      g.stroke()
    }
  }

  // кольцо дорожки вокруг парка
  g.strokeStyle = 'rgba(214,206,166,0.85)'
  g.lineWidth = 1.5 * PPU
  g.beginPath()
  g.arc(cx, cy, 22 * PPU, 0, Math.PI * 2)
  g.stroke()
  g.strokeStyle = 'rgba(150,140,98,0.5)'
  g.lineWidth = 0.08 * PPU
  g.beginPath()
  g.arc(cx, cy, 22 * PPU + 0.75 * PPU, 0, Math.PI * 2)
  g.arc(cx, cy, 22 * PPU - 0.75 * PPU, 0, Math.PI * 2)
  g.stroke()

  // дорожки к полянам
  for (const b of NATURE_BEARINGS) {
    g.save()
    g.translate(cx, cy)
    g.rotate(rad(b))
    g.strokeStyle = '#d8d0a8'
    g.lineWidth = 1.3 * PPU
    g.lineCap = 'round'
    g.beginPath()
    g.moveTo(0, -EDGE * PPU)
    g.lineTo(0, -(NATURE_R - 3) * PPU)
    g.stroke()
    g.restore()
    const [x, y] = P(NATURE_R, b)
    disc(x, y, 5.2, 'rgba(176,196,112,0.9)')
    disc(x, y, 4.6, 'rgba(196,212,132,0.9)', 'rgba(110,126,64,0.55)')
  }

  // проспекты и площади перед ориентирами
  for (const id of ['N', 'E', 'S', 'W']) {
    road(LM_BEARING[id], EDGE - 0.2, LM_DIST[id] - 2, 3.6)
  }
  for (const id of ['N', 'E', 'S', 'W']) {
    const [x, y] = P(LM_DIST[id], LM_BEARING[id])
    disc(x, y, 7.6, '#e2dbb6', '#a9a072')
    disc(x, y, 6.4, '#ece5c2')
  }
  // мелкая зернистость
  const r = rng(9)
  for (let i = 0; i < 120000; i++) {
    g.fillStyle = `rgba(${r() > 0.5 ? '60,80,40' : '255,255,220'},${0.02 + r() * 0.035})`
    g.fillRect(r() * TS, r() * TS, 2 + r() * 4, 2 + r() * 4)
  }
  // плавный переход к степи по краям квадрата
  const gr = g.createRadialGradient(cx, cy, 78 * PPU, cx, cy, 104 * PPU)
  gr.addColorStop(0, 'rgba(128,132,74,0)')
  gr.addColorStop(1, 'rgba(128,132,74,1)')
  g.fillStyle = gr
  g.fillRect(0, 0, TS, TS)
  return canvasTex(c, { aniso: 16 })
}

export function buildLandscape() {
  const group = new THREE.Group()

  const tex = groundTexture()
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(AREA, AREA), new THREE.MeshStandardMaterial({ map: tex, roughness: 1 }))
  ground.rotation.x = -Math.PI / 2
  ground.position.y = GROUND_Y + 0.01
  ground.receiveShadow = true
  group.add(ground)

  // ступени вокруг платформы
  const stone = std('#d3ccae', { roughness: 0.85 })
  const steps = [[14.7, 0.7], [15.3, 0.4], [EDGE, 0.15]]
  for (const [r, h] of steps) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r + 0.02, h, 96), stone)
    m.position.y = GROUND_Y + h / 2
    m.castShadow = m.receiveShadow = true
    group.add(m)
  }

  // деревья вдоль проспектов и рощи
  const rn = rng(42)
  const dec = deciduousGeo('#3b6a2d', '#8fc24e', 1)
  const spr = spruceGeo()
  const pop = poplarGeo()
  const decL = deciduousGeo('#3b6a2d', '#8fc24e', 3, 1)
  const dec2L = deciduousGeo('#4a7a30', '#b2cc55', 2, 1)
  const sprL = spruceGeo('#1f4a2d', '#3f7a45', 9)
  const popL = poplarGeo('#3b6a30', '#7fb44e', 1)
  const bucket = { dec: [], spr: [], pop: [] }
  const gb = { dec: [], dec2: [], spr: [], pop: [] }
  let target = bucket
  const add = (type, x, z, sc = 1) => target[type].push({ x, z, s: sc * (0.85 + rn() * 0.4), sx: 0.9 + rn() * 0.25, rot: rn() * 6.28, v: rn() })
  const lamps = []

  for (const id of ['N', 'E', 'S', 'W']) {
    const b = LM_BEARING[id]
    const r1 = LM_DIST[id] - 10
    let k = 0
    for (let r = EDGE + 3; r < r1; r += 3.9, k++) {
      for (const side of [-1, 1]) {
        const p = brg(b, r).add(brg(b + 90, side * 3.3))
        add(k % 3 === 0 ? 'pop' : k % 3 === 1 ? 'dec' : 'spr', p.x, p.z, 1.05)
      }
      if (k % 2 === 0) lamps.push(brg(b, r + 1.9).add(brg(b + 90, 2.0)), brg(b, r + 1.9).add(brg(b + 90, -2.0)))
    }
  }
  // рощи вокруг, не закрывая оси
  const near = (x, z) => {
    const d = Math.hypot(x, z)
    if (d < EDGE + 2) return true
    for (const id of ['N', 'E', 'S', 'W']) {
      const q = brg(LM_BEARING[id], LM_DIST[id])
      if (Math.hypot(x - q.x, z - q.z) < 10.5) return true
    }
    for (const b of NATURE_BEARINGS) {
      const q = brg(b, NATURE_R)
      if (Math.hypot(x - q.x, z - q.z) < 6.8) return true
    }
    // коридоры проспектов
    for (const b of [0, 90, 180, 270]) {
      const dir = brg(b, 1)
      const t = x * dir.x + z * dir.z
      const lat = Math.abs(x * dir.z - z * dir.x)
      if (t > 0 && lat < 6.2) return true
    }
    // дорожки к полянам
    for (const b of NATURE_BEARINGS) {
      const dir = brg(b, 1)
      const t = x * dir.x + z * dir.z
      const lat = Math.abs(x * dir.z - z * dir.x)
      if (t > 0 && lat < 2.2) return true
    }
    return false
  }
  target = gb
  const groves = 30
  for (let gi = 0; gi < groves; gi++) {
    const a = rn() * 360, rr = 20 + rn() * 66
    const cp = brg(a, rr)
    const n = 7 + Math.floor(rn() * 10)
    const kind = rn()
    for (let i = 0; i < n; i++) {
      const x = cp.x + (rn() - 0.5) * 11, z = cp.z + (rn() - 0.5) * 11
      if (near(x, z)) continue
      const t = rn()
      const type = kind < 0.4 ? (t < 0.7 ? 'spr' : 'dec') : kind < 0.75 ? (t < 0.6 ? 'dec' : t < 0.8 ? 'dec2' : 'pop') : t < 0.5 ? 'dec2' : t < 0.8 ? 'dec' : 'pop'
      add(type, x, z, 0.9 + rn() * 0.7)
    }
  }
  const avenue = [scatter(dec, bucket.dec), scatter(spr, bucket.spr), scatter(pop, bucket.pop)]
  group.add(...avenue)
  group.add(scatter(decL, gb.dec, { castShadow: false }), scatter(dec2L, gb.dec2, { castShadow: false }), scatter(sprL, gb.spr, { castShadow: false }), scatter(popL, gb.pop, { castShadow: false }))

  // фонари вдоль проспектов
  const lampMat = new THREE.MeshStandardMaterial({ color: 0xffe3a8, emissive: 0xffd08a, emissiveIntensity: 0.0, roughness: 0.5 })
  const poleMat = std('#2c3340', { roughness: 0.5, metalness: 0.5 })
  const poles = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.025, 0.035, 1.3, 6), poleMat, lamps.length)
  const heads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.1, 10, 8), lampMat, lamps.length)
  const mx = new THREE.Matrix4()
  lamps.forEach((p, i) => {
    mx.makeTranslation(p.x, GROUND_Y + 0.65, p.z)
    poles.setMatrixAt(i, mx)
    mx.makeTranslation(p.x, GROUND_Y + 1.36, p.z)
    heads.setMatrixAt(i, mx)
  })
  poles.castShadow = true
  group.add(poles, heads)

  return {
    group,
    setNight(n) { lampMat.emissiveIntensity = 2.2 * n },
    setTreeShadows(v) { avenue.forEach(m => (m.castShadow = v)) },
  }
}
