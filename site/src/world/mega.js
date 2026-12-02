import * as THREE from 'three'
import { std, phys, shade, mkCanvas, canvasTex, rng } from '../util.js'
import { litRegistry } from './kit.js'

// плитка площади
function pavingTexture() {
  const c = mkCanvas(512, 512)
  const g = c.getContext('2d')
  g.fillStyle = '#d9d2b8'
  g.fillRect(0, 0, 512, 512)
  const r = rng(5)
  for (let y = 0; y < 512; y += 32) {
    for (let x = 0; x < 512; x += 32) {
      g.fillStyle = `rgba(${r() > 0.5 ? '255,255,245' : '120,110,90'},${0.04 + r() * 0.07})`
      g.fillRect(x + 1, y + 1, 30, 30)
    }
  }
  g.strokeStyle = 'rgba(110,100,80,0.35)'
  g.lineWidth = 1.5
  for (let i = 0; i <= 512; i += 32) {
    g.beginPath()
    g.moveTo(i, 0)
    g.lineTo(i, 512)
    g.stroke()
    g.beginPath()
    g.moveTo(0, i)
    g.lineTo(512, i)
    g.stroke()
  }
  const t = canvasTex(c, { wrap: true })
  t.repeat.set(2.6, 1.8)
  return t
}

