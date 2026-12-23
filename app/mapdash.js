// The drawing of the night dashboard: a glowing frame, a speed ring, a map in the middle and a ring with a wave.
// The Android app draws the same in ui/MapDash.kt. Everything on it is measured; nothing is made up to fill a place.
export const INK = { back: '#060a19', deep: '#0d1735', line: '#233566', dim: '#7f8fbd', text: '#f2f6ff', blue: '#3f7bff', cyan: '#35d8ff', orange: '#ff9a3d', red: '#ff5a5a', green: '#3fdc97', amber: '#ffc14d' }
/** Where things are, for a box of w × h. The map lies between the rings. */
export function places(w, h) {
  const r = Math.min(h * .37, w * .178), x = r + Math.max(16, h * .075)
  return { r, left: [x, h / 2], right: [w - x, h / 2], map: [x + r * .55, h * .04, w - 2 * x - r * 1.1, h * .92], round: h * .4, pad: 7 }
}
const rad = d => d * Math.PI / 180, FROM = 135, SWEEP = 270

/** The last two minutes of a value, one point a second. */
export class Wave {
  constructor() { this.list = [] }
  add(t, v) { const l = this.list; if (l.length && t - l.at(-1).t < 700) return; if (l.length && t - l.at(-1).t > 15000) l.length = 0; l.push({ t, v }); while (l[0].t < t - 120000) l.shift() }
  /** Takes what the trip already has, so the wave isn't empty when the phone is turned. */
  fill(points, now) { if (!this.list.length) this.list = points.slice(-400).filter(p => p.t > now - 120000 && p.t <= now).map(p => ({ t: p.t, v: p.kmh })) }
}

