// The dashboard for a phone on its side, the replay on the whole screen, saved videos and the numbers of the Speedo tab.
import { T } from './lang.js'
import { U, activeVehicle, haversine } from './core.js'
import * as I from './insights.js'
import { colors, drawFace, lineChart, ratioOf } from './gauge.js'
import { LAMPS, LOW, lampsOn, speedoStat, statNames, tankOf } from './cluster.js'
import { btn, confirmBox, count, data, films, fitButton, gpsState, h, head, icon, iconBtn, makeMap, open, rec, runKm, saveTrip, seg, set, shareFile, sheet, startTrip, stat, tab, toggle, turnOff, zoneRuns } from './app.js'
import { menu, page, put } from './pages.js'

const odo = v => v ? v.odometerKm + runKm(v.id) : 0
const nowOf = () => ({ distance: rec.distance, elapsed: rec.elapsed(), moving: rec.moving, max: rec.max, alt: rec.live.alt, alerts: rec.viol.length, climb: rec.gain, heading: rec.live.heading, g: rec.live.g })
export function numbers(ids) {
  const v = activeVehicle(data), r = nowOf(), c = colors()
  return ids.map(k => speedoStat(k, r, data, v, odo(v))).filter(Boolean).map(([l, x, u, col]) => stat(l, x, u, col && c[col]))
}

// ------------------------------------------------------------------ the dashboard
// auto: it comes when the phone is turned. on: opened with the button. off: closed until the phone is upright or another tab is opened.
let mode = 'auto', box = null, parts = null, clock = 0
const hide = () => { box?.remove(); box = parts = null; clearInterval(clock); document.body.style.overflow = '' }
const sideways = () => innerWidth > innerHeight && innerHeight < 560 && (navigator.maxTouchPoints > 0 || matchMedia('(pointer: coarse)').matches)
/** Fits a face into the space there is. */
function dial(cv, style) { const w = cv.parentNode.clientWidth, H = cv.parentNode.clientHeight, r = ratioOf(style); cv.style.width = Math.floor(Math.min(w, H * r)) + 'px'; return cv }
export function dashSync(leaving) {
  if (leaving && mode !== 'auto') mode = 'auto'
  if (mode === 'off' && !sideways()) mode = 'auto'
  const want = tab === 'speedo' && !leaving && (mode === 'on' || (mode === 'auto' && data.settings.dashTurn && sideways())) && !document.querySelector('dialog')
  if (!want) return box && hide()
  if (!box) { box = h('section.full', { id: 'dash', 'aria-label': 'Dashboard' }); document.body.append(box); document.body.style.overflow = 'hidden'; clearInterval(clock); clock = setInterval(dashPaint, 1000) }
  box.classList.toggle('turned', innerHeight > innerWidth); dashPaint()
}
export const openDash = () => { mode = 'on'; dashSync() }
export function dashPaint() {
  if (!box) return
  const s = data.settings, v = activeVehicle(data), on = gpsState() === 'ok', k = rec.live.kmh, tank = tankOf(data, v, odo(v)), lit = lampsOn(data, v, odo(v), { over: rec.over, gps: gpsState(), recording: rec.status === 'recording' })
  const says = tank ? `~${tank.percent}% · ~${Math.round(U.distVal(tank.km * 1000, s))} ${U.distUnit(s)}` : v?.tankL || v?.tankKg ? 'Fill up once to see it' : 'Tank size not set'
  // Buttons stay in place while they do the same thing, or a tap could be lost between two rounds.
  if (!parts) {
    parts = { lamps: h('div.lit'), face: h('canvas', { role: 'img' }), mid: h('div.middle'), act: h('div'), nums: h('div.grid.large'), under: h('div.under'), was: null }
    box.replaceChildren(h('div.lamps', {}, parts.lamps, iconBtn('x', 'Close the dashboard', () => { mode = sideways() ? 'off' : 'auto'; hide() })), h('div.cluster', {}, h('div.dial', {}, parts.face), h('div.middle', {}, parts.mid, parts.act), parts.nums), parts.under)
  }
  if (parts.was !== rec.status) { parts.was = rec.status; parts.act.replaceChildren(rec.status === 'idle' ? btn('Start trip', startTrip, 'main') : rec.status === 'paused' ? btn('Resume', () => rec.resume(), 'main') : btn('Stop & save', saveTrip, 'stop')) }
  parts.lamps.replaceChildren(...LAMPS.map(([id, t, col, ic]) => h('span' + (lit.has(id) ? '.' + col : ''), lit.has(id) ? { role: 'img', 'aria-label': t } : { 'aria-hidden': 'true' }, icon(ic))))
  parts.mid.replaceChildren(...[h('b.num', {}, U.time(Date.now()), rec.live.heading != null && h('span.accent', {}, '  ' + U.compass(rec.live.heading))), s.alertsOn && h('span.sign', {}, Math.round(U.speed(s.speedLimitKmh, s))), rec.over && h('b.red.small', {}, 'Over the limit')].filter(Boolean))
  parts.nums.replaceChildren(...numbers(['distance', 'time', 'avg', 'max']))
  parts.under.replaceChildren(h('div.tank' + (tank && tank.percent <= LOW ? '.low' : ''), {}, icon('fuel'), h('div.grow', {}, h('div.blocks', { 'aria-hidden': 'true' }, Array.from({ length: 12 }, (_, i) => h('i' + (tank?.percent > 0 && i < Math.max(1, Math.round(tank.percent * .12)) ? '.on' : '')))), h('div.sub', {}, h('span', {}, tank?.kg ? 'CNG' : 'Fuel'), ' ', h('span', {}, says)))),
    h('div', {}, h('b.num', {}, v ? U.odo(odo(v), s) : '—'), h('div.sub.cut', {}, v?.name ?? '')))
  parts.face.setAttribute('aria-label', T(on ? U.spd(k, s) : 'No speed yet')); drawFace(dial(parts.face, s.gaugeStyle), s.gaugeStyle, k, s, v?.type, on, ratioOf(s.gaugeStyle))
}

