import * as THREE from 'three'
import { clamp, wrap360, brg } from './util.js'
import { GROUND_Y } from './world/landscape.js'
import { LMDATA, SIDES, LMFEAT, NATFEAT, compassFeat } from './content.js'

// Режим «жақыннан қарау»: нажал на предмет — камера облетает его, можно крутить и приближать; «Сабаққа оралу» возвращает урок.
export function createInspect(c) {
  const { ui, cam, world, atmo } = c
  const { compass, lm, nature, sky } = world
  const S = {
    active: false, id: null,
    orbit: { az: 0.6, el: 0.5, dist: 8, min: 2.5, max: 40, center: new THREE.Vector3(), auto: false },
    saved: null, restoreLines: null, restoreA: null, restoreLid: 128, cleanup: null,
    fov: 36,
  }
  const vec = (x, y, z) => new THREE.Vector3(x, y, z)

  const NAT_TEXT = {
    trees: ['Ағаштар', 'Шайыр — діңнің оңтүстік жартысында көбірек. Қайың мен қарағай қабығы солтүстік жағынан күңгірттеу.'],
    ants: ['Құмырсқа илеуі', 'Илеу ағаштың оңтүстік жағында, оның оңтүстік беткейі солтүстік беткейінен жайпақ.'],
    snow: ['Қар және тастар', 'Қар оңтүстік жағынан тезірек ериді. Мүк пен қына тастың солтүстік жағынан қалың өседі.'],
    steppe: ['Дала', 'Ін кіреберісі мен аралар — оңтүстікте. Латук жапырағы қырымен солтүстік–оңтүстік бағытта тұрады, күнбағыс Күнді бақылайды.'],
  }

  const centerFor = id => {
    if (id === 'compass') return vec(0, 0.7, 0)
    if (LMDATA[id]) {
      const h = { N: 1.4, E: 3.0, S: 2.4, W: 2.3 }[id]
      return lm[id].pos.clone().setY(GROUND_Y + h)
    }
    const sp = nature.spots[id]
    return sp.group.position.clone().setY(GROUND_Y + 1.15)
  }
  const distFor = id => (id === 'compass' ? 6.6 : LMDATA[id] ? { N: 17, E: 22, S: 24, W: 21 }[id] : id === 'trees' ? 8.8 : 7.2)

  const setOrbitCam = (dur = 1.3) => {
    const o = S.orbit
    const p = o.center.clone().add(vec(o.dist * Math.cos(o.el) * Math.sin(o.az), o.dist * Math.sin(o.el), o.dist * Math.cos(o.el) * Math.cos(o.az)))
    cam.goto({ pos: p.toArray(), tgt: o.center.toArray(), fov: S.fov, center: false }, { dur, lift: 1.5 })
  }

  const setPanel = (kick, title, html) => {
    ui.el.iKick.textContent = kick
    ui.el.iTitle.textContent = title
    ui.el.iBody.innerHTML = html
    ui.el.iCtl.innerHTML = ''
  }
  const addBtn = (text, fn, cls = 'olive') => {
    const b = ui.button(text, fn, cls)
    ui.el.iCtl.appendChild(b)
    return b
  }

  function callouts(list) {
    list.forEach((f, i) => c.callout('i' + i, { text: f.t, tag: f.tag, pos: f.pos, dx: f.dx, dy: f.dy, group: 'inspect', cls: f.cls }))
  }

  function enter(id) {
    if (S.active) exit(true)
    S.active = true
    S.id = id
    const A = atmo.A
    S.restoreA = { sunAlt: A.sunAlt, sunAz: A.sunAz, stars: A.stars, moonVis: A.moonVis }
    S.saved = { pos: cam.cur.pos.toArray(), tgt: cam.cur.tgt.toArray(), fov: cam.cur.fov }
    S.restoreLid = compass.lidAngle
    c.setGroup('step', false)
    c.pick.suspended = true
    c.drag.suspended = true
    ui.el.panel.classList.add('hide')
    ui.el.inspect.classList.remove('hide')
    ui.hint('')
    const o = S.orbit
    o.auto = false
    o.min = 2.2
    o.max = 60

    if (id === 'dipper') return enterDipper()

    o.center.copy(centerFor(id))
    o.dist = distFor(id)
    o.el = id === 'compass' ? 0.85 : 0.42
    o.az = id === 'compass' ? 2.4 : 0.7 + (LMDATA[id] ? (SIDES[id].b / 180) * Math.PI : 0)
    S.fov = id === 'compass' ? 34 : 36
    S.cleanup = null

    if (id === 'compass') {
      setPanel('Жақыннан қарау', 'Адрианов компасы', '<p>Тінтуірді сүйреп компасты айналдыр, дөңгелекпен жақында. Бөлшектерді көрсеткілер атап тұр.</p>')
      compass.setLid(100)
      compass.setHeading(0)
      compass.dyn.braked = false
      compass.dyn.target = 0
      addBtn('Автоайналдыру', () => (o.auto = !o.auto))
      let open = true
      addBtn('Қақпақты жабу/ашу', () => { open = !open; compass.setLid(open ? 100 : 0) }, 'ghost')
      let br = false
      addBtn('Тілшені ұстау/босату', () => { br = !br; compass.dyn.braked = br }, 'ghost')
      callouts(compassFeat(compass))
    } else if (LMDATA[id]) {
      const d = LMDATA[id], s = SIDES[id]
      setPanel(`Жақыннан қарау · ${s.kk}`, d.name, `<dl class="facts"><dt>Пішіні</dt><dd>${d.form}</dd><dt>Түсі</dt><dd>${d.color}</dd><dt>Картада</dt><dd>азимут ${d.az}, қашықтық ${d.dist}</dd></dl>`)
      addBtn('Автоайналдыру', () => (o.auto = !o.auto))
      callouts(LMFEAT[id].map(f => ({ t: f.t, pos: () => lm[id].group.localToWorld(vec(...f.p)), dx: f.dx, dy: f.dy })))
    } else {
      const [t, txt] = NAT_TEXT[id]
      setPanel('Жақыннан қарау', t, `<p>${txt}</p>`)
      addBtn('Автоайналдыру', () => (o.auto = !o.auto))
      const sp = nature.spots[id]
      addBtn('Оңтүстікті көрсету', () => (sp.arrow.visible = !sp.arrow.visible), 'ghost')
      callouts(NATFEAT[id].map(f => ({ t: f.t, tag: f.tag, pos: () => sp.group.localToWorld(vec(...f.p)), dx: f.dx, dy: f.dy, cls: f.cls })))
    }
    setOrbitCam()
  }

  function enterDipper() {
    const o = S.orbit
    atmo.night({ stars: 1, spin: false }, 1.2)
    compass.setLid(0)
    sky.setDipper(0); sky.setExtension(0, 0); sky.setPolaris(0.8)
    S.restoreLines = new Map(c.lines)
    c.lines.clear()
    ui.clearLines()
    const names = { dubhe: 'Дубхе', merak: 'Мерак', phecda: 'Фекда', megrez: 'Мегрец', alioth: 'Алиот', mizar: 'Мицар', alkaid: 'Бенетнаш' }
    const pairs = [['dubhe', 'merak'], ['merak', 'phecda'], ['phecda', 'megrez'], ['megrez', 'dubhe'], ['megrez', 'alioth'], ['alioth', 'mizar'], ['mizar', 'alkaid']]
    pairs.forEach(([a, b], i) => c.lines.set('i-d' + i, () => [sky.dipperStar(a), sky.dipperStar(b), 'dip']))
    for (let i = 0; i < 5; i++) c.lines.set('i-e' + i, () => [sky.extPoint(i), sky.extPoint(i + 1), 'ext'])
    c.lines.set('i-n', () => [sky.polaris(), brg(0, 38, 3.2), 'north'])
    const mid = () => sky.dipperCenter()
    Object.keys(names).forEach(k => c.callout('s' + k, { text: names[k], pos: () => sky.dipperStar(k), radial: mid, r: 6.5, group: 'inspect' }))
    for (let i = 1; i <= 5; i++) c.callout('n' + i, { text: String(i), cls: 'warm num', pos: () => sky.extPoint(i).clone().lerp(sky.extPoint(i - 1), 0.5), radial: mid, r: 3.2, group: 'inspect' })
    c.callout('pol', { text: 'Темірқазық', tag: 'солтүстік', pos: () => sky.polaris(), dx: 8, dy: -5, group: 'inspect', cls: 'warm' })
    setPanel('Жақыннан қарау', 'Жетіқарақшы', '<p>«Шөміштің» екі шеткі жұлдызы — <b>Дубхе</b> мен <b>Мерак</b>. Олардың арақашықтығын жоғары қарай <b>бес рет</b> салсаң, <b>Темірқазыққа</b> жетесің.</p><p>Тінтуірді сүйреп аспанды Темірқазықтың айналасында бұр — жұлдыздар сол күйі, тек орны ауысады.</p>')
    addBtn('Автоайналдыру', () => (o.auto = !o.auto))
    S.fov = 58
    const c0 = sky.dipperCenter().clone().lerp(sky.polaris(), 0.45)
    cam.goto({ pos: [0, 2.0, 3.0], tgt: c0.toArray(), fov: S.fov, center: false }, { dur: 1.4 })
    S.sky = true
  }

  function exit() {
    if (!S.active) return
    S.active = false
    S.cleanup && S.cleanup()
    const dip = S.sky
    S.sky = false
    c.removeGroup('inspect')
    c.setGroup('step', true)
    if (dip) {
      c.lines.clear()
      ui.clearLines()
      if (S.restoreLines) for (const [k, v] of S.restoreLines) c.lines.set(k, v)
      S.restoreLines = null
      const r = S.restoreA
      atmo.go({ sunAlt: r.sunAlt, sunAz: r.sunAz, stars: r.stars, moonVis: r.moonVis }, 1.2)
    }
    compass.setLid(S.restoreLid)
    c.pick.suspended = false
    c.drag.suspended = false
    ui.el.inspect.classList.add('hide')
    ui.el.panel.classList.remove('hide')
    if (S.saved) cam.goto({ pos: S.saved.pos, tgt: S.saved.tgt, fov: S.saved.fov, center: false }, { dur: 1.3, lift: 1.5 })
  }

  ui.el.iBack.addEventListener('click', () => exit())

  return {
    enter, exit,
    get active() { return S.active },
    get id() { return S.id },
    update(dt) {
      if (!S.active || S.sky) return
      const o = S.orbit
      if (o.auto) o.az += dt * 0.4
      if (cam.busy()) return
      o.el = clamp(o.el, 0.05, 1.45)
      o.dist = clamp(o.dist, o.min, o.max)
      cam.cur.pos.copy(o.center).add(vec(o.dist * Math.cos(o.el) * Math.sin(o.az), o.dist * Math.sin(o.el), o.dist * Math.cos(o.el) * Math.cos(o.az)))
      cam.cur.tgt.copy(o.center)
      cam.cur.fov = S.fov
    },
    updateSky(dt) {
      if (S.active && S.sky && S.orbit.auto) atmo.A.spin += dt * 0.08
    },
    drag(dx, dy) {
      if (!S.active) return
      if (S.sky) { atmo.A.spin += dx * 0.004; return }
      S.orbit.az -= dx * 0.008
      S.orbit.el = clamp(S.orbit.el + dy * 0.006, 0.05, 1.45)
    },
    wheel(dy) {
      if (!S.active) return
      if (S.sky) { S.fov = clamp(S.fov + dy * 0.03, 26, 84); cam.cur.fov = S.fov; return }
      S.orbit.dist = clamp(S.orbit.dist * (1 + dy * 0.0012), S.orbit.min, S.orbit.max)
    },
  }
}
