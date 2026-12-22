// The twelve speedometer faces and the charts, drawn on canvas.
import { U } from './core.js'
export const FACES = [['analog', 'Dial'], ['digital', 'Digital'], ['needle', 'Needle'], ['led', 'LED'], ['halo', 'Halo'], ['tape', 'Tape'], ['half', 'Half moon'], ['bars', 'Rising bars'], ['column', 'Column'], ['orbit', 'Orbit'], ['seven', 'LCD'], ['grid', 'Grid']]
const STROKES = ['1110111', '0010010', '1011101', '1011011', '0111010', '1101011', '1101111', '1010010', '1111111', '1111011']
export function colors() {
  const s = getComputedStyle(document.documentElement), g = n => s.getPropertyValue('--' + n).trim()
  const c = {}; for (const n of ['bg', 'surface', 'surface2', 'border', 'text', 'muted', 'faint', 'accent', 'red', 'amber', 'green']) c[n] = g(n)
  c.fills = [1, 2, 3, 4].map(i => g('f' + i)); c.texts = [c.green, c.accent, c.amber, c.red]; return c
}
/** Sizes the canvas to its box and returns a context in CSS pixels, or null while it is hidden. */
export function prepare(cv, ratio) {
  const w = cv.clientWidth; if (!w) return null
  const h = ratio ? w / ratio : cv.clientHeight, k = Math.min(3, devicePixelRatio || 1)
  if (cv.width !== Math.round(w * k) || cv.height !== Math.round(h * k)) { cv.width = Math.round(w * k); cv.height = Math.round(h * k) }
  if (ratio) cv.style.height = h + 'px'
  const x = cv.getContext('2d'); x.setTransform(k, 0, 0, k, 0, 0); x.clearRect(0, 0, w, h); return { x, w, h }
}
const A0 = 135, SW = 270, rad = d => d * Math.PI / 180
/** "auto" follows the speed; the others stay the same until the limit is passed. Dark theme first, then light. */
export const TINTS = { auto: ['By speed'], blue: ['Blue', '#5aa2ff', '#1f63d6'], violet: ['Violet', '#b08cff', '#6b3fd1'], orange: ['Orange', '#ff9a4d', '#b34e00'], teal: ['Teal', '#45d6c8', '#00766b'], plain: ['Plain', '#edeff0', '#14181b'] }
export const tint = s => TINTS[s.gaugeColor]?.[document.documentElement.dataset.theme === 'light' ? 2 : 1]
export const gaugeMax = (s, type) => { if (s.gaugeMaxKmh) return Math.max(20, Math.round(U.speed(s.gaugeMaxKmh, s) / 20) * 20); const m = { bicycle: 60, truck: 160 }[type] ?? 220; return U.metric(s) ? m : { 60: 40, 160: 100, 220: 140 }[m] }

