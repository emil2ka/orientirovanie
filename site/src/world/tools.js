import * as THREE from 'three'
import { std, phys, shade, mkCanvas, canvasTex, rad, brg, wrap360, norm180, clamp, strut } from '../util.js'

// ── наручные часы ───────────────────────────────────────────────────────────
function dialCanvas() {
  const S = 1024
  const c = mkCanvas(S, S)
  const g = c.getContext('2d')
  const R = S / 2
  g.fillStyle = '#efe9d0'
  g.beginPath()
  g.arc(R, R, R, 0, Math.PI * 2)
  g.fill()
  g.strokeStyle = '#15202f'
  g.lineWidth = 10
  g.beginPath()
  g.arc(R, R, R - 30, 0, Math.PI * 2)
  g.stroke()
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * Math.PI * 2
    const maj = i % 5 === 0
    g.lineWidth = maj ? 8 : 3
    g.beginPath()
    g.moveTo(R + Math.sin(a) * (R - 52), R - Math.cos(a) * (R - 52))
    g.lineTo(R + Math.sin(a) * (R - (maj ? 96 : 78)), R - Math.cos(a) * (R - (maj ? 96 : 78)))
    g.stroke()
  }
  g.font = '600 118px "Cormorant Garamond", Georgia, serif'
  for (let h = 1; h <= 12; h++) {
    const a = (h / 12) * Math.PI * 2
    const x = R + Math.sin(a) * (R - 190), y = R - Math.cos(a) * (R - 190)
    if (h === 1) {
      g.fillStyle = '#c4452a'
      g.beginPath()
      g.arc(x, y, 78, 0, Math.PI * 2)
      g.fill()
      g.fillStyle = '#fff'
    } else g.fillStyle = '#15202f'
    g.fillText(String(h), x, y + 6)
  }
  g.fillStyle = '#c4452a'
  g.font = '600 46px "PT Mono", monospace'
  const a1 = (1 / 12) * Math.PI * 2
  g.fillText('13:00', R + Math.sin(a1) * (R - 330), R - Math.cos(a1) * (R - 330))
  return c
}

export function buildWatch() {
  const g = new THREE.Group()
  const steel = phys('#c8ccd0', { roughness: 0.25, metalness: 1 })
  const leather = std('#5c4029', { roughness: 0.7 })
  const caseM = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.68, 0.14, 48), steel)
  caseM.position.y = 0.07
  g.add(caseM)
  const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.035, 10, 64), steel)
  bezel.rotation.x = Math.PI / 2
  bezel.position.y = 0.15
  g.add(bezel)
  const face = new THREE.Mesh(new THREE.CircleGeometry(0.6, 64), new THREE.MeshStandardMaterial({ map: canvasTex(dialCanvas(), { aniso: 8 }), roughness: 0.6 }))
  face.rotation.x = -Math.PI / 2
  face.position.y = 0.145
  g.add(face)
  const glass = new THREE.Mesh(new THREE.CircleGeometry(0.6, 48), new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.07, roughness: 0.04, clearcoat: 1, depthWrite: false }))
  glass.rotation.x = -Math.PI / 2
  glass.position.y = 0.18
  g.add(glass)

  const mkHand = (len, w, color) => {
    const geo = new THREE.BoxGeometry(w, 0.018, len)
    geo.translate(0, 0, -len / 2 + 0.06)
    const m = new THREE.Mesh(geo, std(color, { roughness: 0.4, metalness: 0.3 }))
    m.position.y = 0.165
    g.add(m)
    return m
  }
  const hour = mkHand(0.34, 0.06, '#10161f')
  const minute = mkHand(0.5, 0.034, '#10161f')
  const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.04, 12), std('#b8a24a', { metalness: 0.9, roughness: 0.3 }))
  pin.position.y = 0.175
  g.add(pin)
  for (const s of [-1, 1]) {
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.05, 1.0), leather)
    strap.position.set(0, 0.025, s * 1.12)
    g.add(strap)
    for (let i = 0; i < 4; i++) {
      const st = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.006, 0.012), std('#b79a68'))
      st.position.set(0, 0.052, s * (0.75 + i * 0.22))
      g.add(st)
    }
  }
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.1, 12), steel)
  crown.rotation.z = Math.PI / 2
  crown.position.set(0.72, 0.09, 0)
  g.add(crown)
  shade(g, true, true)
  glass.castShadow = false
  return {
    group: g,
    // t — время в часах (дробное); возвращает азимут «двенадцати» циферблата
    setTime(t, sunAz) {
      const hAng = 30 * (t % 12)
      const mAng = ((t % 1) * 360)
      hour.rotation.y = -rad(hAng)
      minute.rotation.y = -rad(mAng)
      const w0 = sunAz - hAng // азимут направления на «12» — так, чтобы часовая стрелка смотрела на Солнце
      g.rotation.y = -rad(w0)
      return { w0, hAng }
    },
  }
}

