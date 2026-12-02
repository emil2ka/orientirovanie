import * as THREE from 'three'
import { rad, deg, clamp, lerp, sstep, rng, mkCanvas, canvasTex, noise, fbm } from '../util.js'

export const LAT = 51.1 // широта Астаны

const KEYS = [
  { a: -20, top: 0x05070f, mid: 0x0a1220, hor: 0x141f35, ground: 0x10161e },
  { a: -8, top: 0x0b1530, mid: 0x1c2a48, hor: 0x4a4f6e, ground: 0x171b22 },
  { a: -1, top: 0x1d3055, mid: 0x5a5f7e, hor: 0xd98a58, ground: 0x2b2c27 },
  { a: 6, top: 0x3a5a8c, mid: 0x92a0b2, hor: 0xf0cf92, ground: 0x6c6e44 },
  { a: 20, top: 0x4c76ab, mid: 0xa7bdcf, hor: 0xece3bd, ground: 0x80844a },
  { a: 60, top: 0x4872ad, mid: 0xaac3d6, hor: 0xe9ead6, ground: 0x80844a },
]

function palette(alt) {
  let i = 0
  while (i < KEYS.length - 2 && alt > KEYS[i + 1].a) i++
  const k0 = KEYS[i], k1 = KEYS[i + 1]
  const t = clamp((alt - k0.a) / (k1.a - k0.a), 0, 1)
  const mix = n => new THREE.Color(k0[n]).lerp(new THREE.Color(k1[n]), t)
  return { top: mix('top'), mid: mix('mid'), hor: mix('hor'), ground: mix('ground') }
}

const eq = (raH, decDeg) => {
  const a = rad(raH * 15), d = rad(decDeg)
  return new THREE.Vector3(Math.cos(d) * Math.cos(a), Math.cos(d) * Math.sin(a), Math.sin(d))
}

// Ковш Большой Медведицы, Кассиопея, Полярная звезда (RA в часах, Dec в градусах)
const DIPPER = {
  dubhe: eq(11.062, 61.75),
  merak: eq(11.031, 56.38),
  phecda: eq(11.897, 53.69),
  megrez: eq(12.257, 57.03),
  alioth: eq(12.9, 55.96),
  mizar: eq(13.399, 54.93),
  alkaid: eq(13.792, 49.31),
}
const POLARIS = eq(2.53, 89.26)
const CASS = [eq(0.675, 56.54), eq(0.153, 59.15), eq(0.945, 60.72), eq(1.43, 60.24), eq(1.906, 63.67)]
const MINOR = [eq(14.845, 74.16), eq(15.345, 71.83), eq(16.766, 82.04), eq(17.537, 86.59), eq(16.292, 75.76), eq(15.734, 77.79)]

const VERT_SKY = /* glsl */ `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`
const FRAG_SKY = /* glsl */ `
uniform vec3 uTop, uMid, uHor, uSunDir, uSunCol, uMoonDir;
uniform float uSunGlow, uMoonGlow;
varying vec3 vDir;
void main(){
  vec3 d = normalize(vDir);
  float h = d.y;
  float t1 = smoothstep(-0.02, 0.45, h);
  float t2 = smoothstep(0.2, 1.0, h);
  vec3 col = mix(uHor, mix(uMid, uTop, t2), t1);
  if (h < 0.0) col = mix(uHor, uHor * 0.55, smoothstep(0.0, -0.3, h));
  float s = max(dot(d, uSunDir), 0.0);
  col += uSunCol * (pow(s, 1200.0) * 4.0 + pow(s, 48.0) * 0.5 * uSunGlow + pow(s, 7.0) * 0.26 * uSunGlow);
  float m = max(dot(d, uMoonDir), 0.0);
  col += vec3(0.75, 0.82, 1.0) * pow(m, 50.0) * 0.2 * uMoonGlow;
  col = mix(col, uHor, exp(-abs(h) * 14.0) * 0.32);
  gl_FragColor = vec4(col, 1.0);
}`

function starTexture() {
  const c = mkCanvas(256, 256)
  const g = c.getContext('2d')
  const gr = g.createRadialGradient(128, 128, 0, 128, 128, 128)
  gr.addColorStop(0, 'rgba(255,255,255,1)')
  gr.addColorStop(0.15, 'rgba(255,245,220,0.8)')
  gr.addColorStop(0.5, 'rgba(255,235,200,0.12)')
  gr.addColorStop(1, 'rgba(255,235,200,0)')
  g.fillStyle = gr
  g.fillRect(0, 0, 256, 256)
  return canvasTex(c)
}

