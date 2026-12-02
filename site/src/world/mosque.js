import * as THREE from 'three'
import { std, phys, shade, mkCanvas, canvasTex, rng } from '../util.js'
import { litRegistry, faceBox, arcTex } from './kit.js'

function domeTexture() {
  const c = mkCanvas(1024, 512)
  const g = c.getContext('2d')
  const gr = g.createLinearGradient(0, 0, 0, 512)
  gr.addColorStop(0, '#3c73c4')
  gr.addColorStop(1, '#1f4a94')
  g.fillStyle = gr
  g.fillRect(0, 0, 1024, 512)
  const r = rng(9)
  // мозаика
  for (let i = 0; i < 9000; i++) {
    g.fillStyle = `rgba(${r() > 0.5 ? '255,255,255' : '10,30,80'},${0.05 + r() * 0.1})`
    g.fillRect(r() * 1024, r() * 512, 6, 6)
  }
  // рёбра купола
  g.strokeStyle = 'rgba(230,205,130,0.85)'
  g.lineWidth = 5
  for (let i = 0; i < 24; i++) {
    const x = (i / 24) * 1024
    g.beginPath()
    g.moveTo(x, 0)
    g.lineTo(x, 512)
    g.stroke()
  }
  g.lineWidth = 3
  for (const y of [90, 200, 330]) {
    g.beginPath()
    g.moveTo(0, y)
    g.lineTo(1024, y)
    g.stroke()
  }
  return canvasTex(c, { wrap: true })
}

