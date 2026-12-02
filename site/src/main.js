import * as THREE from 'three'
import './style.css'
import { createRenderer } from './render.js'
import { createDirector } from './camera.js'
import { createUI } from './ui.js'
import { brg, rad, deg, wrap360, clamp, lerp, sstep } from './util.js'
import { buildTable, LM_R } from './world/table.js'
import { createSky, sunAt } from './world/sky.js'
import { buildCompass } from './world/compass.js'
import { buildTheatre } from './world/theatre.js'
import { buildNBK } from './world/nbk.js'
import { buildMosque } from './world/mosque.js'
import { buildHilton } from './world/hilton.js'
import { buildNature } from './world/nature.js'
import { buildLandscape, LM_DIST, LM_BEARING, LM_SCALE, GROUND_Y } from './world/landscape.js'
import { buildWatch, buildPylonLine, buildSunMarker, makeWedge, makeRay } from './world/tools.js'
import { buildSteps, CHAPTERS, LMDATA, SIDES, WATCH_POS } from './content.js'
import { createInspect } from './inspect.js'

const canvas = document.getElementById('gl')
const ui = createUI()
const rc = createRenderer(canvas)
const { scene, camera } = rc
const cam = createDirector(rc)
const params = new URLSearchParams(location.search)
const FAST = params.has('fast')