// ── сектор (угол) на земле ─────────────────────────────────────────────────
export function makeWedge(color = 0xffc857, y = 0.045) {
  const MAXN = 130
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((MAXN * 3 + 6) * 3), 3))
  const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.0, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })
  const m = new THREE.Mesh(geo, mat)
  m.frustumCulled = false
  m.renderOrder = 3
  m.userData.maxOpacity = 0.45
  m.userData.set = (cx, cz, startBrg, deltaDeg, r) => {
    const n = clamp(Math.ceil(Math.abs(deltaDeg) / 3), 1, MAXN)
    const p = geo.attributes.position
    let k = 0
    const put = (x, z) => {
      p.setXYZ(k++, x, y, z)
    }
    for (let i = 0; i < n; i++) {
      const a0 = startBrg + (deltaDeg * i) / n, a1 = startBrg + (deltaDeg * (i + 1)) / n
      put(cx, cz)
      const v0 = brg(a0, r), v1 = brg(a1, r)
      put(cx + v0.x, cz + v0.z)
      put(cx + v1.x, cz + v1.z)
    }
    p.needsUpdate = true
    geo.setDrawRange(0, n * 3)
  }
  return m
}

// ── луч вдоль азимута ──────────────────────────────────────────────────────
export function makeRay(color = 0xffd36b, w = 0.05, y = 0.05) {
  const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })
  const geo = new THREE.BoxGeometry(w, w * 0.4, 1)
  geo.translate(0, 0, -0.5) // от точки старта «вперёд» по −Z
  const m = new THREE.Mesh(geo, mat)
  m.frustumCulled = false
  m.renderOrder = 3
  m.userData.maxOpacity = 0.9
  m.userData.set = (cx, cz, bearing, r0, r1) => {
    const v0 = brg(bearing, r0)
    m.position.set(cx + v0.x, y, cz + v0.z)
    m.rotation.y = -rad(bearing)
    m.scale.set(1, 1, Math.max(0.001, r1 - r0))
  }
  return m
}

// ── опора ЛЭП с проводами ──────────────────────────────────────────────────
function pylon() {
  const g = new THREE.Group()
  const steel = phys('#7e8b97', { roughness: 0.45, metalness: 0.8 })
  const H = 1.7
  const leg = (sx, sz) => strut(new THREE.Vector3(sx * 0.3, 0, sz * 0.3), new THREE.Vector3(sx * 0.07, H, sz * 0.07), 0.018, steel, 6)
  g.add(leg(1, 1), leg(1, -1), leg(-1, 1), leg(-1, -1))
  for (const y of [0.45, 0.9, 1.35]) {
    const k = 0.3 - (0.23 * y) / H
    const mk = (a, b) => g.add(strut(new THREE.Vector3(a[0] * k, y, a[1] * k), new THREE.Vector3(b[0] * k, y, b[1] * k), 0.01, steel, 5))
    mk([1, 1], [-1, 1]); mk([-1, 1], [-1, -1]); mk([-1, -1], [1, -1]); mk([1, -1], [1, 1])
    g.add(strut(new THREE.Vector3(k, y, k), new THREE.Vector3(-k * 0.8, y + 0.45, -k * 0.8), 0.008, steel, 4))
  }
  const attach = []
  for (const [y, len] of [[1.2, 0.95], [1.55, 0.7]]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(len * 2, 0.025, 0.04), steel)
    arm.position.y = y
    g.add(arm)
    for (const s of [-1, 1]) {
      const ins = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.14, 8), std('#cfd6c8', { roughness: 0.4 }))
      ins.position.set(s * len, y - 0.08, 0)
      g.add(ins)
      attach.push(new THREE.Vector3(s * len, y - 0.15, 0))
    }
  }
  const top = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.22, 8), steel)
  top.position.y = H + 0.08
  g.add(top)
  g.userData.attach = attach
  return g
}

export function buildPylonLine() {
  const g = new THREE.Group()
  const span = 3.4
  const wireMat = new THREE.MeshStandardMaterial({ color: 0x222831, roughness: 0.5, metalness: 0.5 })
  const ps = [-span, 0, span].map(x => {
    const p = pylon()
    p.position.x = x
    g.add(p)
    return p
  })
  const att = ps[0].userData.attach
  for (let i = 0; i < 2; i++) {
    for (const a of att) {
      const p0 = a.clone().add(ps[i].position), p1 = a.clone().add(ps[i + 1].position)
      const mid = p0.clone().lerp(p1, 0.5)
      mid.y -= 0.28
      const curve = new THREE.CatmullRomCurve3([p0, p0.clone().lerp(mid, 0.5).setY((p0.y + mid.y) / 2 - 0.02), mid, mid.clone().lerp(p1, 0.5).setY((mid.y + p1.y) / 2 - 0.02), p1])
      g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.008, 5, false), wireMat))
    }
  }
  shade(g, true, true)
  return g
}

// ── метка Солнца на лимбе и луч к нему ─────────────────────────────────────
export function buildSunMarker() {
  const g = new THREE.Group()
  const disc = new THREE.Mesh(new THREE.CircleGeometry(0.4, 32), new THREE.MeshBasicMaterial({ color: 0xffd36b, transparent: true, opacity: 0.95, depthWrite: false }))
  disc.rotation.x = -Math.PI / 2
  disc.position.y = 0.06
  const halo = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.62, 32), new THREE.MeshBasicMaterial({ color: 0xffd36b, transparent: true, opacity: 0.45, depthWrite: false, blending: THREE.AdditiveBlending }))
  halo.rotation.x = -Math.PI / 2
  halo.position.y = 0.06
  g.add(disc, halo)
  g.visible = false
  return {
    group: g,
    set(az, vis) {
      g.visible = vis > 0.01
      const v = brg(az, 12.2)
      g.position.set(v.x, 0, v.z)
      disc.material.opacity = 0.95 * vis
      halo.material.opacity = 0.45 * vis
    },
  }
}