export function buildMosque() {
  const g = new THREE.Group()
  const lit = litRegistry()

  const ivory = std('#eee7d0', { roughness: 0.7 })
  const stone = std('#d8cfb2', { roughness: 0.85 })
  const white = std('#f5f1e4', { roughness: 0.6 })
  const gold = phys('#d9b24f', { roughness: 0.25, metalness: 0.95 })
  const blueTex = domeTexture()
  const blue = phys('#ffffff', { map: blueTex, roughness: 0.32, metalness: 0.25, clearcoat: 0.6, clearcoatRoughness: 0.35 })

  const hallSide = new THREE.MeshStandardMaterial({
    map: arcTex({ n: 4, glass: '#5f89a8' }),
    emissiveMap: arcTex({ n: 4, glow: true }),
    emissive: new THREE.Color('#ffcf8a'),
    roughness: 0.7,
  })
  lit.add(hallSide, 0.0, 1.1)
  const galleryTex = arcTex({ n: 12, w: 2048, h: 256, pointed: false, glass: '#6a8fa8', wf: 0.52, hf: 0.78 })
  const gallerySide = new THREE.MeshStandardMaterial({
    map: galleryTex,
    emissiveMap: arcTex({ n: 12, w: 2048, h: 256, pointed: false, glow: true, wf: 0.52, hf: 0.78 }),
    emissive: new THREE.Color('#ffcf8a'),
    roughness: 0.7,
  })
  lit.add(gallerySide, 0.0, 1.0)
  const drumTex = arcTex({ n: 16, w: 2048, h: 256, glass: '#6a8fa8', wf: 0.5, hf: 0.7 })
  drumTex.wrapS = THREE.RepeatWrapping
  const drumMat = new THREE.MeshStandardMaterial({
    map: drumTex,
    emissiveMap: arcTex({ n: 16, w: 2048, h: 256, glow: true, wf: 0.5, hf: 0.7 }),
    emissive: new THREE.Color('#ffcf8a'),
    roughness: 0.7,
  })
  lit.add(drumMat, 0.0, 1.0)

  const add = (o, x = 0, y = 0, z = 0) => {
    o.position.set(x, y, z)
    g.add(o)
    return o
  }
  const cylM = (rt, rb, h, mat, seg = 32) => new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat)

  const domeAt = (r, mat, x, y, z, hs = 1.1) => {
    const d = new THREE.Mesh(new THREE.SphereGeometry(r, 48, 20, 0, Math.PI * 2, 0, Math.PI / 2), mat)
    d.scale.y = hs
    return add(d, x, y, z)
  }
  const finial = (x, y, z, h = 0.5, s = 1) => {
    const p = cylM(0.012 * s, 0.018 * s, h, gold, 8)
    add(p, x, y + h / 2, z)
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.04 * s, 12, 8), gold)
    add(b, x, y + h * 0.62, z)
    const cr = new THREE.Mesh(new THREE.TorusGeometry(0.06 * s, 0.012 * s, 8, 24, Math.PI * 1.55), gold)
    cr.rotation.z = Math.PI * 0.72
    add(cr, x, y + h * 0.88, z)
  }

  // площадь и платформа
  add(new THREE.Mesh(new THREE.BoxGeometry(6.3, 0.1, 6.3), stone), 0, 0.05, 0)
  add(new THREE.Mesh(new THREE.BoxGeometry(4.9, 0.08, 4.9), stone), 0, 0.14, 0)

  // нижняя галерея (кольцо арок) с малыми белыми куполами
  const gy = 0.18, gh = 0.5, gw = 0.85, go = 4.6
  const mats = (side, top) => [side, side, top, top, side, side]
  const wing = (w, d, x, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, gh, d), mats(gallerySide, ivory))
    return add(m, x, gy + gh / 2, z)
  }
  wing(go, gw, 0, go / 2 - gw / 2)
  wing(go, gw, 0, -(go / 2 - gw / 2))
  wing(gw, go - 2 * gw, go / 2 - gw / 2, 0)
  wing(gw, go - 2 * gw, -(go / 2 - gw / 2), 0)
  const smallDome = new THREE.SphereGeometry(0.24, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2)
  const sd = []
  for (let i = 0; i < 5; i++) {
    const t = -1.7 + i * 0.85
    sd.push([t, go / 2 - gw / 2], [t, -(go / 2 - gw / 2)], [go / 2 - gw / 2, t], [-(go / 2 - gw / 2), t])
  }
  const seen = new Set()
  for (const [x, z] of sd) {
    const k = x.toFixed(2) + z.toFixed(2)
    if (seen.has(k)) continue
    seen.add(k)
    if (Math.abs(x) > 1.8 && Math.abs(z) > 1.8) continue
    const d = new THREE.Mesh(smallDome, white)
    d.scale.y = 1.15
    add(d, x, gy + gh, z)
  }

  // главный зал
  const hallH = 1.3
  const hall = new THREE.Mesh(new THREE.BoxGeometry(2.8, hallH, 2.8), mats(hallSide, ivory))
  add(hall, 0, 0.18 + hallH / 2, 0)
  const hy = 0.18 + hallH
  // барабан и главный купол
  const drum = cylM(0.82, 0.82, 0.36, drumMat, 64)
  add(drum, 0, hy + 0.18, 0)
  domeAt(0.84, blue, 0, hy + 0.36, 0, 1.12)
  finial(0, hy + 0.36 + 0.84 * 1.12, 0, 0.62, 1.3)

  // угловые голубые купола
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const x = sx * 1.22, z = sz * 1.22
      add(cylM(0.33, 0.33, 0.18, ivory, 24), x, hy + 0.09, z)
      domeAt(0.34, blue, x, hy + 0.18, z, 1.15)
      finial(x, hy + 0.18 + 0.34 * 1.15, z, 0.3, 0.8)
    }
  }
  // средние купола над серединами сторон
  for (const [x, z] of [[0, 1.32], [0, -1.32], [1.32, 0], [-1.32, 0]]) {
    domeAt(0.24, blue, x, hy, z, 1.1)
  }

  // четыре минарета
  const minaret = (x, z) => {
    const m = new THREE.Group()
    const bx = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.3, 0.46), ivory)
    bx.position.y = 0.15
    m.add(bx)
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.165, 2.3, 4), ivory)
    shaft.rotation.y = Math.PI / 4
    shaft.position.y = 0.3 + 1.15
    m.add(shaft)
    // накладные пояса
    for (const y of [0.75, 1.2, 1.62]) {
      const bd = new THREE.Mesh(new THREE.BoxGeometry(0.27 - y * 0.03, 0.035, 0.27 - y * 0.03), stone)
      bd.position.y = y
      m.add(bd)
    }
    // балконы
    for (const [y, r] of [[1.98, 0.25], [2.52, 0.21]]) {
      const bal = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.9, 0.07, 8), ivory)
      bal.position.y = y
      m.add(bal)
      const rail = new THREE.Mesh(new THREE.TorusGeometry(r - 0.012, 0.014, 6, 8), gold)
      rail.rotation.x = Math.PI / 2
      rail.position.y = y + 0.09
      m.add(rail)
    }
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.5, 8), ivory)
    upper.position.y = 2.56 + 0.25
    m.add(upper)
    const upper2 = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.1, 0.4, 8), ivory)
    upper2.position.y = 3.06 + 0.2
    m.add(upper2)
    const capBase = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.12, 0.05, 8), gold)
    capBase.position.y = 3.46
    m.add(capBase)
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.115, 0.5, 8), blue)
    cap.position.y = 3.485 + 0.25
    m.add(cap)
    const fin = new THREE.Group()
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.014, 0.35, 6), gold)
    p.position.y = 0.17
    fin.add(p)
    const cr = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.011, 8, 20, Math.PI * 1.55), gold)
    cr.rotation.z = Math.PI * 0.72
    cr.position.y = 0.3
    fin.add(cr)
    fin.position.y = 3.985
    m.add(fin)
    m.position.set(x, 0.1, z)
    g.add(m)
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) minaret(sx * 2.98, sz * 2.98)

  shade(g, true, true)
  return { group: g, top: 4.3, setNight: n => lit.set(n) }
}
