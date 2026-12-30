// The weather outside, moving behind the dials of the dashboard. ui/SkyArt.kt of the Android app draws the same; scene() is tested in both with sky-cases.json.
// Every drop and flake is worked out from its number and the time, so nothing has to be kept from one picture to the next.
const RAIN = { 51: .2, 53: .3, 55: .4, 56: .3, 57: .45, 61: .4, 63: .7, 65: 1, 66: .45, 67: .8, 80: .5, 81: .75, 82: 1, 95: .85, 96: .9, 99: 1 }, SNOW = { 71: .35, 73: .65, 75: 1, 77: .3, 85: .5, 86: 1 }

/** What to draw for a weather report. Amounts go from 0 to 1. Null: nothing is known. */
export function scene(sky) {
  if (!sky) return null
  const c = sky.code, snow = SNOW[c] ?? 0, rain = RAIN[c] ?? (snow || !(sky.wet >= .1) ? 0 : Math.min(1, Math.round((.3 + sky.wet / 4) * 100) / 100)), near = sky.seeing ?? 1e9
  const fog = c === 45 || c === 48 ? near < 200 ? 1 : .7 : near < 1000 && !snow ? .5 : 0, fair = c >= 0 && c <= 2 && !rain && !fog
  return { rain, snow, fog, hail: c === 96 || c === 99, storm: c >= 95, cloud: rain || snow || c === 3 ? 1 : c === 2 ? .5 : 0, sun: fair && sky.day, stars: fair && !sky.day, frost: snow > 0 || [56, 57, 66, 67].includes(c), wind: Math.min(1, Math.round((sky.gust ?? sky.wind ?? 0) / 60 * 100) / 100) }
}

const frac = x => x - Math.floor(x), rnd = (i, k) => frac(Math.sin(i * 12.9898 + k * 78.233) * 43758.5453)
const DARK = { rain: '#b4d2ff', snow: '#ffffff', cloud: '#9fb2dd', fog: '#aebcdc', star: '#ffffff', bolt: '#e6ecff', sun: '#ffc766', strength: 1 }, LIGHT = { rain: '#2f64a8', snow: '#7f9fc9', cloud: '#6f84a8', fog: '#8796b0', star: '#8a96b4', bolt: '#7a63c8', sun: '#ffb02e', strength: 1.15 }
/** Seconds since the last lightning began, below 0 before it. */
export const bolt = t => { const round = Math.floor(t / 9); return t - round * 9 - rnd(round, 7) * 5 }
const puffs = {}
/** A soft round spot, drawn once and then only stretched. */
function puff(color) {
  if (puffs[color]) return puffs[color]
  const c = document.createElement('canvas'), g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 64), n = parseInt(color.slice(1), 16), at = a => `rgba(${n >> 16},${n >> 8 & 255},${n & 255},${a})`; c.width = c.height = 128
  r.addColorStop(0, at(1)); r.addColorStop(.35, at(.62)); r.addColorStop(.7, at(.16)); r.addColorStop(1, at(0)); g.fillStyle = r; g.fillRect(0, 0, 128, 128); return puffs[color] = c
}

