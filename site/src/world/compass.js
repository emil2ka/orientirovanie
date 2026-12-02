import * as THREE from 'three'
import { mkCanvas, canvasTex, rad, rng, noise, fbm, clamp, std, phys, shade } from '../util.js'

const DS = 2048

export function camoCanvas(w = 512, h = 512, seed = 4) {
  const c = mkCanvas(w, h)
  const g = c.getContext('2d')
  const base = '#566038'
  g.fillStyle = base
  g.fillRect(0, 0, w, h)
  const n = noise(seed)
  const tones = [
    { c: '#7b7f4c', t: 0.5 },
    { c: '#3d4a2c', t: 0.58 },
    { c: '#a3a272', t: 0.66 },
    { c: '#2b3322', t: 0.74 },
  ]
  const img = g.getImageData(0, 0, w, h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const v = fbm(n, x / 64, y / 64, 3)
      let col = null
      for (const t of tones) if (v > t.t) col = t.c
      if (col) {
        const i = (y * w + x) * 4
        img.data[i] = parseInt(col.slice(1, 3), 16)
        img.data[i + 1] = parseInt(col.slice(3, 5), 16)
        img.data[i + 2] = parseInt(col.slice(5, 7), 16)
      }
    }
  }
  g.putImageData(img, 0, 0)
  return c
}

function drawDial(g, S, glow) {
  const c = S / 2, R0 = S / 2 - 4
  const P = (f, a) => [c + f * R0 * Math.sin(rad(a)), c - f * R0 * Math.cos(rad(a))]
  const disc = (f, fill) => {
    g.beginPath()
    g.arc(c, c, f * R0, 0, Math.PI * 2)
    g.fillStyle = fill
    g.fill()
  }
  const ring = (f0, f1, fill) => {
    g.beginPath()
    g.arc(c, c, f1 * R0, 0, Math.PI * 2)
    g.arc(c, c, f0 * R0, 0, Math.PI * 2, true)
    g.fillStyle = fill
    g.fill('evenodd')
  }
  g.textAlign = 'center'
  g.textBaseline = 'middle'

  if (glow) {
    g.fillStyle = '#000'
    g.fillRect(0, 0, S, S)
    g.fillStyle = '#bff5a0'
    for (const a of [0, 90, 180, 270]) {
      const [x, y] = P(0.75, a)
      g.beginPath()
      g.arc(x, y, a === 0 ? 20 : 14, 0, Math.PI * 2)
      g.fill()
    }
    const [x, y] = P(0.9, 0)
    g.beginPath()
    g.moveTo(x, y - 32)
    g.lineTo(x + 22, y + 14)
    g.lineTo(x - 22, y + 14)
    g.closePath()
    g.fill()
    return
  }

  disc(1, '#0a0d11')
  ring(0.84, 1.0, '#e8e2c3')
  ring(0.66, 0.84, '#1b222c')
  disc(0.66, '#0b0e12')
  // тонкая радиальная насечка в центре
  g.strokeStyle = 'rgba(255,255,255,0.05)'
  g.lineWidth = 1.5
  for (let a = 0; a < 360; a += 6) {
    const [x0, y0] = P(0.12, a)
    const [x1, y1] = P(0.64, a)
    g.beginPath()
    g.moveTo(x0, y0)
    g.lineTo(x1, y1)
    g.stroke()
  }
  g.strokeStyle = 'rgba(232,226,195,0.5)'
  g.lineWidth = 3
  for (const f of [0.66, 0.84, 1.0]) {
    g.beginPath()
    g.arc(c, c, f * R0 - 1.5, 0, Math.PI * 2)
    g.stroke()
  }

  // внешняя шкала — угломер против часовой стрелки, цена деления 0-50 (3°)
  g.fillStyle = '#12151b'
  g.strokeStyle = '#12151b'
  for (let k = 0; k < 120; k++) {
    const a = (((-k * 3) % 360) + 360) % 360
    const major = k % 10 === 0
    const [x0, y0] = P(1.0, a)
    const [x1, y1] = P(major ? 0.9 : 0.94, a)
    g.lineWidth = major ? 6 : 3
    g.beginPath()
    g.moveTo(x0, y0)
    g.lineTo(x1, y1)
    g.stroke()
    if (major) {
      const [x, y] = P(0.875, a)
      g.save()
      g.translate(x, y)
      g.rotate(rad(a))
      g.font = `700 ${56}px "PT Mono", monospace`
      g.fillText(String((k / 10) * 5), 0, 0)
      g.restore()
    }
  }
  // внутренняя шкала — градусы по часовой, цена деления 3°, подписи через 15
  g.fillStyle = '#e8e2c3'
  g.strokeStyle = '#e8e2c3'
  for (let a = 0; a < 360; a += 3) {
    const major = a % 15 === 0
    const [x0, y0] = P(0.84, a)
    const [x1, y1] = P(major ? 0.76 : 0.8, a)
    g.lineWidth = major ? 6 : 3
    g.beginPath()
    g.moveTo(x0, y0)
    g.lineTo(x1, y1)
    g.stroke()
    if (major) {
      const [x, y] = P(0.715, a)
      g.save()
      g.translate(x, y)
      g.rotate(rad(a))
      g.font = `700 ${46}px "PT Mono", monospace`
      g.fillText(String(a), 0, 0)
      g.restore()
    }
  }
  // светящиеся метки
  g.fillStyle = '#9fd980'
  for (const a of [0, 90, 180, 270]) {
    const [x, y] = P(0.75, a)
    g.beginPath()
    g.arc(x, y, a === 0 ? 20 : 14, 0, Math.PI * 2)
    g.fill()
  }
  const [x, y] = P(0.9, 0)
  g.beginPath()
  g.moveTo(x, y - 32)
  g.lineTo(x + 22, y + 14)
  g.lineTo(x - 22, y + 14)
  g.closePath()
  g.fill()
  // надпись
  g.fillStyle = 'rgba(232,226,195,0.75)'
  g.font = `600 ${40}px "Golos Text", sans-serif`
  g.fillText('АДРИАНОВ', c, c + 0.33 * R0)
  g.font = `600 ${40}px "Golos Text", sans-serif`
  g.fillText('КОМПАСЫ', c, c + 0.43 * R0)
}