function moonTexture() {
  const S = 512
  const c = mkCanvas(S, S)
  const g = c.getContext('2d')
  const n = noise(21)
  const img = g.createImageData(S, S)
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const v = fbm(n, x / 60, y / 60, 5)
      const mare = fbm(n, x / 130 + 9, y / 130 + 4, 3)
      let l = 0.82 - (mare > 0.52 ? (mare - 0.52) * 1.6 : 0) + (v - 0.5) * 0.28
      l = clamp(l, 0.3, 1)
      const i = (y * S + x) * 4
      img.data[i] = 235 * l
      img.data[i + 1] = 232 * l
      img.data[i + 2] = 214 * l
      img.data[i + 3] = 255
    }
  }
  g.putImageData(img, 0, 0)
  const r = rng(3)
  for (let i = 0; i < 60; i++) {
    const x = r() * S, y = r() * S, rr = 3 + r() * 14
    g.beginPath()
    g.arc(x, y, rr, 0, 7)
    g.strokeStyle = 'rgba(70,66,50,0.2)'
    g.lineWidth = 1.5
    g.stroke()
  }
  return canvasTex(c)
}

function glowTexture(inner = 'rgba(255,250,235,0.85)') {
  const c = mkCanvas(256, 256)
  const g = c.getContext('2d')
  const gr = g.createRadialGradient(128, 128, 0, 128, 128, 128)
  gr.addColorStop(0, inner)
  gr.addColorStop(0.25, 'rgba(255,240,210,0.25)')
  gr.addColorStop(1, 'rgba(255,240,210,0)')
  g.fillStyle = gr
  g.fillRect(0, 0, 256, 256)
  return canvasTex(c)
}

