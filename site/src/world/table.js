import * as THREE from 'three'
import { mkCanvas, canvasTex, noise, fbm, rad, rng, std, phys, shade } from '../util.js'

export const R = 13.2
export const LM_R = 6.6 // расстояние от центра до ориентиров
const S = 4096
const PPU = S / (2 * R)

const PAPER = '#ebe5bb'
const PAPER_L = '#f3eec8'
const PAPER_D = '#dfd8a6'
const NAVY = '#16213a'
const NAVY_D = '#0f1829'
const OLIVE = '#7d8a4d'
const OLIVE_L = '#a9bd78'
const CREAM = '#ece6bc'

function marching(F, G, level, cell, g) {
  const W = G + 1
  g.beginPath()
  for (let j = 0; j < G; j++) {
    for (let i = 0; i < G; i++) {
      const v0 = F[j * W + i], v1 = F[j * W + i + 1], v2 = F[(j + 1) * W + i + 1], v3 = F[(j + 1) * W + i]
      const idx = (v0 > level ? 1 : 0) | (v1 > level ? 2 : 0) | (v2 > level ? 4 : 0) | (v3 > level ? 8 : 0)
      if (idx === 0 || idx === 15) continue
      const a = () => [(i + (level - v0) / (v1 - v0)) * cell, j * cell]
      const b = () => [(i + 1) * cell, (j + (level - v1) / (v2 - v1)) * cell]
      const c = () => [(i + (level - v3) / (v2 - v3)) * cell, (j + 1) * cell]
      const d = () => [i * cell, (j + (level - v0) / (v3 - v0)) * cell]
      const seg = (p, q) => {
        g.moveTo(p[0], p[1])
        g.lineTo(q[0], q[1])
      }
      switch (idx) {
        case 1: case 14: seg(d(), a()); break
        case 2: case 13: seg(a(), b()); break
        case 3: case 12: seg(d(), b()); break
        case 4: case 11: seg(b(), c()); break
        case 5: seg(d(), a()); seg(b(), c()); break
        case 6: case 9: seg(a(), c()); break
        case 7: case 8: seg(d(), c()); break
        case 10: seg(a(), b()); seg(c(), d()); break
      }
    }
  }
  g.stroke()
}

// Узор «қошқар мүйіз» — бараньи рога, повторяется по кольцу
function horn(g, u) {
  g.lineCap = 'round'
  g.lineJoin = 'round'
  g.lineWidth = 0.075 * u
  for (const s of [-1, 1]) {
    g.beginPath()
    g.moveTo(0, 0.4 * u)
    g.bezierCurveTo(s * 0.04 * u, 0.12 * u, s * 0.44 * u, 0.14 * u, s * 0.44 * u, -0.1 * u)
    g.bezierCurveTo(s * 0.44 * u, -0.34 * u, s * 0.13 * u, -0.34 * u, s * 0.13 * u, -0.13 * u)
    g.bezierCurveTo(s * 0.13 * u, -0.03 * u, s * 0.27 * u, -0.03 * u, s * 0.27 * u, -0.12 * u)
    g.stroke()
  }
  g.beginPath()
  g.moveTo(0, -0.36 * u)
  g.lineTo(0.07 * u, -0.28 * u)
  g.lineTo(0, -0.2 * u)
  g.lineTo(-0.07 * u, -0.28 * u)
  g.closePath()
  g.fill()
}

