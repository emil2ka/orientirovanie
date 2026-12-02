import * as THREE from 'three'
import { std, phys, shade, mkCanvas, canvasTex } from '../util.js'
import { litRegistry } from './kit.js'

// «Астана Балет» — белая колоннада, стеклянный объём и крыша-жалюзи
export function buildTheatre() {
  const g = new THREE.Group()
  const lit = litRegistry()
  const W = 5.0, D = 3.2

  const stone = std('#cdbf9c', { roughness: 0.85 })
  const white = std('#f3f0e6', { roughness: 0.55 })
  const glass = phys('#7ea4aa', { roughness: 0.06, metalness: 0.15, transparent: true, opacity: 0.5, envMapIntensity: 1.5 })
  const inner = lit.add(new THREE.MeshStandardMaterial({ color: '#7f9a9c', emissive: '#ffcf8a', roughness: 0.8 }), 0.04, 1.5)
  const dark = std('#2a2f38', { roughness: 0.5, metalness: 0.4 })

  const add = (geo, mat, x, y, z) => {
    const m = new THREE.Mesh(geo, mat)
    m.position.set(x, y, z)
    g.add(m)
    return m
  }
  const B = (w, h, d, mat, x, y, z) => add(new THREE.BoxGeometry(w, h, d), mat, x, y + h / 2, z)

  // основание и ступени
  B(W + 0.7, 0.14, D + 0.7, stone, 0, 0, 0)
  B(W * 0.62, 0.19, 0.3, stone, 0, 0, D / 2 + 0.55)
  B(W * 0.62, 0.24, 0.3, stone, 0, 0, D / 2 + 0.4)
  B(W - 0.9, 0.3, D - 0.9, stone, 0, 0.14, 0)

  // стеклянный объём + тёплое нутро и перекрытия
  B(W - 1.0, 1.15, D - 1.0, inner, 0, 0.46, 0)
  B(W - 0.95, 0.04, D - 0.95, white, 0, 0.9, 0)
  B(W - 0.95, 0.04, D - 0.95, white, 0, 1.3, 0)
  const gl = B(W - 0.9, 1.22, D - 0.9, glass, 0, 0.44, 0)
  gl.renderOrder = 3
  // мелкая расстекловка
  const mull = new THREE.InstancedMesh(new THREE.BoxGeometry(0.02, 1.22, 0.02), dark, 14)
  const mm = new THREE.Matrix4()
  for (let i = 0; i < 14; i++) {
    mm.setPosition(-(W - 0.9) / 2 + ((W - 0.9) * i) / 13, 0.44 + 0.61, (D - 0.9) / 2 + 0.012)
    mull.setMatrixAt(i, mm)
  }
  g.add(mull)

  // колонны
  const cH = 1.62
  const cols = []
  const nx = 10, nz = 6
  for (let i = 0; i < nx; i++) {
    const x = -W / 2 + 0.05 + ((W - 0.1) * i) / (nx - 1)
    cols.push([x, D / 2 - 0.05], [x, -D / 2 + 0.05])
  }
  for (let k = 1; k < nz - 1; k++) {
    const z = -D / 2 + 0.05 + ((D - 0.1) * k) / (nz - 1)
    cols.push([W / 2 - 0.05, z], [-W / 2 + 0.05, z])
  }
  const colMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.075, cH, 0.075), white, cols.length)
  cols.forEach(([x, z], i) => {
    mm.setPosition(x, 0.14 + cH / 2, z)
    colMesh.setMatrixAt(i, mm)
  })
  g.add(colMesh)

  // крыша: балки по периметру, поперечины, жалюзи
  const yb = 0.14 + cH
  B(W + 0.3, 0.12, 0.1, white, 0, yb, D / 2 + 0.05)
  B(W + 0.3, 0.12, 0.1, white, 0, yb, -D / 2 - 0.05)
  B(0.1, 0.12, D + 0.3, white, W / 2 + 0.05, yb, 0)
  B(0.1, 0.12, D + 0.3, white, -W / 2 - 0.05, yb, 0)
  for (let k = 0; k < 7; k++) B(W + 0.3, 0.06, 0.05, white, 0, yb + 0.12, -D / 2 + (D * k) / 6)
  const nf = Math.round((W + 0.3) / 0.1)
  const fins = new THREE.InstancedMesh(new THREE.BoxGeometry(0.014, 0.055, D + 0.3), white, nf)
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, 0.45))
  for (let i = 0; i < nf; i++) {
    mm.compose(new THREE.Vector3(-(W + 0.3) / 2 + ((W + 0.3) * i) / (nf - 1), yb + 0.2, 0), q, new THREE.Vector3(1, 1, 1))
    fins.setMatrixAt(i, mm)
  }
  g.add(fins)

  // надпись на фризе
  const tc = mkCanvas(1024, 96)
  const tg = tc.getContext('2d')
  tg.clearRect(0, 0, 1024, 96)
  tg.fillStyle = '#4a4f58'
  tg.font = '600 58px "Golos Text", sans-serif'
  tg.textAlign = 'center'
  tg.textBaseline = 'middle'
  tg.fillText('АСТАНА БАЛЕТ', 512, 50)
  const title = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.24), new THREE.MeshStandardMaterial({ map: canvasTex(tc), transparent: true, roughness: 0.6 }))
  title.position.set(0, yb + 0.06, D / 2 + 0.105)
  g.add(title)

  // две скульптуры балерин на постаментах по бокам лестницы
  const bronze = phys('#2a2a30', { roughness: 0.32, metalness: 0.75 })
  const tutuM = phys('#cfa94a', { roughness: 0.3, metalness: 0.9 })
  const limb = (r, len, x, y, rz) => {
    const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 4, 10), bronze)
    m.position.set(x, y, 0)
    m.rotation.z = rz
    return m
  }
  const dancer = dir => {
    const f = new THREE.Group()
    f.add(limb(0.02, 0.26, 0, 0.17, 0.04 * dir)) // опорная нога
    f.add(limb(0.018, 0.22, -0.14 * dir, 0.35, dir * (Math.PI / 2 - 0.25))) // нога назад (арабеск)
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.042, 0.2, 14), bronze)
    torso.position.set(0.02 * dir, 0.42, 0)
    torso.rotation.z = -0.18 * dir
    f.add(torso)
    const tutu = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.035, 0.03, 24), tutuM)
    tutu.position.set(0, 0.325, 0)
    f.add(tutu)
    f.add(limb(0.014, 0.16, 0.11 * dir, 0.6, -dir * 1.0)) // рука вперёд-вверх
    f.add(limb(0.014, 0.16, -0.06 * dir, 0.58, dir * 1.15)) // рука назад-вверх
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.032, 16, 12), bronze)
    head.position.set(0.055 * dir, 0.585, 0)
    f.add(head)
    return f
  }
  for (const sx of [-1, 1]) {
    const px = sx * 1.95, pz = D / 2 + 0.55
    B(0.28, 0.3, 0.28, stone, px, 0, pz)
    B(0.32, 0.04, 0.32, white, px, 0.3, pz)
    const fig = dancer(-sx)
    fig.position.set(px, 0.34, pz)
    g.add(fig)
  }

  shade(g, true, true)
  gl.castShadow = false
  const api = { group: g, top: 2.25, setNight: n => lit.set(n) }
  return api
}
