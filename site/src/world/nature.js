import * as THREE from 'three'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { mkCanvas, canvasTex, noise, fbm, rng, brg, rad, clamp, lerp, sstep } from '../util.js'
import { GROUND_Y, NATURE_R, NATURE_BEARINGS, deciduousGeo } from './landscape.js'

// ── 3D-шум для камней ──────────────────────────────────────────────────────
function noise3(seed) {
  const hash = (x, y, z) => {
    let n = (Math.imul(x, 1619) + Math.imul(y, 31337) + Math.imul(z, 6971) + seed * 1013) | 0
    n = (n << 13) ^ n
    n = (Math.imul(n, (Math.imul(Math.imul(n, n), 15731) + 789221) | 0) + 1376312589) | 0
    return (n & 0x7fffffff) / 0x7fffffff
  }
  const s = t => t * t * (3 - 2 * t)
  return (x, y, z) => {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z)
    const u = s(x - xi), v = s(y - yi), w = s(z - zi)
    const l = (a, b, t) => a + (b - a) * t
    return l(
      l(l(hash(xi, yi, zi), hash(xi + 1, yi, zi), u), l(hash(xi, yi + 1, zi), hash(xi + 1, yi + 1, zi), u), v),
      l(l(hash(xi, yi, zi + 1), hash(xi + 1, yi, zi + 1), u), l(hash(xi, yi + 1, zi + 1), hash(xi + 1, yi + 1, zi + 1), u), v),
      w
    )
  }
}
const fbm3 = (n, x, y, z, o = 4) => {
  let a = 0.5, f = 1, s = 0, t = 0
  for (let i = 0; i < o; i++) { s += a * n(x * f, y * f, z * f); t += a; f *= 2.03; a *= 0.5 }
  return s / t
}

const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...o })
const C = h => new THREE.Color(h)

// ── текстуры коры ──────────────────────────────────────────────────────────
function barkTexture(kind) {
  const W = 256, H = 512
  const c = mkCanvas(W, H)
  const g = c.getContext('2d')
  const img = g.createImageData(W, H)
  const n = noise(kind === 'pine' ? 3 : 8)
  const n2 = noise(12)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let r, gg, b
    if (kind === 'pine') {
      const v = fbm(n, x / 4, y / 70, 4)
      const w = fbm(n2, x / 14, y / 30, 3)
      const t = clamp((v - 0.28) * 2.1, 0, 1)
      const dark = [52, 34, 22], mid = [118, 78, 48], light = [168, 118, 78]
      const m = t < 0.5 ? dark.map((d, i) => d + (mid[i] - d) * (t * 2)) : mid.map((d, i) => d + (light[i] - d) * ((t - 0.5) * 2))
      const k = 0.88 + w * 0.24
      r = m[0] * k; gg = m[1] * k; b = m[2] * k
    } else {
      const patch = fbm(n2, x / 26, y / 20, 3)
      const base = 232 - patch * 26
      const mark = fbm(n, x / 26, y / 2.6, 3)
      const dark = mark > 0.69 ? 1 : mark > 0.64 ? (mark - 0.64) / 0.05 : 0
      const grey = fbm(n, x / 8, y / 100, 3) > 0.62 ? 0.12 : 0
      const k = 1 - dark * 0.9 - grey
      r = base * k; gg = (base - 2) * k; b = (base - 8) * k
    }
    const i = (y * W + x) * 4
    img.data[i] = r; img.data[i + 1] = gg; img.data[i + 2] = b; img.data[i + 3] = 255
  }
  g.putImageData(img, 0, 0)
  const t = canvasTex(c, { wrap: true, aniso: 8 })
  return t
}

// ── камень: сглаженный, с мхом на северной стороне и лишайником ─────────────
function makeRock({ seed = 1, r = 0.7, flat = 0.72, moss = 1 }) {
  let geo = new THREE.IcosahedronGeometry(1, 12)
  geo.deleteAttribute('uv')
  geo.deleteAttribute('normal')
  geo = mergeVertices(geo, 1e-4)
  const n3 = noise3(seed)
  const p = geo.attributes.position
  const v = new THREE.Vector3()
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize()
    const a = fbm3(n3, v.x * 1.5 + 3, v.y * 1.5 + 3, v.z * 1.5 + 3, 4)
    const ridge = 1 - Math.abs(fbm3(n3, v.x * 3.2 + 9, v.y * 3.2, v.z * 3.2 + 5, 3) * 2 - 1)
    const k = 1 + (a - 0.5) * 0.62 + (ridge - 0.55) * 0.14
    v.multiplyScalar(k * r)
    v.y *= flat
    if (v.y < -r * flat * 0.3) v.y = -r * flat * 0.3 + (v.y + r * flat * 0.3) * 0.15
    p.setXYZ(i, v.x, v.y, v.z)
  }
  geo.computeVertexNormals()
  const nrm = geo.attributes.normal
  const col = new Float32Array(p.count * 3)
  const stoneA = C('#7c7a72'), stoneB = C('#a29e92'), mossA = C('#46702a'), mossB = C('#86a84c'), lichen = C('#cdbf55'), dark = C('#5d5b55')
  const tmp = new THREE.Color()
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i)
    const f = fbm3(n3, x * 3 + 20, y * 3, z * 3, 4)
    tmp.copy(stoneA).lerp(stoneB, f)
    tmp.lerp(dark, clamp((0.45 - f) * 1.8, 0, 0.6))
    const north = -nrm.getZ(i), up = nrm.getY(i)
    const m = clamp((north * 0.85 + up * 0.45 + (fbm3(n3, x * 5 + 1, y * 5, z * 5, 3) - 0.5) * 1.1 - 0.12) * 3.2, 0, 1) * moss
    tmp.lerp(mossA.clone().lerp(mossB, fbm3(n3, x * 9, y * 9, z * 9, 2)), sstep(m))
    const lch = fbm3(n3, x * 7 + 4, y * 7, z * 7 + 2, 3)
    if (lch > 0.64 && m < 0.5) tmp.lerp(lichen, clamp((lch - 0.64) * 12, 0, 0.75))
    col[i * 3] = tmp.r; col[i * 3 + 1] = tmp.g; col[i * 3 + 2] = tmp.b
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3))
  return new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, metalness: 0 }))
}