// Mega Silk Way — стеклянная арка, белые «деревья»-колонны, золотые рамы
export function buildMega() {
  const g = new THREE.Group()
  const lit = litRegistry()

  const stone = std('#d9d2b8', { roughness: 0.85 })
  const plaza = std('#ffffff', { map: pavingTexture(), roughness: 0.9 })
  const white = phys('#f4f1e6', { roughness: 0.45, metalness: 0.1 })
  const gold = phys('#d8b24c', { roughness: 0.3, metalness: 0.9 })
  const body = std('#e5e0cc', { roughness: 0.7 })
  const doorGlass = phys('#26444c', { roughness: 0.1, metalness: 0.5 })
  const glassTeal = phys('#4d7f88', { roughness: 0.06, metalness: 0.2, transparent: true, opacity: 0.78, envMapIntensity: 1.6 })
  const glow = lit.add(new THREE.MeshStandardMaterial({ color: '#f0cf90', emissive: '#ffcf8a', roughness: 0.8 }), 0.35, 1.6)
  const vaultMat = lit.add(new THREE.MeshStandardMaterial({ color: '#f2eee0', emissive: '#ffd890', roughness: 0.5, transparent: true, opacity: 0.88, side: THREE.DoubleSide }), 0.0, 0.9)
  const lampMat = lit.add(new THREE.MeshStandardMaterial({ color: '#fff3d0', emissive: '#ffe2a0', roughness: 0.4 }), 0.05, 3.0)

  const add = (geo, mat, x, y, z) => {
    const m = new THREE.Mesh(geo, mat)
    m.position.set(x, y, z)
    g.add(m)
    return m
  }
  const B = (w, h, d, mat, x, y, z) => add(new THREE.BoxGeometry(w, h, d), mat, x, y + h / 2, z)

  // площадь с плиткой и бордюром
  B(6.3, 0.08, 4.3, plaza, 0, 0, 0)
  B(6.42, 0.05, 4.42, stone, 0, 0, 0)
  const y0 = 0.08

  // тыловой объём
  B(5.8, 1.1, 1.5, body, 0, y0, -1.8)
  B(5.86, 0.05, 1.56, white, 0, y0 + 1.1, -1.8)

  // боковые крылья
  for (const s of [-1, 1]) {
    const cx = s * 2.18
    B(1.45, 0.82, 2.5, body, cx, y0, -0.35)
    // парапет по периметру крыши
    B(1.55, 0.07, 0.05, white, cx, y0 + 0.82, 0.9)
    B(1.55, 0.07, 0.05, white, cx, y0 + 0.82, -1.6)
    B(0.05, 0.07, 2.55, white, cx - 0.75, y0 + 0.82, -0.35)
    B(0.05, 0.07, 2.55, white, cx + 0.75, y0 + 0.82, -0.35)
    // светопрозрачные полосы и оборудование на крыше
    B(1.0, 0.02, 1.6, glow, cx, y0 + 0.83, -0.4)
    B(0.5, 0.1, 0.34, stone, cx - 0.2, y0 + 0.83, -1.2)
    B(0.28, 0.08, 0.28, stone, cx + 0.3, y0 + 0.83, -1.2)
    // фасад крыла: подсветка, стекло, золотые рамы и импосты
    B(1.3, 0.6, 0.01, glow, cx, y0 + 0.14, 0.905)
    B(1.3, 0.62, 0.02, glassTeal, cx, y0 + 0.13, 0.925)
    B(1.47, 0.045, 0.04, gold, cx, y0 + 0.78, 0.94)
    B(1.47, 0.045, 0.04, gold, cx, y0 + 0.04, 0.94)
    B(1.34, 0.03, 0.04, gold, cx, y0 + 0.43, 0.94)
    for (let k = 0; k < 6; k++) B(0.025, 0.66, 0.04, gold, cx - 0.65 + k * 0.26, y0 + 0.11, 0.94)
    // торцевое остекление с внешней стороны
    const sx = cx + s * 0.725
    B(0.01, 0.52, 2.0, glow, sx + s * 0.005, y0 + 0.15, -0.3)
    B(0.02, 0.54, 2.0, glassTeal, sx + s * 0.02, y0 + 0.14, -0.3)
    B(0.04, 0.03, 2.04, gold, sx + s * 0.03, y0 + 0.68, -0.3)
    B(0.04, 0.03, 2.04, gold, sx + s * 0.03, y0 + 0.12, -0.3)
    for (let k = 0; k < 7; k++) B(0.04, 0.58, 0.025, gold, sx + s * 0.03, y0 + 0.12, -1.3 + k * (2.0 / 6))
  }

  // арочный свод над центральным залом
  const R = 1.45
  const springY = y0 + 0.55
  const vs = new THREE.Shape()
  vs.moveTo(-R, 0)
  vs.absarc(0, 0, R, Math.PI, 0, true)
  vs.lineTo(R - 0.05, 0)
  vs.absarc(0, 0, R - 0.05, 0, Math.PI, false)
  vs.closePath()
  const vault = new THREE.Mesh(new THREE.ExtrudeGeometry(vs, { depth: 3.1, bevelEnabled: false, curveSegments: 48 }), vaultMat)
  vault.position.set(0, springY, -1.9)
  g.add(vault)
  // рёбра свода
  const rib = new THREE.ExtrudeGeometry(vs, { depth: 0.035, bevelEnabled: false, curveSegments: 48 })
  const ribs = new THREE.InstancedMesh(rib, gold, 13)
  const mm = new THREE.Matrix4()
  for (let i = 0; i < 13; i++) {
    mm.setPosition(0, springY, -1.9 + (3.1 * i) / 12 - (i === 12 ? 0.035 : 0))
    ribs.setMatrixAt(i, mm)
  }
  g.add(ribs)
  // стены под сводом
  B(2 * R, springY - y0, 3.1, body, 0, y0, -0.35)

  // фасадная арка из стекла
  const arch = new THREE.Shape()
  arch.moveTo(-R + 0.06, 0)
  arch.lineTo(-R + 0.06, 0.55)
  arch.absarc(0, 0.55, R - 0.06, Math.PI, 0, true)
  arch.lineTo(R - 0.06, 0)
  arch.closePath()
  const facade = new THREE.Mesh(new THREE.ShapeGeometry(arch, 48), glassTeal)
  facade.position.set(0, y0, 1.2)
  g.add(facade)
  const facadeIn = new THREE.Mesh(new THREE.ShapeGeometry(arch, 48), glow)
  facadeIn.position.set(0, y0, 1.19)
  g.add(facadeIn)
  // золотой обод арки
  const ring = new THREE.Shape()
  ring.moveTo(-R + 0.005, 0)
  ring.lineTo(-R + 0.005, 0.55)
  ring.absarc(0, 0.55, R - 0.005, Math.PI, 0, true)
  ring.lineTo(R - 0.005, 0)
  ring.lineTo(R - 0.065, 0)
  ring.lineTo(R - 0.065, 0.55)
  ring.absarc(0, 0.55, R - 0.065, 0, Math.PI, false)
  ring.lineTo(-R + 0.065, 0)
  ring.closePath()
  const ringMesh = new THREE.Mesh(new THREE.ExtrudeGeometry(ring, { depth: 0.07, bevelEnabled: false, curveSegments: 48 }), gold)
  ringMesh.position.set(0, y0, 1.17)
  g.add(ringMesh)
  // переплёт арки
  const mulMat = std('#e9e5d6', { roughness: 0.5 })
  for (let k = -4; k <= 4; k++) {
    const x = (k * (R - 0.08)) / 4.4
    const hh = 0.55 + Math.sqrt(Math.max(0, (R - 0.06) ** 2 - x * x))
    B(0.022, hh, 0.04, mulMat, x, y0, 1.215)
  }
  for (const yy of [0.35, 0.7, 1.05, 1.4]) {
    const half = yy < 0.55 ? R - 0.06 : Math.sqrt(Math.max(0, (R - 0.06) ** 2 - (yy - 0.55) ** 2))
    B(2 * half, 0.02, 0.04, mulMat, 0, y0 + yy, 1.215)
  }
  // входная группа: рама, двери, золотая стойка
  B(1.0, 0.04, 0.12, gold, 0, y0 + 0.46, 1.3)
  B(1.0, 0.4, 0.04, glow, 0, y0, 1.25)
  B(0.9, 0.38, 0.02, doorGlass, 0, y0, 1.275)
  B(0.02, 0.38, 0.025, gold, 0, y0, 1.29)
  B(0.02, 0.38, 0.025, gold, -0.45, y0, 1.29)
  B(0.02, 0.38, 0.025, gold, 0.45, y0, 1.29)

  // вывеска на кремовой плашке в золотой рамке
  const sc = mkCanvas(1024, 256)
  const sg = sc.getContext('2d')
  sg.fillStyle = '#fbf8ef'
  sg.fillRect(0, 0, 1024, 256)
  sg.textAlign = 'left'
  sg.textBaseline = 'middle'
  sg.font = '800 54px "Golos Text", sans-serif'
  sg.fillStyle = '#d33a2f'
  sg.fillText('MEGA', 330, 70)
  sg.font = '800 150px "Golos Text", sans-serif'
  sg.fillText('SILKWAY', 70, 170)
  const cols = ['#e8452c', '#f1a21f', '#7ab648', '#2a8fd6', '#9b4fc0']
  for (let i = 0; i < 5; i++) {
    sg.save()
    sg.translate(180, 62)
    sg.rotate((i * Math.PI * 2) / 5)
    sg.fillStyle = cols[i]
    sg.beginPath()
    sg.ellipse(0, -22, 12, 26, 0, 0, Math.PI * 2)
    sg.fill()
    sg.restore()
  }
  const signTex = canvasTex(sc)
  const signMat = lit.add(new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.5, emissive: '#ffffff', emissiveMap: signTex }), 0.12, 1.1)
  B(1.74, 0.465, 0.02, gold, 0, y0 + 0.78, 1.225)
  add(new THREE.PlaneGeometry(1.7, 0.425), signMat, 0, y0 + 1.0, 1.238)

  // белые колонны-«деревья» (Y-образные) и козырёк
  const treeX = [-2.55, -1.62, -0.95, 0.95, 1.62, 2.55]
  for (const x of treeX) {
    add(new THREE.CylinderGeometry(0.05, 0.075, 0.95, 14), white, x, y0 + 0.475, 1.5)
    add(new THREE.CylinderGeometry(0.1, 0.11, 0.05, 16), white, x, y0 + 0.025, 1.5)
    const collar = add(new THREE.TorusGeometry(0.058, 0.011, 8, 18), gold, x, y0 + 0.9, 1.5)
    collar.rotation.x = Math.PI / 2
    for (const s of [-1, 1]) {
      const a = new THREE.Vector3(x, y0 + 0.95, 1.5)
      const b = new THREE.Vector3(x + s * 0.34, y0 + 1.62, 1.5 - 0.1)
      const d = new THREE.Vector3().subVectors(b, a)
      const br = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.045, d.length(), 10), white)
      br.position.copy(a).addScaledVector(d, 0.5)
      br.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())
      g.add(br)
    }
  }
  B(5.9, 0.06, 1.15, white, 0, y0 + 1.62, 1.15)
  B(5.9, 0.03, 0.05, gold, 0, y0 + 1.5, 1.72)
  B(5.7, 0.01, 1.0, glow, 0, y0 + 1.615, 1.15)

  // фонари вдоль площади
  for (const x of [-2.6, -1.3, 1.3, 2.6]) {
    add(new THREE.CylinderGeometry(0.012, 0.018, 0.72, 8), white, x, y0 + 0.36, 1.98)
    add(new THREE.SphereGeometry(0.035, 12, 8), lampMat, x, y0 + 0.76, 1.98)
  }
  // кусты перед зданием
  const shrubs = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 8), std('#7a9a56', { roughness: 0.95 }), 40)
  const rr = rng(21)
  const sm = new THREE.Matrix4()
  const sq = new THREE.Quaternion()
  let n = 0
  for (let x = -2.9; x <= 2.91; x += 0.34) {
    if (Math.abs(x) < 0.7) continue
    const r = 0.08 + rr() * 0.05
    sm.compose(new THREE.Vector3(x + (rr() - 0.5) * 0.08, y0 + r * 0.8, 2.05 + (rr() - 0.5) * 0.06), sq, new THREE.Vector3(r, r * 0.85, r))
    shrubs.setMatrixAt(n++, sm)
  }
  shrubs.count = n
  g.add(shrubs)

  shade(g, true, true)
  glassTeal.depthWrite = true
  facade.castShadow = false
  return { group: g, top: 2.3, setNight: n => lit.set(n) }
}
