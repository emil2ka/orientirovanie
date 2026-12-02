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
  t.repeat.set(2.4, 1.6)
  return t
}

// Плитка фасада: 8 пролётов × 2 этажа. Нижняя пятая часть каждого этажа — светлый парапет, выше — тонированное стекло.
function skinTexture(glow) {
  const W = 1024, H = 512, bay = W / 8, fl = H / 2
  const c = mkCanvas(W, H)
  const g = c.getContext('2d')
  if (!glow) {
    for (let f = 0; f < 2; f++) {
      const y0 = f * fl
      const sp = fl * 0.2
      const gr = g.createLinearGradient(0, y0 + sp, 0, y0 + fl)
      gr.addColorStop(0, '#6f9ab8')
      gr.addColorStop(0.55, '#3d6a8c')
      gr.addColorStop(1, '#2c5170')
      g.fillStyle = gr
      g.fillRect(0, y0 + sp, W, fl - sp)
      // светлый парапет между этажами
      g.fillStyle = '#e8e6dd'
      g.fillRect(0, y0, W, sp)
      g.fillStyle = 'rgba(90,96,104,0.5)'
      g.fillRect(0, y0 + sp - 2, W, 2)
    }
    // стойки между пролётами
    for (let i = 0; i < 8; i++) {
      g.fillStyle = 'rgba(230,236,240,0.7)'
      g.fillRect(i * bay, 0, 3, H)
      g.fillStyle = 'rgba(30,52,72,0.45)'
      g.fillRect(i * bay + 3, 0, 2, H)
    }
    // блики на стекле
    const r = rng(31)
    for (let k = 0; k < 14; k++) {
      const x = r() * W, y = r() * H
      g.fillStyle = `rgba(255,255,255,${0.04 + r() * 0.07})`
      g.fillRect(x, y, 6 + r() * 30, 14)
    }
  } else {
    g.fillStyle = '#000'
    g.fillRect(0, 0, W, H)
    const r = rng(17)
    for (let f = 0; f < 2; f++) {
      for (let i = 0; i < 8; i++) {
        if (r() > 0.52) {
          g.fillStyle = r() > 0.4 ? '#ffd596' : '#ffe9bd'
          g.fillRect(i * bay + 10, f * fl + fl * 0.27, bay - 18, fl * 0.62)
        }
      }
    }
  }
  return canvasTex(c, { wrap: true, aniso: 8 })
}

