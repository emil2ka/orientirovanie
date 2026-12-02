import * as THREE from 'three'
import { brg, rad, wrap360, norm180, lerp } from './util.js'
import { LM_R } from './world/table.js'
import { LM_DIST, GROUND_Y } from './world/landscape.js'
import { sunAt, moonAt } from './world/sky.js'

export const SIDES = {
  N: { kk: 'Солтүстік', b: 0, word: 'Солтүстікте' },
  E: { kk: 'Шығыс', b: 90, word: 'Шығыста' },
  S: { kk: 'Оңтүстік', b: 180, word: 'Оңтүстікте' },
  W: { kk: 'Батыс', b: 270, word: 'Батыста' },
}

// Экспо төңірегіндегі бағдарлар. Азимут пен қашықтық — OpenStreetMap координаттары бойынша, АйТУ/Эксподан.
export const LMDATA = {
  N: {
    id: 'N', short: 'Театр', name: '«Астана Балет» театры', addr: 'Ұлы Дала даңғылы, 43',
    form: 'жұқа ақ бағаналар қоршаған шыны көлем, үстінде жалюзи-шатыр',
    color: 'ақ және шыны', why: 'бағаналардың жиі тік ырғағы — қалғандарына ұқсамайтын бейне',
    az: '≈ 6°', dist: '≈ 900 м', report: '«Астана Балет» театры', m: 900,
  },
  E: {
    id: 'E', short: 'Ұлттық банк', name: 'Қазақстан Ұлттық Банкі', addr: 'Мәңгілік Ел даңғылы, 57а',
    form: 'биік мұнара: ортасында көк шыны, екі жағынан баспалдақ тәрізді төмендейтін қанаттар',
    color: 'қою көк және ашық сұр', why: 'ең биігі — алыстан көрінеді',
    az: '≈ 82°', dist: '≈ 300 м', report: 'Ұлттық банк ғимараты', m: 300,
  },
  S: {
    id: 'S', short: 'Мешіт', name: 'Нұрсұлтан мешіті', addr: 'Мәңгілік Ел даңғылы, 65',
    form: 'көгілдір күмбездер мен төрт жіңішке мұнара',
    color: 'көгілдір және ақ', why: 'мұнаралары шақырымнан көрінеді, пішіні ештеңеге ұқсамайды',
    az: '≈ 197°', dist: '≈ 2 100 м', report: 'Нұрсұлтан мешіті', m: 2100,
  },
  W: {
    id: 'W', short: 'Hilton', name: 'Hilton Astana қонақ үйі', addr: 'Ақмешіт көшесі, 14',
    form: 'ұзын иілген шыны көлем, үстінде сопақ қола шатыр',
    color: 'көгілдір шыны, ақ жолақтар, қола', why: 'сопақ қола шатыр — төңіректегі жалғыз осындай пішін',
    az: '≈ 268°', dist: '≈ 550 м', report: 'Hilton Astana қонақ үйі', m: 550,
  },
}

// Выноски со стрелками: координаты в локальной системе предмета
export const LMFEAT = {
  N: [{ t: 'Колоннада', p: [-1.9, 0.9, 1.65], dx: -10, dy: -5 }, { t: 'Жалюзи-шатыр', p: [1.6, 1.98, 0], dx: 9, dy: -8 }, { t: 'Шыны көлем', p: [0.9, 0.9, 1.0], dx: 9, dy: 6 }],
  E: [{ t: 'Көк шыны мұнара', p: [0, 3.4, -0.35], dx: -11, dy: -4 }, { t: 'Ақ ламельді қанаттар', p: [1.5, 1.9, 0.55], dx: 11, dy: -2 }, { t: 'Кіреберіс', p: [0, 0.7, 1.7], dx: -9, dy: 7 }],
  S: [{ t: 'Көгілдір күмбез', p: [0, 2.3, 0], dx: -10, dy: -7 }, { t: 'Минарет', p: [2.98, 2.6, 2.98], dx: 9, dy: -7 }, { t: 'Аркалы галерея', p: [0, 0.45, 2.25], dx: -8, dy: 7 }],
  W: [{ t: 'Сопақ қола шатыр', p: [-1.7, 3.9, 0.2], dx: -10, dy: -6 }, { t: 'Иілген шыны қасбет', p: [1.8, 1.5, 0.4], dx: 10, dy: -3 }, { t: 'Кіреберіс шатыры', p: [0.6, 0.6, 2.2], dx: 9, dy: 7 }],
}
export const NATFEAT = {
  trees: [{ t: 'Шайыр', tag: 'оңтүстік жақта', p: [-0.95, 0.75, 0.18], dx: -9, dy: -7 }, { t: 'Күңгірт қабық', tag: 'солтүстік жақта', p: [1.0, 0.9, -0.2], dx: 9, dy: -7 }],
  ants: [{ t: 'Жайпақ беткей', tag: 'оңтүстік', p: [0, 0.22, 0.8], dx: -9, dy: 5 }, { t: 'Тік беткей', tag: 'солтүстік', p: [0, 0.3, -0.5], dx: 9, dy: -7 }],
  snow: [{ t: 'Мүк', tag: 'солтүстік жақта', p: [-1.0, 0.78, -0.58], dx: -9, dy: -7 }, { t: 'Қар', tag: 'солтүстік жақта', p: [0.7, 0.08, -0.7], dx: 9, dy: -7 }, { t: 'Қар ерген жер', tag: 'оңтүстік жақта', p: [0.7, 0.04, 0.7], dx: 9, dy: 6 }],
  steppe: [{ t: 'Ін кіреберісі', tag: 'оңтүстік', p: [-1.05, 0.08, 0.58], dx: -10, dy: 4 }, { t: 'Аралар', tag: 'оңтүстік', p: [0.55, 0.26, -0.42], dx: 10, dy: -10 }, { t: 'Латук жапырағы (қыры)', tag: 'солт.–оңт.', p: [0.95, 0.85, 0.45], dx: 12, dy: 9 }, { t: 'Күнбағыс', p: [-0.1, 1.5, 1.25], dx: -9, dy: -7 }],
}
export const compassFeat = compass => [
  { t: 'Мушка', pos: () => compass.body.localToWorld(new THREE.Vector3(0, 0.72, -1.43)), dx: 8, dy: -8 },
  { t: 'Көздеу ойығы', pos: () => compass.hinge.localToWorld(new THREE.Vector3(0, 0.06, -0.25)), dx: -11, dy: -9 },
  { t: 'Магнит тілшесі', pos: () => compass.needle.localToWorld(new THREE.Vector3(0, 0.06, -0.5)), dx: 2, dy: -11 },
  { t: 'Тежегіш', pos: () => compass.brake.localToWorld(new THREE.Vector3(0.14, 0, 0)), dx: 9, dy: 6 },
  { t: 'Лимб (шкала)', pos: () => compass.body.localToWorld(new THREE.Vector3(-1.1, 0.31, 0.5)), dx: -11, dy: 6 },
]

