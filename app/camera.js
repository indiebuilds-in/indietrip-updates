// Where the dashboard's map looks. It follows the vehicle smoothly; a finger on the map takes over until "Re-centre".
// The Android app has the same in ui/Camera.kt; web/camera-cases.json is checked by both.
// Places are given as [x, y] on a world map one unit wide. Points on the screen count from where the vehicle stands when followed.
const rad = d => d * Math.PI / 180, LOW = 3, HIGH = 19
export const world = (lat, lng) => { const s = Math.sin(rad(lat)); return [lng / 360 + .5, .5 - Math.log((1 + s) / (1 - s)) / 4 / Math.PI] }
export const place = ([x, y]) => [Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180 / Math.PI, (x - .5) * 360]
/** The angle next to `was` that shows `to`, so the map turns the short way round. */
export const turned = (was, to) => was == null ? to : was + ((to - was) % 360 + 540) % 360 - 180
const spin = ([x, y], d) => { const c = Math.cos(rad(d)), s = Math.sin(rad(d)); return [x * c - y * s, x * s + y * c] }
/** Where a place is on the screen. `turn`: the direction that is up. */
export const onScreen = (v, w, tile = 256) => { const k = tile * 2 ** v.zoom; return spin([(w[0] - v.c[0]) * k, (w[1] - v.c[1]) * k], -v.turn) }
/** The view after fingers went from one point to another, `scale` times further apart and `twist` degrees to the right. What was under them stays under them. */
export function moved(v, from, to, scale = 1, twist = 0, tile = 256) {
  const zoom = Math.min(HIGH, Math.max(LOW, v.zoom + Math.log2(scale))), turn = v.turn - twist, a = spin(from, v.turn), b = spin(to, turn), k = tile * 2 ** v.zoom, l = tile * 2 ** zoom
  return { c: [v.c[0] + a[0] / k - b[0] / l, Math.min(1, Math.max(0, v.c[1] + a[1] / k - b[1] / l))], zoom, turn }
}
const mix = (a, b, k) => ({ c: [a.c[0] + (b.c[0] - a.c[0]) * k, a.c[1] + (b.c[1] - a.c[1]) * k], zoom: a.zoom + (b.zoom - a.zoom) * k, turn: a.turn + (b.turn - a.turn) * k, dir: a.dir + (b.dir - a.dir) * k })
const ease = k => 1 - (1 - k) ** 3

export class Camera {
  constructor(tile = 256) { this.tile = tile; this.free = null; this.still = true; this.closer = 0; this.took = 900 }
  /** A new place of the vehicle, about once a second. Standing still the GPS wanders, so the direction only changes while we move. */
  fix(w, heading, kmh, north, auto) {
    this.auto = auto; const zoom = this.near()
    if (this.dir == null || kmh >= 4) this.dir = turned(this.dir, heading ?? 0)
    const g = this.goal, to = { c: w, zoom, turn: turned(g?.turn, north ? 0 : this.dir), dir: this.dir }
    if (g && g.c[0] === w[0] && g.c[1] === w[1] && g.zoom === zoom && g.turn === to.turn && g.dir === to.dir) return
    this.from = !g || Math.hypot(w[0] - g.c[0], w[1] - g.c[1]) > 1e-5 ? to : this.at; this.goal = to; this.start = null; this.took = 900; this.still = false
    if (!this.at) this.at = this.view = to
  }
  near() { return Math.min(HIGH, Math.max(LOW, this.auto + this.closer)) }
  /** The buttons + and −. The map keeps following the vehicle, closer or from further away, unless a finger has moved it. */
  step(by) {
    if (!this.goal) return; if (this.free) return this.zoomAt([0, 0], by)
    const was = this.near(); this.closer += by; if (this.near() === was) { this.closer -= by; return }
    this.from = this.at; this.goal = { ...this.goal, zoom: this.near() }; this.start = null; this.took = 300; this.still = false
  }
  /** The user has changed what the map shows, so "Re-centre" is offered. */
  get own() { return !!this.free || this.closer !== 0 }
  /** A finger is on the map. */
  touch() { this.free = this.pick(this.view); this.soft = this.back = null; this.still = false }
  pick(v) { return { c: v.c, zoom: v.zoom, turn: v.turn } }
  drag(from, to, scale, twist) { this.free = moved(this.free, from, to, scale, twist, this.tile); this.still = false }
  /** Changes the view over `ms`; `f` gives it for a part of the way from 0 to 1. */
  slide(ms, f) { this.soft = { ms, f, start: null }; this.still = false }
  /** Lets go with a speed in points a millisecond: the map rolls out. */
  fling(vx, vy) { const v = this.free, far = 325; if (Math.hypot(vx, vy) > .15) this.slide(1500, k => { const d = far * (1 - Math.exp(-k * 1500 / far)); return moved(v, [0, 0], [vx * d, vy * d], 1, 0, this.tile) }) }
  zoomAt(p, by) { this.touch(); const v = this.free; this.slide(250, k => moved(v, p, p, 2 ** (by * ease(k)), 0, this.tile)) }
  northUp() { const v = this.free, a = turned(0, v.turn); this.slide(300, k => ({ ...v, turn: a * (1 - ease(k)) })) }
  recentre() { if (this.closer) { this.closer = 0; if (this.goal) { this.from = this.at; this.goal = { ...this.goal, zoom: this.near() }; this.start = null; this.took = 300; this.still = false } } if (!this.free) return; this.back = { from: this.free, start: null }; this.free = this.soft = null; this.still = false }
  /** The view for this moment: its place, zoom and direction, and where the vehicle is and points to. */
  frame(now) {
    if (!this.goal) return null
    this.start ??= now; const k = Math.min(1, (now - this.start) / this.took), f = this.at = k >= 1 ? this.goal : mix(this.from, this.goal, k); let v = f, busy = k < 1
    if (this.free) {
      if (this.soft) { this.soft.start ??= now; const j = Math.min(1, (now - this.soft.start) / this.soft.ms); this.free = this.soft.f(j); if (j >= 1) this.soft = null; else busy = true }
      v = this.free
    } else if (this.back) {
      this.back.start ??= now; const j = Math.min(1, (now - this.back.start) / 500), a = this.back.from; if (j >= 1) this.back = null; else { busy = true; v = mix({ ...a, turn: turned(f.turn, a.turn), dir: f.dir }, f, ease(j)) }
    }
    this.still = !busy; return this.view = { c: v.c, zoom: v.zoom, turn: v.turn, car: f.c, dir: f.dir }
  }
}