// ── лист: сетка с изгибом, светлая жилка ───────────────────────────────────
function leafGeo({ len = 0.4, wid = 0.08, profile = t => Math.sin(Math.PI * Math.pow(t, 0.8)), droop = 0.08, lift = 0, c0 = '#4d7a2c', c1 = '#8fb65a', vein = '#d7e6a4', nu = 14, nv = 4, serr = 0 }) {
  const pos = [], col = [], idx = []
  const a = C(c0), b = C(c1), vc = C(vein), tmp = new THREE.Color()
  for (let i = 0; i <= nu; i++) {
    const t = i / nu
    const w = wid * profile(t) * (1 + serr * Math.sin(t * 40) * 0.15)
    for (let j = 0; j <= nv; j++) {
      const s = j / nv * 2 - 1
      const x = t * len
      const y = lift * t - droop * t * t + Math.abs(s) * 0.012
      pos.push(x, y, s * w)
      tmp.copy(a).lerp(b, t * 0.8 + Math.abs(s) * 0.2)
      tmp.lerp(vc, clamp(1 - Math.abs(s) * 6, 0, 1) * 0.5)
      col.push(tmp.r, tmp.g, tmp.b)
    }
  }
  const W = nv + 1
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    const A = i * W + j, B = (i + 1) * W + j, Cc = (i + 1) * W + j + 1, D = i * W + j + 1
    idx.push(A, B, Cc, A, Cc, D)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}
const leafMat = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide })

// ── травинки: пучки тонких изогнутых лезвий ────────────────────────────────
function bladeGeo(h, w, bend) {
  const pos = [], idx = []
  const S = 5
  for (let s = 0; s <= S; s++) {
    const t = s / S
    const y = t * h
    const ww = w * (1 - t * 0.92) * 0.5
    pos.push(-ww, y, bend * t * t, ww, y, bend * t * t)
  }
  for (let s = 0; s < S; s++) {
    const a = s * 2
    idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}
function grassClumpGeo(seed = 1, tall = 0.34) {
  const r = rng(seed)
  const parts = []
  const n = 9
  for (let i = 0; i < n; i++) {
    const b = bladeGeo(tall * (0.65 + r() * 0.55), 0.03, 0.05 + r() * 0.12)
    b.rotateX(-(0.05 + r() * 0.3))
    b.rotateY(r() * Math.PI * 2)
    b.translate((r() - 0.5) * 0.05, 0, (r() - 0.5) * 0.05)
    const col = new Float32Array(b.attributes.position.count * 3)
    const base = C('#6c8a3a'), tip = C('#c5c46a'), t = new THREE.Color()
    for (let k = 0; k < b.attributes.position.count; k++) {
      t.copy(base).lerp(tip, clamp(b.attributes.position.getY(k) / tall, 0, 1))
      col[k * 3] = t.r; col[k * 3 + 1] = t.g; col[k * 3 + 2] = t.b
    }
    b.setAttribute('color', new THREE.BufferAttribute(col, 3))
    parts.push(b)
  }
  return mergeGeometries(parts.map(p => (p.index ? p.toNonIndexed() : p)))
}
function grassField(count, radius, seed, { tall = 0.34, hole = 0 } = {}) {
  const geo = grassClumpGeo(seed, tall)
  const m = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }), count)
  const r = rng(seed + 7)
  const mx = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), col = new THREE.Color()
  for (let i = 0; i < count; i++) {
    const a = r() * Math.PI * 2
    const d = Math.sqrt(hole * hole + r() * (radius * radius - hole * hole))
    p.set(Math.cos(a) * d, 0, Math.sin(a) * d)
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), r() * 6.28)
    const k = 0.7 + r() * 0.8
    s.set(k, k * (0.8 + r() * 0.5), k)
    mx.compose(p, q, s)
    m.setMatrixAt(i, mx)
    col.setHSL(0.19 + (r() - 0.5) * 0.04, 0.35, 0.7 + (r() - 0.5) * 0.35)
    m.setColorAt(i, col)
  }
  m.castShadow = false
  m.receiveShadow = true
  return m
}

// ── стрелка «юг» ───────────────────────────────────────────────────────────
function arrowSouth() {
  const a = new THREE.Group()
  const mat = new THREE.MeshBasicMaterial({ color: 0x2fd27a, transparent: true, opacity: 0.92, depthWrite: false })
  const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.03, 1.5), mat)
  shaft.position.z = 0.95
  const head = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.42, 3), mat)
  head.rotation.x = Math.PI / 2
  head.rotation.z = Math.PI
  head.scale.set(1, 1, 0.12)
  head.position.z = 1.95
  a.add(shaft, head)
  a.position.set(0, 0.07, 1.4)
  a.visible = false
  return a
}

