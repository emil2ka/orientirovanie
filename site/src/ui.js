import * as THREE from 'three'
import { mkCanvas, rng, noise, fbm } from './util.js'

const $ = s => document.querySelector(s)

function camoDataUrl() {
  const w = 480, h = 96
  const c = mkCanvas(w, h)
  const g = c.getContext('2d')
  g.fillStyle = '#4a5834'
  g.fillRect(0, 0, w, h)
  const n = noise(14)
  const img = g.getImageData(0, 0, w, h)
  const tones = [[0.52, [105, 120, 66]], [0.6, [64, 78, 46]], [0.69, [150, 150, 106]], [0.77, [38, 48, 32]]]
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const v = fbm(n, x / 22, y / 22, 3)
    let col = null
    for (const [t, cc] of tones) if (v > t) col = cc
    if (col) {
      const i = (y * w + x) * 4
      img.data[i] = col[0]; img.data[i + 1] = col[1]; img.data[i + 2] = col[2]
    }
  }
  g.putImageData(img, 0, 0)
  return `url(${c.toDataURL('image/png')})`
}

export function createUI() {
  const el = {
    panel: $('#panel'), kick: $('#p-kick'), title: $('#p-title'), sub: $('#p-sub'), body: $('#p-body'), ctl: $('#p-ctl'),
    dots: $('#p-dots'), prev: $('#p-prev'), next: $('#p-next'), rail: $('#rail'), labels: $('#labels'), lines: $('#lines'),
    inspect: $('#inspect'), iKick: $('#i-kick'), iTitle: $('#i-title'), iBody: $('#i-body'), iCtl: $('#i-ctl'), iBack: $('#i-back'),
    hint: $('#hint'), black: $('#black'), timer: $('#timer'), help: $('#help'), intro: $('#intro'), loader: $('#loader'),
  }
  el.rail.style.setProperty('--camo', camoDataUrl())

  const api = {
    el,
    // ── панель ──────────────────────────────────────────────────────────────
    setPanel({ kick = '', title = '', sub = '', html = '' }) {
      el.kick.textContent = kick
      el.title.textContent = title
      el.sub.textContent = sub
      el.sub.style.display = sub ? '' : 'none'
      el.body.innerHTML = html
      el.ctl.innerHTML = ''
      el.panel.scrollTop = 0
    },
    showPanel(v) {
      el.panel.classList.toggle('hide', !v)
    },
    setDots(total, idx) {
      el.dots.innerHTML = ''
      for (let i = 0; i < total; i++) {
        const d = document.createElement('i')
        if (i < idx) d.className = 'done'
        else if (i === idx) d.className = 'on'
        el.dots.appendChild(d)
      }
    },
    setNav({ prev = true, next = true, nextText = 'Әрі қарай →' }) {
      el.prev.style.visibility = prev ? '' : 'hidden'
      el.next.style.visibility = next ? '' : 'hidden'
      el.next.textContent = nextText
    },
    // ── элементы управления ────────────────────────────────────────────────
    ctlAdd(node) {
      el.ctl.appendChild(node)
      return node
    },
    button(text, fn, cls = '') {
      const b = document.createElement('button')
      b.className = 'btn ' + cls
      b.textContent = text
      b.addEventListener('click', fn)
      return b
    },
    row(...nodes) {
      const r = document.createElement('div')
      r.className = 'row'
      nodes.forEach(n => r.appendChild(n))
      return r
    },
    readout(html = '') {
      const r = document.createElement('div')
      r.className = 'read'
      r.innerHTML = html
      r.set = (h, kind = '') => {
        r.innerHTML = h
        r.className = 'read ' + kind
      }
      return r
    },
    note(html, cls = 'part') {
      const r = document.createElement('div')
      r.className = cls
      r.innerHTML = html
      r.set = h => { r.innerHTML = h }
      return r
    },
    slider({ label, min, max, step = 1, value, fmt = v => v, onInput }) {
      const w = document.createElement('div')
      w.className = 'sl'
      w.innerHTML = `<label><span>${label}</span><b></b></label><input type="range" min="${min}" max="${max}" step="${step}" value="${value}">`
      const inp = w.querySelector('input'), out = w.querySelector('b')
      const upd = () => {
        out.textContent = fmt(parseFloat(inp.value))
      }
      inp.addEventListener('input', () => {
        upd()
        onInput(parseFloat(inp.value))
      })
      upd()
      w.set = v => {
        inp.value = v
        upd()
      }
      w.get = () => parseFloat(inp.value)
      return w
    },
    options(list, onPick, cls = '') {
      const w = document.createElement('div')
      w.className = 'opts ' + cls
      const btns = list.map((o, i) => {
        const b = document.createElement('button')
        b.className = 'opt'
        b.innerHTML = o.html ?? o
        b.addEventListener('click', () => onPick(i, b, btns))
        w.appendChild(b)
        return b
      })
      return w
    },
    // ── рейка глав ──────────────────────────────────────────────────────────
    buildRail(chapters, onPick) {
      el.rail.innerHTML = ''
      chapters.forEach((c, i) => {
        const b = document.createElement('button')
        b.innerHTML = `<span class="n">${i + 1}</span><span class="t">${c.short}</span>`
        b.title = c.title
        b.addEventListener('click', () => onPick(i))
        el.rail.appendChild(b)
      })
    },
    setRail(idx) {
      ;[...el.rail.children].forEach((b, i) => b.classList.toggle('on', i === idx))
    },
    // ── подписи в 3D ────────────────────────────────────────────────────────
    addLabel(id, html, cls = '') {
      const d = document.createElement('div')
      d.className = 'lm ' + cls
      d.dataset.id = id
      d.innerHTML = html
      el.labels.appendChild(d)
      return d
    },
    placeLabel(d, world, camera) {
      const v = world.clone().project(camera)
      const w = window.innerWidth, h = window.innerHeight
      const behind = v.z > 1 || v.z < -1
      // учесть смещение кадра (view offset) — project уже использует projectionMatrix с ним
      const x = (v.x * 0.5 + 0.5) * w, y = (-v.y * 0.5 + 0.5) * h
      d.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, ${d.classList.contains('small') ? '-50%' : '-100%'})`
      d.style.visibility = behind ? 'hidden' : 'visible'
      return { x, y, behind }
    },
    hint(text) {
      el.hint.textContent = text || ''
      el.hint.classList.toggle('on', !!text)
    },
    line(id, cls = '') {
      let l = el.lines.querySelector(`[data-id="${id}"]`)
      if (!l) {
        l = document.createElementNS('http://www.w3.org/2000/svg', 'line')
        l.dataset.id = id
        el.lines.appendChild(l)
      }
      if (l.getAttribute('class') !== cls) l.setAttribute('class', cls)
      return l
    },
    removeLine(id) {
      const l = el.lines.querySelector(`[data-id="${id}"]`)
      if (l) l.remove()
    },
    clearLines() {
      el.lines.querySelectorAll('line').forEach(l => l.remove())
    },
    coEl(text, tag = '', cls = '') {
      const d = document.createElement('div')
      d.className = 'co ' + cls
      d.innerHTML = (tag ? `<small>${tag}</small>` : '') + text
      el.labels.appendChild(d)
      return d
    },
  }
  return api
}