function drawTop(g) {
  const cx = S / 2, cy = S / 2
  const P = (r, a) => [cx + r * PPU * Math.sin(rad(a)), cy - r * PPU * Math.cos(rad(a))]
  const ring = (r0, r1, fill) => {
    g.beginPath()
    g.arc(cx, cy, r1 * PPU, 0, Math.PI * 2)
    g.arc(cx, cy, r0 * PPU, 0, Math.PI * 2, true)
    g.fillStyle = fill
    g.fill('evenodd')
  }
  const disc = (r, fill) => {
    g.beginPath()
    g.arc(cx, cy, r * PPU, 0, Math.PI * 2)
    g.fillStyle = fill
    g.fill()
  }

  // бумага
  g.fillStyle = PAPER
  g.fillRect(0, 0, S, S)
  const rr = rng(5)
  for (let i = 0; i < 90000; i++) {
    g.fillStyle = `rgba(${rr() > 0.5 ? '120,110,60' : '255,250,220'},${0.015 + rr() * 0.03})`
    g.fillRect(rr() * S, rr() * S, 2 + rr() * 5, 2 + rr() * 5)
  }

  // горизонтали (рельеф)
  const G = 420
  const cell = (2 * R * PPU) / G
  const n = noise(11)
  const F = new Float32Array((G + 1) * (G + 1))
  for (let j = 0; j <= G; j++) {
    for (let i = 0; i <= G; i++) {
      const x = -R + (i / G) * 2 * R, z = -R + (j / G) * 2 * R
      F[j * (G + 1) + i] = fbm(n, x * 0.17 + 3.1, z * 0.17 + 7.7, 4) + 0.05 * Math.sin(x * 0.22 + z * 0.13)
    }
  }
  g.lineJoin = 'round'
  for (let k = 0; k < 16; k++) {
    const lv = 0.22 + k * 0.032
    const index = k % 5 === 0
    g.strokeStyle = index ? 'rgba(112,126,62,0.62)' : 'rgba(125,138,77,0.34)'
    g.lineWidth = index ? 3.4 : 1.8
    marching(F, G, lv, cell, g)
  }

  // дороги к ориентирам
  for (const b of [0, 90, 180, 270]) {
    g.save()
    g.translate(cx, cy)
    g.rotate(rad(b))
    const w = 0.62 * PPU
    g.fillStyle = '#f6f1d0'
    g.fillRect(-w / 2, -9.3 * PPU, w, 7.2 * PPU)
    g.strokeStyle = 'rgba(94,107,58,0.8)'
    g.lineWidth = 3
    g.strokeRect(-w / 2, -9.3 * PPU, w, 7.2 * PPU)
    g.setLineDash([0.2 * PPU, 0.18 * PPU])
    g.strokeStyle = 'rgba(94,107,58,0.55)'
    g.beginPath()
    g.moveTo(0, -2.2 * PPU)
    g.lineTo(0, -9.2 * PPU)
    g.stroke()
    g.setLineDash([])
    g.restore()
  }
  // центральная площадь
  disc(2.65, PAPER_L)
  g.strokeStyle = NAVY
  g.lineWidth = 5
  g.beginPath()
  g.arc(cx, cy, 2.65 * PPU, 0, Math.PI * 2)
  g.stroke()
  g.lineWidth = 2
  g.beginPath()
  g.arc(cx, cy, 2.5 * PPU, 0, Math.PI * 2)
  g.stroke()
  // розетка
  g.strokeStyle = OLIVE
  g.lineWidth = 3
  for (let i = 0; i < 16; i++) {
    const a = i * 22.5
    g.save()
    g.translate(cx, cy)
    g.rotate(rad(a))
    g.beginPath()
    g.moveTo(0, -1.72 * PPU)
    g.quadraticCurveTo(0.2 * PPU, -2.05 * PPU, 0, -2.4 * PPU)
    g.quadraticCurveTo(-0.2 * PPU, -2.05 * PPU, 0, -1.72 * PPU)
    g.stroke()
    g.restore()
  }
  g.fillStyle = OLIVE_L
  for (let i = 0; i < 8; i++) {
    g.save()
    g.translate(cx, cy)
    g.rotate(rad(i * 45 + 22.5))
    g.beginPath()
    g.moveTo(0, -1.65 * PPU)
    g.lineTo(0.09 * PPU, -1.8 * PPU)
    g.lineTo(0, -1.95 * PPU)
    g.lineTo(-0.09 * PPU, -1.8 * PPU)
    g.closePath()
    g.fill()
    g.restore()
  }

  // диагональные тонкие линии розы
  g.strokeStyle = 'rgba(22,33,58,0.22)'
  g.lineWidth = 2
  for (const b of [45, 135, 225, 315]) {
    const [x0, y0] = P(2.7, b)
    const [x1, y1] = P(9.2, b)
    g.beginPath()
    g.moveTo(x0, y0)
    g.lineTo(x1, y1)
    g.stroke()
  }

  // пояс узоров
  ring(9.2, 10.4, PAPER_D)
  g.strokeStyle = NAVY
  g.lineWidth = 5
  for (const r of [9.2, 10.4]) {
    g.beginPath()
    g.arc(cx, cy, r * PPU, 0, Math.PI * 2)
    g.stroke()
  }
  g.lineWidth = 2
  for (const r of [9.3, 10.3]) {
    g.beginPath()
    g.arc(cx, cy, r * PPU, 0, Math.PI * 2)
    g.stroke()
  }
  g.strokeStyle = 'rgba(100,118,56,0.95)'
  g.fillStyle = 'rgba(100,118,56,0.95)'
  const NH = 44
  for (let i = 0; i < NH; i++) {
    const a = (i + 0.5) * (360 / NH)
    const [x, y] = P(9.8, a)
    g.save()
    g.translate(x, y)
    g.rotate(rad(a))
    horn(g, PPU * 1.35)
    g.restore()
  }
  // ромбики между рогами
  for (let i = 0; i < NH; i++) {
    const a = i * (360 / NH)
    const [x, y] = P(9.8, a)
    g.save()
    g.translate(x, y)
    g.rotate(rad(a))
    g.beginPath()
    g.moveTo(0, -0.12 * PPU)
    g.lineTo(0.07 * PPU, 0)
    g.lineTo(0, 0.12 * PPU)
    g.lineTo(-0.07 * PPU, 0)
    g.closePath()
    g.fill()
    g.restore()
  }

  // кольца лимба
  ring(10.4, 11.6, NAVY)
  ring(11.6, 12.85, NAVY_D)
  g.strokeStyle = '#c9be7a'
  g.lineWidth = 4
  for (const r of [10.4, 11.6, 12.85]) {
    g.beginPath()
    g.arc(cx, cy, r * PPU, 0, Math.PI * 2)
    g.stroke()
  }

  g.fillStyle = CREAM
  g.strokeStyle = CREAM
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  // внутренняя шкала — градусы по часовой, цена деления 3°
  for (let a = 0; a < 360; a += 3) {
    const major = a % 15 === 0, big = a % 45 === 0
    const len = big ? 0.46 : major ? 0.3 : 0.15
    const [x0, y0] = P(11.6, a)
    const [x1, y1] = P(11.6 - len, a)
    g.lineWidth = big ? 5 : major ? 3.4 : 2
    g.beginPath()
    g.moveTo(x0, y0)
    g.lineTo(x1, y1)
    g.stroke()
    if (major) {
      const [x, y] = P(10.86, a)
      g.save()
      g.translate(x, y)
      g.rotate(rad(a))
      g.font = `600 ${0.27 * PPU}px "PT Mono", monospace`
      g.fillText(String(a), 0, 0)
      g.restore()
    }
  }
  // внешняя шкала — деления угломера против часовой, цена деления 0-50, подписи через 5-00
  g.fillStyle = '#d7d19c'
  g.strokeStyle = '#d7d19c'
  for (let k = 0; k < 120; k++) {
    const a = ((-k * 3) % 360 + 360) % 360
    const major = k % 10 === 0
    const len = major ? 0.34 : 0.17
    const [x0, y0] = P(12.85, a)
    const [x1, y1] = P(12.85 - len, a)
    g.lineWidth = major ? 4 : 2
    g.beginPath()
    g.moveTo(x0, y0)
    g.lineTo(x1, y1)
    g.stroke()
    if (major) {
      const [x, y] = P(12.12, a)
      g.save()
      g.translate(x, y)
      g.rotate(rad(a))
      g.font = `600 ${0.3 * PPU}px "PT Mono", monospace`
      g.fillText(String(k / 10 * 5), 0, 0)
      g.restore()
    }
  }
  // светящиеся метки на севере
  g.fillStyle = '#bfe39a'
  {
    const [x, y] = P(11.0, 0)
    g.beginPath()
    g.moveTo(x, y - 0.3 * PPU)
    g.lineTo(x + 0.2 * PPU, y + 0.06 * PPU)
    g.lineTo(x - 0.2 * PPU, y + 0.06 * PPU)
    g.closePath()
    g.fill()
  }

  // стороны света — картуши в поясе узоров
  const caps = [['С', 0], ['Ш', 90], ['О', 180], ['Б', 270]]
  for (const [t, a] of caps) {
    const [x, y] = P(9.8, a)
    g.beginPath()
    g.arc(x, y, 0.52 * PPU, 0, Math.PI * 2)
    g.fillStyle = NAVY
    g.fill()
    g.lineWidth = 4
    g.strokeStyle = '#c9be7a'
    g.stroke()
    g.fillStyle = CREAM
    g.font = `600 ${0.62 * PPU}px "Cormorant Garamond", Georgia, serif`
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText(t, x, y + 0.03 * PPU)
  }
}