export const CHAPTERS = [
  { title: 'Бағдарлау деген не', short: 'Бағдарлар' },
  { title: 'Адрианов компасы', short: 'Компас' },
  { title: 'Күн және сағат', short: 'Күн' },
  { title: 'Темірқазық және Ай', short: 'Түн' },
  { title: 'Жергілікті заттардың белгілері', short: 'Табиғат' },
  { title: 'Өз орнын баяндау', short: 'Баяндама' },
  { title: 'Өзіңді тексер', short: 'Тест' },
]

const HERO = { pos: [40, 62, 108], tgt: [0, 0, 6], fov: 42 }
// Кадр перед ориентиром: камера стоит на проспекте, смотрит на здание
const LMCAM = {
  N: { back: 21, side: 8, h: 5.5, ty: 1.0, fov: 34 },
  E: { back: 22, side: 9, h: 6.5, ty: 2.8, fov: 36 },
  S: { back: 25, side: -10, h: 6.5, ty: 1.9, fov: 34 },
  W: { back: 23, side: 9, h: 6.0, ty: 1.9, fov: 35 },
}
const lmShot = id => {
  const k = LMCAM[id], b = SIDES[id].b, d = LM_DIST[id]
  const p = brg(b, d - k.back).add(brg(b + 90, k.side)), t = brg(b, d)
  return { pos: [p.x, k.h, p.z], tgt: [t.x, k.ty, t.z], fov: k.fov }
}
const SPOTK = { snow: 1.0, trees: 1.5, ants: 0.8, steppe: 1.55 }
const spotShot = (spot, id) => {
  const k = SPOTK[id] || 1, p = spot.group.position
  const ty = id === 'trees' ? GROUND_Y + 1.3 : GROUND_Y + 0.5
  return { pos: [p.x + 4.2 * k, GROUND_Y + 2.5 * k, p.z + 3.1 * k], tgt: [p.x, ty, p.z], fov: 36 }
}
const OVERVIEW = { pos: [0, 66, 52], tgt: [0, -1, 0], fov: 40 }

const hh = t => {
  const m = Math.round(t * 60)
  const H = Math.floor(m / 60) % 24, M = m % 60
  return `${String(H).padStart(2, '0')}:${String(M).padStart(2, '0')}`
}
const dirNom = az => ['солтүстік', 'солтүстік-шығыс', 'шығыс', 'оңтүстік-шығыс', 'оңтүстік', 'оңтүстік-батыс', 'батыс', 'солтүстік-батыс'][Math.round(wrap360(az) / 45) % 8]

export const WATCH_POS = brg(140, 3.2)