// ------------------------------------------------------------------ the replay on the whole screen
export function fullReplay(t, more, from, done) {
  const s = data.settings, p = t.points, c = colors(), type = data.vehicles.find(v => v.id === t.vehicleId)?.type, times = p.map(x => x.t), far = [0]; for (let k = 1; k < p.length; k++) far.push(far[k - 1] + haversine(p[k - 1].lat, p[k - 1].lng, p[k].lat, p[k].lng))
  const top = more.g.reduce((a, b) => Math.max(a, Math.abs(b)), .3), alts = p.map(x => x.alt == null ? null : U.metric(s) ? x.alt : x.alt * 3.28084), hasAlt = alts.filter(a => a != null).length > 1
  const map = h('div.map'), face = h('canvas'), dialBox = h('div.dial', {}, face), al = h('canvas.chart'), g = h('b.num'), alt = h('b.num'), driven = h('b.num'), at = h('span.num.sub.keep'), bar = h('i'), scrub = h('input', { type: 'range', min: 0, max: p.length - 1, value: from, 'aria-label': 'Position on the trip' })
  const play = h('button.icon', { type: 'button', 'aria-label': 'Play' }, icon('play')), speeds = h('div'); let i = from, raf = null, speed = 30
  const pick = v => { speed = v; speeds.replaceChildren(seg([[10, '10×'], [30, '30×'], [60, '60×'], [120, '120×']], speed, pick, 'Replay speed')) }; pick(30)
  const halt = () => { cancelAnimationFrame(raf); raf = null; play.replaceChildren(icon('play')); play.setAttribute('aria-label', T('Play')) }
  const close = () => { halt(); removeEventListener('resize', show); L0.remove(); root.remove(); document.body.style.overflow = ''; done(i) }
  const root = h('section.full.cine', { 'aria-label': 'Replay' }, map, h('div', {}, h('div.now', {}, dialBox, h('div', {}, h('span.sub', {}, 'Acceleration'), g, h('span.pull', {}, bar), h('span.sub', {}, 'Altitude'), alt, h('span.sub', {}, 'Driven'), driven)), hasAlt && al), h('div', {}, h('div.row', {}, play, scrub, at, iconBtn('x', 'Close', close)), speeds))
  document.body.append(root); document.body.style.overflow = 'hidden'
  const L0 = makeMap(map), ll = zoneRuns(L0, p, s), spot = L.circleMarker(ll[from], { radius: 9, color: '#fff', weight: 3, fillColor: '#2f6fed', fillOpacity: 1 }).addTo(L0), fit = () => L0.fitBounds(L.latLngBounds(ll).pad(.1), { animate: false, maxZoom: 17 }); fit(); map.append(fitButton(fit))
  const show = () => {
    const a = p[i], x = more.g[i], half = Math.min(1, Math.abs(x) / top) * 50; spot.setLatLng([a.lat, a.lng]); dial(face, s.gaugeStyle); drawFace(face, s.gaugeStyle, a.kmh, s, type, true, ratioOf(s.gaugeStyle)); face.setAttribute('aria-label', U.spd(a.kmh, s))
    g.textContent = (x < 0 ? '−' : '+') + Math.abs(x).toFixed(2) + ' g'; bar.className = x < 0 ? 'back' : ''; bar.style.left = (x < 0 ? 50 - half : 50) + '%'; bar.style.width = half + '%'
    alt.textContent = a.alt == null ? '—' : U.alt(a.alt, s); driven.textContent = U.dist(far[i], s); at.textContent = U.time(a.t); scrub.value = i; if (hasAlt) lineChart(al, times, alts, { color: c.green, zero: false, cursor: i })
  }
  scrub.oninput = () => { halt(); i = +scrub.value; show() }
  play.onclick = () => {
    if (raf) return halt(); if (i >= p.length - 1) i = 0
    play.replaceChildren(icon('pause')); play.setAttribute('aria-label', T('Pause')); let when = p[i].t, last = performance.now()
    const step = n => { when += (n - last) * speed; last = n; while (i < p.length - 1 && p[i + 1].t <= when) i++; show(); if (i >= p.length - 1) return halt(); raf = requestAnimationFrame(step) }; raf = requestAnimationFrame(step)
  }
  addEventListener('resize', show); show(); play.click(); return close
}