/** Listens to fingers on `el`. `point` turns an event into a point on the map; `on` hears about every change. */
export function fingers(el, cam, point, on) {
  const down = new Map(); let sum = 0, twisting = false, path = [], tap = null, quick = null
  const both = () => { const l = [...down.values()], n = l.length; return { mid: [l.reduce((a, p) => a + p[0], 0) / n, l.reduce((a, p) => a + p[1], 0) / n], gap: n > 1 ? Math.hypot(l[1][0] - l[0][0], l[1][1] - l[0][1]) : 0, angle: n > 1 ? Math.atan2(l[1][1] - l[0][1], l[1][0] - l[0][0]) * 180 / Math.PI : 0 } }
  const moving = () => path.length === 0
  el.addEventListener('pointerdown', e => {
    if (e.button > 0 || down.size > 1 || !cam.goal) return
    el.setPointerCapture?.(e.pointerId); const p = point(e); down.set(e.pointerId, p); sum = 0; twisting = false; path = []; quick = down.size === 1 ? { p, t: e.timeStamp } : null; if (cam.free) cam.touch()
  })
  el.addEventListener('pointermove', e => {
    if (!down.has(e.pointerId)) return
    const p = point(e); if (quick) { if (Math.hypot(p[0] - quick.p[0], p[1] - quick.p[1]) < 8) return; quick = null; down.set(e.pointerId, p); cam.touch(); on(); return }
    if (moving() && !cam.free) cam.touch()
    const a = both(); down.set(e.pointerId, p); const b = both(); let twist = 0
    // A small twist while pinching isn't meant as one
    if (down.size > 1) { const d = turned(0, b.angle - a.angle); if (twisting) twist = d; else if (Math.abs(sum += d) > 10) twisting = true }
    cam.drag(a.mid, b.mid, a.gap > 0 && b.gap > 0 ? b.gap / a.gap : 1, twist); path.push([e.timeStamp, ...b.mid]); if (path.length > 6) path.shift(); on()
  })
  const up = e => {
    if (!down.delete(e.pointerId)) return
    if (quick && e.type === 'pointerup' && e.timeStamp - quick.t < 300) { if (tap && e.timeStamp - tap.t < 350 && Math.hypot(tap.p[0] - quick.p[0], tap.p[1] - quick.p[1]) < 40) { cam.zoomAt(quick.p, 1); tap = null; on() } else tap = { p: quick.p, t: e.timeStamp } }
    else if (!down.size && path.length > 2 && cam.free) { const a = path[0], b = path.at(-1), ms = b[0] - a[0]; if (ms > 0 && e.timeStamp - b[0] < 60) { cam.fling((b[1] - a[1]) / ms, (b[2] - a[2]) / ms); on() } }
    quick = null; path = []
  }
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up)
  el.addEventListener('wheel', e => { e.preventDefault(); if (!cam.goal) return; const p = point(e); cam.touch(); cam.drag(p, p, 2 ** (-Math.max(-60, Math.min(60, e.deltaY)) / 120), 0); on() }, { passive: false })
}

/** Which lines (lists of places on the world map) pass within `reach` of a place, the nearest first. */
export const nearLines = (lines, [x, y], reach) => lines.map((l, n) => { let best = Infinity; for (let i = 1; i < l.length; i++) { const [a, b] = l[i - 1], dx = l[i][0] - a, dy = l[i][1] - b, long = dx * dx + dy * dy, k = long ? Math.max(0, Math.min(1, ((x - a) * dx + (y - b) * dy) / long)) : 0; best = Math.min(best, Math.hypot(x - a - dx * k, y - b - dy * k)) } return [n, best] }).filter(q => q[1] <= reach).sort((a, b) => a[1] - b[1]).map(q => q[0])
/** What a tap picks: the nearest one, and with another tap the next of those that share the road. */
export const pickLine = (hits, now) => { if (!hits.includes(now)) return hits[0] ?? null; const l = [...hits].sort((a, b) => a - b); return l[(l.indexOf(now) + 1) % l.length] }