/** One picture. t: seconds. o: light, spots (the middles of the dials), r (their radius), lying (how much snow lies, 0 to 1), less (fewer drops on a slow phone), quiet (fainter, where numbers stand in the way). */
export function paint(g, w, h, t, s, { light = false, spots = [], r = 0, lying = 1, less = 1, quiet = 1 } = {}) {
  const k = light ? LIGHT : DARK, power = k.strength * quiet, u = Math.max(.7, h / 360), many = (part, room, top) => Math.min(top, Math.round(part * w * h / (u * u) / room)) * less, spot = (color, x, y, rx, ry, a) => { g.globalAlpha = Math.min(1, a * power); g.drawImage(puff(color), x - rx, y - ry, 2 * rx, 2 * ry) }
  g.save(); g.lineCap = 'round'
  // The dials stay free
  if (spots.length) { g.save(); g.beginPath(); g.rect(0, 0, w, h); for (const [x, y] of spots) { g.moveTo(x + r, y); g.arc(x, y, r, 0, 2 * Math.PI) } g.clip('evenodd') }
  if (s.sun) spot(k.sun, w * .7, -h * .04, h * .95, h * .85, (.62 + .07 * Math.sin(t * .7)) * (1 - s.cloud * .4))
  if (s.stars) { g.fillStyle = k.star; for (let i = 0; i < 60; i++) { g.globalAlpha = (.5 + .5 * rnd(i, 3)) * (.7 + .3 * Math.sin(t * (.6 + rnd(i, 4)) + i)) * (1 - s.cloud * .5); g.beginPath(); g.arc(rnd(i, 1) * w, rnd(i, 2) * h * .8, (.8 + 1.2 * rnd(i, 5)) * u, 0, 7); g.fill() } }
  if (s.cloud) for (let i = 0; i < 8; i++) {
    const wide = h * (.34 + .2 * rnd(i, 1)), x = frac(rnd(i, 2) + i / 8 + t * (.004 + .014 * s.wind)) * (w + 4 * wide) - 2 * wide, y = h * (.01 + .07 * rnd(i, 3))
    for (let j = 0; j < 3; j++) spot(k.cloud, x + (j - 1) * wide * .75, y + (j === 1 ? -.03 : .03) * h, wide * (j === 1 ? .9 : .7), wide * .42, .3 * s.cloud)
  }
  if (s.fog) for (let i = 0; i < 7; i++) { const wide = w * (.34 + .16 * rnd(i, 1)), back = i % 2 ? -1 : 1; spot(k.fog, frac(rnd(i, 2) + i / 7 + back * t * .008) * (w + 2 * wide) - wide, h * (.12 + .13 * i) + Math.sin(t * .2 + i) * h * .02, wide, h * .24, .62 * s.fog) }
  if (s.storm) {
    // One soft light now and then, never a flicker
    const round = Math.floor(t / 9), age = bolt(t)
    if (age > 0 && age < .9) {
      const a = Math.min(1, age / .12) * Math.min(1, (.9 - age) / .6); let x = w * (.36 + .28 * rnd(round, 8)), y = 0; spot(k.bolt, x, h * .1, h * .7, h * .5, .3 * a)
      g.beginPath(); g.moveTo(x, y); for (let i = 1; i <= 7; i++) { x += (rnd(round * 9 + i, 9) - .5) * h * .13; y = h * .075 * i; g.lineTo(x, y) }
      g.strokeStyle = k.bolt; for (const [lw, x] of [[7, .2], [2.2, .95]]) { g.globalAlpha = a * x; g.lineWidth = lw * u; g.stroke() }
    }
  }
  if (s.rain) {
    const slant = .1 + .5 * s.wind, n = many(s.rain, 1500, 270); g.strokeStyle = k.rain
    for (let of = 0; of < 3; of++) {
      const deep = .4 + .3 * of, len = (10 + 18 * deep) * u, tall = h + 2 * len; g.beginPath()
      for (let i = of; i < n; i += 3) { const run = rnd(i, 1) + t * (.9 + .8 * deep + .3 * rnd(i, 2)), y = frac(run) * tall - len, x = rnd(i + 97 * Math.floor(run), 3) * (w + slant * h) - slant * (h - y); g.moveTo(x, y); g.lineTo(x + slant * len, y + len) }
      g.globalAlpha = Math.min(1, (.4 + .2 * of) * power); g.lineWidth = (1 + .5 * of) * u; g.stroke()
    }
    // Rings where drops land on the map
    g.lineWidth = u; for (let i = 0, m = Math.round(40 * s.rain * less); i < m; i++) { const run = rnd(i, 11) + t / (.8 + .5 * rnd(i, 12)), age = frac(run), q = i + 53 * Math.floor(run); g.globalAlpha = (1 - age) * .7 * power; g.beginPath(); g.ellipse(rnd(q, 13) * w, h * (.12 + .86 * rnd(q, 14)), (2 + 9 * age) * u, (1 + 4.5 * age) * u, 0, 0, 7); g.stroke() }
  }
  if (s.hail) { g.fillStyle = k.snow; g.globalAlpha = .9; g.beginPath(); for (let i = 0; i < 26 * less; i++) { const run = rnd(i, 21) + t * (1 + .4 * rnd(i, 22)), y = frac(run) * (h + 10) - 5, x = rnd(i + 71 * Math.floor(run), 23) * w; g.moveTo(x, y); g.arc(x, y, 2 * u, 0, 7) } g.fill() }
  if (s.frost) for (const [x, y] of [[0, 0], [w, 0], [0, h], [w, h]]) spot(k.snow, x, y, h * .42, h * .3, .26)
  if (s.snow) {
    const n = many(s.snow, 1200, 280), slant = .15 + .9 * s.wind; g.fillStyle = k.snow
    for (let of = 0; of < 3; of++) {
      const size = (1.2 + 1.05 * of) * u; g.beginPath()
      for (let i = of; i < n; i += 3) { const run = rnd(i, 1) + t * (.07 + .045 * of + .03 * rnd(i, 2)), y = frac(run) * (h + 12 * u) - 6 * u, x = frac(rnd(i + 97 * Math.floor(run), 3) + slant * y / w + Math.sin(t * (.5 + rnd(i, 4)) + i) * .008) * (w + 12 * u) - 6 * u; g.moveTo(x + size, y); g.arc(x, y, size, 0, 7) }
      g.globalAlpha = Math.min(1, (.6 + .18 * of) * power); g.fill()
    }
    // It lies on the dials and along the lower edge
    const lies = lying * (.45 + .55 * s.snow); g.globalAlpha = .92; g.beginPath(); g.moveTo(0, h); for (let i = 0; i <= 40; i++) g.lineTo(w * i / 40, h - h * .045 * lies * (.65 + .35 * Math.sin(i * .55) + .2 * Math.sin(i * 1.7))); g.lineTo(w, h); g.fill()
    if (spots.length) { g.restore(); g.fillStyle = k.snow; g.globalAlpha = .92 }
    for (const [x, y] of spots) {
      const at = (deg, d) => [x + Math.cos(deg * Math.PI / 180) * d, y + Math.sin(deg * Math.PI / 180) * d]; g.beginPath()
      for (let i = 0; i <= 30; i++) { const e = i / 30; g.lineTo(...at(-148 + 116 * e, r * (1 + .11 * lies * Math.sin(e * Math.PI) ** .6 * (.85 + .15 * Math.sin(i * 1.3))))) }
      for (let i = 30; i >= 0; i--) g.lineTo(...at(-148 + 116 * i / 30, r * .985)); g.fill()
    }
  } else if (spots.length) g.restore()
  g.restore()
}