export function createSky(scene) {
  const R_SKY = 1000
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(R_SKY, 48, 32),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uTop: { value: new THREE.Color() }, uMid: { value: new THREE.Color() }, uHor: { value: new THREE.Color() },
        uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color(1, 0.8, 0.6) },
        uMoonDir: { value: new THREE.Vector3(0, -1, 0) }, uSunGlow: { value: 1 }, uMoonGlow: { value: 0 },
      },
      vertexShader: VERT_SKY,
      fragmentShader: FRAG_SKY,
    })
  )
  dome.renderOrder = -10
  dome.frustumCulled = false
  scene.add(dome)

  // земля — степь
  const gc = mkCanvas(512, 512)
  const gg = gc.getContext('2d')
  const gn = noise(8)
  const gi = gg.createImageData(512, 512)
  for (let y = 0; y < 512; y++) for (let x = 0; x < 512; x++) {
    const v = 0.94 + (fbm(gn, x / 7, y / 7, 3) - 0.5) * 0.16 + (Math.random() - 0.5) * 0.05
    const i = (y * 512 + x) * 4
    gi.data[i] = gi.data[i + 1] = gi.data[i + 2] = clamp(v, 0, 1) * 255
    gi.data[i + 3] = 255
  }
  gg.putImageData(gi, 0, 0)
  const gTex = canvasTex(gc, { wrap: true, aniso: 8 })
  gTex.repeat.set(380, 380)
  const groundMat = new THREE.MeshStandardMaterial({ color: 0x80844a, map: gTex, roughness: 1, metalness: 0 })
  const ground = new THREE.Mesh(new THREE.CircleGeometry(1500, 64), groundMat)
  ground.rotation.x = -Math.PI / 2
  ground.position.y = -1.0
  ground.receiveShadow = true
  scene.add(ground)

  // мягкая тень под столом
  const sc = mkCanvas(256, 256)
  const sg = sc.getContext('2d')
  const sgr = sg.createRadialGradient(128, 128, 60, 128, 128, 128)
  sgr.addColorStop(0, 'rgba(8,10,14,0.55)')
  sgr.addColorStop(1, 'rgba(8,10,14,0)')
  sg.fillStyle = sgr
  sg.fillRect(0, 0, 256, 256)
  const contact = new THREE.Mesh(
    new THREE.PlaneGeometry(44, 44),
    new THREE.MeshBasicMaterial({ map: canvasTex(sc), transparent: true, depthWrite: false })
  )
  contact.rotation.x = -Math.PI / 2
  contact.position.y = -0.99
  scene.add(contact)

  // ── звёзды ───────────────────────────────────────────────────────────────
  const celestial = new THREE.Group()
  scene.add(celestial)
  const pos = [], size = [], col = []
  const rs = rng(77)
  const addStar = (v, s, c) => {
    pos.push(v.x * 950, v.y * 950, v.z * 950)
    size.push(s)
    col.push(c.r, c.g, c.b)
  }
  const tints = [new THREE.Color(1, 1, 1), new THREE.Color(0.8, 0.88, 1), new THREE.Color(1, 0.92, 0.78)]
  for (let i = 0; i < 3200; i++) {
    const z = rs() * 2 - 1, a = rs() * Math.PI * 2, r = Math.sqrt(1 - z * z)
    const v = new THREE.Vector3(r * Math.cos(a), r * Math.sin(a), z)
    const m = Math.pow(rs(), 3.2)
    addStar(v, 3 + m * 7, tints[Math.floor(rs() * 3)].clone().multiplyScalar(0.5 + m * 0.8))
  }
  // млечный путь — полоса густых слабых звёзд
  for (let i = 0; i < 2600; i++) {
    const a = rs() * Math.PI * 2
    const w = (rs() + rs() + rs() - 1.5) * 0.16
    const v = new THREE.Vector3(Math.cos(a), Math.sin(a), 0)
    v.z = w
    v.normalize()
    // наклон плоскости галактики
    v.applyAxisAngle(new THREE.Vector3(1, 0, 0), 1.05)
    addStar(v, 2.5 + rs() * 3, new THREE.Color(0.72, 0.8, 1).multiplyScalar(0.35 + rs() * 0.4))
  }
  const bright = new THREE.Color(1, 0.97, 0.9)
  for (const k of Object.keys(DIPPER)) addStar(DIPPER[k], 15, bright)
  for (const v of CASS) addStar(v, 12, bright)
  for (const v of MINOR) addStar(v, 9.5, bright)
  addStar(POLARIS, 19, new THREE.Color(1, 0.98, 0.9))

  const starGeo = new THREE.BufferGeometry()
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  starGeo.setAttribute('aSize', new THREE.Float32BufferAttribute(size, 1))
  starGeo.setAttribute('aColor', new THREE.Float32BufferAttribute(col, 3))
  const starMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
    uniforms: { uAlpha: { value: 0 }, uPx: { value: 1 } },
    vertexShader: /* glsl */ `attribute float aSize; attribute vec3 aColor; varying vec3 vC; uniform float uPx;
      void main(){ vC = aColor; gl_PointSize = aSize * uPx; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `varying vec3 vC; uniform float uAlpha;
      void main(){ float r = length(gl_PointCoord - 0.5) * 2.0; float a = pow(smoothstep(1.0, 0.0, r), 1.7); gl_FragColor = vec4(vC * 1.6, a * uAlpha); }`,
  })
  const stars = new THREE.Points(starGeo, starMat)
  stars.frustumCulled = false
  celestial.add(stars)

  const R_STAR = 940
  const sph = v => v.clone().multiplyScalar(R_STAR)
  // линии ковша
  const dl = new THREE.BufferGeometry()
  const D = DIPPER
  const segs = [[D.dubhe, D.merak], [D.merak, D.phecda], [D.phecda, D.megrez], [D.megrez, D.dubhe], [D.megrez, D.alioth], [D.alioth, D.mizar], [D.mizar, D.alkaid]]
  const dp = []
  for (const [a, b] of segs) dp.push(...sph(a).toArray(), ...sph(b).toArray())
  dl.setAttribute('position', new THREE.Float32BufferAttribute(dp, 3))
  const dipperLines = new THREE.LineSegments(dl, new THREE.LineBasicMaterial({ color: 0xf4e9b0, transparent: true, opacity: 0, depthWrite: false, fog: false }))
  dipperLines.frustumCulled = false
  celestial.add(dipperLines)

  // продолжение от «Мерак» через «Дубхе» — пять отрезков
  const delta = D.merak.angleTo(D.dubhe)
  const u = D.dubhe.clone().sub(D.merak.clone().multiplyScalar(D.merak.dot(D.dubhe))).normalize()
  const onArc = th => D.merak.clone().multiplyScalar(Math.cos(th)).addScaledVector(u, Math.sin(th))
  const extPts = []
  for (let i = 0; i <= 5; i++) extPts.push(onArc(delta * (1 + i)))
  const eg = new THREE.BufferGeometry()
  const ep = []
  for (let i = 0; i < 5; i++) ep.push(...sph(extPts[i]).toArray(), ...sph(extPts[i + 1]).toArray())
  eg.setAttribute('position', new THREE.Float32BufferAttribute(ep, 3))
  const extension = new THREE.LineSegments(eg, new THREE.LineBasicMaterial({ color: 0xffb86b, transparent: true, opacity: 0, depthWrite: false, fog: false }))
  extension.frustumCulled = false
  extension.geometry.setDrawRange(0, 0)
  celestial.add(extension)
  const tickTex = glowTexture('rgba(255,184,107,1)')
  const ticks = []
  for (let i = 0; i <= 5; i++) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tickTex, transparent: true, opacity: 0, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }))
    sp.position.copy(sph(extPts[i]))
    sp.scale.setScalar(i === 5 ? 60 : 34)
    sp.visible = false
    celestial.add(sp)
    ticks.push(sp)
  }
  const polarisGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,248,220,1)'), transparent: true, opacity: 0, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }))
  polarisGlow.position.copy(sph(POLARIS))
  polarisGlow.scale.setScalar(46)
  celestial.add(polarisGlow)

  const q1 = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, Math.sin(rad(LAT)), -Math.cos(rad(LAT))))
  const qz = new THREE.Quaternion()
  const setSpin = th => {
    celestial.quaternion.copy(q1).multiply(qz.setFromAxisAngle(new THREE.Vector3(0, 0, 1), th))
    celestial.updateMatrixWorld(true)
  }
  const BASE_SPIN = rad(90) - rad(183.5)
  setSpin(BASE_SPIN)

  // ── Солнце и Луна ───────────────────────────────────────────────────────
  const moonMat = new THREE.MeshBasicMaterial({ map: moonTexture(), fog: false })
  const moon = new THREE.Mesh(new THREE.SphereGeometry(20, 48, 32), moonMat)
  moon.visible = false
  moon.frustumCulled = false
  scene.add(moon)
  const moonGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(210,225,255,0.55)'), transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }))
  moonGlow.scale.setScalar(230)
  scene.add(moonGlow)

  // ── свет ─────────────────────────────────────────────────────────────────
  const hemi = new THREE.HemisphereLight(0xa7bdcf, 0x686c43, 0.9)
  scene.add(hemi)
  const key = new THREE.DirectionalLight(0xffe3b0, 2.2)
  key.castShadow = true
  key.shadow.mapSize.set(2048, 2048)
  const sc2 = key.shadow.camera
  sc2.left = -74; sc2.right = 74; sc2.top = 74; sc2.bottom = -74; sc2.near = 20; sc2.far = 300
  key.shadow.bias = -0.0005
  key.shadow.normalBias = 0.06
  key.shadow.radius = 3
  scene.add(key)
  scene.add(key.target)
  scene.fog = new THREE.FogExp2(0xe9e4c4, 0.0028)

  const state = { sunAlt: 18, sunAz: 240, moonAlt: -90, moonAz: 0, moonVis: 0, stars: 0, spin: 0 }
  const sunCol = new THREE.Color()
  const vSun = new THREE.Vector3()
  const vMoon = new THREE.Vector3()
  const dirOf = (az, alt, out) => out.set(Math.sin(rad(az)) * Math.cos(rad(alt)), Math.sin(rad(alt)), -Math.cos(rad(az)) * Math.cos(rad(alt)))

  function apply() {
    const { sunAlt, sunAz, moonAlt, moonAz, moonVis } = state
    const p = palette(sunAlt)
    const u = dome.material.uniforms
    u.uTop.value.copy(p.top); u.uMid.value.copy(p.mid); u.uHor.value.copy(p.hor)
    dirOf(sunAz, sunAlt, vSun)
    dirOf(moonAz, moonAlt, vMoon)
    u.uSunDir.value.copy(vSun)
    u.uMoonDir.value.copy(vMoon)
    sunCol.set(sunAlt < 6 ? 0xffa868 : sunAlt < 24 ? 0xffd69b : 0xfff0d6)
    u.uSunCol.value.copy(sunCol)
    const dayK = sstep((sunAlt + 4) / 12)
    u.uSunGlow.value = clamp((sunAlt + 12) / 14, 0, 1)
    u.uMoonGlow.value = moonVis * (moonAlt > 0 ? 1 : 0)
    scene.fog.color.copy(p.hor)
    groundMat.color.copy(p.ground)

    const sunI = 2.5 * dayK * (0.55 + 0.45 * Math.sin(rad(Math.max(sunAlt, 0))))
    const moonI = 1.15 * moonVis * sstep(moonAlt / 12)
    if (sunI >= moonI) {
      key.position.copy(vSun).multiplyScalar(120)
      key.color.copy(sunCol)
      key.intensity = Math.max(sunI, 0.05)
    } else {
      key.position.copy(vMoon).multiplyScalar(120)
      key.color.set(0xa9bfff)
      key.intensity = moonI
    }
    if (key.position.y < 14) key.position.y = 14
    hemi.color.copy(p.mid).lerp(new THREE.Color(0x3a4a78), 1 - dayK)
    hemi.groundColor.copy(p.ground)
    hemi.intensity = 0.24 + 0.5 * sstep((sunAlt + 10) / 26)
    scene.environmentIntensity = 0.12 + 0.22 * sstep((sunAlt + 8) / 26)

    starMat.uniforms.uAlpha.value = state.stars
    moon.visible = moonVis > 0.01 && moonAlt > -3
    moon.position.copy(vMoon).multiplyScalar(900)
    moonGlow.position.copy(moon.position)
    moonGlow.visible = moon.visible
    moonGlow.material.opacity = 0.9 * moonVis
    moon.lookAt(0, 0, 0)
    setSpin(BASE_SPIN + state.spin)
    dome.position.set(0, 0, 0)
  }
  apply()

  const api = {
    dome, ground, key, hemi, celestial, moon, state, groundMat,
    set(o = {}) {
      Object.assign(state, o)
      apply()
    },
    horizon() {
      return palette(state.sunAlt).hor
    },
    setDipper(op) { dipperLines.material.opacity = op },
    setExtension(k, op = 1) {
      // k отрезков 0…5
      extension.material.opacity = op
      extension.geometry.setDrawRange(0, Math.round(clamp(k, 0, 5)) * 2)
      ticks.forEach((s, i) => {
        s.visible = i <= Math.round(k) && op > 0
        s.material.opacity = op
      })
    },
    setPolaris(op) { polarisGlow.material.opacity = op },
    world(v) {
      return v.clone().multiplyScalar(R_STAR).applyMatrix4(celestial.matrixWorld)
    },
    polaris() { return api.world(POLARIS) },
    dipperStar(name) { return api.world(DIPPER[name]) },
    dipperCenter() {
      const c = new THREE.Vector3()
      for (const k of Object.keys(DIPPER)) c.add(DIPPER[k])
      return api.world(c.normalize())
    },
    extensionEnd() { return api.world(extPts[5]) },
    extPoint(i) { return api.world(extPts[Math.max(0, Math.min(5, i))]) },
    sunDirection: () => vSun.clone(),
    moonDirection: () => vMoon.clone(),
    follow(camera) { dome.position.copy(camera.position) },
    px(v) { starMat.uniforms.uPx.value = v },
  }
  return api
}

// Положение Солнца по правилу учебника: 7:00 — восток, 13:00 — юг, 19:00 — запад (15° в час)
export function sunAt(t) {
  const H = (t - 13) * 15
  const az = ((180 + H) % 360 + 360) % 360
  const alt = deg(Math.asin(clamp(Math.cos(rad(LAT)) * Math.cos(rad(H)), -1, 1)))
  return { az, alt: H > 90 || H < -90 ? -Math.abs(alt) - 4 : alt }
}

// Полная Луна: 19:00 — восток, 1:00 — юг, 7:00 — запад. t в часах от 19 до 31
export function moonAt(t) {
  const az = 90 + (t - 19) * 15
  const alt = 40 * Math.sin((Math.PI * (t - 19)) / 12)
  return { az: ((az % 360) + 360) % 360, alt }
}