export function drawFace(cv, style, kmh, s, type, live, ratio) {
  const p = prepare(cv, ratio ?? ({ digital: 1.7, tape: 1.7, needle: 1.25, halo: 1.25, half: 1.7, bars: 1.7, seven: 1.7, grid: 1.7, column: 1.32, orbit: 1.25 }[style] ?? 1.32)); if (!p) return
  const { x, w, h } = p, c = colors(), own = tint(s); if (own) { c.fills = [own, own, own, c.fills[3]]; c.texts = [own, own, own, c.red] }
  const v = U.speed(kmh, s), max = gaugeMax(s, type), z = U.zone(kmh, s.speedLimitKmh)
  const limit = s.alertsOn ? U.speed(s.speedLimitKmh, s) : null, step = max <= 60 ? 10 : max <= 240 ? 20 : 40, frac = Math.min(1, Math.max(0, v / max))
  const fill = c.fills[z], dec = live && s.speedDecimals, K = dec ? .68 : 1, num = !live ? '—' : dec ? v.toFixed(1) : String(Math.round(v)), numC = live ? c.text : c.faint, unit = U.speedUnit(s), lim = limit != null && limit < max ? limit : null
  const at = (cx, cy, r, a) => [cx + r * Math.cos(rad(a)), cy + r * Math.sin(rad(a))]
  const text = (t, px, py, size, col, bold) => { x.font = `${bold ? 700 : 500} ${size}px ui-rounded, system-ui, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = col; x.fillText(t, px, py) }
  const line = (a, b, col, lw, cap = 'butt') => { x.beginPath(); x.moveTo(...a); x.lineTo(...b); x.strokeStyle = col; x.lineWidth = lw; x.lineCap = cap; x.stroke() }
  const arc = (cx, cy, r, from, sweep, col, lw, cap = 'round') => { x.beginPath(); x.arc(cx, cy, r, rad(from), rad(from + sweep)); x.strokeStyle = col; x.lineWidth = lw; x.lineCap = cap; x.stroke() }
  const dot = (q, r, col) => { x.beginPath(); x.arc(q[0], q[1], r, 0, 7); x.fillStyle = col; x.fill() }
  const lit = (i, n) => live && v > .5 && i <= frac * n - .5, zoneAt = f => c.fills[U.zone(U.toKmh(f * max, s), s.speedLimitKmh)]
  const block = (a, b, bw, bh, r, col, edge) => { x.beginPath(); x.roundRect ? x.roundRect(a, b, bw, bh, r) : x.rect(a, b, bw, bh); x.fillStyle = col; x.fill(); if (edge) { x.strokeStyle = edge; x.lineWidth = 1.5; x.stroke() } }
  const open = style === 'analog' || style === 'led' // these two leave a gap at the bottom
  const d = open ? Math.min(w - 12, (h - 12) / .88) : Math.min(w, h) - 12, cx = w / 2, cy = h / 2 + (open ? d * .06 : 0), ang = a => A0 + SW * a / max
  if (style === 'digital') {
    const px = Math.min(w * .5, h * .75); text(num, cx, h * .46, px * K, live ? c.texts[z] : c.faint, true); text(unit, cx, h * .9, px * .14, c.muted)
  } else if (style === 'needle') {
    const r = d * .48; const g = x.createRadialGradient(cx, cy, 0, cx, cy, r); g.addColorStop(0, c.surface2); g.addColorStop(1, c.surface)
    dot([cx, cy], r, g); arc(cx, cy, r, 0, 360, c.border, d * .012)
    if (lim) arc(cx, cy, r * .93, ang(lim), SW - SW * lim / max, c.fills[3], d * .018, 'butt')
    for (let i = 0; i <= max; i += step / 4) { const big = i % step === 0, a = ang(i); line(at(cx, cy, r * (big ? .8 : .85), a), at(cx, cy, r * .9, a), big ? c.text : c.faint, d * (big ? .011 : .005)); if (big) text(String(i), ...at(cx, cy, r * .67, a), d * .05, c.text, true) }
    text(num, cx, cy + r * .6, d * .14 * K, numC, true); text(unit, cx, cy + r * .82, d * .045, c.muted)
    x.save(); x.translate(cx, cy); x.rotate(rad(A0 + SW * frac)); x.beginPath(); x.moveTo(-r * .16, -d * .014); x.lineTo(r * .84, -d * .003); x.lineTo(r * .84, d * .003); x.lineTo(-r * .16, d * .014); x.closePath(); x.fillStyle = live ? fill : c.faint; x.fill(); x.restore()
    dot([cx, cy], d * .036, c.text); dot([cx, cy], d * .016, c.surface)
  } else if (style === 'led') {
    const r = d * .45, n = 44
    for (let i = 0; i < n; i++) { const on = live && v > .5 && i <= frac * n - .5, a = A0 + SW / n * (i + .5), col = c.fills[U.zone(U.toKmh((i + .5) / n * max, s), s.speedLimitKmh)]; if (on) { x.globalAlpha = .22; line(at(cx, cy, r * .8, a), at(cx, cy, r * 1.03, a), col, d * .036, 'round'); x.globalAlpha = 1 } line(at(cx, cy, r * .84, a), at(cx, cy, r, a), on ? col : c.border, d * .019, 'round') }
    if (lim) dot(at(cx, cy, r * 1.08, ang(lim)), d * .011, c.red)
    text(num, cx, cy, d * .32 * K, numC, true); text(unit, cx, cy + d * .2, d * .055, c.muted); text('0', ...at(cx, cy, r * .92, A0 - 12), d * .042, c.muted); text(String(max), ...at(cx, cy, r * .92, A0 + SW + 14), d * .042, c.muted)
  } else if (style === 'halo') {
    const r = d * .42, y = h / 2; arc(cx, y, r, 0, 360, c.border, d * .012)
    if (live && frac > 0) { const sw = 359.9 * frac; for (let k = 3; k; k--) { x.globalAlpha = .08; arc(cx, y, r, -90, sw, fill, d * (.03 + .028 * k)) } const seg = Math.max(1, Math.ceil(sw / 6)); for (let i = 0; i < seg; i++) { x.globalAlpha = .35 + .65 * (i + 1) / seg; arc(cx, y, r, -90 + sw * i / seg, sw / seg + (i < seg - 1 ? .5 : 0), fill, d * .034, 'butt') } x.globalAlpha = 1; const q = at(cx, y, r, -90 + sw); dot(q, d * .034, fill); dot(q, d * .014, c.bg) }
    if (lim) { const a = -90 + 360 * lim / max; line(at(cx, y, r * .88, a), at(cx, y, r * .94, a), c.red, d * .012, 'round') }
    text(num, cx, y - d * .02, d * .36 * K, numC, true); text(unit, cx, y + d * .2, d * .06, c.muted)
  } else if (style === 'tape') {
    text(num, cx, h * .28, Math.min(h * .48, w * .34) * K, live ? c.texts[z] : c.faint, true); text(unit, cx, h * .56, h * .08, c.muted)
    const top = h * .66, band = h * .3, per = w / (step * 3.5), now = live ? v : 0, X = u => cx + (u - now) * per
    x.save(); x.beginPath(); x.roundRect ? x.roundRect(0, top, w, band, h * .05) : x.rect(0, top, w, band); x.fillStyle = c.surface; x.fill(); x.strokeStyle = c.border; x.lineWidth = 1.5; x.stroke(); x.clip()
    if (lim && X(lim) < w) { x.globalAlpha = .16; x.fillStyle = c.red; const f = Math.max(0, X(lim)); x.fillRect(f, top, w - f, band) }
    for (let u = 0; u <= max + step * 4; u += step / 4) { const q = X(u); if (q < 0 || q > w) continue; const big = u % step === 0; x.globalAlpha = Math.min(1, Math.max(0, 1.25 - Math.abs(q - cx) / cx * 1.1)); line([q, top], [q, top + band * (big ? .42 : .24)], big ? c.text : c.faint, w * (big ? .007 : .004)); if (big) text(String(u), q, top + band * .7, h * .085, c.text, true) }
    x.restore(); line([cx, top - h * .03], [cx, top + band * .5], live ? fill : c.faint, w * .014, 'round')
  } else if (style === 'half') {
    const r = Math.min(w * .46, h * .82), y = h / 2 + r * .45, n = 25, slot = 180 / n
    for (let i = 0; i < n; i++) arc(cx, y, r * .9, 180 + slot * i + slot * .12, slot * .76, lit(i, n) ? zoneAt((i + .5) / n) : c.border, r * .17, 'butt')
    if (lim) { const a = 180 + 180 * lim / max; line(at(cx, y, r * .74, a), at(cx, y, r * .8, a), c.red, r * .03, 'round') }
    text(num, cx, y - r * .27, r * .54 * K, numC, true); text(unit, cx, y + r * .05, r * .11, c.muted); text('0', cx - r * .9, y + r * .09, r * .095, c.muted); text(String(max), cx + r * .88, y + r * .09, r * .095, c.muted)
  } else if (style === 'bars') {
    const n = 22, slot = w / n, floor = h * .98
    for (let i = 0; i < n; i++) { const tall = h * (.1 + .42 * (i / (n - 1)) ** 2); block(slot * i + slot * .16, floor - tall, slot * .68, tall, slot * .2, lit(i, n) ? zoneAt((i + .5) / n) : c.border) }
    if (lim) dot([w * lim / max, floor - h * (.1 + .42 * (lim / max) ** 2) - w * .03], w * .009, c.red)
    text(num, w * .4, h * .27, Math.min(h * .5, w * .36) * K, live ? c.texts[z] : c.faint, true); text(unit, w * .4, h * .59, h * .08, c.muted)
  } else if (style === 'column') {
    const u0 = Math.min(w, h * 1.08), left = (w - u0) / 2, bx = left + u0 * .1, bw = u0 * .15, top = h * .05, tall = h * .9
    block(bx, top, bw, tall, bw / 2, c.surface, c.border); if (live && frac > 0) { const full = Math.max(bw, tall * frac); block(bx, top + tall - full, bw, full, bw / 2, fill) }
    for (let u = 0; u <= max; u += step) { const y = top + tall - tall * u / max; line([bx + bw * 1.15, y], [bx + bw * 1.45, y], c.faint, u0 * .005); if (u % (step * 2) === 0) text(String(u), bx + bw * 2, Math.max(h * .05, Math.min(h * .95, y)), u0 * .05, c.muted) }
    if (lim) { const y = top + tall - tall * lim / max; line([bx - bw * .25, y], [bx + bw * 1.25, y], c.red, u0 * .009, 'round') }
    text(num, left + u0 * (dec ? .75 : .71), h * .46, u0 * (dec ? .24 : .29) * K, live ? c.texts[z] : c.faint, true); text(unit, left + u0 * .71, h * .68, u0 * .06, c.muted)
  } else if (style === 'orbit') {
    const r = d * .43, y = h / 2; for (let k = 0; k < 3; k++) { x.globalAlpha = 1 - k * .3; arc(cx, y, r * (1 - k * .1), 0, 360, c.border, d * .006) } x.globalAlpha = 1
    for (let u = 0; u < max; u += step) dot(at(cx, y, r, -90 + 360 * u / max), d * .008, c.faint); if (lim) dot(at(cx, y, r, -90 + 360 * lim / max), d * .014, c.red)
    if (live) { const a = -90 + 359.9 * frac, tail = Math.min(70, 359.9 * frac), n = 14; for (let i = 0; i < n; i++) { x.globalAlpha = .8 * (i + 1) / n; arc(cx, y, r, a - tail + tail * i / n, tail / n + .4, fill, d * .03 * (i + 1) / n, 'butt') } const q = at(cx, y, r, a); x.globalAlpha = .2; dot(q, d * .065, fill); x.globalAlpha = 1; dot(q, d * .036, fill) }
    text(num, cx, y - d * .02, d * .33 * K, numC, true); text(unit, cx, y + d * .18, d * .055, c.muted)
  } else if (style === 'seven') {
    const many = s.speedDecimals ? 4 : 3, dh = Math.min(h * .66, w * (many === 4 ? .34 : .44)), dw = dh * .54, gap = dh * .2, t = dh * .12, y = h * .1, m = y + dh / 2, e = t * .62, on = c.texts[z]; let q = (w - many * dw - (many - 1) * gap) / 2
    const digit = (ch, a) => [[a + e, y, a + dw - e, y], [a, y + e, a, m - e], [a + dw, y + e, a + dw, m - e], [a + e, m, a + dw - e, m], [a, m + e, a, y + dh - e], [a + dw, m + e, a + dw, y + dh - e], [a + e, y + dh, a + dw - e, y + dh]].forEach((l, i) => line([l[0], l[1]], [l[2], l[3]], STROKES[ch]?.[i] === '1' ? on : c.surface2, t, 'round'))
    const [whole, tenth] = live ? num.split('.') : ['', '']; for (const ch of whole.padStart(3).slice(-3)) { digit(ch, q); q += dw + gap } if (many === 4) { dot([q - gap / 2, y + dh], t * .6, live ? on : c.surface2); digit(tenth, q) }
    text(unit, cx, h * .93, h * .09, c.muted)
  } else if (style === 'grid') {
    const cols = 20, rows = 5, cell = w / cols, top = h * .97 - rows * cell
    for (let i = 0; i < cols * rows; i++) { const col = Math.floor(i / rows), row = rows - 1 - i % rows; block(col * cell + cell * .12, top + row * cell + cell * .12, cell * .76, cell * .76, cell * .18, lit(i, cols * rows) ? zoneAt((col + .5) / cols) : c.border) }
    if (lim) line([w * lim / max, top - cell * .5], [w * lim / max, top - cell * .1], c.red, w * .009, 'round')
    text(num, cx, h * .24, Math.min(h * .45, w * .32) * K, live ? c.texts[z] : c.faint, true); text(unit, cx, h * .52, h * .08, c.muted)
  } else {
    const lw = d * .05, r = d / 2 - lw * .6; arc(cx, cy, r, A0, SW, c.border, lw); if (live && frac > 0) arc(cx, cy, r, A0, SW * frac, fill, lw)
    for (let i = 0; i <= max; i += step) { const a = ang(i); line(at(cx, cy, r - lw * 1.4, a), at(cx, cy, r - lw * .9, a), c.faint, d * .005); text(String(i), ...at(cx, cy, r - lw * 2.5, a), d * .048, c.muted) }
    if (lim) { const q = at(cx, cy, r, ang(lim)); dot(q, lw * .42, c.surface); dot(q, lw * .26, c.red) }
    if (live) { const a = A0 + SW * frac; line(at(cx, cy, r - lw * 1.7, a), at(cx, cy, r - lw * .9, a), fill, lw * .32, 'round') }
    text(num, cx, cy + d * .03, d * .29 * K, numC, true); text(unit, cx, cy + d * .21, d * .055, c.muted)
  }
}
const nice = v => { const p = 10 ** Math.floor(Math.log10(v || 1)); return [1, 2, 2.5, 5, 10].map(k => k * p).find(k => k >= v) }
const small = '500 11px system-ui, sans-serif'
/** Line chart over time. `cursor` is an index into `vals`. */
export function lineChart(cv, times, vals, { color, zero = true, unit = '', limit = null, cursor = null }) {
  const p = prepare(cv); if (!p) return
  const { x, w, h } = p, c = colors(), have = vals.filter(v => v != null); if (!have.length) return
  let lo = zero ? 0 : Math.min(...have), hi = Math.max(...have); if (hi - lo < (zero ? 10 : 20)) hi = lo + (zero ? 10 : 20)
  const st = nice((hi - lo) / 3); lo = Math.floor(lo / st) * st; hi = Math.ceil(hi / st) * st
  const L = 34, B = 18, T = 8, t0 = times[0], t1 = times.at(-1) || t0 + 1, X = t => L + (w - L - 4) * (t - t0) / (t1 - t0 || 1), Y = v => T + (h - T - B) * (1 - (v - lo) / (hi - lo))
  x.font = small; x.textBaseline = 'middle'; x.textAlign = 'right'; x.lineWidth = 1
  for (let v = lo; v <= hi + 1e-6; v += st) { x.strokeStyle = c.border; x.beginPath(); x.moveTo(L, Y(v)); x.lineTo(w, Y(v)); x.stroke(); x.fillStyle = c.muted; x.fillText(String(Math.round(v * 10) / 10), L - 6, Y(v)) }
  x.textBaseline = 'alphabetic'; x.textAlign = 'left'; x.fillText('0:00', L, h - 3); x.textAlign = 'right'; x.fillText(U.dur((t1 - t0) / 1000), w - 2, h - 3)
  const every = Math.max(1, Math.floor(vals.length / (w * 2))); x.beginPath(); let pen = false
  for (let i = 0; i < vals.length; i += every) { if (vals[i] == null) { pen = false; continue } pen ? x.lineTo(X(times[i]), Y(vals[i])) : x.moveTo(X(times[i]), Y(vals[i])); pen = true }
  x.strokeStyle = color; x.lineWidth = 2; x.lineJoin = 'round'; x.stroke()
  if (limit != null && limit < hi) { x.setLineDash([5, 4]); x.strokeStyle = c.red; x.lineWidth = 1.5; x.beginPath(); x.moveTo(L, Y(limit)); x.lineTo(w, Y(limit)); x.stroke(); x.setLineDash([]) }
  if (cursor != null && vals[cursor] != null) { const q = X(times[cursor]); x.strokeStyle = c.faint; x.lineWidth = 1; x.beginPath(); x.moveTo(q, T); x.lineTo(q, h - B); x.stroke(); x.fillStyle = color; x.beginPath(); x.arc(q, Y(vals[cursor]), 4.5, 0, 7); x.fill() }
}
export function bars(cv, vals, labels, { fills = null, last = false, fmt = v => v >= 10 ? Math.round(v) : v.toFixed(1) } = {}) {
  const p = prepare(cv); if (!p) return
  const { x, w, h } = p, c = colors(), top = Math.max(...vals, 1e-9), n = vals.length, slot = w / n, bw = Math.min(34, slot * .66), B = 20, T = 18
  x.textAlign = 'center'; x.font = small
  vals.forEach((v, i) => {
    const cx = slot * (i + .5), bh = v > 0 ? Math.max(3, (h - B - T) * v / top) : 2, y = h - B - bh
    x.fillStyle = v <= 0 ? c.border : fills ? fills[i] : last && i === n - 1 ? c.fills[1] : c.faint; x.beginPath(); x.roundRect ? x.roundRect(cx - bw / 2, y, bw, bh, Math.min(4, bh / 2)) : x.rect(cx - bw / 2, y, bw, bh); x.fill()
    x.fillStyle = c.muted; if (labels[i]) x.fillText(labels[i], Math.max(cx, x.measureText(labels[i]).width / 2), h - 5); if (v > 0 && n <= 12) { x.fillStyle = c.text; x.fillText(fmt(v), cx, y - 5) }
  })
}
