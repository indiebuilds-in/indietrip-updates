// The drawing of the dashboards with a map in the middle: the speed on the left and a ring with a wave on the right.
// "Car screen" has its own speed ring and colours; "My speedometer" has the face and the colours the user chose.
// The Android app draws the same in ui/MapDash.kt. Everything on it is measured; nothing is made up to fill a place.
export const INK = { back: '#070c22', deep: '#101c46', line: '#26397a', dim: '#7f8fbd', text: '#f2f6ff', blue: '#3f7bff', cyan: '#35d8ff', orange: '#ff9a3d', red: '#ff5a5a', green: '#3fdc97', amber: '#ffc14d' }
/** Where things are on a screen of w × h. The map fills all of it; the rings stay `safe` away from the sides, where the camera may be.
 *  `car` is where the vehicle stands, a little low so more of the way ahead shows. `between`: the width between the two rings at a height.
 *  `keys`: the buttons +, − and north, along the edge of the right ring. `slim`: the width between them and the same on the left. `back`: the left end of "Re-centre". */
export function places(w, h, safe = 0) {
  const r = Math.min(h * .31, (w - 2 * safe) * .155), x = safe + 8 + r, car = [w / 2, h * .6], between = y => w - 2 * (x + Math.sqrt(Math.max(0, r * r - (y - h / 2) ** 2)))
  return { r, left: [x, h / 2], right: [w - x, h / 2], car, between, keys: [-24, 24, 72].map(d => [w - x - Math.sqrt((r + 27) ** 2 - d * d), h / 2 + d]), back: [x + Math.sqrt((r + 6) ** 2 - 2500), h / 2 + 72], slim: w - 2 * (x + r + 52) }
}
const rad = d => d * Math.PI / 180, FROM = 135, SWEEP = 270

/** The last two minutes of a value, one point a second. */
export class Wave {
  constructor() { this.list = [] }
  add(t, v) { const l = this.list; if (l.length && t - l.at(-1).t < 700) return; if (l.length && t - l.at(-1).t > 15000) l.length = 0; l.push({ t, v }); while (l[0].t < t - 120000) l.shift() }
  /** Takes what the trip already has, so the wave isn't empty when the phone is turned. */
  fill(points, now) { if (!this.list.length) this.list = points.slice(-400).filter(p => p.t > now - 120000 && p.t <= now).map(p => ({ t: p.t, v: p.kmh })) }
}