async function boot() {
  const MOBILE = window.matchMedia('(pointer: coarse)').matches || Math.min(window.innerWidth, window.innerHeight) < 600
  const sky = createSky(scene)
  if (MOBILE) sky.key.shadow.mapSize.set(1024, 1024)
  const table = await buildTable()
  scene.add(table.group)

  const land = buildLandscape()
  scene.add(land.group)

  const compass = buildCompass()
  scene.add(compass.group)

  // ── ориентиры ───────────────────────────────────────────────────────────
  const builders = { N: buildTheatre, E: buildNBK, S: buildMosque, W: buildHilton }
  const lm = {}
  const haloMat = () => new THREE.MeshBasicMaterial({ color: 0xffd36b, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })
  for (const id of ['N', 'E', 'S', 'W']) {
    const b = LM_BEARING[id], dist = LM_DIST[id]
    const m = builders[id]()
    m.group.position.copy(brg(b, dist)).setY(GROUND_Y)
    m.group.scale.setScalar(LM_SCALE)
    m.group.rotation.y = -rad(b)
    m.group.traverse(o => { o.userData.lmId = id })
    scene.add(m.group)
    const halo = new THREE.Mesh(new THREE.RingGeometry(6.55, 6.85, 128), haloMat())
    halo.rotation.x = -Math.PI / 2
    halo.position.copy(brg(b, dist)).setY(GROUND_Y + 0.05)
    halo.renderOrder = 2
    scene.add(halo)
    lm[id] = { id, ...m, pos: brg(b, dist), halo }
  }

  const nature = buildNature()
  scene.add(nature.root)
  for (const sp of Object.values(nature.spots)) sp.group.traverse(o => { o.userData.spotId = sp.id })

  const watch = buildWatch()
  watch.group.position.set(WATCH_POS.x, 0, WATCH_POS.z)
  watch.group.visible = false
  scene.add(watch.group)
  const pylon = buildPylonLine()
  pylon.visible = false
  scene.add(pylon)
  const sunMarker = buildSunMarker()
  scene.add(sunMarker.group)
  const wedgeA = makeWedge(0xffc857), wedgeB = makeWedge(0x7fd1ff)
  const rayA = makeRay(0xffd36b, 0.07), rayB = makeRay(0xff7a5c, 0.07), rayC = makeRay(0x7dff9d, 0.1), rayD = makeRay(0xffffff, 0.05)
  scene.add(wedgeA, wedgeB, rayA, rayB, rayC, rayD)

  const world = { table, compass, lm, nature, watch, pylon, sunMarker, wedgeA, wedgeB, rayA, rayB, rayC, rayD, sky }

  // ── атмосфера ───────────────────────────────────────────────────────────
  const A = { sunAlt: 18, sunAz: 240, stars: 0, moonAlt: -90, moonAz: 0, moonVis: 0, spin: 0 }
  let spinOn = false
  let tw = null
  const atmo = {
    A,
    setDirect(o) {
      Object.assign(A, o)
      if (tw) for (const k of Object.keys(o)) delete tw.to[k]
    },
    go(target, dur = 1.5) {
      if (FAST) dur = 0.05
      const from = {}
      for (const k of Object.keys(target)) from[k] = A[k]
      tw = { from, to: { ...target }, t: 0, dur }
    },
    dayAt(t, dur = 1.5) {
      const s = sunAt(t)
      spinOn = false
      atmo.go({ sunAlt: s.alt, sunAz: s.az, stars: 0, moonVis: 0 }, dur)
    },
    night(o = {}, dur = 2) {
      spinOn = !!o.spin
      atmo.go({ sunAlt: -22, sunAz: 260, stars: o.stars ?? 1, moonVis: 0 }, dur)
    },
    update(dt) {
      if (tw) {
        tw.t += dt / tw.dur
        const s = sstep(Math.min(tw.t, 1))
        for (const k of Object.keys(tw.to)) {
          if (k === 'sunAz' || k === 'moonAz') {
            let d = ((tw.to[k] - tw.from[k]) % 360 + 540) % 360 - 180
            A[k] = wrap360(tw.from[k] + d * s)
          } else A[k] = lerp(tw.from[k], tw.to[k], s)
        }
        if (tw.t >= 1) tw = null
      }
      if (spinOn) A.spin += dt * 0.014
      sky.set(A)
      const n = sstep(clamp((5 - A.sunAlt) / 12, 0, 1))
      atmo.nightK = n
      for (const id of Object.keys(lm)) lm[id].setNight(n)
      land.setNight(n)
      compass.glow(n)
    },
  }

  // ── контекст шагов ──────────────────────────────────────────────────────
  const labelEls = {}
  for (const id of ['N', 'E', 'S', 'W']) {
    const d = LMDATA[id], s = SIDES[id]
    labelEls[id] = ui.addLabel(id, `<div class="box"><div class="side">${s.kk}</div><div class="name">${d.name}</div></div>`)
  }
  let focusId = null
  let pulseAll = false
  const live = new Map()
  const smalls = new Map()
  const lines = new Map()
  const pulse = { part: null, t: 0 }

  const c = {
    ui, cam, atmo, world,
    live, lines,
    pick: { enabled: false, onPick: null },
    drag: { enabled: false },
    focusLM(id) {
      focusId = id
      for (const k of Object.keys(labelEls)) labelEls[k].classList.toggle('focus', k === id)
    },
    pulseAll(v) { pulseAll = v },
    setLabels(mode) {
      for (const k of Object.keys(labelEls)) {
        const on = mode === 'all' || (Array.isArray(mode) && mode.includes(k))
        labelEls[k].classList.toggle('on', on)
      }
    },
    smallLabel(id, html, fn) {
      c.removeSmallLabel(id)
      const el = ui.addLabel(id, html, 'small')
      smalls.set(id, el)
      live.set(el, fn)
      return el
    },
    removeSmallLabel(id) {
      const el = smalls.get(id)
      if (el) { el.remove(); live.delete(el); smalls.delete(id) }
    },
    pulsePart(part) { pulse.part = part; pulse.t = 1 },
  }

  // ── выноски со стрелками ────────────────────────────────────────────────
  const callouts = new Map()
  c.callout = (id, o) => {
    c.removeCallout(id)
    const el = ui.coEl(o.text, o.tag || '', o.cls || '')
    const line = ui.line('co-' + id, 'arrow' + (o.cls && o.cls.includes('ok') ? ' ok' : ''))
    callouts.set(id, { el, line, o, group: o.group || 'step', hidden: false })
    requestAnimationFrame(() => el.classList.add('on'))
    return el
  }
  c.removeCallout = id => {
    const k = callouts.get(id)
    if (k) { k.el.remove(); k.line.remove(); callouts.delete(id) }
  }
  c.clearCallouts = () => { for (const id of [...callouts.keys()]) c.removeCallout(id) }
  c.removeGroup = g => { for (const [id, k] of [...callouts]) if (k.group === g) c.removeCallout(id) }
  c.setGroup = (g, vis) => {
    for (const k of callouts.values()) if (k.group === g) {
      k.hidden = !vis
      k.el.style.display = vis ? '' : 'none'
      k.line.style.display = vis ? '' : 'none'
    }
  }
  const updateCallouts = () => {
    const W = window.innerWidth, H = window.innerHeight, u = Math.min(W / 100, H / 56.25)
    const pe = insp.active ? ui.el.inspect : ui.el.panel
    const pr = pe.classList.contains('hide') ? null : pe.getBoundingClientRect()
    const wide = W / H >= 1
    const xMin = pr && wide ? pr.right + 10 : 10
    const yMax = pr && !wide ? pr.top - 8 : H - 100
    for (const k of callouts.values()) {
      if (k.hidden) continue
      const o = k.o
      const p = o.pos().clone().project(camera)
      const ax = (p.x * 0.5 + 0.5) * W, ay = (-p.y * 0.5 + 0.5) * H
      let dx = (o.dx ?? 8) * u, dy = (o.dy ?? -6) * u
      if (o.radial) {
        const rp = o.radial().clone().project(camera)
        const vx = ax - (rp.x * 0.5 + 0.5) * W, vy = ay - (-rp.y * 0.5 + 0.5) * H
        const l = Math.hypot(vx, vy) || 1
        dx = (vx / l) * o.r * u; dy = (vy / l) * o.r * u
      }
      const w = k.w || (k.w = k.el.offsetWidth), h = k.h || (k.h = k.el.offsetHeight)
      const cx = clamp(ax + dx, xMin + w / 2, W - w / 2 - 10), cy = clamp(ay + dy, h / 2 + 64, yMax - h / 2)
      k.el.style.transform = `translate(${(cx - w / 2).toFixed(1)}px, ${(cy - h / 2).toFixed(1)}px)`
      const vx = ax - cx, vy = ay - cy, dist = Math.hypot(vx, vy) || 1
      const ux = vx / dist, uy = vy / dist
      const t = Math.min(Math.abs(ux) > 1e-4 ? w / 2 / Math.abs(ux) : 1e9, Math.abs(uy) > 1e-4 ? h / 2 / Math.abs(uy) : 1e9) + 3
      const show = p.z < 1 && dist > t + 12
      k.line.style.visibility = show ? 'visible' : 'hidden'
      k.el.style.visibility = p.z < 1 ? 'visible' : 'hidden'
      if (show) {
        k.line.setAttribute('x1', (cx + ux * t).toFixed(1)); k.line.setAttribute('y1', (cy + uy * t).toFixed(1))
        k.line.setAttribute('x2', (ax - ux * 6).toFixed(1)); k.line.setAttribute('y2', (ay - uy * 6).toFixed(1))
      }
    }
  }
  c.pick.suspended = false
  c.drag.suspended = false
  const insp = createInspect(c)
  c.inspect = insp

  const steps = buildSteps(c)
  const chapterSteps = CHAPTERS.map(() => [])
  steps.forEach((s, i) => chapterSteps[s.ch].push(i))
  const lmStep = {}
  steps.forEach((s, i) => { if (s.ch === 0 && Array.isArray(s.labels) && s.labels.length === 1) lmStep[s.labels[0]] = i })

  // ── качество: бюджет пикселей и редкое обновление теней, при лагах снижается само ───
  const QL = MOBILE ? [
    { budget: 1.5e6, every: 4, trees: true, bloom: true },
    { budget: 1.1e6, every: 8, trees: false, bloom: false },
    { budget: 0.8e6, every: 14, trees: false, bloom: false },
    { budget: 0.6e6, every: 0, trees: false, bloom: false, shadows: false },
  ] : [
    { budget: 3.0e6, every: 3, trees: true, bloom: true },
    { budget: 2.0e6, every: 6, trees: true, bloom: true },
    { budget: 1.3e6, every: 12, trees: false, bloom: false },
    { budget: 0.9e6, every: 0, trees: false, bloom: false, shadows: false },
  ]
  const fixedQ = params.has('q')
  let q = fixedQ ? Math.min(3, Math.max(0, +params.get('q') || 0)) : 0
  let shadowEvery = 3, shadowAge = 0, shadowForce = 6, bloomOk = true, lastSig = 0
  const shadowKick = () => { shadowForce = 6 }
  const setPx = () => sky.px(rc.renderer.getPixelRatio() * Math.min(1.5, Math.max(0.8, window.innerHeight / 900)))
  const applyQ = () => {
    const L = QL[q]
    rc.setBudget(L.budget)
    shadowEvery = L.every || 99999
    sky.key.castShadow = L.shadows !== false
    land.setTreeShadows(L.trees)
    bloomOk = L.bloom
    setPx()
    shadowKick()
  }
  let perfAcc = 0, perfN = 0, perfCool = performance.now() + 4000

  let idx = -1
  let current = null
  let introActive = true

  function go(i, instant = false) {
    i = clamp(i, 0, steps.length - 1)
    if (insp.active) insp.exit()
    if (current && current.cleanup) current.cleanup()
    current = null
    c.clearCallouts()
    ui.clearLines()
    lines.clear()
    c.setLabels('none')
    shadowKick()
    ui.hint('')
    idx = i
    const s = steps[i]
    ui.setPanel({ kick: s.kick, title: s.title, sub: s.sub || '', html: s.html || '' })
    const list = chapterSteps[s.ch]
    ui.setDots(list.length, list.indexOf(i))
    ui.setNav({ prev: i > 0, next: !s.hideNext && i < steps.length - 1 })
    ui.setRail(s.ch)
    cam.goto(s.shot, { dur: instant || FAST ? 0 : 2.4, lift: 2.2, instant: instant || FAST })
    c.setLabels(s.labels)
    c.focusLM(null)
    current = s.setup ? s.setup() || {} : {}
    ui.showPanel(true)
    history.replaceState(null, '', '#' + (i + 1))
  }
  const next = () => { if (introActive) { start(); return } if (insp.active) { insp.exit(); return } if (idx < steps.length - 1 && !steps[idx].hideNext) go(idx + 1) }
  const prev = () => { if (!introActive && idx > 0) go(idx - 1) }
  function start() {
    if (!introActive) return
    introActive = false
    ui.el.intro.classList.add('hide')
    setTimeout(() => (ui.el.intro.style.display = 'none'), 900)
    go(0)
  }
  ui.buildRail(CHAPTERS, i => { if (introActive) start(); go(chapterSteps[i][0]) })
  ui.el.next.addEventListener('click', next)
  ui.el.prev.addEventListener('click', prev)
  document.getElementById('go').addEventListener('click', start)

  // ── клавиши для урока ───────────────────────────────────────────────────
  let timerOn = false, t0 = 0
  const toggleFull = () => {
    if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {})
    else document.exitFullscreen?.()
  }
  const tgl = document.getElementById('p-tgl')
  tgl.addEventListener('click', () => { const m = ui.el.panel.classList.toggle('min'); tgl.textContent = m ? '▴' : '▾' })
  document.getElementById('b-full').addEventListener('click', toggleFull)
  document.getElementById('b-help').addEventListener('click', () => ui.el.help.classList.toggle('on'))
  const toggleTimer = () => {
    timerOn = !timerOn
    ui.el.timer.classList.toggle('on', timerOn)
    if (timerOn) t0 = performance.now()
  }
  document.getElementById('b-timer').addEventListener('click', toggleTimer)
  ui.el.help.addEventListener('click', () => ui.el.help.classList.remove('on'))
  window.addEventListener('keydown', e => {
    if (e.target && ['INPUT', 'TEXTAREA'].includes(e.target.tagName) && e.key !== 'Escape') {
      if (e.key === ' ') e.preventDefault()
    }
    const k = e.key
    if (k === 'ArrowRight' || k === ' ' || k === 'PageDown') { e.preventDefault(); next() }
    else if (k === 'ArrowLeft' || k === 'PageUp') { e.preventDefault(); prev() }
    else if (k >= '1' && k <= '7') { if (introActive) start(); go(chapterSteps[+k - 1][0]) }
    else if (k === 'b' || k === 'B' || k === 'и' || k === 'И') ui.el.black.classList.toggle('on')
    else if (k === 'h' || k === 'H' || k === 'р' || k === 'Р') ui.el.panel.classList.toggle('hide')
    else if (k === 't' || k === 'T' || k === 'е' || k === 'Е') toggleTimer()
    else if (k === 'f' || k === 'F' || k === 'а' || k === 'А') toggleFull()
    else if (k === '?') ui.el.help.classList.toggle('on')
    else if (k === 'Escape') { if (insp.active) insp.exit(); ui.el.help.classList.remove('on'); ui.el.black.classList.remove('on') }
  })

  // ── указатель: нажатие на предмет → «жақыннан қарау», перетаскивание → вращение ─────────
  const ray = new THREE.Raycaster()
  const ndc = new THREE.Vector2()
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.35)
  const tmp = new THREE.Vector3()
  let dragging = false, dragOffset = 0, down = null
  const setNdc = e => {
    ndc.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1)
    ray.setFromCamera(ndc, camera)
  }
  const partOf = obj => {
    while (obj) {
      if (obj.userData && obj.userData.part) return obj.userData.part
      obj = obj.parent
    }
    return null
  }
  const hitCompass = () => ray.intersectObject(compass.group, true).filter(h => partOf(h.object) && partOf(h.object) !== 'glass')[0] || null
  const lmGroups = ['N', 'E', 'S', 'W'].map(id => lm[id].group)
  const hitTarget = () => {
    const cands = []
    const hc = hitCompass()
    if (hc) cands.push({ d: hc.distance, id: 'compass' })
    const hl = ray.intersectObjects(lmGroups, true)[0]
    if (hl && hl.object.userData.lmId) cands.push({ d: hl.distance, id: hl.object.userData.lmId })
    const hn = ray.intersectObject(nature.root, true)[0]
    if (hn && hn.object.userData.spotId) cands.push({ d: hn.distance, id: hn.object.userData.spotId })
    cands.sort((a, b) => a.d - b.d)
    if (cands.length) return cands[0].id
    // звёзды ковша: ближайшая к точке нажатия в пределах 30 px
    if (atmo.A.stars > 0.5) {
      let best = null
      for (const n of ['dubhe', 'merak', 'phecda', 'megrez', 'alioth', 'mizar', 'alkaid']) {
        const v = sky.dipperStar(n).project(camera)
        if (v.z > 1) continue
        const dx = ((v.x * 0.5 + 0.5) * window.innerWidth) - lastClick.x, dy = ((-v.y * 0.5 + 0.5) * window.innerHeight) - lastClick.y
        const d = Math.hypot(dx, dy)
        if (d < 34 && (!best || d < best)) best = d
      }
      if (best !== null) return 'dipper'
    }
    return null
  }
  const lastClick = { x: 0, y: 0 }
  const touches = new Map()
  let pinchLast = 0
  const pinchDist = () => { const p = [...touches.values()]; return p.length === 2 ? Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) : 0 }
  const groundBearing = () => (ray.ray.intersectPlane(plane, tmp) ? deg(Math.atan2(tmp.x, -tmp.z)) : null)
  canvas.addEventListener('pointerdown', e => {
    if (introActive) return
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (touches.size === 2) { down = null; pinchLast = pinchDist(); return }
    setNdc(e)
    lastClick.x = e.clientX; lastClick.y = e.clientY
    down = { x: e.clientX, y: e.clientY, px: e.clientX, py: e.clientY, moved: false, mode: 'click' }
    if (insp.active) {
      down.mode = 'orbit'
      canvas.setPointerCapture(e.pointerId)
      return
    }
    if (c.drag.enabled && !c.drag.suspended && hitCompass()) {
      const b = groundBearing()
      if (b !== null) {
        dragging = true
        dragOffset = compass.heading - b
        down.mode = 'heading'
        canvas.setPointerCapture(e.pointerId)
        return
      }
    }
    if (c.pick.enabled && !c.pick.suspended) {
      const h = hitCompass()
      if (h && c.pick.onPick) { c.pick.onPick(partOf(h.object)); down = null; return }
    }
  })
  canvas.addEventListener('pointermove', e => {
    if (touches.has(e.pointerId)) touches.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (touches.size === 2) {
      const d = pinchDist()
      if (insp.active && pinchLast) insp.wheel(-(d - pinchLast) * 2.6)
      pinchLast = d
      return
    }
    setNdc(e)
    if (down) {
      if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5) down.moved = true
      if (down.mode === 'orbit') {
        insp.drag(e.clientX - down.px, e.clientY - down.py)
        down.px = e.clientX; down.py = e.clientY
        return
      }
      if (down.mode === 'heading') {
        const b = groundBearing()
        if (b !== null) compass.setHeading(wrap360(b + dragOffset))
        return
      }
    }
    if (introActive || insp.active) { canvas.style.cursor = insp.active ? 'grab' : ''; return }
    canvas.style.cursor = c.drag.enabled && hitCompass() ? 'grab' : hitTarget() ? 'pointer' : ''
  })
  const endDrag = e => {
    touches.delete(e.pointerId)
    if (touches.size < 2) pinchLast = 0
    if (down && down.mode === 'click' && !down.moved && !insp.active && !introActive) {
      setNdc(e)
      const id = hitTarget()
      if (id) insp.enter(id)
    }
    dragging = false
    down = null
  }
  canvas.addEventListener('pointerup', endDrag)
  canvas.addEventListener('pointercancel', e => { touches.delete(e.pointerId); pinchLast = 0; dragging = false; down = null })
  canvas.addEventListener('wheel', e => { if (insp.active) { e.preventDefault(); insp.wheel(e.deltaY) } }, { passive: false })

  // ── кадр ────────────────────────────────────────────────────────────────
  applyQ()
  const setLayout = () => {
    cam.layout.portrait = window.innerWidth / window.innerHeight < 1
    cam.layout.small = !cam.layout.portrait && window.innerHeight < 520
  }
  setLayout()
  window.addEventListener('resize', () => { setLayout(); setPx(); shadowKick() })
  cam.goto({ pos: [66, 34, 80], tgt: [0, 2, -4], fov: 40, center: true }, { instant: true })
  atmo.setDirect({ sunAlt: 18, sunAz: 240 })
  atmo.dayAt(17, 0.01)
  compass.setLid(128)
  compass.dyn.ang = 20; compass.dyn.target = 0

  const p3 = new THREE.Vector3()
  const place = (el, v) => ui.placeLabel(el, v, camera)
  const placeAll = () => {
    const W = window.innerWidth, H = window.innerHeight
    const items = []
    for (const id of Object.keys(lm)) {
      const el = labelEls[id]
      const v = new THREE.Vector3(lm[id].pos.x, GROUND_Y + lm[id].top * LM_SCALE + 0.7, lm[id].pos.z).project(camera)
      items.push({ el, x: (v.x * 0.5 + 0.5) * W, y: (-v.y * 0.5 + 0.5) * H, w: el.offsetWidth || 170, h: el.offsetHeight || 70, behind: v.z > 1 })
    }
    items.sort((a, b) => a.x - b.x)
    for (let i = 0; i < items.length; i++) {
      const a = items[i]
      if (!a.el.classList.contains('on')) continue
      for (let j = 0; j < i; j++) {
        const b = items[j]
        if (!b.el.classList.contains('on')) continue
        if (Math.abs(a.x - b.x) < (a.w + b.w) / 2 + 8 && Math.abs(a.y - b.y) < (a.h + b.h) / 2) a.y = b.y - (a.h + b.h) / 2 - 6
      }
    }
    for (const it of items) {
      it.x = clamp(it.x, it.w / 2 + 6, W - it.w / 2 - 6)
      it.el.style.transform = `translate(${it.x.toFixed(1)}px, ${it.y.toFixed(1)}px) translate(-50%, -100%)`
      it.el.style.visibility = it.behind ? 'hidden' : 'visible'
    }
  }
  let last = performance.now(), time = 0, shown = false

  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000)
    last = now
    time += dt
    atmo.update(dt)
    compass.update(dt)
    nature.update(time)
    if (introActive && !cam.busy()) {
      const a = dt * 0.045, x = cam.cur.pos.x, z = cam.cur.pos.z
      cam.cur.pos.x = x * Math.cos(a) + z * Math.sin(a)
      cam.cur.pos.z = -x * Math.sin(a) + z * Math.cos(a)
    }
    if (current && current.update) current.update(dt, time)

    // подсветка площадок ориентиров
    for (const id of Object.keys(lm)) {
      const h = lm[id].halo
      const target = focusId === id ? 0.6 : pulseAll ? 0.35 + 0.25 * Math.sin(time * 3 + id.charCodeAt(0)) : 0
      h.material.opacity += (target - h.material.opacity) * Math.min(1, dt * 6)
      h.visible = h.material.opacity > 0.01
    }
    // отклик при нажатии на деталь компаса
    if (pulse.t > 0) {
      pulse.t = Math.max(0, pulse.t - dt / 0.8)
      const s = 1 + 0.4 * Math.sin(Math.PI * (1 - pulse.t))
      const tgt = pulse.part === 'mushka' ? compass.mushka : pulse.part === 'brake' ? compass.brake : pulse.part === 'needle' ? compass.needle : null
      if (tgt) tgt.scale.setScalar(s)
      if (pulse.part === 'limb') { compass.hlInner.material.opacity = 0.5 * pulse.t; compass.hlOuter.material.opacity = 0.5 * pulse.t }
      if (pulse.t === 0 && tgt) tgt.scale.setScalar(1)
    }

    insp.update(dt)
    insp.updateSky(dt)
    cam.update(dt, time)
    sky.follow(camera)

    placeAll()
    updateCallouts()
    for (const [el, fn] of live) place(el, fn())
    for (const [id, fn] of lines) {
      const [a, b, cls] = fn()
      const pa = a.clone().project(camera), pb = b.clone().project(camera)
      const l = ui.line(id, cls || '')
      const w = window.innerWidth, h = window.innerHeight
      l.setAttribute('x1', (pa.x * 0.5 + 0.5) * w)
      l.setAttribute('y1', (-pa.y * 0.5 + 0.5) * h)
      l.setAttribute('x2', (pb.x * 0.5 + 0.5) * w)
      l.setAttribute('y2', (-pb.y * 0.5 + 0.5) * h)
    }
    if (timerOn) {
      const s = Math.floor((performance.now() - t0) / 1000)
      ui.el.timer.textContent = `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
    }

    // тени обновляем не каждый кадр; если движется свет — каждый
    const kk = sky.key
    const sig = kk.position.x + kk.position.y * 3 + kk.position.z * 7 + kk.intensity * 11
    shadowAge++
    if (shadowForce > 0 || shadowAge >= shadowEvery || Math.abs(sig - lastSig) > 1e-3) {
      rc.renderer.shadowMap.needsUpdate = true
      shadowAge = 0
      lastSig = sig
      if (shadowForce > 0) shadowForce--
    }
    rc.bloom.enabled = bloomOk && (atmo.nightK || 0) > 0.08
    // если кадры идут медленно — упрощаем картинку
    if (!fixedQ) {
      perfAcc += dt; perfN++
      if (perfN >= 40) {
        const avg = perfAcc / perfN
        perfAcc = 0; perfN = 0
        if (now > perfCool && avg > 0.026 && q < 3) { q++; applyQ(); perfCool = now + 2500 }
      }
    }
    rc.render(time)
    if (!shown) {
      shown = true
      requestAnimationFrame(() => {
        ui.el.loader.classList.add('hide')
        window.__ready = true
      })
    }
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)

  // прямая ссылка на шаг: #5 и т.п.
  const h = parseInt(location.hash.slice(1), 10)
  if (h >= 1 && h <= steps.length) {
    introActive = false
    ui.el.intro.style.display = 'none'
    go(h - 1, true)
  }

  window.__app = { go, next, prev, steps, atmo, world, cam, c }
}

boot().catch(err => {
  console.error(err)
  const s = document.querySelector('#loader .s')
  if (s) s.textContent = 'Қате: ' + (err && err.message ? err.message : err)
})
