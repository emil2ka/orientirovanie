import * as THREE from 'three'
import { lerp, sstep } from './util.js'

// Камера летит между кадрами: по дуге вокруг стола, с подъёмом на длинных перелётах
export function createDirector(rc) {
  const camera = rc.camera
  const cur = { pos: new THREE.Vector3(13, 15, 24), tgt: new THREE.Vector3(0, 1, 0), fov: 36, sx: 0, sy: 0 }
  let anim = null
  const mouse = { x: 0, y: 0, ax: 0, ay: 0 }
  const layout = { portrait: false }
  let sway = 1
  const right = new THREE.Vector3(), up = new THREE.Vector3()

  const shiftFor = shot => {
    if (shot.center) return { x: 0, y: 0 }
    return layout.portrait ? { x: 0, y: 0.17 } : layout.small ? { x: 0.19, y: 0 } : { x: 0.13, y: 0 }
  }

  window.addEventListener('pointermove', e => {
    mouse.x = (e.clientX / window.innerWidth - 0.5) * 2
    mouse.y = (e.clientY / window.innerHeight - 0.5) * 2
  })

  const api = {
    cur,
    layout,
    mouseEnabled: true,
    setSway(v) { sway = v },
    busy() { return !!anim },
    goto(shot, { dur = 2.4, lift = 0, instant = false } = {}) {
      if (layout.portrait && shot.portrait) shot = { ...shot, ...shot.portrait }
      const sh = shiftFor(shot)
      const to = { pos: new THREE.Vector3(...shot.pos), tgt: new THREE.Vector3(...shot.tgt), fov: shot.fov || 34, sx: sh.x, sy: sh.y }
      if (instant) {
        cur.pos.copy(to.pos); cur.tgt.copy(to.tgt); cur.fov = to.fov; cur.sx = to.sx; cur.sy = to.sy
        anim = null
        return
      }
      anim = {
        from: { pos: cur.pos.clone(), tgt: cur.tgt.clone(), fov: cur.fov, sx: cur.sx, sy: cur.sy },
        to, t: 0, dur, lift,
      }
    },
    // перенос цели без перелёта (слежение, например за Луной)
    nudge(tgt, k = 0.08) {
      if (anim) return
      cur.tgt.lerp(tgt, k)
    },
    update(dt, time) {
      if (anim) {
        anim.t += dt / anim.dur
        const s = sstep(Math.min(anim.t, 1))
        const { from, to } = anim
        const r0 = Math.hypot(from.pos.x, from.pos.z), r1 = Math.hypot(to.pos.x, to.pos.z)
        if (Math.min(r0, r1) > 6) {
          let a0 = Math.atan2(from.pos.x, from.pos.z), a1 = Math.atan2(to.pos.x, to.pos.z)
          let da = a1 - a0
          while (da > Math.PI) da -= Math.PI * 2
          while (da < -Math.PI) da += Math.PI * 2
          const a = a0 + da * s, r = lerp(r0, r1, s)
          cur.pos.set(Math.sin(a) * r, lerp(from.pos.y, to.pos.y, s), Math.cos(a) * r)
        } else cur.pos.lerpVectors(from.pos, to.pos, s)
        cur.pos.y += anim.lift * Math.sin(Math.PI * s)
        cur.tgt.lerpVectors(from.tgt, to.tgt, s)
        cur.fov = lerp(from.fov, to.fov, s)
        cur.sx = lerp(from.sx, to.sx, s)
        cur.sy = lerp(from.sy, to.sy, s)
        if (anim.t >= 1) anim = null
      }
      mouse.ax += (mouse.x - mouse.ax) * Math.min(1, dt * 2.5)
      mouse.ay += (mouse.y - mouse.ay) * Math.min(1, dt * 2.5)
      camera.position.copy(cur.pos)
      camera.lookAt(cur.tgt)
      camera.updateMatrixWorld()
      if (api.mouseEnabled) {
        right.setFromMatrixColumn(camera.matrixWorld, 0)
        up.setFromMatrixColumn(camera.matrixWorld, 1)
        const d = cur.pos.distanceTo(cur.tgt)
        const k = Math.min(0.045 * d, 1.1)
        camera.position.addScaledVector(right, mouse.ax * k + Math.sin(time * 0.17) * 0.05 * d * 0.1 * sway)
        camera.position.addScaledVector(up, -mouse.ay * k * 0.5 + Math.sin(time * 0.23) * 0.03 * d * 0.1 * sway)
        camera.lookAt(cur.tgt)
      }
      const asp = camera.aspect
      const k = asp < 1.05 ? Math.min(2.2, 1.05 / asp) : 1
      const eff = k === 1 ? cur.fov : Math.min(88, (2 * Math.atan(Math.tan((cur.fov * Math.PI) / 360) * k) * 180) / Math.PI)
      if (Math.abs(camera.fov - eff) > 0.01) camera.fov = eff
      if (Math.abs(rc.view.shiftX - cur.sx) > 1e-4 || Math.abs(rc.view.shiftY - cur.sy) > 1e-4 || camera.userData.dirty !== eff) {
        rc.view.shiftX = cur.sx
        rc.view.shiftY = cur.sy
        camera.userData.dirty = eff
        rc.applyView()
      }
    },
  }
  return api
}
