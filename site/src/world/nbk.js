import * as THREE from 'three'
import { std, phys, shade, mkCanvas, canvasTex, rng } from '../util.js'
import { litRegistry } from './kit.js'

// Нацбанк (Мангилик Ел, 57а): центральная башня из синего стекла и боковые ступенчатые крылья в вертикальных ламелях
function finTexture(glow) {
  const c = mkCanvas(512, 1024)
  const g = c.getContext('2d')
  g.fillStyle = glow ? '#000' : '#e9e8e2'
  g.fillRect(0, 0, 512, 1024)
  if (!glow) {
    for (let x = 0; x < 512; x += 16) {
      const gr = g.createLinearGradient(x, 0, x + 16, 0)
      gr.addColorStop(0, '#f4f3ee')
      gr.addColorStop(0.55, '#dcdbd3')
      gr.addColorStop(1, '#8d9096')
      g.fillStyle = gr
      g.fillRect(x, 0, 16, 1024)
    }
    // горизонтальные перекрытия
    g.fillStyle = 'rgba(70,76,86,0.55)'
    for (let y = 0; y < 1024; y += 64) g.fillRect(0, y, 512, 4)
  } else {
    g.fillStyle = '#ffd596'
    const r = rng(13)
    for (let y = 8; y < 1024; y += 64) for (let x = 8; x < 512; x += 16) if (r() > 0.45) g.fillRect(x + 3, y + 8, 7, 40)
  }
  return canvasTex(c, { wrap: true, aniso: 8 })
}

function glassTexture(glow) {
  const c = mkCanvas(512, 1024)
  const g = c.getContext('2d')
  if (!glow) {
    const gr = g.createLinearGradient(0, 0, 512, 1024)
    gr.addColorStop(0, '#2c5683')
    gr.addColorStop(0.5, '#1d3f69')
    gr.addColorStop(1, '#2a557f')
    g.fillStyle = gr
    g.fillRect(0, 0, 512, 1024)
    g.strokeStyle = 'rgba(190,210,230,0.55)'
    g.lineWidth = 3
    for (let y = 0; y < 1024; y += 32) {
      g.beginPath()
      g.moveTo(0, y)
      g.lineTo(512, y)
      g.stroke()
    }
    for (let x = 0; x <= 512; x += 64) {
      g.beginPath()
      g.moveTo(x, 0)
      g.lineTo(x, 1024)
      g.stroke()
    }
  } else {
    g.fillStyle = '#000'
    g.fillRect(0, 0, 512, 1024)
    const r = rng(7)
    g.fillStyle = '#ffd596'
    for (let y = 0; y < 1024; y += 32) for (let x = 0; x < 512; x += 64) if (r() > 0.4) g.fillRect(x + 6, y + 6, 52, 20)
  }
  return canvasTex(c, { wrap: true, aniso: 8 })
}