// ------------------------------------------------------------------ videos that were made on this phone
export const kindName = k => k === 'top' ? 'Top speed moment' : 'The whole trip'
export function videosPage(root) {
  const box = h('div'), top = h('div'); root.replaceChildren(top, box)
  const show = async () => {
    const l = await films.all().catch(() => []); if (!box.isConnected) return
    top.replaceChildren(head('Trip videos', l.length ? `${count(l.length, 'video')} on this phone, ${Math.max(1, Math.round(l.reduce((a, f) => a + f.blob.size, 0) / 1e6))} MB` : '', () => open(null)))
    if (!l.length) return box.replaceChildren(h('div.panel.muted', {}, 'No videos yet. Open a trip and choose "Make a video" at the bottom. Finished videos are kept here.'))
    box.replaceChildren(...l.map(f => {
      const t = data.trips.find(x => x.id === f.trip), name = t ? I.title(data, t) : f.name
      return h('div.panel.row', {}, h('button.clip', { type: 'button', 'aria-label': 'Play', onclick: () => watch(f, name) }, icon('play')), h('div.grow', {}, h('b', {}, name), h('div.sub', {}, kindName(f.kind)), h('div.sub', {}, U.day(t?.startedAt ?? f.at))),
        iconBtn('share', 'Share', () => send(f)), iconBtn('bin', 'Delete', () => confirmBox('Delete this video?', 'The trip stays. You can make the video again.', 'Delete', () => { films.drop(f.id).then(show) })))
    }))
  }; show()
}
export const send = f => shareFile(f.file, f.blob.type, f.blob)
function watch(f, name) { const url = URL.createObjectURL(f.blob), d = sheet(name, h('video.film', { src: url, controls: true, loop: true, muted: true, autoplay: true, playsInline: true }), { cancel: 'Close' }); turnOff(d, () => URL.revokeObjectURL(url)) }

// ------------------------------------------------------------------ settings and sharing
export function numberSettings(up) {
  const s = data.settings, flip = k => up({ stats: s.stats.includes(k) ? s.stats.filter(x => x !== k) : [...s.stats, k] })
  return [h('div', {}, h('span.label', {}, 'Numbers on the Speedo tab'), h('div.wrap', {}, statNames.map(([k, n]) => { const i = s.stats.indexOf(k); return h('button.chip' + (i < 0 ? '' : '.on'), { type: 'button', 'aria-pressed': String(i >= 0), onclick: () => flip(k) }, i >= 0 && h('span', {}, `${i + 1} `), h('span', {}, n)) })), h('p.sub', {}, 'They appear in the order you tap them. Fuel left needs the tank size of your vehicle and full fill-ups.')),
    h('div', {}, h('span.label', {}, 'Size of the numbers'), seg([[false, 'Normal'], [true, 'Large']], s.statsBig, x => up({ statsBig: x }), 'Size of the numbers')),
    toggle('Dashboard when turned', 'Turn the phone sideways on the Speedo tab for a full-screen dashboard. The button at the top opens it too', s.dashTurn, x => up({ dashTurn: x }))]
}
export async function shareApp() {
  const text = 'indieTrip: a speedometer and trip recorder for your drives.\nAndroid: https://github.com/indiebuilds-in/indietrip-updates\niPhone: https://indiebuilds-in.github.io/indietrip-updates/app/'
  try { if (navigator.share) await navigator.share({ text }); else { await navigator.clipboard.writeText(text); return true } } catch {} return false
}

/** Which old trip is drawn on the live map. */
export const old = { id: null }
export function pickRoute(done) {
  const l = data.trips.filter(t => t.points.length > 1).sort((a, b) => b.startedAt - a.startedAt).slice(0, 60)
  const d = sheet('Show the route of an old trip', h('div', {}, l.length ? l.map(t => menu('road', I.title(data, t), `${U.day(t.startedAt)} · ${U.dist(t.distanceM, data.settings)}`, () => { d.close(); d.remove(); old.id = t.id; done() })) : h('p.muted', {}, 'No trips yet.')))
}