export function buildNature() {
  const root = new THREE.Group()
  const spots = {}
  const mk = (id, bearing, label) => {
    const g = new THREE.Group()
    g.position.copy(brg(bearing, NATURE_R)).setY(GROUND_Y)
    g.scale.setScalar(1.25)
    const arrow = arrowSouth()
    g.add(arrow)
    root.add(g)
    spots[id] = { id, group: g, arrow, label, top: 2.2, bearing }
    return g
  }

  const pineBark = barkTexture('pine')
  const birchBark = barkTexture('birch')

  // ══ NE: деревья — смола и кора ════════════════════════════════════════════
  {
    const g = mk('trees', NATURE_BEARINGS[0], 'Деревья')
    // сосна
    const pine = new THREE.Group()
    pine.position.set(-0.95, 0, 0.05)
    const tg = new THREE.CylinderGeometry(0.055, 0.115, 1.9, 28, 14, true)
    {
      const p = tg.attributes.position
      for (let i = 0; i < p.count; i++) {
        const y = p.getY(i)
        p.setX(i, p.getX(i) + 0.035 * Math.sin(y * 2.3))
        p.setZ(i, p.getZ(i) + 0.02 * Math.cos(y * 1.7))
      }
      tg.computeVertexNormals()
    }
    pineBark.repeat.set(2, 3)
    const trunk = new THREE.Mesh(tg, new THREE.MeshStandardMaterial({ map: pineBark, bumpMap: pineBark, bumpScale: 2.2, roughness: 0.95 }))
    trunk.position.y = 0.95
    pine.add(trunk)
    // ветви
    const wood = std('#5a3d28', { roughness: 0.9 })
    ;[[0, 1.35, 0.55, 0.5], [2.1, 1.55, 0.5, 0.45], [4.0, 1.25, 0.6, 0.4], [5.3, 1.65, 0.45, 0.4]].forEach(([ang, y, len, up]) => {
      const br = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.03, len, 8), wood)
      br.position.set(Math.cos(ang) * len * 0.45, y + up * len * 0.25, Math.sin(ang) * len * 0.45)
      br.rotation.set(Math.sin(ang) * 1.2, 0, -Math.cos(ang) * 1.2)
      pine.add(br)
    })
    // хвоя: мягкие «подушки» с лёгкой неровностью
    const pads = []
    const nz = noise3(5)
    ;[[0, 1.98, 0, 0.58], [0.42, 1.72, 0.12, 0.42], [-0.38, 1.76, -0.16, 0.44], [0.08, 2.3, 0.04, 0.36], [-0.12, 1.55, 0.4, 0.34], [0.22, 1.5, -0.34, 0.34], [-0.44, 2.02, 0.22, 0.3]].forEach(([x, y, z, rr]) => {
      const s = new THREE.SphereGeometry(rr, 28, 18)
      s.deleteAttribute('uv')
      const p = s.attributes.position
      const col = new Float32Array(p.count * 3)
      const tmp = new THREE.Color(), a = C('#244a2e'), b = C('#4a8044')
      for (let i = 0; i < p.count; i++) {
        const v = new THREE.Vector3().fromBufferAttribute(p, i)
        const d = v.clone().normalize()
        const bump = fbm3(nz, d.x * 3 + x * 5, d.y * 3 + y * 5, d.z * 3 + z * 5, 3)
        v.multiplyScalar(1 + (bump - 0.5) * 0.35)
        v.y *= 0.46
        p.setXYZ(i, v.x + x, v.y + y, v.z + z)
        tmp.copy(a).lerp(b, clamp(0.5 + d.y * 0.5 + (bump - 0.5) * 0.7, 0, 1))
        col[i * 3] = tmp.r; col[i * 3 + 1] = tmp.g; col[i * 3 + 2] = tmp.b
      }
      s.computeVertexNormals()
      s.setAttribute('color', new THREE.BufferAttribute(col, 3))
      pads.push(s)
    })
    const crown = new THREE.Mesh(mergeGeometries(pads), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 }))
    pine.add(crown)
    // смола: три потёка с южной стороны ствола
    const resin = new THREE.MeshPhysicalMaterial({ color: '#e5a52c', roughness: 0.18, clearcoat: 1, emissive: '#6a4308', emissiveIntensity: 0.3, transmission: 0 })
    ;[[0.42, 4], [0.78, 5], [1.12, 3]].forEach(([y, n]) => {
      const rt = lerp(0.115, 0.055, y / 1.9) + 0.01
      for (let i = 0; i < n; i++) {
        const sp = new THREE.Mesh(new THREE.SphereGeometry(0.028 + Math.sin(i * 2.1) * 0.008, 16, 12), resin)
        sp.scale.set(1, 1.5 + (i % 2) * 0.5, 0.8)
        sp.position.set((i - n / 2) * 0.016 + 0.01, y - i * 0.05, rt + 0.012 + (i % 2) * 0.006)
        pine.add(sp)
      }
    })
    g.add(pine)

    // берёза: северная сторона ствола темнее
    const birch = new THREE.Group()
    birch.position.set(1.0, 0, -0.1)
    const bgeo = new THREE.CylinderGeometry(0.045, 0.08, 2.0, 28, 16, true)
    {
      const p = bgeo.attributes.position
      const nrm = bgeo.attributes.normal
      const col = new Float32Array(p.count * 3)
      for (let i = 0; i < p.count; i++) {
        const y = p.getY(i)
        p.setX(i, p.getX(i) + 0.05 * Math.sin(y * 1.9 + 0.5))
        const k = clamp(0.7 + nrm.getZ(i) * 0.38, 0.28, 1)
        col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = k
      }
      bgeo.computeVertexNormals()
      bgeo.setAttribute('color', new THREE.BufferAttribute(col, 3))
    }
    birchBark.repeat.set(2, 3)
    const btrunk = new THREE.Mesh(bgeo, new THREE.MeshStandardMaterial({ map: birchBark, vertexColors: true, bumpMap: birchBark, bumpScale: 0.8, roughness: 0.82 }))
    btrunk.position.y = 1.0
    birch.add(btrunk)
    const bcrown = new THREE.Mesh(deciduousGeo('#6fa23a', '#c3dc66', 7, 3), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }))
    bcrown.scale.setScalar(1.05)
    bcrown.position.y = 0.95
    bcrown.castShadow = true
    birch.add(bcrown)
    g.add(birch)
    g.add(grassField(130, 3.1, 31, { tall: 0.26, hole: 0.3 }))
  }

  // ══ SE: муравейник — южный склон положе ═══════════════════════════════════
  let antsInst, antSeed
  {
    const g = mk('ants', NATURE_BEARINGS[1], 'Муравейник')
    // дерево позади (севернее): муравьи строят с южной стороны
    const tg = new THREE.CylinderGeometry(0.1, 0.17, 3.4, 28, 12, true)
    pineBark.repeat.set(2, 3)
    const tr = new THREE.Mesh(tg, new THREE.MeshStandardMaterial({ map: pineBark, bumpMap: pineBark, bumpScale: 2.2, roughness: 0.95 }))
    tr.position.set(0, 1.7, -1.35)
    g.add(tr)
    const root = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.3, 24), new THREE.MeshStandardMaterial({ color: '#6a4a30', roughness: 1 }))
    root.position.set(0, 0.1, -1.35)
    root.scale.y = 0.6
    g.add(root)

    // куча — сетка высот, южный склон длиннее и положе
    const N = 90, S = 3.4
    const gp = new THREE.PlaneGeometry(S, S, N, N)
    gp.rotateX(-Math.PI / 2)
    const p = gp.attributes.position
    const col = new Float32Array(p.count * 3)
    const nz = noise(31), tmp = new THREE.Color()
    const H = 0.72
    const hFn = (x, z) => {
      const r = Math.hypot(x, z + 0.05)
      const cosS = r > 1e-4 ? (z + 0.05) / r : 0
      const R = lerp(0.72, 1.38, 0.5 * (1 + cosS))
      const t = clamp(1 - r / R, 0, 1)
      return H * Math.pow(t, 0.95) * (1 + (fbm(nz, x * 5, z * 5, 3) - 0.5) * 0.16)
    }
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i)
      const y = hFn(x, z)
      p.setY(i, y)
      const f = fbm(nz, x * 9 + 3, z * 9, 3)
      tmp.set('#8a5f35').lerp(C('#b98a4c'), clamp(y / H + (f - 0.5) * 0.9, 0, 1)).lerp(C('#4c6a30'), clamp(1 - y * 6, 0, 1) * 0.5)
      col[i * 3] = tmp.r; col[i * 3 + 1] = tmp.g; col[i * 3 + 2] = tmp.b
    }
    gp.setAttribute('color', new THREE.BufferAttribute(col, 3))
    gp.computeVertexNormals()
    const mound = new THREE.Mesh(gp, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }))
    mound.position.y = 0.01
    g.add(mound)
    // хвоинки и веточки на куче
    const ne = 420
    const needles = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.005, 0.005, 0.16, 4), new THREE.MeshStandardMaterial({ color: '#c08a42', roughness: 0.9 }), ne)
    const r = rng(13)
    const mx = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), pp = new THREE.Vector3(), cc = new THREE.Color()
    for (let i = 0; i < ne; i++) {
      let x, z, y
      do { x = (r() - 0.5) * 2.6; z = (r() - 0.5) * 2.6; y = hFn(x, z) } while (y < 0.03)
      pp.set(x, y + 0.012, z)
      q.setFromEuler(new THREE.Euler(Math.PI / 2 + (r() - 0.5) * 0.6, r() * 6.28, (r() - 0.5) * 0.5))
      sc.set(1, 0.6 + r() * 0.9, 1)
      mx.compose(pp, q, sc)
      needles.setMatrixAt(i, mx)
      cc.setHSL(0.08 + r() * 0.03, 0.5, 0.35 + r() * 0.2)
      needles.setColorAt(i, cc)
    }
    g.add(needles)
    // входы в гнездо с южной стороны
    const holeM = new THREE.MeshBasicMaterial({ color: 0x1a0f08 })
    ;[[0.0, 0.55], [-0.3, 0.38], [0.32, 0.45]].forEach(([x, z]) => {
      const y = hFn(x, z)
      const d = new THREE.Mesh(new THREE.CircleGeometry(0.045, 14), holeM)
      d.rotation.x = -Math.PI / 2 + 0.35
      d.position.set(x, y + 0.012, z)
      g.add(d)
    })
    // муравьи на тропках
    const nAnts = 36
    const body = new THREE.SphereGeometry(0.014, 8, 6)
    antsInst = new THREE.InstancedMesh(body, new THREE.MeshStandardMaterial({ color: '#150c08', roughness: 0.5 }), nAnts * 3)
    antSeed = Array.from({ length: nAnts }, (_, i) => ({ a: Math.PI * 0.5 + (r() - 0.5) * 2.0, t: r(), s: 0.07 + r() * 0.07, w: r() * 6.28 }))
    antsInst.userData.hFn = hFn
    g.add(antsInst)
    g.add(grassField(110, 3.2, 41, { tall: 0.26, hole: 1.5 }))
    // куст севернее куста — для композиции
  }

  // ══ SW: камень со мхом и таяние снега ═════════════════════════════════════
  {
    const g = mk('snow', NATURE_BEARINGS[2], 'Снег и камни')
    const rock = makeRock({ seed: 4, r: 0.78, flat: 0.74 })
    rock.position.set(-1.0, 0.3, -0.15)
    rock.rotation.y = 0.4
    g.add(rock)
    const small = makeRock({ seed: 9, r: 0.26, flat: 0.7 })
    small.position.set(-0.35, 0.1, -0.85)
    g.add(small)
    const small2 = makeRock({ seed: 14, r: 0.18, flat: 0.8, moss: 0.4 })
    small2.position.set(-1.7, 0.07, 0.55)
    g.add(small2)

    // талая земля с южной стороны и снежный покров на северной
    const outlineAt = (nz, th) => 1.25 + (fbm(nz, Math.cos(th) * 1.4 + 4, Math.sin(th) * 1.4 + 4, 3) - 0.5) * 0.7
    const nzs = noise(17)
    const soilShape = new THREE.Shape()
    for (let i = 0; i <= 72; i++) {
      const th = (i / 72) * Math.PI * 2
      const r = 0.78 * (0.85 + (fbm(nzs, Math.cos(th) * 1.6 + 9, Math.sin(th) * 1.6 + 2, 3) - 0.5) * 0.7 + 0.12)
      const x = Math.cos(th) * r, y = Math.sin(th) * r
      if (i === 0) soilShape.moveTo(x, y)
      else soilShape.lineTo(x, y)
    }
    const soil = new THREE.Mesh(new THREE.ShapeGeometry(soilShape, 24), new THREE.MeshStandardMaterial({ color: '#4a3827', roughness: 0.55, metalness: 0 }))
    soil.rotation.x = -Math.PI / 2
    soil.position.set(0.75, 0.012, 0.62)
    g.add(soil)
    const N = 110, S = 3.2
    const gp = new THREE.PlaneGeometry(S, S, N, N)
    gp.rotateX(-Math.PI / 2)
    const p = gp.attributes.position
    const col = new Float32Array(p.count * 4)
    const tmp = new THREE.Color()
    const snowC = C('#f6f9fb'), snowS = C('#dbe6ec'), dirty = C('#bdb7a4')
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i)
      const r = Math.hypot(x, z)
      const th = Math.atan2(z, x)
      const outline = outlineAt(nzs, th)
      const melt = sstep((z + 0.15) / 1.0)
      const rs = outline - melt * 0.95 + (fbm(nzs, x * 3, z * 3, 3) - 0.5) * 0.22
      const snow = sstep((rs - r) / 0.16)
      p.setY(i, snow * (0.075 + (fbm(nzs, x * 4 + 7, z * 4, 3) - 0.5) * 0.03) * (1 - melt * 0.4) + 0.016)
      const rim = clamp(1 - Math.abs(snow - 0.35) * 3.2, 0, 1)
      tmp.copy(snowC).lerp(snowS, fbm(nzs, x * 3, z * 3, 2)).lerp(dirty, rim * 0.55)
      col[i * 4] = tmp.r; col[i * 4 + 1] = tmp.g; col[i * 4 + 2] = tmp.b
      col[i * 4 + 3] = clamp(snow * 1.6, 0, 1)
    }
    gp.setAttribute('color', new THREE.BufferAttribute(col, 4))
    gp.computeVertexNormals()
    const patch = new THREE.Mesh(gp, new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, roughness: 0.82, depthWrite: false }))
    patch.position.set(0.75, 0.005, 0.1)
    patch.renderOrder = 2
    g.add(patch)
    // снег, налипший на северную сторону камня
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.32, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.45), new THREE.MeshStandardMaterial({ color: '#f3f7f9', roughness: 0.85 }))
    cap.scale.set(1.2, 0.5, 0.9)
    cap.position.set(-1.0, 0.76, -0.45)
    cap.rotation.x = -0.35
    g.add(cap)
    g.add(grassField(100, 3.3, 51, { tall: 0.22, hole: 1.5 }))
  }

  // ══ NW: степь — нора, латук, подсолнечник, пчёлы ══════════════════════════
  let sunflower, gopherHead, bees = []
  {
    const g = mk('steppe', NATURE_BEARINGS[3], 'Степь')
    g.add(grassField(120, 3.4, 61, { tall: 0.28, hole: 1.3 }))

    // ковыль: изогнутые стебли с перистыми остями
    const kg = []
    const rk = rng(7)
    for (let i = 0; i < 3; i++) {
      const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.02, 0.28, 0), new THREE.Vector3(0.1, 0.5, 0.0), new THREE.Vector3(0.22, 0.62, 0.0)])
      const tube = new THREE.TubeGeometry(curve, 10, 0.006, 5, false)
      tube.deleteAttribute('uv')
      const plume = new THREE.ConeGeometry(0.012, 0.34, 6, 1)
      plume.deleteAttribute('uv')
      plume.rotateZ(-1.2)
      plume.translate(0.34, 0.6, 0)
      const parts = [tube, plume]
      for (const m of parts) {
        const c = new Float32Array(m.attributes.position.count * 3)
        for (let k = 0; k < m.attributes.position.count; k++) {
          const isPlume = m === plume
          const tt = isPlume ? 0.9 : 0.1
          c[k * 3] = 0.78 + tt * 0.18; c[k * 3 + 1] = 0.74 + tt * 0.2; c[k * 3 + 2] = 0.55 + tt * 0.3
        }
        m.setAttribute('color', new THREE.BufferAttribute(c, 3))
      }
      kg.push(mergeGeometries(parts.map(m => (m.index ? m.toNonIndexed() : m))))
    }
    const ngeo = kg[0]
    const kovyl = new THREE.InstancedMesh(ngeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide }), 14)
    const mx = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), pp = new THREE.Vector3()
    for (let i = 0; i < 14; i++) {
      const a = rk() * 6.28, d = 2.3 + rk() * 1.2
      pp.set(Math.cos(a) * d, 0, Math.sin(a) * d)
      q.setFromEuler(new THREE.Euler((rk() - 0.5) * 0.3, rk() * 6.28, (rk() - 0.5) * 0.3))
      const k = 0.8 + rk() * 0.7
      sc.set(k, k, k)
      mx.compose(pp, q, sc)
      kovyl.setMatrixAt(i, mx)
    }
    g.add(kovyl)

    // нора суслика: вход с южной стороны
    const burrow = new THREE.Group()
    burrow.position.set(-1.05, 0, 0.1)
    const mound = new THREE.Mesh(new THREE.SphereGeometry(0.5, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#947349', roughness: 1 }))
    mound.scale.set(1, 0.4, 1)
    burrow.add(mound)
    const mouth = new THREE.Mesh(new THREE.CircleGeometry(0.12, 28), new THREE.MeshBasicMaterial({ color: 0x0b0704 }))
    mouth.position.set(0, 0.075, 0.47)
    mouth.rotation.x = -0.12
    burrow.add(mouth)
    const lip = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.03, 10, 28), new THREE.MeshStandardMaterial({ color: '#6e5430', roughness: 1 }))
    lip.position.copy(mouth.position)
    lip.rotation.x = -0.12
    lip.position.z += 0.003
    burrow.add(lip)
    // выброшенная земля у входа
    for (let i = 0; i < 8; i++) {
      const cl = new THREE.Mesh(new THREE.IcosahedronGeometry(0.03 + (i % 3) * 0.01, 1), new THREE.MeshStandardMaterial({ color: '#7e6340', roughness: 1 }))
      cl.position.set((i - 3.5) * 0.06, 0.02, 0.58 + (i % 2) * 0.05)
      burrow.add(cl)
    }
    // суслик столбиком у входа
    const fur = new THREE.MeshStandardMaterial({ color: '#b8996a', roughness: 0.95 })
    const belly = new THREE.MeshStandardMaterial({ color: '#e1d1ac', roughness: 0.95 })
    const gopher = new THREE.Group()
    gopher.position.set(0.02, 0.0, 0.8)
    const bodyG = new THREE.Mesh(new THREE.SphereGeometry(0.12, 24, 16), fur)
    bodyG.scale.set(0.92, 1.45, 0.86)
    bodyG.position.y = 0.22
    const bel = new THREE.Mesh(new THREE.SphereGeometry(0.095, 20, 14), belly)
    bel.scale.set(0.8, 1.25, 0.5)
    bel.position.set(0, 0.2, 0.065)
    const head = new THREE.Group()
    head.position.set(0, 0.46, 0.015)
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.075, 24, 16), fur)
    skull.scale.set(1, 0.95, 1.1)
    const snout = new THREE.Mesh(new THREE.SphereGeometry(0.04, 14, 10), belly)
    snout.position.set(0, -0.016, 0.07)
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 6), new THREE.MeshStandardMaterial({ color: '#2a1a14', roughness: 0.4 }))
    nose.position.set(0, -0.005, 0.108)
    const eyeM = new THREE.MeshStandardMaterial({ color: '#0e0a08', roughness: 0.2 })
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.012, 10, 8), eyeM)
    eyeL.position.set(-0.04, 0.018, 0.058)
    const eyeR = eyeL.clone()
    eyeR.position.x = 0.04
    const earL = new THREE.Mesh(new THREE.SphereGeometry(0.02, 10, 8), fur)
    earL.position.set(-0.058, 0.055, -0.005)
    const earR = earL.clone()
    earR.position.x = 0.058
    head.add(skull, snout, nose, eyeL, eyeR, earL, earR)
    const arm = (sx) => {
      const a = new THREE.Mesh(new THREE.CapsuleGeometry(0.02, 0.07, 6, 10), fur)
      a.position.set(sx * 0.1, 0.27, 0.085)
      a.rotation.x = 0.6
      a.rotation.z = -sx * 0.25
      return a
    }
    const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.014, 0.1, 6, 8), fur)
    tail.position.set(0, 0.08, -0.12)
    tail.rotation.x = 1.1
    gopher.add(bodyG, bel, head, arm(-1), arm(1), tail)
    gopherHead = head
    burrow.add(gopher)
    g.add(burrow)

    // камень с пчёлами на южной стороне
    const stone = makeRock({ seed: 11, r: 0.38, flat: 0.78, moss: 0.3 })
    stone.position.set(0.55, 0.2, -0.85)
    g.add(stone)
    const bodyY = new THREE.MeshStandardMaterial({ color: '#f0bd1d', roughness: 0.5 })
    const bodyB = new THREE.MeshStandardMaterial({ color: '#18120a', roughness: 0.5 })
    const wingM = new THREE.MeshStandardMaterial({ color: '#dff0ff', transparent: true, opacity: 0.55, roughness: 0.2, side: THREE.DoubleSide, depthWrite: false })
    for (let i = 0; i < 6; i++) {
      const b = new THREE.Group()
      const s1 = new THREE.Mesh(new THREE.SphereGeometry(0.028, 12, 10), bodyY)
      s1.scale.z = 1.3
      const s2 = new THREE.Mesh(new THREE.SphereGeometry(0.022, 12, 10), bodyB)
      s2.position.z = -0.04
      const s3 = new THREE.Mesh(new THREE.SphereGeometry(0.02, 12, 10), bodyY)
      s3.position.z = -0.075
      const hd = new THREE.Mesh(new THREE.SphereGeometry(0.018, 10, 8), bodyB)
      hd.position.z = 0.045
      for (const sx of [-1, 1]) {
        const w = new THREE.Mesh(new THREE.SphereGeometry(0.03, 10, 6), wingM)
        w.scale.set(1, 0.08, 0.5)
        w.position.set(sx * 0.035, 0.02, -0.01)
        w.rotation.z = sx * 0.4
        b.add(w)
      }
      b.add(s1, s2, s3, hd)
      b.position.set(0.55 + (i - 2.5) * 0.1, 0.18 + (i % 3) * 0.08, -0.85 + 0.42 + (i % 2) * 0.05)
      b.rotation.y = Math.PI + (i - 2.5) * 0.25
      b.userData.base = b.position.clone()
      b.userData.ph = i * 1.3
      g.add(b)
      bees.push(b)
    }

    // латук: листья стоят ребром на север–юг, плоскостью на запад–восток
    const lat = new THREE.Group()
    lat.position.set(0.95, 0, 0.45)
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.022, 1.25, 10), std('#6f8f3f', { roughness: 0.7 }))
    stem.position.y = 0.62
    lat.add(stem)
    for (let i = 0; i < 12; i++) {
      const north = i % 2 === 0
      const len = 0.42 - i * 0.022
      const geo = leafGeo({ len, wid: 0.06 - i * 0.002, droop: 0.06, lift: 0.1, c0: '#52812e', c1: '#9cc25e', vein: '#d9e9a8', serr: 1, nu: 16, nv: 4 })
      geo.rotateY(north ? Math.PI / 2 : -Math.PI / 2)
      const lf = new THREE.Mesh(geo, leafMat())
      lf.position.set(0, 0.18 + i * 0.09, 0)
      lat.add(lf)
    }
    const budM = std('#f0cf3a', { roughness: 0.6 })
    for (let i = 0; i < 5; i++) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.02, 10, 8), budM)
      b.position.set((i - 2) * 0.03, 1.28 + Math.abs(i - 2) * -0.02, (i % 2) * 0.04)
      lat.add(b)
    }
    g.add(lat)

    // подсолнечник: головка с семечками по спирали, лепестки, крупные листья
    sunflower = new THREE.Group()
    sunflower.position.set(-0.1, 0, 1.05)
    const sCurve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0.5, 0.02), new THREE.Vector3(0, 0.95, 0.06), new THREE.Vector3(0, 1.28, 0.2)])
    sunflower.add(new THREE.Mesh(new THREE.TubeGeometry(sCurve, 24, 0.03, 10, false), std('#5f7f34', { roughness: 0.7 })))
    ;[[0.3, 0.9], [0.55, -0.9], [0.8, 0.5]].forEach(([y, a]) => {
      const geo = leafGeo({ len: 0.3, wid: 0.16, profile: t => Math.sin(Math.PI * Math.pow(t, 0.55)) * (1 - t * 0.2), droop: 0.14, lift: 0.1, c0: '#3f6a24', c1: '#7ba844', vein: '#cfe39a', nu: 12, nv: 6 })
      geo.rotateY(a * 2)
      const lf = new THREE.Mesh(geo, leafMat())
      lf.position.set(0, y, 0.02)
      sunflower.add(lf)
    })
    // семянки: диск с золотой спиралью
    const dc = mkCanvas(512, 512)
    const dg = dc.getContext('2d')
    const gr = dg.createRadialGradient(256, 256, 10, 256, 256, 256)
    gr.addColorStop(0, '#6a4a1c'); gr.addColorStop(0.55, '#3d2a12'); gr.addColorStop(1, '#241708')
    dg.fillStyle = gr
    dg.fillRect(0, 0, 512, 512)
    for (let i = 0; i < 900; i++) {
      const a = i * 2.39996, rr = 9.5 * Math.sqrt(i)
      dg.beginPath()
      dg.arc(256 + Math.cos(a) * rr, 256 + Math.sin(a) * rr, 3.2 + (i / 900) * 2.6, 0, 7)
      dg.fillStyle = i % 3 === 0 ? '#8a6428' : i % 3 === 1 ? '#4a3414' : '#6a4a1c'
      dg.fill()
    }
    const sHead = new THREE.Group()
    sHead.position.set(0, 1.3, 0.2)
    const disk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.2, 0.06, 56), [std('#4a3414', { roughness: 0.9 }), new THREE.MeshStandardMaterial({ map: canvasTex(dc), roughness: 0.95 }), std('#5a7a30', { roughness: 0.8 })])
    disk.rotation.x = Math.PI / 2
    sHead.add(disk)
    const pet = new THREE.ShapeGeometry((() => {
      const s = new THREE.Shape()
      s.moveTo(0, 0)
      s.bezierCurveTo(0.03, 0.04, 0.035, 0.12, 0, 0.19)
      s.bezierCurveTo(-0.035, 0.12, -0.03, 0.04, 0, 0)
      return s
    })())
    const petals = new THREE.InstancedMesh(pet, new THREE.MeshStandardMaterial({ color: '#f5b81d', roughness: 0.6, side: THREE.DoubleSide }), 44)
    const pc = new THREE.Color()
    for (let i = 0; i < 44; i++) {
      const ring = i % 2
      const a = (i / 44) * Math.PI * 2
      q.setFromEuler(new THREE.Euler(ring ? 0.12 : -0.05, 0, a - Math.PI / 2 + Math.PI / 2))
      const q2 = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), a)
      pp.set(Math.cos(a) * 0.2, Math.sin(a) * 0.2, 0.035 + ring * 0.008)
      q2.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -Math.PI / 2))
      sc.set(1, 1 + ring * 0.06, 1)
      mx.compose(pp, q2, sc)
      petals.setMatrixAt(i, mx)
      pc.setHSL(0.125 + (i % 5) * 0.004, 0.92, 0.5 + ((i * 7) % 5) * 0.012)
      petals.setColorAt(i, pc)
    }
    sHead.add(petals)
    const sepals = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.1, 28, 1, true), std('#5a7a30', { roughness: 0.8, side: THREE.DoubleSide }))
    sepals.rotation.x = -Math.PI / 2
    sepals.position.z = -0.06
    sHead.add(sepals)
    sunflower.add(sHead)
    sunflower.userData.head = sHead
    g.add(sunflower)
  }

  const root3 = root
  root3.traverse(o => { if (o.isMesh) { o.castShadow = o.castShadow !== false; o.receiveShadow = true } })
  root3.traverse(o => { if (o.isMesh && o.material && o.material.transparent && o.material.opacity < 1) o.castShadow = false })

  const api = {
    root,
    spots,
    // подсолнечник смотрит на Солнце: утром на восток, в полдень на юг, вечером на запад, к ночи возвращается на восток
    setTime(t) {
      let b
      if (t < 7) b = 90
      else if (t <= 19) b = 180 + (t - 13) * 15
      else b = lerp(270, 90 + 360, sstep((t - 19) / 12)) % 360
      const h = sunflower.userData.head
      sunflower.userData.bearing = b
      // голова смотрит в направлении b: +Z головы разворачивается на азимут
      h.rotation.set(0, Math.PI - rad(b), 0, 'YXZ')
      h.rotateX(-0.2)
      h.position.z = 0.2 + Math.cos(rad(b - 180)) * 0.0
    },
    update(t) {
      // муравьи ползут по южному склону, суслик поворачивает голову, пчёлы чуть покачиваются
      const d = antSeed
      const hFn = antsInst.userData.hFn
      const m4 = new THREE.Matrix4()
      for (let i = 0; i < d.length; i++) {
        const o = d[i]
        const u = (o.t + t * o.s) % 1
        const tt = u < 0.5 ? u * 2 : (1 - u) * 2
        const rr = 0.2 + tt * 0.85
        const a = o.a + Math.sin(t * 1.2 + o.w) * 0.04
        const x = Math.sin(a) * rr * 0.5, z = Math.cos(a) * rr * 0.9
        const y = hFn(x, z) + 0.012
        const dir = u < 0.5 ? 1 : -1
        const hx = Math.sin(a) * 0.5 * dir, hz = Math.cos(a) * 0.9 * dir
        const l = Math.hypot(hx, hz) || 1
        for (let k = 0; k < 3; k++) {
          const off = (k - 1) * 0.026
          m4.makeTranslation(x - (hx / l) * off, y + (k === 1 ? 0 : 0.002), z - (hz / l) * off)
          const s = k === 2 ? 1.25 : k === 0 ? 0.85 : 0.75
          m4.scale(new THREE.Vector3(s, s * 0.8, s))
          antsInst.setMatrixAt(i * 3 + k, m4)
        }
      }
      antsInst.instanceMatrix.needsUpdate = true
      if (gopherHead) {
        gopherHead.rotation.y = Math.sin(t * 0.7) * 0.5
        gopherHead.rotation.x = Math.sin(t * 1.3) * 0.08
      }
      for (const b of bees) {
        const ph = b.userData.ph
        b.position.set(b.userData.base.x + Math.sin(t * 2 + ph) * 0.015, b.userData.base.y + Math.sin(t * 3 + ph) * 0.012, b.userData.base.z)
      }
    },
  }
  api.setTime(10)
  return api
}