/** `o`: {ink, mine, speed, text, unit, max, limit, over, live, foot, wave: [{t, v}], now, top, value, label, arc, arcColor, arcText} */
export function drawNight(x, w, h, o) {
  const { r, left, right } = places(w, h, o.safe), C = o.ink ?? INK
  const arc = (c, R, a, s, col, lw, cap = 'round') => { x.beginPath(); x.arc(c[0], c[1], R, rad(a), rad(a + s)); x.strokeStyle = col; x.lineWidth = lw; x.lineCap = cap; x.stroke() }
  const text = (t, px, py, size, col, bold, room) => { do { x.font = `${bold ? 700 : 500} ${size}px ui-rounded, system-ui, sans-serif`; size *= .92 } while (room && x.measureText(t).width > room && size > 6); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = col; x.fillText(t, px, py) }
  const fade = (a, b, c, d, from, to) => { const g = x.createLinearGradient(a, b, c, d); g.addColorStop(0, from); g.addColorStop(1, to); return g }
  const none = C.back + '00'
  // Dark at the top and the bottom, where the numbers stand
  x.fillStyle = fade(0, h * .08, 0, h * .28, C.back + 'f0', none); x.fillRect(0, 0, w, h * .28); x.fillStyle = fade(0, h * .94, 0, h * .74, C.back + 'e8', none); x.fillRect(0, h * .74, w, h * .26)
  const disc = c => { const s = x.createRadialGradient(c[0], c[1], r * .9, c[0], c[1], r * 1.22); s.addColorStop(0, C.back + 'd0'); s.addColorStop(1, none); x.beginPath(); x.arc(c[0], c[1], r * 1.22, 0, 7); x.fillStyle = s; x.fill(); const g = x.createRadialGradient(c[0], c[1], r * .1, c[0], c[1], r); g.addColorStop(0, C.deep); g.addColorStop(1, C.back); x.beginPath(); x.arc(c[0], c[1], r, 0, 7); x.fillStyle = g; x.fill() }
  const at = (c, R, a) => [c[0] + R * Math.cos(rad(a)), c[1] + R * Math.sin(rad(a))], tick = (c, a, from, to, col, lw) => { x.beginPath(); x.moveTo(...at(c, from, a)); x.lineTo(...at(c, to, a)); x.strokeStyle = col; x.lineWidth = lw; x.lineCap = 'butt'; x.stroke() }
  /** A thin bright line around a ring, with a soft glow. */
  const rim = (c, a, b) => { const g = fade(c[0] - r, c[1] + r, c[0] + r, c[1] - r, a, b); for (const [lw, k] of [[.09, .12], [.045, .25], [.014, 1]]) { x.globalAlpha = k; arc(c, r * .965, 0, 359.99, g, r * lw) } x.globalAlpha = 1 }
  // Speed: a scale with its numbers, the arc inside it, and the number in the middle. `mine`: the user's own speedometer is there instead.
  const L = left, hot = o.over; disc(L)
  if (!o.mine) {
    const frac = Math.max(0, Math.min(1, o.speed / o.max)), step = [5, 10, 20, 25, 40, 50].find(s => o.max / s <= 12) ?? 50, A = v => FROM + SWEEP * v / o.max; rim(L, C.cyan, C.blue)
    for (let v = 0; v <= o.max + .01; v += step / 4) { const big = Math.abs(v / step - Math.round(v / step)) < .01, on = o.live && v <= o.speed; tick(L, A(v), r * (big ? .79 : .83), r * .89, big ? on ? C.cyan : C.text : on ? C.blue : C.line, r * (big ? .02 : .013)); if (big) text(String(Math.round(v)), ...at(L, r * .685, A(v)), r * .105, on ? C.text : C.dim, on) }
    arc(L, r * .54, FROM, SWEEP, C.line, r * .075); arc(L, r * .47, 0, 359.99, C.line, 1)
    if (o.live && frac > .004) { const g = fade(L[0] - r * .6, L[1], L[0] + r * .6, L[1], hot ? C.red : C.cyan, hot ? C.orange : C.blue); x.globalAlpha = .25; arc(L, r * .54, FROM, SWEEP * frac, g, r * .16); x.globalAlpha = 1; arc(L, r * .54, FROM, SWEEP * frac, g, r * .075) }
    if (o.limit != null && o.limit <= o.max) tick(L, A(o.limit), r * .77, r * .93, C.red, r * .035)
    text(o.unit, L[0], L[1] - r * .25, r * .12, C.dim, true); text(o.text, L[0], L[1] + r * .04, r * .44, o.live ? hot ? C.red : C.text : C.dim, true, r * .8); text(o.foot, L[0], L[1] + r * .74, r * .13, C.dim, false, r * .72)
  }
  // The wave from edge to edge, and what is left in the tank below it
  const R = right, W = r * .955, base = R[1] + r * .3, tall = r * .52, l = o.wave, span = Math.max(30000, l.length ? o.now - l[0].t : 0); disc(R)
  for (let i = 0; i < 24; i++) if (i % 6 !== 0 && (i < 4 || i > 8)) tick(R, i * 15, r * .84, r * .9, C.line, r * .013)
  x.save(); x.beginPath(); x.arc(R[0], R[1], r * .955, 0, 7); x.clip()
  if (l.length > 1) {
    const at = p => [R[0] + W - (o.now - p.t) / span * 2 * W, base - Math.max(0, Math.min(1, p.v / o.top)) * tall], path = () => { x.beginPath(); l.forEach((p, i) => { const [a, b] = at(p); if (!i) x.moveTo(a, b); else { const [c, d] = at(l[i - 1]); x.quadraticCurveTo(c, d, (a + c) / 2, (b + d) / 2) } }); x.lineTo(...at(l.at(-1))) }
    path(); x.lineTo(at(l.at(-1))[0], base); x.lineTo(at(l[0])[0], base); x.closePath(); x.fillStyle = fade(0, base - tall, 0, base, C.orange + 'b0', C.orange + '08'); x.fill()
    path(); x.lineJoin = 'round'; x.strokeStyle = C.orange; x.globalAlpha = .25; x.lineWidth = r * .07; x.stroke(); x.globalAlpha = 1; x.lineWidth = r * .024; x.stroke()
  }
  x.setLineDash([r * .07, r * .06]); x.beginPath(); x.moveTo(R[0] - W, base - tall / 2); x.lineTo(R[0] + W, base - tall / 2); x.strokeStyle = C.dim + '70'; x.lineWidth = 1; x.stroke(); x.setLineDash([])
  x.beginPath(); x.moveTo(R[0] - W, base); x.lineTo(R[0] + W, base); x.strokeStyle = C.line; x.lineWidth = 1; x.stroke(); x.restore(); if (o.mine) arc(R, r * .965, 0, 359.99, C.line, r * .03); else rim(R, C.blue, C.cyan)
  text(o.value, R[0], R[1] - r * .4, r * .25, C.text, true, r * 1.1); text(o.label, R[0], R[1] - r * .62, r * .115, C.dim, false, r * .95)
  // The tank runs along the bottom, from left to right
  arc(R, r * .78, 56, 68, C.line, r * .05); if (o.arc > 0) { const s = 68 * Math.min(1, o.arc); arc(R, r * .78, 124 - s, s, C[o.arcColor], r * .05) }
  // The second tank: a thin line below the first
  if (o.arc2 != null) { arc(R, r * .868, 56, 68, C.line, r * .028); if (o.arc2 > 0) { const s = 68 * Math.min(1, o.arc2); arc(R, r * .868, 124 - s, s, C.blue, r * .028) } }
  if (o.second) text(o.second, R[0], R[1] + r * .58, r * .115, C.dim, false, r * .92)
  text(o.arcText, R[0], R[1] + r * (o.second ? .42 : .53), r * .135, o.arcColor === 'amber' ? C.amber : C.text, false, r * 1.3)
}