/** `o`: {speed, text, unit, max, limit, over, live, foot, wave: [{t, v}], now, top, value, label, arc, arcColor, arcText} */
export function drawNight(x, w, h, o) {
  const { r, left, right, map, round, pad } = places(w, h), C = INK
  const arc = (c, R, a, s, col, lw, cap = 'round') => { x.beginPath(); x.arc(c[0], c[1], R, rad(a), rad(a + s)); x.strokeStyle = col; x.lineWidth = lw; x.lineCap = cap; x.stroke() }
  const text = (t, px, py, size, col, bold, room) => { do { x.font = `${bold ? 700 : 500} ${size}px ui-rounded, system-ui, sans-serif`; size *= .92 } while (room && x.measureText(t).width > room && size > 6); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = col; x.fillText(t, px, py) }
  const fade = (a, b, c, d, from, to) => { const g = x.createLinearGradient(a, b, c, d); g.addColorStop(0, from); g.addColorStop(1, to); return g }
  const none = C.back + '00', [mx, my, mw, mh] = map
  // The map fades into the dark on all four sides
  x.fillStyle = fade(mx, 0, mx + mw * .28, 0, C.back, none); x.fillRect(mx - 1, 0, mw * .28, h); x.fillStyle = fade(mx + mw, 0, mx + mw * .72, 0, C.back, none); x.fillRect(mx + mw * .72, 0, mw * .28 + 1, h)
  x.fillStyle = fade(0, my + mh * .1, 0, my + mh * .36, C.back, none); x.fillRect(mx, my + mh * .1, mw, mh * .26); x.fillStyle = C.back; x.fillRect(mx - 1, 0, mw + 2, my + mh * .1 + 1)
  x.fillStyle = fade(0, my + mh * .84, 0, my + mh * .64, C.back, none); x.fillRect(mx, my + mh * .64, mw, mh * .2); x.fillStyle = C.back; x.fillRect(mx - 1, my + mh * .84 - 1, mw + 2, h - my - mh * .84 + 1)
  // The frame
  const frame = () => { x.beginPath(); x.roundRect ? x.roundRect(pad, pad, w - 2 * pad, h - 2 * pad, round) : x.rect(pad, pad, w - 2 * pad, h - 2 * pad) }, edge = x.createLinearGradient(0, 0, w, 0); [C.cyan, C.blue, C.line, C.blue, C.cyan].forEach((c, i) => edge.addColorStop(i / 4, c))
  for (const [lw, a] of [[13, .1], [7, .18], [2, 1]]) { frame(); x.globalAlpha = a; x.strokeStyle = edge; x.lineWidth = lw; x.stroke() } x.globalAlpha = 1
  const ring = c => {
    const g = x.createRadialGradient(c[0], c[1], r * .1, c[0], c[1], r); g.addColorStop(0, C.deep); g.addColorStop(1, C.back); x.beginPath(); x.arc(c[0], c[1], r, 0, 7); x.fillStyle = g; x.fill()
    for (let i = 0; i <= 60; i++) { const a = rad(FROM + SWEEP * i / 60), big = i % 10 === 0, s = r * (big ? .915 : .94); x.beginPath(); x.moveTo(c[0] + s * Math.cos(a), c[1] + s * Math.sin(a)); x.lineTo(c[0] + r * .98 * Math.cos(a), c[1] + r * .98 * Math.sin(a)); x.strokeStyle = big ? C.dim : C.line; x.lineWidth = r * (big ? .016 : .01); x.lineCap = 'butt'; x.stroke() }
  }
  // Speed
  const L = left, frac = Math.max(0, Math.min(1, o.speed / o.max)), hot = o.over; ring(L); arc(L, r * .8, FROM, SWEEP, C.line, r * .085)
  if (o.live && frac > .004) { const g = x.createLinearGradient(L[0] - r, L[1], L[0] + r, L[1]); g.addColorStop(0, hot ? C.red : C.blue); g.addColorStop(1, hot ? C.orange : C.cyan); x.globalAlpha = .22; arc(L, r * .8, FROM, SWEEP * frac, g, r * .17); x.globalAlpha = 1; arc(L, r * .8, FROM, SWEEP * frac, g, r * .085) }
  if (o.limit != null && o.limit < o.max) { arc(L, r * .8, FROM + SWEEP * o.limit / o.max - 1, 2, C.red, r * .16, 'butt'); }
  text(o.text, L[0], L[1] - r * .04, r * .66, o.live ? hot ? C.red : C.text : C.dim, true, r * 1.16); text(o.unit, L[0], L[1] + r * .37, r * .15, C.dim); text(o.foot, L[0], L[1] + r * .8, r * .135, C.dim, false, r * .95)
  // The wave, and what is left in the tank below it
  const R = right, W = r * .68, base = R[1] + r * .4, tall = r * .5, l = o.wave, span = Math.max(30000, l.length ? o.now - l[0].t : 0); ring(R); arc(R, r * .8, 150, 240, C.line, r * .03)
  if (l.length > 1) {
    x.save(); x.beginPath(); x.arc(R[0], R[1], r * .74, 0, 7); x.clip(); const at = p => [R[0] + W - (o.now - p.t) / span * 2 * W, base - Math.max(0, Math.min(1, p.v / o.top)) * tall], path = () => { x.beginPath(); l.forEach((p, i) => { const [a, b] = at(p); if (!i) x.moveTo(a, b); else { const [c, d] = at(l[i - 1]); x.quadraticCurveTo(c, d, (a + c) / 2, (b + d) / 2) } }); x.lineTo(...at(l.at(-1))) }
    path(); x.lineTo(at(l.at(-1))[0], base); x.lineTo(at(l[0])[0], base); x.closePath(); x.fillStyle = fade(0, base - tall, 0, base, C.orange + '99', C.orange + '05'); x.fill()
    path(); x.lineJoin = 'round'; x.strokeStyle = C.orange; x.lineWidth = r * .028; x.stroke(); x.restore()
  }
  x.beginPath(); x.moveTo(R[0] - W, base); x.lineTo(R[0] + W, base); x.strokeStyle = C.line; x.lineWidth = 1; x.stroke()
  text(o.value, R[0], R[1] - r * .34, r * .3, C.text, true, r * 1.1); text(o.label, R[0], R[1] - r * .57, r * .115, C.dim, false, r * .95)
  // The tank runs along the bottom, from left to right
  arc(R, r * .8, 56, 68, C.line, r * .085); if (o.arc > 0) { const s = 68 * Math.min(1, o.arc); arc(R, r * .8, 124 - s, s, C[o.arcColor], r * .085) }
  text(o.arcText, R[0], R[1] + r * .54, r * .13, o.arcColor === 'amber' ? C.amber : C.text, false, r * .95)
}