export function buildCompass() {
  const g = new THREE.Group()
  const body = new THREE.Group()
  g.add(body) // всё, что вращается вместе с компасом

  const olive = phys('#505a36', { roughness: 0.46, metalness: 0.45, clearcoat: 0.3, clearcoatRoughness: 0.5 })
  const brass = phys('#c0b068', { roughness: 0.28, metalness: 0.95 })
  const dark = std('#1d2330', { roughness: 0.5, metalness: 0.4 })

  // пьедестал
  const ped = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.78, 0.06, 64), phys('#2a3550', { roughness: 0.4, metalness: 0.5 }))
  ped.position.y = 0.03
  g.add(ped)

  // корпус
  const prof = [
    [0, 0.06], [1.42, 0.06], [1.52, 0.12], [1.52, 0.4], [1.46, 0.46], [1.39, 0.46], [1.39, 0.3], [0, 0.3],
  ].map(p => new THREE.Vector2(p[0], p[1]))
  const housing = new THREE.Mesh(new THREE.LatheGeometry(prof, 96), olive)
  body.add(housing)
  const bezel = new THREE.Mesh(new THREE.TorusGeometry(1.4, 0.032, 12, 96), brass)
  bezel.rotation.x = Math.PI / 2
  bezel.position.y = 0.465
  body.add(bezel)

  // лимб (циферблат)
  const dc = mkCanvas(DS, DS)
  drawDial(dc.getContext('2d'), DS, false)
  const ec = mkCanvas(1024, 1024)
  drawDial(ec.getContext('2d'), 1024, true)
  const dialMat = new THREE.MeshStandardMaterial({
    map: canvasTex(dc, { aniso: 16 }),
    emissiveMap: canvasTex(ec),
    emissive: new THREE.Color(0xbff5a0),
    emissiveIntensity: 0.0,
    roughness: 0.55,
  })
  const dial = new THREE.Mesh(new THREE.CircleGeometry(1.38, 128), dialMat)
  dial.rotation.x = -Math.PI / 2
  dial.position.y = 0.302
  dial.userData.part = 'limb'
  body.add(dial)

  // подсветка колец лимба (для объяснения шкал)
  const hlMat = c => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })
  const hlOuter = new THREE.Mesh(new THREE.RingGeometry(1.38 * 0.84, 1.38 * 1.0, 128), hlMat(0xffd36b))
  const hlInner = new THREE.Mesh(new THREE.RingGeometry(1.38 * 0.66, 1.38 * 0.84, 128), hlMat(0x7fd1ff))
  for (const h of [hlOuter, hlInner]) {
    h.rotation.x = -Math.PI / 2
    h.position.y = 0.308
    body.add(h)
  }

  // стеклo
  const glass = new THREE.Mesh(
    new THREE.CircleGeometry(1.39, 96),
    new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.07, roughness: 0.04, metalness: 0, clearcoat: 1, envMapIntensity: 1.8, depthWrite: false })
  )
  glass.rotation.x = -Math.PI / 2
  glass.position.y = 0.45
  glass.renderOrder = 4
  glass.userData.part = 'glass'
  body.add(glass)

  // стрелка — вращается отдельно от корпуса
  const needle = new THREE.Group()
  needle.position.y = 0.345
  body.add(needle)
  const mkHalf = (sign, mat) => {
    const s = new THREE.Shape()
    s.moveTo(0, sign * 0.62)
    s.lineTo(-0.075, 0)
    s.lineTo(0.075, 0)
    s.closePath()
    const geo = new THREE.ExtrudeGeometry(s, { depth: 0.022, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 1 })
    geo.rotateX(-Math.PI / 2)
    const m = new THREE.Mesh(geo, mat)
    m.userData.part = 'needle'
    return m
  }
  const nMat = phys('#26364c', { roughness: 0.32, metalness: 0.92 })
  const sMat = phys('#cfc79a', { roughness: 0.3, metalness: 0.95 })
  const nHalf = mkHalf(1, nMat)
  const sHalf = mkHalf(-1, sMat)
  needle.add(nHalf, sHalf)
  const tip = new THREE.Shape()
  tip.moveTo(0, 0.62)
  tip.lineTo(-0.046, 0.42)
  tip.lineTo(0.046, 0.42)
  tip.closePath()
  const tipGeo = new THREE.ShapeGeometry(tip)
  tipGeo.rotateX(-Math.PI / 2)
  const tipMesh = new THREE.Mesh(tipGeo, new THREE.MeshStandardMaterial({ color: 0xa9e08a, emissive: 0x9fe07a, emissiveIntensity: 0.25, roughness: 0.5 }))
  tipMesh.position.y = 0.032
  tipMesh.userData.part = 'needle'
  needle.add(tipMesh)
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.07, 24), brass)
  cap.position.y = 0.03
  cap.userData.part = 'needle'
  needle.add(cap)
  const jewel = new THREE.Mesh(new THREE.SphereGeometry(0.03, 12, 8), phys('#b9302a', { roughness: 0.1, metalness: 0.1, clearcoat: 1 }))
  jewel.position.y = 0.068
  needle.add(jewel)

  // мушка на северном краю
  const mushka = new THREE.Group()
  mushka.position.set(0, 0.46, -1.43)
  body.add(mushka)
  const mb = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.05, 0.14), olive)
  mb.position.y = 0.025
  mushka.add(mb)
  const tri = new THREE.Shape()
  tri.moveTo(-0.045, 0)
  tri.lineTo(0.045, 0)
  tri.lineTo(0, 0.2)
  tri.closePath()
  const tg = new THREE.ExtrudeGeometry(tri, { depth: 0.03, bevelEnabled: false })
  tg.translate(0, 0, -0.015)
  const mTri = new THREE.Mesh(tg, new THREE.MeshStandardMaterial({ color: 0xe6772e, emissive: 0xe6772e, emissiveIntensity: 0.35, roughness: 0.5 }))
  mTri.position.y = 0.05
  mTri.userData.part = 'mushka'
  mb.userData.part = 'mushka'
  mushka.add(mTri)

  // тормоз стрелки — кнопка на восточной стороне
  const brake = new THREE.Group()
  brake.position.set(1.52, 0.22, 0.45)
  body.add(brake)
  const bBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.14, 20), brass)
  bBtn.rotation.z = Math.PI / 2
  bBtn.position.x = 0.04
  bBtn.userData.part = 'brake'
  brake.add(bBtn)
  const bRim = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.03, 20), dark)
  bRim.rotation.z = Math.PI / 2
  bRim.userData.part = 'brake'
  brake.add(bRim)

  // крышка с прорезью (визирное приспособление)
  const hinge = new THREE.Group()
  hinge.position.set(0, 0.5, 1.5)
  body.add(hinge)
  const lidShape = new THREE.Shape()
  lidShape.absarc(0, 0, 1.5, 0, Math.PI * 2, false)
  const hole = new THREE.Path()
  hole.moveTo(-0.03, -1.42)
  hole.lineTo(-0.03, -1.08)
  hole.lineTo(0.03, -1.08)
  hole.lineTo(0.03, -1.42)
  hole.closePath()
  lidShape.holes.push(hole)
  const lidGeo = new THREE.ExtrudeGeometry(lidShape, { depth: 0.06, bevelEnabled: false, curveSegments: 64 })
  lidGeo.rotateX(-Math.PI / 2)
  const camoTex = canvasTex(camoCanvas(512, 512), { wrap: true })
  camoTex.repeat.set(1 / 3, 1 / 3)
  camoTex.offset.set(0.5, 0.5)
  const lid = new THREE.Mesh(lidGeo, [new THREE.MeshStandardMaterial({ map: camoTex, roughness: 0.65, metalness: 0.1 }), olive])
  lid.position.z = -1.5
  lid.userData.part = 'slit'
  hinge.add(lid)
  const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.34, 6), dark)
  wire.rotation.x = Math.PI / 2
  wire.position.set(0, 0.03, -0.25)
  hinge.add(wire)
  const hingeBar = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.9, 16), brass)
  hingeBar.rotation.z = Math.PI / 2
  hingeBar.position.y = 0.02
  hinge.add(hingeBar)

  // линия визирования: прорезь → мушка → ориентир
  const sightMat = new THREE.MeshBasicMaterial({ color: 0xffb25a, transparent: true, opacity: 0.0, depthWrite: false, blending: THREE.AdditiveBlending })
  const sight = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.018, 1), sightMat)
  sight.geometry.translate(0, 0, -0.5)
  sight.visible = false
  body.add(sight)

  shade(g, true, true)
  glass.castShadow = false
  dial.castShadow = false
  for (const h of [hlOuter, hlInner, sight]) h.castShadow = h.receiveShadow = false
  hinge.traverse(o => { if (o.isMesh) o.castShadow = true })

  // динамика стрелки: дрожание и успокоение
  const dyn = { ang: 90, vel: 0, target: 0, braked: false }
  const api = {
    group: g,
    body,
    needle,
    dial,
    hinge,
    lidAngle: 100,
    heading: 0,
    dyn,
    hlInner,
    hlOuter,
    mushka,
    brake,
    sight,
    dialMat,
    setLid(d) {
      api.lidAngle = d
      hinge.rotation.x = rad(d)
    },
    setHeading(h) {
      api.heading = h
      body.rotation.y = -rad(h)
    },
    // Куда указывает стрелка (азимут в мировых координатах)
    setNeedleWorld(dev) {
      needle.rotation.y = rad(api.heading - dev)
    },
    update(dt) {
      if (!dyn.braked) {
        const k = 34, c = 3.6
        const x = dyn.ang - dyn.target
        dyn.vel += (-k * x - c * dyn.vel) * dt
        dyn.ang += dyn.vel * dt
      }
      api.setNeedleWorld(dyn.ang)
    },
    setSight(len, o) {
      sight.visible = o > 0.01
      sight.scale.set(1, 1, Math.max(0.001, len))
      sightMat.opacity = o
      // начало — перед прорезью на высоте крышки, конец за мушкой
      sight.position.set(0, 0.71, 2.2)
    },
    glow(v) {
      dialMat.emissiveIntensity = v
      tipMesh.material.emissiveIntensity = 0.25 + v * 1.2
    },
  }
  api.setLid(100)
  api.setHeading(0)
  api.setNeedleWorld(90)
  return api
}