export function buildNBK() {
  const g = new THREE.Group()
  const lit = litRegistry()

  const stone = std('#d6cfb5', { roughness: 0.85 })
  const white = std('#f1efe7', { roughness: 0.5 })
  const dark = std('#2a2f38', { roughness: 0.5, metalness: 0.4 })

  const ft = finTexture(false)
  const finMat = (h, w) => {
    const t = ft.clone()
    t.needsUpdate = true
    t.repeat.set(Math.max(1, Math.round(w * 4)), Math.max(1, Math.round(h * 1.4)))
    const m = new THREE.MeshStandardMaterial({
      map: t,
      emissiveMap: (() => { const e = finTexture(true); e.repeat.copy(t.repeat); return e })(),
      emissive: new THREE.Color('#ffcf8a'),
      roughness: 0.55,
      metalness: 0.2,
    })
    lit.add(m, 0.0, 0.7)
    return m
  }
  const gt = glassTexture(false)
  const glassMat = (h, w) => {
    const t = gt.clone()
    t.needsUpdate = true
    t.repeat.set(Math.max(1, Math.round(w * 3)), Math.max(1, Math.round(h * 1.3)))
    const e = glassTexture(true)
    e.repeat.copy(t.repeat)
    const m = new THREE.MeshPhysicalMaterial({ map: t, emissiveMap: e, emissive: new THREE.Color('#ffcf8a'), roughness: 0.12, metalness: 0.5, clearcoat: 1, clearcoatRoughness: 0.1, envMapIntensity: 1.6 })
    lit.add(m, 0.0, 1.0)
    return m
  }

  const add = (geo, mat, x, y, z) => {
    const m = new THREE.Mesh(geo, mat)
    m.position.set(x, y, z)
    g.add(m)
    return m
  }
  const B = (w, h, d, mat, x, y, z) => add(new THREE.BoxGeometry(w, h, d), mat, x, y + h / 2, z)
  const mats = (side, top) => [side, side, top, top, side, side]
  const tower = (w, h, d, fMat, x, y, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mats(fMat, dark))
    m.position.set(x, y + h / 2, z)
    g.add(m)
    return m
  }

  // основание — плита
  B(6.0, 0.1, 4.6, stone, 0, 0, 0.3)
  const y0 = 0.1

  // центральная башня из синего стекла с белыми угловыми стойками
  const TW = 1.25, TH = 4.6, TZ = -0.35
  tower(TW, TH, TW, glassMat(TH, TW), 0, y0, TZ)
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) B(0.05, TH, 0.05, white, sx * (TW / 2), y0, TZ + sz * (TW / 2))
  // ступенчатая «корона», мачта и красный огонёк
  tower(0.95, 0.42, 0.95, glassMat(0.42, 0.95), 0, y0 + TH, TZ)
  B(1.05, 0.06, 1.05, white, 0, y0 + TH + 0.42, TZ)
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.02, 0.7, 8), dark)
  mast.position.set(0, y0 + TH + 0.48 + 0.35, TZ)
  g.add(mast)
  const beacon = lit.add(new THREE.MeshStandardMaterial({ color: '#ff6a5a', emissive: '#ff3b2a', roughness: 0.4 }), 0.3, 2.4)
  add(new THREE.SphereGeometry(0.03, 12, 8), beacon, 0, y0 + TH + 1.2, TZ)

  // боковые ступенчатые крылья: тёмное стекло и поверх него настоящие белые ламели
  const wings = [
    { w: 0.78, h: 4.0, d: 1.0, x: 1.0, z: -0.2 },
    { w: 0.8, h: 3.1, d: 0.9, x: 1.28, z: 0.55 },
    { w: 0.72, h: 2.2, d: 0.8, x: 1.5, z: 1.2 },
  ]
  const finM = [], slabM = []
  const mm = new THREE.Matrix4(), qq = new THREE.Quaternion(), one = new THREE.Vector3()
  const put = (arr, x, y, z, sx, sy, sz) => {
    mm.compose(new THREE.Vector3(x, y, z), qq, one.set(sx, sy, sz))
    arr.push(mm.clone())
  }
  for (const s of [-1, 1]) {
    for (const wd of wings) {
      const cx = s * wd.x
      tower(wd.w, wd.h, wd.d, glassMat(wd.h * 0.6, wd.w), cx, y0, wd.z)
      // фронтальные ламели
      const nF = Math.floor(wd.w / 0.07)
      for (let i = 0; i < nF; i++) put(finM, cx - wd.w / 2 + 0.035 + (i * (wd.w - 0.07)) / (nF - 1), y0 + wd.h / 2, wd.z + wd.d / 2 + 0.025, 0.022, wd.h - 0.08, 0.05)
      // боковые ламели с внешней стороны
      const nS = Math.floor(wd.d / 0.07)
      for (let i = 0; i < nS; i++) put(finM, cx + s * (wd.w / 2 + 0.025), y0 + wd.h / 2, wd.z - wd.d / 2 + 0.035 + (i * (wd.d - 0.07)) / (nS - 1), 0.05, wd.h - 0.08, 0.022)
      // межэтажные перекрытия
      for (let y = 0.4; y < wd.h - 0.05; y += 0.4) put(slabM, cx, y0 + y, wd.z, wd.w + 0.03, 0.03, wd.d + 0.03)
    }
  }
  const finsMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), white, finM.length)
  finM.forEach((m, i) => finsMesh.setMatrixAt(i, m))
  g.add(finsMesh)
  const slabsMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), dark, slabM.length)
  slabM.forEach((m, i) => slabsMesh.setMatrixAt(i, m))
  g.add(slabsMesh)

  // стеклянный вестибюль перед башней с плоской крышей
  B(1.7, 1.05, 0.8, glassMat(1.05, 1.7), 0, y0, 0.7)
  B(1.9, 0.07, 1.0, white, 0, y0 + 1.05, 0.72)
  B(0.62, 0.72, 0.02, dark, 0, y0, 1.105)
  // входной козырёк на двух колоннах и лестница
  B(1.1, 0.06, 0.5, white, 0, y0 + 0.9, 1.35)
  for (const s of [-1, 1]) add(new THREE.CylinderGeometry(0.025, 0.025, 0.9, 12), white, s * 0.5, y0 + 0.45, 1.58)
  for (let i = 0; i < 3; i++) B(1.9 - i * 0.1, 0.04 * (i + 1), 0.3, stone, 0, y0, 1.64 - i * 0.16)
  // низкие белые стенки-клумбы
  B(1.8, 0.28, 0.14, white, -2.0, y0, 2.35)
  B(1.8, 0.28, 0.14, white, 2.0, y0, 2.35)

  // два флага с золотым солнцем
  const fc = mkCanvas(256, 160)
  const fg = fc.getContext('2d')
  fg.fillStyle = '#00afca'
  fg.fillRect(0, 0, 256, 160)
  fg.fillStyle = '#fec50c'
  fg.beginPath()
  fg.arc(136, 80, 26, 0, Math.PI * 2)
  fg.fill()
  fg.strokeStyle = '#fec50c'
  fg.lineWidth = 4
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2
    fg.beginPath()
    fg.moveTo(136 + Math.cos(a) * 33, 80 + Math.sin(a) * 33)
    fg.lineTo(136 + Math.cos(a) * 48, 80 + Math.sin(a) * 48)
    fg.stroke()
  }
  for (let y = 6; y < 154; y += 16) fg.fillRect(8, y, 12, 8)
  const flagMat = new THREE.MeshStandardMaterial({ map: canvasTex(fc), roughness: 0.8, side: THREE.DoubleSide })
  for (const s of [-1, 1]) {
    const p = add(new THREE.CylinderGeometry(0.012, 0.016, 1.3, 8), white, s * 1.05, y0 + 0.65, 2.05)
    p.castShadow = true
    add(new THREE.PlaneGeometry(0.34, 0.21), flagMat, s * 1.05 + 0.18, y0 + 1.16, 2.05)
  }

  shade(g, true, true)
  return { group: g, top: 5.3, setNight: n => lit.set(n) }
}