export function buildSteps(c) {
  const { ui, cam, atmo, world } = c
  const { compass, nature, sunMarker } = world
  const S = []
  const add = s => S.push(s)
  const closeLid = () => compass.setLid(128)
  const lmCallouts = id => LMFEAT[id].forEach((f, i) => c.callout('f' + i, { text: f.t, pos: () => world.lm[id].group.localToWorld(new THREE.Vector3(...f.p)), dx: f.dx, dy: f.dy, group: 'step' }))
  const sideCallouts = () => {
    const off = { 0: [0, -5], 90: [8, 0], 180: [0, 5], 270: [-8, 0] }
    for (const id of ['N', 'E', 'S', 'W']) {
      const b = SIDES[id].b
      c.callout('side' + id, { text: SIDES[id].kk, pos: () => brg(b, 11.2, 0.2), dx: off[b][0], dy: off[b][1], group: 'step' })
    }
  }
  const natCallouts = (id, solved = false) => NATFEAT[id].forEach((f, i) => c.callout('n' + i, { text: f.t, tag: solved ? f.tag : '', cls: solved ? 'ok' : '', pos: () => world.nature.spots[id].group.localToWorld(new THREE.Vector3(...f.p)), dx: f.dx, dy: f.dy, group: 'step' }))
  const dayDefault = () => atmo.dayAt(17, 1.6)

  // ═════════ 1-тарау ═════════════════════════════════════════════════════════
  add({
    ch: 0, kick: '1-тарау · § 1', title: 'Жергілікті жерде бағдарлау', sub: 'Әскери топография',
    html: `<div class="quote">Жергілікті жерде бағдарлау — өз орнын горизонт тараптарына және бағдарларға қатысты анықтау, қажетті бағытты табу және оны жолда ұстана білу, ал ұрыс жағдайында — өз орнын өз әскерлеріне және қарсыластың әскерлеріне қатысты анықтау.</div>`,
    shot: HERO, labels: 'all',
    setup() { dayDefault(); closeLid(); c.focusLM(null) },
  })
  add({
    ch: 0, kick: '1-тарау · § 1', title: 'Негізгі тәсілдер',
    html: `<p>Бағдарлаудың негізгі тәсілдері:</p><ul><li>карта бойынша;</li><li>навигациялық аппаратураның көмегімен;</li><li>компас және топографиялық карта бойынша.</li></ul><p>Біз горизонт тараптарын <b>картасыз</b> қалай анықтауды қарастырамыз: компас, аспан денелері және жергілікті заттардың белгілері бойынша.</p>`,
    shot: { pos: [-62, 46, 74], tgt: [0, 0, -2], fov: 42 }, labels: 'all',
    setup() { dayDefault(); closeLid(); c.focusLM(null) },
  })
  add({
    ch: 0, kick: '1-тарау · § 1', title: 'Бағдар деген не',
    html: `<p>Өз орны, нысаналардың орналасуы анықталатын және қозғалыс бағыты көрсетілетін жергілікті заттар мен жер бедерінің пішіндері <em>бағдарлар</em> деп аталады.</p><div class="quote">Бағдар жергілікті жердің басқа элементтерінен пішіні мен түсі жағынан күрт ерекшеленуі тиіс.</div><p>Экспо төңірегінде осындай төрт бағдар бар — әр тарапта біреуден. Олар бір-біріне мүлде ұқсамайды.</p>`,
    shot: HERO, labels: 'all',
    setup() { dayDefault(); closeLid(); c.focusLM(null); c.pulseAll(true); return { cleanup() { c.pulseAll(false) } } },
  })
  ;['N', 'E', 'S', 'W'].forEach(id => {
    const d = LMDATA[id], s = SIDES[id]
    add({
      ch: 0, kick: `Бағдар · ${s.kk}`, title: d.name, sub: s.kk,
      html: `<dl class="facts"><dt>Пішіні</dt><dd>${d.form}</dd><dt>Түсі</dt><dd>${d.color}</dd><dt>Неге жарайды</dt><dd>${d.why}</dd><dt>Картада</dt><dd>азимут ${d.az}, қашықтық ${d.dist} (${d.addr})</dd></dl>`,
      shot: lmShot(id),
      labels: [id],
      setup() { dayDefault(); closeLid(); c.focusLM(id); lmCallouts(id) },
    })
  })
  add({
    ch: 0, kick: '1-тарау · § 1', title: 'Картасыз тараптарды қалай табамыз',
    html: `<p>Жергілікті жерде горизонт тараптары <b>магнит компасы</b>, <b>аспан денелері</b> және жергілікті заттардың кейбір <b>белгілері</b> бойынша анықталады.</p><div class="tri"><div><b>Компас</b>Адрианов компасы</div><div><b>Аспан денелері</b>Күн, Темірқазық, Ай</div><div><b>Белгілер</b>жергілікті заттар</div></div>`,
    shot: HERO, labels: 'all',
    setup() { dayDefault(); closeLid(); c.focusLM(null) },
  })

  // ═════════ 2-тарау: компас ═════════════════════════════════════════════════
  const PART_INFO = {
    mushka: '<b>Мушка</b> — корпустағы шығыңқы, «алдыңғы көздеуіш». Көздеу ойығымен бірге көздеу сызығын береді.',
    slit: '<b>Көздеу ойығы</b> — қақпақтағы көздеу құрылғысының ойығы, «артқы көздеуіш».',
    needle: '<b>Магнит тілшесі</b> — жарқырайтын белгісі бар солтүстік ұшы әрқашан солтүстікті көрсетеді.',
    brake: '<b>Тежегіш</b> — компас қолданылмағанда тілшені ұстап тұрады. Жұмыс алдында оны босатады.',
    limb: '<b>Лимб</b> — екі қатар бөлігі бар шкала: градус және бұрышөлшегіш бөліктері.',
  }
  add({
    ch: 1, kick: '2-тарау · Компас', title: 'Адрианов компасы', sub: '6.1-сурет',
    html: `<p>Әскери жағдайда горизонт тараптарын анықтау үшін көбіне <em>Адрианов компасы</em> қолданылады.</p><p>Компастың бөлшектерін бас: мушка, көздеу ойығы, тілше, тежегіш, лимб.</p>`,
    shot: { pos: [4.6, 3.3, 2.8], tgt: [0, 0.7, 0], fov: 34, portrait: { pos: [4.4, 5.4, 4.6], tgt: [0, 0.5, -0.4], fov: 34 } }, labels: 'none',
    setup() {
      dayDefault(); compass.setLid(100); compass.setHeading(0); compass.dyn.braked = false; compass.dyn.ang = 70; compass.dyn.target = 0
      const box = ui.note('Компастың бөлшегін бас.')
      ui.ctlAdd(box)
      c.pick.enabled = true
      c.pick.onPick = part => { if (PART_INFO[part]) { box.set(PART_INFO[part]); c.pulsePart(part) } }
      ui.hint('')
      compassFeat(compass).forEach((f, i) => c.callout('p' + i, { text: f.t, pos: f.pos, dx: f.dx, dy: f.dy, group: 'step' }))
      ui.ctlAdd(ui.button('Айналдырып, жақыннан қарау', () => c.inspect.enter('compass'), 'olive'))
      return { cleanup() { c.pick.enabled = false; ui.hint('') } }
    },
  })
  add({
    ch: 1, kick: '2-тарау · Компас', title: 'Лимб: екі шкала', sub: '6.2-сурет',
    html: `<p>Бағыттың солтүстік бағыттан ауытқуының дәлдігін анықтау үшін екі шкаласы бар лимб қызмет етеді.</p>`,
    shot: { pos: [0.3, 5.3, 2.5], tgt: [0, 0.3, -0.1], fov: 34, portrait: { pos: [0.3, 6.6, 1.9], tgt: [0, 0.3, 0], fov: 36 } }, labels: 'none',
    setup() {
      dayDefault(); compass.setLid(100); compass.setHeading(0); compass.dyn.braked = false; compass.dyn.target = 0
      const info = ui.note('Шкаланы таңда.')
      const show = k => {
        compass.hlInner.material.opacity = k === 'in' ? 0.55 : 0
        compass.hlOuter.material.opacity = k === 'out' ? 0.55 : 0
        info.set(k === 'in'
          ? '<b>Ішкі шкала</b> — градус. Бөлік құны <b>3°</b>, жазулар 15-тен кейін. Градустар сағат тілінің бағытымен 0-ден 360°-қа дейін саналады.'
          : '<b>Сыртқы шкала</b> — мыңдықтағы бұрышөлшегіш бөліктері. Бөлік құны <b>0-50</b> (50 мың), жазулар <b>5-00</b> (500 мың) арқылы. Бұрышөлшегіш бөліктері сағат тіліне қарсы саналады.')
      }
      c.callout('l1', { text: 'Градус шкаласы · 3°', pos: () => compass.body.localToWorld(new THREE.Vector3(0.73, 0.31, -0.73)), dx: 10, dy: -9, group: 'step' })
      c.callout('l2', { text: 'Бұрышөлшегіш · 0-50', pos: () => compass.body.localToWorld(new THREE.Vector3(-0.9, 0.31, -0.9)), dx: -11, dy: -9, group: 'step' })
      ui.ctlAdd(ui.row(ui.button('Градус', () => show('in'), 'olive'), ui.button('Бұрышөлшегіш', () => show('out'), 'olive')))
      ui.ctlAdd(info)
      return { cleanup() { compass.hlInner.material.opacity = 0; compass.hlOuter.material.opacity = 0 } }
    },
  })
  add({
    ch: 1, kick: '2-тарау · Компас', title: 'Компаспен солтүстікті табамыз',
    html: `<ul><li>Көздеу құрылғысының мушкасын шкаланың нөлдік бөлігіне, компасты көлденең күйге қою.</li><li>Тілшенің тежегішін босатып, компасты оның солтүстік ұшы нөлдік санақпен сәйкес келетіндей бұру.</li><li>Компастың қалпын өзгертпей, көздеу ойығы мен мушка арқылы қарап, алыстағы бағдарды белгілеу — ол солтүстік бағытты көрсетеді.</li></ul>`,
    shot: { pos: [8.8, 4.8, 2.2], tgt: [0, 0.8, -2.6], fov: 36, portrait: { pos: [4.6, 5.8, 4.8], tgt: [0, 0.4, -1.2], fov: 36 } }, labels: 'none',
    setup() {
      dayDefault()
      const st = { stage: 0, aligned: false, len: 0 }
      compass.setLid(100); compass.setHeading(58); compass.dyn.braked = true; compass.dyn.ang = 58; compass.dyn.target = 0
      compass.setSight(0, 0)
      const read = ui.readout('Тілше тежегіште тұр')
      const b1 = ui.button('1 · Мушка 0-де, компас көлденең', () => { if (st.stage < 1) { st.stage = 1; sync() } }, 'olive')
      const b2 = ui.button('2 · Тежегішті босат, компасты бұр', () => { if (st.stage === 1) { st.stage = 2; compass.dyn.braked = false; compass.dyn.ang = 58; compass.dyn.vel = 0; sync() } }, 'olive')
      const b3 = ui.button('3 · Ойық пен мушка арқылы көздеу', () => { if (st.stage === 2 && st.aligned) { st.stage = 3; sync() } }, 'olive')
      const demo = ui.button('Көрсету', () => { st.demo = true; if (st.stage < 2) { st.stage = 2; compass.dyn.braked = false } sync() }, 'ghost sm')
      const reset = ui.button('Қайта', () => { st.stage = 0; st.aligned = false; st.demo = false; compass.dyn.braked = true; compass.setHeading(58); compass.dyn.ang = 58; compass.setSight(0, 0); sync() }, 'ghost sm')
      const sync = () => {
        b1.classList.toggle('off', st.stage >= 1)
        b2.classList.toggle('off', st.stage !== 1)
        b3.classList.toggle('off', !(st.stage === 2 && st.aligned))
        c.drag.enabled = st.stage === 2 && !st.demo
        ui.hint(st.stage === 2 && !st.aligned ? 'Компасты бұр: тінтуірмен немесе саусақпен сүйре' : '')
      }
      ui.ctlAdd(b1); ui.ctlAdd(b2); ui.ctlAdd(b3); ui.ctlAdd(ui.row(demo, reset)); ui.ctlAdd(read)
      c.callout('z0', { text: 'Нөлдік белгі (0°)', pos: () => compass.body.localToWorld(new THREE.Vector3(0, 0.32, -1.12)), dx: 3, dy: -10, group: 'step' })
      c.callout('z1', { text: 'Тілшенің солтүстік ұшы', pos: () => compass.needle.localToWorld(new THREE.Vector3(0, 0.06, -0.55)), dx: -11, dy: 9, group: 'step', cls: 'warm' })
      sync()
      return {
        update(dt) {
          if (st.demo && st.stage === 2) {
            const h = norm180(compass.heading)
            compass.setHeading(wrap360(compass.heading - h * Math.min(1, dt * 1.6)))
          }
          const reading = wrap360(compass.dyn.ang - compass.heading)
          const dev = Math.min(reading, 360 - reading)
          if (st.stage >= 2) {
            const ok = dev < 3 && Math.abs(compass.dyn.vel) < 12
            if (ok !== st.aligned) { st.aligned = ok; sync() }
            read.set(ok ? 'Солтүстік ұшы нөлде. <b>Солтүстік табылды</b>' : `Тілше <b>${Math.round(reading)}°</b> белгісінде — компасты 0°-қа дейін бұр`, ok ? 'ok' : '')
          }
          if (st.stage === 3) {
            st.len = Math.min(1, st.len + dt * 0.55)
            compass.setSight(st.len * 17, 0.8)
            read.set('Солтүстіктегі бағдар — <b>«Астана Балет» театры</b>', 'ok')
          } else if (st.len > 0) { st.len = 0; compass.setSight(0, 0) }
        },
        cleanup() { c.drag.enabled = false; compass.setSight(0, 0); compass.dyn.braked = false; compass.setHeading(0); ui.hint('') },
      }
    },
  })
  add({
    ch: 1, kick: '2-тарау · Компас', title: 'Металл және электр желілері',
    html: `<p>Күшті электрмагнит өрістері немесе жақын орналасқан металл заттар тілшені дұрыс қалпынан ауытқытады.</p><p>Сондықтан компаспен бағытты анықтағанда электр беру желілерінен, темір жол төсемінен, жауынгерлік машиналардан және басқа ірі металл заттардан <b>40–50 м</b> қашықтыққа ұзап кету керек.</p>`,
    shot: { pos: [1.4, 6.8, 6.8], tgt: [1.4, 0.4, 0.5], fov: 40 }, labels: 'none',
    setup() {
      dayDefault(); compass.setLid(100); compass.setHeading(0); compass.dyn.braked = false; compass.dyn.target = 0
      const st = { d: 5 }
      const read = ui.readout('')
      const sl = ui.slider({ label: 'ЭБЖ тірегіне дейінгі қашықтық', min: 0, max: 60, step: 1, value: 5, fmt: v => v + ' м', onInput: v => { st.d = v } })
      ui.ctlAdd(sl); ui.ctlAdd(read)
      world.pylon.visible = true
      return {
        update() {
          const d = st.d
          const dev = 68 * Math.exp(-d / 11)
          compass.dyn.target = dev
          const R = lerp(2.1, 4.9, d / 60)
          const p = brg(112, R)
          world.pylon.position.set(p.x, 0, p.z)
          world.pylon.rotation.y = -rad(112)
          const safe = d >= 40
          read.set(safe ? `${d} м қашықтықта тілше дерлік ауытқымайды (${dev.toFixed(1)}°) — <b>жұмыс істеуге болады</b>` : `${d} м қашықтықта тілшені <b>${dev.toFixed(0)}°</b>-қа ауытқытады — әрі ұзап кет`, safe ? 'ok' : 'bad')
        },
        cleanup() { world.pylon.visible = false; compass.dyn.target = 0 },
      }
    },
  })

  // ═════════ 3-тарау: Күн және сағат ═════════════════════════════════════════
  const sunApply = () => {
    const sm = world.sunMarker, rayS = world.rayA
    return t => {
      const s = sunAt(t)
      atmo.setDirect({ sunAlt: s.alt, sunAz: s.az, stars: 0, moonVis: 0 })
      sm.set(s.az, s.alt > -1 ? 1 : 0)
      rayS.userData.set(0, 0, s.az, 2.7, 10.2)
      rayS.material.opacity = s.alt > -1 ? 0.75 : 0
      return s
    }
  }
  add({
    ch: 2, kick: '3-тарау · Күн', title: 'Күн — күндіз', sub: 'Аспан денелері',
    html: `<p>Компас болмаса немесе магнит ауытқулары бар аудандарда горизонт тараптарын аспан денелері бойынша анықтауға болады: күндіз — Күн бойынша, түнде — Темірқазық немесе Ай бойынша.</p><div class="quote">Солтүстік жарты шарда Күн шамамен: 7:00-де — шығыста, 13:00-де — оңтүстікте, 19:00-де — батыста болады.</div>`,
    shot: { pos: [0, 19, 19.5], tgt: [0, 0.5, -0.5], fov: 38 }, labels: 'none',
    setup() {
      closeLid(); c.focusLM(null); sideCallouts()
      const st = { t: 7, play: false }
      const apply = sunApply()
      atmo.dayAt(7, 0.1)
      const read = ui.readout('')
      const upd = t => {
        const s = apply(t)
        const nm = Math.abs(t - 7) < 0.3 ? 'шығыс' : Math.abs(t - 13) < 0.3 ? 'оңтүстік' : Math.abs(t - 19) < 0.3 ? 'батыс' : dirNom(s.az)
        read.set(`<b>${hh(t)}</b> · Күн ${Math.round(s.az)}° азимутта — ${nm}`)
      }
      const sl = ui.slider({ label: 'Уақыт', min: 7, max: 19, step: 0.05, value: 7, fmt: hh, onInput: v => { st.t = v; st.play = false; upd(v) } })
      const play = ui.button('Күн бойы көрсету', () => { st.t = 7; st.play = true }, 'olive')
      ui.ctlAdd(sl); ui.ctlAdd(read); ui.ctlAdd(play)
      upd(7)
      return {
        update(dt) {
          if (st.play) {
            st.t += dt * 0.7
            if (st.t >= 19) { st.t = 19; st.play = false }
            sl.set(st.t); upd(st.t)
          }
        },
        cleanup() { sunMarker.set(0, 0); world.rayA.material.opacity = 0 },
      }
    },
  })
  add({
    ch: 2, kick: '3-тарау · Күн', title: 'Сағатына он бес градус', sub: 'сағат 10-дағы мысал',
    html: `<p>Күннің аспан күмбезі бойымен көрінетін орын ауыстыруы орташа бұрыштық жылдамдықпен — <b>сағатына 15°</b> жүреді.</p><p>Таңғы сағат 10-да түске дейін 3 сағат қалады, демек Күн оңтүстік нүктеге <b>45°</b> (15 × 3) жетпеген және оңтүстік-шығыста тұр. Күн бағытынан оңға 45° бұрыш салып, оңтүстікті табамыз.</p>`,
    shot: { pos: [0, 21, 6], tgt: [0, 0, -0.2], fov: 38 }, labels: 'none',
    setup() {
      closeLid(); c.focusLM(null); sideCallouts()
      const st = { show: false }
      const apply = sunApply()
      apply(10)
      atmo.dayAt(10, 0.1)
      const tag = c.smallLabel('ang', '<div class="box"><div class="name">45° = 15° × 3 сағ.</div></div>', () => brg(157, 4.2, 0.1))
      const read = ui.readout('Таңертең, <b>10:00</b>. «Бұрышты көрсету» батырмасын бас.')
      const wedge = world.wedgeA
      wedge.userData.set(0, 0, 180, -45, 6.2)
      const b = ui.button('Бұрышты көрсету', () => { st.show = true; world.rayB.userData.set(0, 0, 180, 2.7, 10.2); read.set('Күн <b>135°</b>-та, оңтүстік <b>180°</b>-та. Екеуінің арасы — <b>45°</b>.', 'ok') }, 'olive')
      ui.ctlAdd(b); ui.ctlAdd(read)
      return {
        update(dt) {
          const k = st.show ? 1 : 0
          wedge.material.opacity += (k * wedge.userData.maxOpacity - wedge.material.opacity) * Math.min(1, dt * 4)
          world.rayB.material.opacity += (k * 0.8 - world.rayB.material.opacity) * Math.min(1, dt * 4)
          tag.classList.toggle('on', st.show)
        },
        cleanup() { wedge.material.opacity = 0; world.rayB.material.opacity = 0; sunMarker.set(0, 0); world.rayA.material.opacity = 0; c.removeSmallLabel('ang') },
      }
    },
  })
  add({
    ch: 2, kick: '3-тарау · Күн', title: 'Күн және сағат', sub: '6.3-сурет',
    html: `<p>Сағатты көлденең қойып, сағат тілін Күнге бағыттаңыз. Содан кейін сағат тілі мен <b>1</b> цифры (13:00) арасындағы бұрышты ойша тең екіге бөліңіз — алынған түзу <b>оңтүстік</b> бағытты көрсетеді.</p><p><em>13:00-ге дейін тек сол жақ бұрышты, одан кейін тек оң жақ бұрышты бөледі.</em></p>`,
    shot: { pos: [WATCH_POS.x + 0.2, 4.9, WATCH_POS.z + 3.2], tgt: [WATCH_POS.x, 0, WATCH_POS.z - 0.6], fov: 40 }, labels: 'none',
    setup() {
      closeLid(); c.focusLM(null)
      const w = world.watch
      w.group.visible = true
      const st = { t: 10, play: false }
      const cx = WATCH_POS.x, cz = WATCH_POS.z
      const zero = () => new THREE.Vector3()
      const tSun = c.smallLabel('wsun', '<div class="box"><div class="name">Күнге</div></div>', zero)
      const tOne = c.smallLabel('wone', '<div class="box"><div class="name">1 цифры</div></div>', zero)
      const tSouth = c.smallLabel('wsouth', '<div class="box"><div class="name">оңтүстік</div></div>', zero)
      const read = ui.readout('')
      const upd = t => {
        const s = sunAt(t)
        atmo.setDirect({ sunAlt: s.alt, sunAz: s.az, stars: 0, moonVis: 0 })
        const { w0 } = w.setTime(t, s.az)
        const mark = wrap360(w0 + 30)
        let d = ((mark - s.az) % 360 + 360) % 360
        if (t >= 13) d -= 360
        const bis = s.az + d / 2
        world.rayA.userData.set(cx, cz, s.az, 0.5, 3.3)
        world.rayB.userData.set(cx, cz, mark, 0.5, 3.3)
        world.rayC.userData.set(cx, cz, bis, 0.5, 5.6)
        world.wedgeA.userData.set(cx, cz, s.az, d, 1.9)
        world.rayA.material.opacity = 0.9; world.rayB.material.opacity = 0.9; world.rayC.material.opacity = 1
        world.wedgeA.material.opacity = world.wedgeA.userData.maxOpacity
        c.live.set(tSun, () => brg(s.az, 3.6, 0.2).add(new THREE.Vector3(cx, 0, cz)))
        c.live.set(tOne, () => brg(mark, 3.6, 0.2).add(new THREE.Vector3(cx, 0, cz)))
        c.live.set(tSouth, () => brg(bis, 5.8, 0.2).add(new THREE.Vector3(cx, 0, cz)))
        const side = t < 13 ? 'сол жақ' : 'оң жақ'
        read.set(`<b>${hh(t)}</b> · <b>${side}</b> бұрышты (${Math.abs(Math.round(d))}°) тең екіге бөлеміз → оңтүстік бағыты (${Math.round(wrap360(bis))}°)`, 'ok')
      }
      const sl = ui.slider({ label: 'Уақыт', min: 7, max: 19, step: 0.05, value: 10, fmt: hh, onInput: v => { st.t = v; st.play = false; upd(v) } })
      const play = ui.button('Күн бойы көрсету', () => { st.t = 7; st.play = true }, 'olive')
      ui.ctlAdd(sl); ui.ctlAdd(read); ui.ctlAdd(play)
      upd(10)
      tSun.classList.add('on'); tOne.classList.add('on'); tSouth.classList.add('on')
      return {
        update(dt) {
          if (st.play) {
            st.t += dt * 0.7
            if (st.t >= 19) { st.t = 19; st.play = false }
            sl.set(st.t); upd(st.t)
          }
        },
        cleanup() {
          w.group.visible = false
          for (const r of [world.rayA, world.rayB, world.rayC, world.wedgeA]) r.material.opacity = 0
          c.removeSmallLabel('wsun'); c.removeSmallLabel('wone'); c.removeSmallLabel('wsouth')
        },
      }
    },
  })

  // ═════════ 4-тарау: түн ════════════════════════════════════════════════════
  const NIGHT_SHOT = { pos: [0, 2.0, 3.0], tgt: [0, 15, -30], fov: 70 }
  add({
    ch: 3, kick: '4-тарау · Түн', title: 'Түнде — Темірқазық', sub: 'Темірқазық бойынша бағдарлау',
    html: `<p>Темірқазық дерлік қозғалмайды: ол <b>солтүстікті</b> дәл көрсетеді (қателігі 2°-тан аз). Бүкіл жұлдызды аспан оның айналасында айналады.</p><p>Оны аспаннан қалай табуға болады — келесі қадамда.</p>`,
    shot: NIGHT_SHOT, labels: ['N'],
    setup() {
      compass.setLid(0); c.focusLM(null)
      atmo.night({ stars: 1, spin: true }, 2.4)
      compass.glow(1)
      world.sky.setDipper(0); world.sky.setExtension(0, 0); world.sky.setPolaris(0.9)
      c.callout('polaris', { text: 'Темірқазық', tag: 'солтүстікті көрсетеді', pos: () => world.sky.polaris(), dx: 10, dy: -6, group: 'step', cls: 'warm' })
      c.callout('thr', { text: '«Астана Балет» театры', tag: 'солтүстік', pos: () => brg(0, LM_DIST.N, 3.4), dx: 0, dy: -8, group: 'step' })
      c.lines.set('north', () => [world.sky.polaris(), brg(0, LM_DIST.N, 3.2), 'north'])
      return { cleanup() { c.lines.delete('north'); ui.clearLines(); world.sky.setPolaris(0) } }
    },
  })
  add({
    ch: 3, kick: '4-тарау · Түн', title: 'Жетіқарақшы шөмішi', sub: '6.4-сурет',
    html: `<p>Жетіқарақшының «шөмішінің» екі шеткі жұлдызы арқылы ойша жоғары қарай түзу жүргізіліп, оған осы екі жұлдыздың арақашықтығына тең <b>бес кесінді</b> салынады.</p><p>Бесінші кесіндінің соңында <em>Темірқазық</em> тұр.</p>`,
    shot: NIGHT_SHOT, labels: ['N'],
    setup() {
      compass.setLid(0); c.focusLM(null)
      atmo.night({ stars: 1, spin: true }, 0.6)
      compass.glow(1)
      world.sky.setDipper(0); world.sky.setExtension(0, 0); world.sky.setPolaris(0.9)
      const sky = world.sky
      const pairs = [['dubhe', 'merak'], ['merak', 'phecda'], ['phecda', 'megrez'], ['megrez', 'dubhe'], ['megrez', 'alioth'], ['alioth', 'mizar'], ['mizar', 'alkaid']]
      const st = { k: 0, play: false, acc: 0 }
      const read = ui.readout('Салынған кесінділер: <b>0</b> / 5')
      const draw = () => {
        pairs.forEach(([a, b], i) => c.lines.set('d' + i, () => [sky.dipperStar(a), sky.dipperStar(b), 'dip']))
        for (let i = 0; i < 5; i++) {
          if (i < st.k) c.lines.set('e' + i, () => [sky.extPoint(i), sky.extPoint(i + 1), 'ext'])
          else { c.lines.delete('e' + i); ui.removeLine('e' + i) }
          if (i < st.k) c.callout('num' + i, { text: String(i + 1), cls: 'warm num', pos: () => sky.extPoint(i).clone().lerp(sky.extPoint(i + 1), 0.5), dx: 5, dy: 0, group: 'step' })
          else c.removeCallout('num' + i)
        }
        if (st.k >= 5) c.lines.set('north', () => [sky.polaris(), brg(0, LM_DIST.N, 3.2), 'north'])
        else { c.lines.delete('north'); ui.removeLine('north') }
        c.callout('cpol', { text: 'Темірқазық', tag: st.k >= 5 ? 'солтүстік' : '', cls: st.k >= 5 ? 'ok' : '', pos: () => sky.polaris(), dx: 9, dy: -5, group: 'step' })
      }
      const upd = () => {
        read.set(st.k >= 5 ? 'Бес кесінді — <b>Темірқазық</b>. Оның астында — солтүстік.' : `Салынған кесінділер: <b>${st.k}</b> / 5`, st.k >= 5 ? 'ok' : '')
        draw()
      }
      c.callout('cdub', { text: 'Дубхе', tag: 'шеткі жұлдыз', pos: () => sky.dipperStar('dubhe'), dx: 10, dy: -4, group: 'step' })
      c.callout('cmer', { text: 'Мерак', tag: 'шеткі жұлдыз', pos: () => sky.dipperStar('merak'), dx: -9, dy: 6, group: 'step' })
      const b1 = ui.button('Кесінді салу', () => { st.k = Math.min(5, st.k + 1); upd() }, 'olive')
      const b2 = ui.button('Көрсету', () => { st.k = 0; st.play = true; st.acc = 0; upd() }, 'ghost sm')
      const b3 = ui.button('Басынан', () => { st.k = 0; st.play = false; upd() }, 'ghost sm')
      ui.ctlAdd(b1); ui.ctlAdd(ui.row(b2, b3)); ui.ctlAdd(read)
      ui.ctlAdd(ui.button('Айналдырып, жақыннан қарау', () => c.inspect.enter('dipper'), 'ghost'))
      upd()
      return {
        update(dt) {
          if (st.play) {
            st.acc += dt
            if (st.acc > 0.85) { st.acc = 0; st.k++; upd(); if (st.k >= 5) st.play = false }
          }
        },
        cleanup() { world.sky.setPolaris(0); c.lines.clear(); ui.clearLines() },
      }
    },
  })
  add({
    ch: 3, kick: '4-тарау · Түн', title: 'Ай бойынша бағдарлау', sub: 'толған ай',
    html: `<p>Бұлтты түнде Темірқазықты табу қиын, бірақ Ай көрінсе, горизонт тараптарын сол бойынша анықтауға болады. Ең оңайы — толған ай кезінде, Айдың бүкіл диски көрінгенде.</p><p>Ай Күнге қарама-қарсы орналасады, сондықтан <b>19:00</b>-де ол <b>шығыста</b>, <b>1:00</b>-де — <b>оңтүстікте</b>, <b>7:00</b>-де — <b>батыста</b> болады.</p>`,
    shot: { pos: [0, 2.6, 0.6], tgt: [0, 6, 40], fov: 62 }, labels: 'none',
    setup() {
      compass.setLid(0); c.focusLM(null)
      atmo.night({ stars: 0.9, spin: true }, 1.6)
      compass.glow(1)
      const st = { t: 19, play: false }
      c.callout('moon', { text: 'Толған Ай', pos: () => world.sky.moon.position, dx: 9, dy: -7, group: 'step' })
      const read = ui.readout('')
      const moonTgt = m => new THREE.Vector3(Math.sin(rad(m.az)) * 40, 2.6 + 40 * Math.tan(rad(Math.max(m.alt, 2) * 0.62)), -Math.cos(rad(m.az)) * 40)
      const upd = t => {
        const m = moonAt(t)
        atmo.setDirect({ moonAz: m.az, moonAlt: m.alt, moonVis: 1 })
        const nm = Math.abs(t - 19) < 0.4 ? 'шығыс' : Math.abs(t - 25) < 0.4 ? 'оңтүстік' : Math.abs(t - 31) < 0.4 ? 'батыс' : dirNom(m.az)
        read.set(`<b>${hh(t)}</b> · толған Ай ${Math.round(m.az)}° азимутта — ${nm}`)
        const tg = moonTgt(m)
        cam.goto({ pos: [0, 2.6, 0.6], tgt: [tg.x, tg.y, tg.z], fov: 62 }, { dur: 1.0 })
      }
      const sl = ui.slider({ label: 'Уақыт', min: 19, max: 31, step: 0.05, value: 19, fmt: hh, onInput: v => { st.t = v; st.play = false; upd(v) } })
      const play = ui.button('Күн батқаннан таң атқанға дейін', () => { st.t = 19; st.play = true }, 'olive')
      ui.ctlAdd(sl); ui.ctlAdd(read); ui.ctlAdd(play)
      upd(19)
      return {
        update(dt) {
          if (st.play) {
            st.t += dt * 0.9
            if (st.t >= 31) { st.t = 31; st.play = false }
            sl.set(st.t)
            const m = moonAt(st.t)
            atmo.setDirect({ moonAz: m.az, moonAlt: m.alt, moonVis: 1 })
            read.set(`<b>${hh(st.t)}</b> · толған Ай ${Math.round(m.az)}° азимутта`)
            cam.nudge(moonTgt(m), 0.12)
          }
        },
        cleanup() { atmo.setDirect({ moonVis: 0 }) },
      }
    },
  })

  // ═════════ 5-тарау: табиғат ════════════════════════════════════════════════
  add({
    ch: 4, kick: '5-тарау · Табиғат', title: 'Жергілікті заттардың белгілері',
    html: `<p>Компас болмаса және аспан денелері көрінбесе, горизонт тараптарын жергілікті заттардың белгілері бойынша анықтауға болады.</p><p>Үстелдің төрт алаңында — қар мен тастар, ағаштар, құмырсқа илеуі және дала. Әрқайсысынан <b>оңтүстікті</b> тап.</p>`,
    shot: OVERVIEW, labels: 'none',
    setup() { dayDefault(); closeLid() },
  })
  const SPOTS = [
    {
      id: 'snow', title: 'Қардың еруі және мүк бойынша', sub: 'Қар және тастар',
      html: `<p>Заттардың оңтүстік жағы күштірек қызады, сондықтан қар да сол жақтан тезірек ериді. Бұл ерте көктемде және қыстағы жылымықта сайлардың беткейлерінде, ағаш түбіндегі шұңқырларда, тастарға жабысқан қарда жақсы көрінеді.</p><p>Ағаштардың діңдері, тастар, жартас шығыңқылары <b>мүкпен және қынамен</b> солтүстік жағынан қалыңырақ жабылады.</p>`,
      done: 'Қар оңтүстік жағынан еріп кеткен, ал мүк солтүстік жағында өскен.',
    },
    {
      id: 'trees', title: 'Ағаштар бойынша', sub: 'Шайыр және қабық',
      html: `<p>Қылқан жапырақты ағаш діңінің <b>оңтүстік</b> жартысында <b>шайыр</b> көбірек шығады.</p><p>Қайың мен қарағайдың қабығы <b>солтүстік</b> жағынан оңтүстік жағына қарағанда күңгірттеу болады.</p>`,
      done: 'Шайыр — діңнің оңтүстік жартысында, қайыңның күңгірт қабығы — солтүстік жағында.',
    },
    {
      id: 'ants', title: 'Құмырсқа илеуі бойынша', sub: 'Құмырсқалар',
      html: `<p>Құмырсқалар илеуін ағаштың немесе бұтаның <b>оңтүстік</b> жағынан салады және илеудің оңтүстік беткейін солтүстік беткейіне қарағанда <b>жайпақтау</b> етеді.</p>`,
      done: 'Илеудің жайпақ беткейі оңтүстікке, тік беткейі солтүстікке қарайды.',
    },
    {
      id: 'steppe', title: 'Далада бағдарлау', sub: 'Ін, латук, күнбағыс',
      html: `<p>Кемірушілер, әдетте, інінің кіреберісін <b>оңтүстік</b> жағынан жасайды. Дала аралары да оңтүстікке қараған тастарды мекендейді.</p><p>«Компас» өсімдігі — <b>латук</b> құрғақ ашық жерде жапырақтарын жазықтығымен батыс пен шығысқа, ал солтүстік пен оңтүстікке қырымен қаратады.</p><p><b>Күнбағыс</b> таңертең шығысқа, түсте тура оңтүстікке, кешке батысқа қарайды.</p>`,
      done: 'Інің кіреберісі мен аралар — оңтүстікте; латук жапырақтары солтүстік–оңтүстік бағытта қырымен тұр.',
    },
  ]
  for (const sp of SPOTS) {
    const spot = nature.spots[sp.id]
    add({
      ch: 4, kick: '5-тарау · Табиғат', title: sp.title, sub: sp.sub, html: sp.html,
      shot: spotShot(spot, sp.id), labels: 'none',
      setup() {
        dayDefault(); closeLid()
        const st = { done: false }
        natCallouts(sp.id, false)
        const q = ui.note('Мұнда <b>оңтүстік</b> қайсы? Тарапты таңда.')
        const row = document.createElement('div')
        row.className = 'dirs'
        const mk = (t, correct) => {
          const b = ui.button(t, () => {
            if (st.done) return
            if (correct) {
              st.done = true
              b.classList.add('olive')
              spot.arrow.visible = true
              natCallouts(sp.id, true)
              q.set('<b>Дұрыс — оңтүстік.</b> ' + sp.done)
            } else {
              b.classList.add('off')
              q.set('Дәл емес. Белгілерге қарап, қайта көр.')
            }
          }, 'ghost')
          return b
        }
        ;[['Солтүстік', 0], ['Шығыс', 0], ['Оңтүстік', 1], ['Батыс', 0]].forEach(([t, ok]) => row.appendChild(mk(t, ok)))
        ui.ctlAdd(q); ui.ctlAdd(row)
        if (sp.id === 'steppe') {
          const sl = ui.slider({ label: 'Күнбағыс · уақыт', min: 5, max: 22, step: 0.1, value: 10, fmt: hh, onInput: v => nature.setTime(v) })
          nature.setTime(10)
          ui.ctlAdd(sl)
        }
        return { cleanup() { spot.arrow.visible = false } }
      },
    })
  }
  add({
    ch: 4, kick: '5-тарау · Табиғат', title: 'Жадынама', sub: 'белгі → тарап',
    html: `<table class="mem"><tr><td>Қардың еруі</td><td>оңтүстік жағынан тезірек</td></tr><tr><td>Шайыр</td><td>діңнің оңтүстік жартысында</td></tr><tr><td>Құмырсқа илеуі</td><td>оңтүстік беткейі жайпақ</td></tr><tr><td>Қайың, қарағай қабығы</td><td>солтүстік жағы күңгірт</td></tr><tr><td>Мүк, қына</td><td>солтүстік жағынан қалың</td></tr><tr><td>Саршұнақ іні</td><td>кіреберісі оңтүстік жағынан</td></tr><tr><td>Латук</td><td>жапырағы жазықтығымен батыс–шығысқа</td></tr><tr><td>Күнбағыс</td><td>таңертең шығысқа, түсте оңтүстікке, кешке батысқа</td></tr></table>`,
    shot: OVERVIEW, labels: 'none',
    setup() { dayDefault(); closeLid() },
  })

  // ═════════ 6-тарау: баяндама ═══════════════════════════════════════════════
  add({
    ch: 5, kick: '6-тарау · Баяндама', title: 'Өз орнын баяндау',
    html: `<p>Горизонт тараптарын анықтағаннан кейін баяндаушы тікелей жанында тұрған жергілікті затты және горизонт тараптарының бағытын көрсететін жергілікті заттарға (бағдарларға) дейінгі қашықтықты атауы керек.</p><div class="quote">«Орманның шетінде тұрмын: солтүстікте 600 м — оқшау тұрған ғимарат, батыста 300 м — ұялы байланыс мұнарасы, шығыста 200 м — өзеннің иілісі, оңтүстікте 500 м — жолдар қиылысы.»</div>`,
    shot: HERO, labels: 'all',
    setup() { dayDefault(); closeLid(); c.focusLM(null) },
  })
  add({
    ch: 5, kick: '6-тарау · Баяндама', title: 'Баяндаманы құрастыр', sub: 'сен Экспода, компастың ортасында тұрсың',
    html: `<p>Әр тарапта қай бағдар тұрғанын таңда.</p>`,
    shot: HERO, labels: 'all',
    setup() {
      dayDefault(); closeLid(); c.focusLM(null)
      const st = { ok: {} }
      const order = ['N', 'E', 'S', 'W']
      const wrap = document.createElement('div')
      const final = ui.note('', 'report')
      final.style.display = 'none'
      order.forEach(side => {
        const slot = document.createElement('div')
        slot.className = 'slot'
        slot.innerHTML = `<div class="nm">${SIDES[side].word}</div>`
        const opts = ui.options(['N', 'E', 'S', 'W'].sort(() => Math.random() - 0.5).map(id => LMDATA[id].short), (i, b, btns) => {
          const picked = Object.keys(LMDATA).find(k => LMDATA[k].short === b.textContent)
          if (picked === side) {
            b.classList.add('ok')
            btns.forEach(x => x.classList.add('dis'))
            st.ok[side] = true
            c.focusLM(side)
            b.textContent = `${LMDATA[side].short} · ${LMDATA[side].m} м`
            if (order.every(s => st.ok[s])) {
              final.style.display = ''
              final.innerHTML = '«Экспода, Мәңгілік Ел даңғылында тұрмын: ' + order.map(s => `${SIDES[s].word.toLowerCase()} ${LMDATA[s].m} м — ${LMDATA[s].report}`).join(', ') + '.»'
              c.focusLM(null)
            }
          } else {
            b.classList.add('bad')
            setTimeout(() => b.classList.remove('bad'), 400)
          }
        })
        slot.appendChild(opts)
        wrap.appendChild(slot)
      })
      ui.ctlAdd(wrap); ui.ctlAdd(final)
      return { cleanup() { c.focusLM(null) } }
    },
  })

  // ═════════ 7-тарау: тест ═══════════════════════════════════════════════════
  const QUIZ = [
    { q: 'Жергілікті жерде бағдарлану деген не?', a: 'Өз орнын горизонт тараптары мен бағдарларға қатысты анықтау, қажетті бағытты табу және оны жолда ұстана білу', w: ['Навигатор бойынша ең қысқа жолды табу', 'Нысанаға дейінгі қашықтықты өлшеу', 'Жер бедерінің сызбасын салу'] },
    { q: 'Бағдар қандай талаптарға сай болуы тиіс?', a: 'Жергілікті жердің басқа элементтерінен пішіні мен түсі жағынан күрт ерекшеленуі', w: ['Мүмкіндігінше жақын тұруы', 'Қозғалмалы болуы', 'Тек жасанды болуы'] },
    { q: 'Солтүстік жарты шарда Күн сағат 13:00-де қайда болады?', a: 'Оңтүстікте', w: ['Солтүстікте', 'Шығыста', 'Батыста'] },
    { q: 'Компаспен жұмыс істегенде ЭБЖ мен темір жолдан қанша қашықтықта болу керек?', a: '40–50 м', w: ['5–10 м', '1–2 м', '100–200 м'] },
    { q: 'Темірқазықты қалай табады?', a: 'Шөміштің екі шеткі жұлдызынан сондай бес кесінді салады', w: ['Оңтүстіктегі ең жарық жұлдызды табады', 'Шығыстағы көкжиектен іздейді', 'Ай арқылы сызық жүргізеді'] },
    { q: 'Кемірушілер інінің кіреберісін қай жағынан жасайды?', a: 'Оңтүстік жағынан', w: ['Солтүстік жағынан', 'Шығыс жағынан', 'Кез келген жағынан'] },
  ]
  add({
    ch: 6, kick: 'Тексеру', title: 'Өзіңді тексер', sub: '6 сұрақ',
    html: ``,
    shot: HERO, labels: 'all', hideNext: true,
    setup() {
      dayDefault(); closeLid(); c.focusLM(null)
      let i = 0, score = 0
      const box = document.createElement('div')
      box.style.display = 'grid'
      box.style.gap = 'calc(var(--u) * 0.7)'
      ui.ctlAdd(box)
      const render = () => {
        box.innerHTML = ''
        if (i >= QUIZ.length) {
          ui.el.title.textContent = 'Дайын'
          ui.el.sub.textContent = `Нәтиже: ${score} / ${QUIZ.length}`
          ui.el.body.innerHTML = `<p>${score >= 5 ? 'Тамаша — картасыз бағдарлауды білесің.' : score >= 3 ? 'Жақсы. Қателескен тарауларды қайталап шық.' : 'Тарауларды қайталап, қайта көр.'}</p><p>Талқылауға арналған оқулық сұрақтары:</p><ul><li>Жергілікті жерде бағдарлану деген не?</li><li>Таңдалған бағдарлар қандай талаптарға сай болуы тиіс?</li><li>Горизонт тараптары компас, аспан денелері және жергілікті заттар бойынша қалай анықталады?</li></ul>`
          box.appendChild(ui.button('Қайта өту', () => { i = 0; score = 0; ui.el.title.textContent = 'Өзіңді тексер'; ui.el.sub.textContent = '6 сұрақ'; ui.el.body.innerHTML = ''; render() }, 'olive'))
          return
        }
        const Q = QUIZ[i]
        ui.el.body.innerHTML = `<p><b>${i + 1} / ${QUIZ.length}.</b> ${Q.q}</p>`
        const answers = [Q.a, ...Q.w].map((t, k) => ({ t, ok: k === 0 })).sort(() => Math.random() - 0.5)
        const opts = ui.options(answers.map(x => x.t), (k, b, btns) => {
          const ok = answers[k].ok
          btns.forEach(x => x.classList.add('dis'))
          b.classList.add(ok ? 'ok' : 'bad')
          if (!ok) btns[answers.findIndex(x => x.ok)].classList.add('ok')
          if (ok) score++
          box.appendChild(ui.button(i + 1 >= QUIZ.length ? 'Нәтиже →' : 'Әрі қарай →', () => { i++; render() }, 'olive'))
        })
        box.appendChild(opts)
      }
      render()
    },
  })
  return S
}