// Hilton Astana (Ақмешіт көшесі, 14): ұзын иілген шыны көлем, ақ жолақтар, үстінде сопақ қола шатыр
export function buildHilton() {
  const g = new THREE.Group()
  const lit = litRegistry()

  const zc = -5.4 // центр дуги фасада
  const P = (R, a) => new THREE.Vector3(R * Math.sin(a), 0, zc + R * Math.cos(a))

  const stone = std('#d9d2b8', { roughness: 0.85 })
  const plaza = std('#ffffff', { map: pavingTexture(), roughness: 0.9 })
  const white = phys('#f1efe6', { roughness: 0.45, metalness: 0.08 })
  const core = std('#dedbd0', { roughness: 0.75 })
  const roofGrey = std('#b9b6ab', { roughness: 0.9 })
  const bronze = phys('#b6814a', { roughness: 0.26, metalness: 0.88, envMapIntensity: 1.5 })
  const bronzeDark = phys('#8a5f36', { roughness: 0.35, metalness: 0.8, envMapIntensity: 1.3 })
  const doorGlass = phys('#24424e', { roughness: 0.1, metalness: 0.5 })
  const glow = lit.add(new THREE.MeshStandardMaterial({ color: '#f0cf90', emissive: '#ffcf8a', roughness: 0.8 }), 0.3, 1.5)
  const underGlow = lit.add(new THREE.MeshStandardMaterial({ color: '#f2dcae', emissive: '#ffd28a', roughness: 0.6 }), 0.12, 1.6)
  const lampMat = lit.add(new THREE.MeshStandardMaterial({ color: '#fff3d0', emissive: '#ffe2a0', roughness: 0.4 }), 0.05, 3.0)

  // стеклянная «шкура» по дуге: один материал на этажность, текстура повторяется точно по этажам
  const skin = (rows, arcLen, mat = {}) => {
    const t = skinTexture(false)
    const e = skinTexture(true)
    t.repeat.set(Math.max(1, arcLen / 1.9), rows / 2)
    e.repeat.copy(t.repeat)
    const m = new THREE.MeshPhysicalMaterial({ map: t, emissiveMap: e, emissive: new THREE.Color('#ffcf8a'), roughness: 0.14, metalness: 0.45, clearcoat: 1, clearcoatRoughness: 0.12, envMapIntensity: 1.5, ...mat })
    lit.add(m, 0.0, 1.0)
    return m
  }

  // сегмент кольца (в плане) с высотой h — тело здания, плиты перекрытий, карнизы
  const ring = (Ri, Ro, a0, a1, h, mat, y = 0) => {
    const s = new THREE.Shape()
    const n = Math.max(6, Math.ceil((a1 - a0) / 0.04))
    for (let i = 0; i <= n; i++) {
      const p = P(Ro, a0 + ((a1 - a0) * i) / n)
      i ? s.lineTo(p.x, -p.z) : s.moveTo(p.x, -p.z)
    }
    for (let i = n; i >= 0; i--) {
      const p = P(Ri, a0 + ((a1 - a0) * i) / n)
      s.lineTo(p.x, -p.z)
    }
    s.closePath()
    const geo = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 1 })
    geo.rotateX(-Math.PI / 2)
    const m = new THREE.Mesh(geo, mat)
    m.position.y = y
    g.add(m)
    return m
  }
  const add = (geo, mat, x, y, z) => {
    const m = new THREE.Mesh(geo, mat)
    m.position.set(x, y, z)
    g.add(m)
    return m
  }
  const B = (w, h, d, mat, x, y, z) => add(new THREE.BoxGeometry(w, h, d), mat, x, y + h / 2, z)
  const skinWall = (R, a0, a1, rows, fh, y, mat) => {
    const geo = new THREE.CylinderGeometry(R, R, rows * fh, 40, 1, true, a0, a1 - a0)
    const m = new THREE.Mesh(geo, mat)
    m.position.set(0, y + (rows * fh) / 2, zc)
    g.add(m)
    return m
  }

  // площадь с плиткой и бордюром
  B(6.6, 0.08, 4.2, plaza, 0, 0, 0.65)
  B(6.72, 0.05, 4.32, stone, 0, 0, 0.65)
  const y0 = 0.08

  const FH = 0.3 // высота этажа
  const Ro = 6.0, Ri = 4.9
  const A0 = -0.5, A1 = 0.5, AM = -0.1 // граница высокого и низкого крыла
  const rowsHigh = 12, rowsLow = 10

  // тело корпуса и стеклянная «шкура»
  ring(Ri, Ro - 0.01, A0, AM, rowsHigh * FH, [roofGrey, core], y0)
  ring(Ri, Ro - 0.01, AM, A1, rowsLow * FH, [roofGrey, core], y0)
  skinWall(Ro, AM, A1, rowsLow, FH, y0, skin(rowsLow, Ro * (A1 - AM)))
  skinWall(Ro, A0, AM, rowsHigh, FH, y0, skin(rowsHigh, Ro * (AM - A0)))
  // тыльная сторона: светлые полосы окон
  skinWall(Ri, A0, AM, rowsHigh, FH, y0, skin(rowsHigh, Ri * (AM - A0), { side: THREE.BackSide }))
  skinWall(Ri, AM, A1, rowsLow, FH, y0, skin(rowsLow, Ri * (A1 - AM), { side: THREE.BackSide }))

  // белые плиты перекрытий, чуть выступающие над стеклом: дают тот самый «полосатый» вид
  for (let k = 1; k <= rowsHigh; k++) {
    const a1 = k <= rowsLow ? A1 : AM
    ring(Ro - 0.14, Ro + 0.045, A0, a1, 0.03, white, y0 + k * FH - 0.03)
  }
  // торцы: тонированное остекление и белые плиты
  for (const [a, h] of [[A0, rowsHigh], [A1, rowsLow]]) {
    const mid = P((Ri + Ro) / 2, a)
    const end = new THREE.Mesh(new THREE.BoxGeometry(0.02, h * FH - 0.04, Ro - Ri - 0.05), skin(h, 1))
    end.position.set(mid.x, y0 + (h * FH) / 2, mid.z)
    end.rotation.y = a
    g.add(end)
  }

  // карниз низкого крыла и техническая надстройка
  ring(Ri - 0.05, Ro + 0.1, AM, A1, 0.045, bronzeDark, y0 + rowsLow * FH)
  const pent = (R, a, w, d, h) => {
    const p = P(R, a)
    const m = B(w, h, d, core, p.x, y0 + rowsLow * FH + 0.045, p.z)
    m.rotation.y = a
  }
  pent(5.45, 0.28, 0.55, 0.32, 0.12)
  pent(5.35, 0.02, 0.42, 0.3, 0.1)
  pent(5.5, 0.4, 0.3, 0.22, 0.08)

  // сопақ қола шатыр над высоким крылом: тонкая линза, чуть приподнятая к краю, снизу подсвечена
  const roofY = y0 + rowsHigh * FH
  const cp = P(5.7, -0.3)
  const lens = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 20), bronze)
  lens.scale.set(1.7, 0.08, 0.9)
  lens.position.set(cp.x, roofY + 0.2, cp.z)
  lens.rotation.set(0, -0.3, -0.035)
  g.add(lens)
  const under = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 12), underGlow)
  under.scale.set(1.58, 0.04, 0.8)
  under.position.set(cp.x, roofY + 0.15, cp.z)
  under.rotation.set(0, -0.3, -0.035)
  g.add(under)
  // стойки под шатром
  for (const [R, a] of [[5.6, -0.42], [5.6, -0.2], [5.1, -0.31]]) {
    const p = P(R, a)
    add(new THREE.CylinderGeometry(0.025, 0.03, 0.17, 10), white, p.x, roofY + 0.085, p.z)
  }

  // подиум: два этажа, стеклянная лента, бронзовая кромка и плоская «кровля-терраса»
  const Rp = 7.1, podH = 0.6
  ring(Ro, Rp - 0.01, -0.4, 0.42, podH, [roofGrey, core], y0)
  skinWall(Rp, -0.4, 0.42, 2, 0.3, y0, skin(2, Rp * 0.82))
  ring(Ro - 0.2, Rp + 0.1, -0.4, 0.42, 0.05, bronzeDark, y0 + podH)
  ring(Rp - 0.18, Rp + 0.04, -0.4, 0.42, 0.03, white, y0 + 0.3 - 0.03)
  // волнообразная крыша-«ракушка» над правой частью подиума
  const sh = P(6.78, 0.2)
  const shell = new THREE.Mesh(new THREE.SphereGeometry(1, 56, 16), bronze)
  shell.scale.set(1.7, 0.06, 0.6)
  shell.position.set(sh.x, y0 + podH + 0.2, sh.z)
  shell.rotation.set(0, 0.2, 0.03)
  g.add(shell)
  for (const [R, a] of [[6.6, 0.02], [6.9, 0.36], [6.5, 0.3]]) {
    const p = P(R, a)
    add(new THREE.CylinderGeometry(0.02, 0.025, 0.2, 8), white, p.x, y0 + podH + 0.1, p.z)
  }

  // входная группа: козырёк на тонких колоннах, двери, золотистая рама
  B(1.6, 0.05, 0.78, bronze, 0, y0 + 0.5, 2.1)
  B(1.62, 0.02, 0.8, underGlow, 0, y0 + 0.48, 2.1)
  for (const s of [-1, 1]) {
    add(new THREE.CylinderGeometry(0.028, 0.034, 0.5, 12), white, s * 0.72, y0 + 0.25, 2.4)
  }
  B(1.05, 0.44, 0.04, glow, 0, y0, 1.7)
  B(0.95, 0.42, 0.02, doorGlass, 0, y0, 1.72)
  B(0.02, 0.42, 0.025, bronzeDark, 0, y0, 1.74)
  B(0.02, 0.42, 0.025, bronzeDark, -0.47, y0, 1.74)
  B(0.02, 0.42, 0.025, bronzeDark, 0.47, y0, 1.74)
  // ступени
  for (let i = 0; i < 2; i++) B(1.4 - i * 0.1, 0.03 * (i + 1), 0.28, stone, 0, y0, 2.15 - i * 0.18)

  // вывеска «Hilton» на высоком крыле, под шатром
  const sc = mkCanvas(768, 192)
  const sg = sc.getContext('2d')
  sg.textAlign = 'center'
  sg.textBaseline = 'middle'
  sg.font = '600 150px "Golos Text", sans-serif'
  sg.fillStyle = '#ffffff'
  sg.fillText('Hilton', 384, 100)
  const signTex = canvasTex(sc)
  const signMat = lit.add(new THREE.MeshStandardMaterial({ map: signTex, transparent: true, roughness: 0.5, emissive: '#ffffff', emissiveMap: signTex }), 0.15, 1.2)
  const sp = P(Ro + 0.08, -0.2)
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.96, 0.24), signMat)
  sign.position.set(sp.x, y0 + 11.45 * FH, sp.z)
  sign.rotation.y = -0.2
  g.add(sign)

  // фонари вдоль площади
  for (const [R, a] of [[7.7, -0.3], [7.8, -0.12], [7.8, 0.12], [7.7, 0.3]]) {
    const p = P(R, a)
    add(new THREE.CylinderGeometry(0.012, 0.018, 0.72, 8), white, p.x, y0 + 0.36, p.z)
    add(new THREE.SphereGeometry(0.035, 12, 8), lampMat, p.x, y0 + 0.76, p.z)
  }
  // живая изгородь по дуге перед подиумом, без входа
  const shrubs = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 8), std('#7a9a56', { roughness: 0.95 }), 60)
  const rr = rng(21)
  const sm = new THREE.Matrix4()
  const sq = new THREE.Quaternion()
  let n = 0
  for (let a = -0.42; a <= 0.44; a += 0.028) {
    const p = P(7.45 + (rr() - 0.5) * 0.08, a)
    if (Math.abs(p.x) < 0.95) continue
    const r = 0.075 + rr() * 0.05
    sm.compose(new THREE.Vector3(p.x, y0 + r * 0.8, p.z), sq, new THREE.Vector3(r, r * 0.85, r))
    shrubs.setMatrixAt(n++, sm)
  }
  shrubs.count = n
  g.add(shrubs)

  shade(g, true, true)
  return { group: g, top: 4.1, setNight: v => lit.set(v) }
}