export async function buildTable() {
  try {
    await Promise.all([
      document.fonts.load('600 40px "PT Mono"'),
      document.fonts.load('600 40px "Cormorant Garamond"'),
    ])
  } catch {}
  const c = mkCanvas(S, S)
  drawTop(c.getContext('2d'))
  const map = canvasTex(c, { aniso: 16 })

  const group = new THREE.Group()

  const top = new THREE.Mesh(new THREE.CircleGeometry(R, 160), new THREE.MeshStandardMaterial({ map, roughness: 0.88, metalness: 0 }))
  top.rotation.x = -Math.PI / 2
  top.position.y = 0.0
  top.receiveShadow = true
  group.add(top)

  const prof = [
    [0, -1.0], [13.15, -1.0], [13.55, -0.88], [13.6, -0.1], [13.36, 0.0], [13.2, 0.0], [13.2, -0.04], [0, -0.04],
  ].map(p => new THREE.Vector2(p[0], p[1]))
  const body = new THREE.Mesh(new THREE.LatheGeometry(prof, 160), phys('#172033', { roughness: 0.42, metalness: 0.25, clearcoat: 0.5, clearcoatRoughness: 0.4 }))
  body.castShadow = true
  body.receiveShadow = true
  group.add(body)

  const brass = phys('#b9aa62', { roughness: 0.32, metalness: 0.9 })
  const bezel = new THREE.Mesh(new THREE.TorusGeometry(13.3, 0.075, 12, 200), brass)
  bezel.rotation.x = Math.PI / 2
  bezel.position.y = 0.0
  group.add(bezel)
  const foot = new THREE.Mesh(new THREE.TorusGeometry(13.52, 0.05, 10, 200), brass)
  foot.rotation.x = Math.PI / 2
  foot.position.y = -0.92
  group.add(foot)

  // табличка с подписью автора на передней грани (юг)
  const pc = mkCanvas(1024, 192)
  const pg = pc.getContext('2d')
  const grad = pg.createLinearGradient(0, 0, 1024, 192)
  grad.addColorStop(0, '#c9b96d')
  grad.addColorStop(0.5, '#e3d68d')
  grad.addColorStop(1, '#bfae62')
  pg.fillStyle = grad
  pg.fillRect(0, 0, 1024, 192)
  pg.strokeStyle = 'rgba(40,36,10,0.55)'
  pg.lineWidth = 5
  pg.strokeRect(10, 10, 1004, 172)
  pg.fillStyle = '#2a2610'
  pg.textAlign = 'center'
  pg.textBaseline = 'middle'
  pg.font = '600 62px "Cormorant Garamond", Georgia, serif'
  pg.fillText('Жергілікті жерде бағдарлау', 512, 78)
  pg.font = '400 34px "PT Mono", monospace'
  pg.fillText('БӘТД · ӘСКЕРИ ТОПОГРАФИЯ · § 1', 512, 138)
  const plaque = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 0.675), new THREE.MeshStandardMaterial({ map: canvasTex(pc), roughness: 0.4, metalness: 0.7 }))
  plaque.position.set(0, -0.48, 13.57)
  group.add(plaque)

  shade(group, true, true)
  top.castShadow = false
  return { group, top, R, PPU }
}