const calm = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')
/** Shows a scene on a canvas for as long as the canvas is on the page. Call it again with news; the drops go on falling. */
export function play(cv, s, look = {}) {
  const was = cv.sky; cv.sky = { ...was, s, look, since: was?.s && (was.s.snow > 0) === (s?.snow > 0) ? was.since : performance.now(), less: was?.less ?? 1 }; cv.style.display = s ? '' : 'none'
  const me = cv.sky; if (!s) return
  const show = now => {
    const w = cv.clientWidth, h = cv.clientHeight, d = Math.min(devicePixelRatio || 1, 1.5); if (!w || !h) return
    if (cv.width !== Math.round(w * d) || cv.height !== Math.round(h * d)) { cv.width = Math.round(w * d); cv.height = Math.round(h * d) }
    const g = cv.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h); paint(g, w, h, now / 1000 % 36000, me.s, { ...me.look, lying: calm?.matches ? .7 : Math.min(1, .15 + (now - me.since) / 60000), less: me.less })
  }
  cancelAnimationFrame(was?.raf); if (calm?.matches) return show(4000)
  let last = was?.last ?? 0, slow = 0
  const step = now => {
    if (cv.sky !== me || !cv.isConnected) return
    // 30 pictures a second are enough, and a phone that has trouble with them gets fewer drops
    if (now - last > 30) { last = me.last = now; const t = performance.now(); show(now); slow = performance.now() - t > 8 ? slow + 1 : Math.max(0, slow - 1); if (slow > 15 && me.less > .3) { me.less /= 2; slow = 0 } }
    me.raf = requestAnimationFrame(step)
  }; me.raf = requestAnimationFrame(step)
}
/** To try out in the settings: [name, report]. */
export const SAMPLES = [['Rain', 63], ['Snow', 73], ['Thunderstorm', 95], ['Fog', 45], ['Cloudy', 3], ['Clear sky', 0]].map(([n, code]) => [n, { code, day: true, wet: 0, gust: 15 }])
