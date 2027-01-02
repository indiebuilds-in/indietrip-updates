// The dashboard for a phone on its side, the replay on the whole screen, saved videos and the numbers of the Speedo tab.
import { T } from './lang.js'
import { U, haversine } from './core.js'
import * as I from './insights.js'
import { colors, drawFace, gaugeMax, lineChart, prepare, ratioOf } from './gauge.js'
import { Camera, fingers, onScreen, place, world } from './camera.js'
import { INK, drawNight, places, Wave } from './mapdash.js'
import { LAMPS, LOW, lampsOn, speedoStat, statNames, tanksOf } from './cluster.js'
import { keep, left, onGas, usual } from './fuel.js'
import { btn, confirmBox, count, data, field, films, number, fitButton, gpsState, h, head, icon, iconBtn, makeMap, open, rec, runKm, saveTrip, seg, set, shareFile, sheet, startTrip, stat, store, tab, toast, toggle, turnOff, zoneRuns, go, guide, placeNow, sayPlace, turnVoice } from './app.js'
import { menu, page, put } from './pages.js'
import { ahead, coast, placeOn, rest as ways } from './guide.js'
import { glide } from './motion.js'
import { CAR, GREY, tintedTiles } from './tiles.js'
import { nextTurn, turnIcon } from './ride.js'
import { scaleOf } from './sky.js'
import { signOf, signs, skyNow, skyShort } from './skyview.js'
import { SAMPLES, play, scene } from './skyart.js'
import { wordsOf } from './where.js'

const odo = v => v ? v.odometerKm + runKm(v.id) : 0
const nowOf = () => ({ distance: rec.distance, elapsed: rec.elapsed(), moving: rec.moving, max: rec.max, alt: rec.live.alt, alerts: rec.viol.length, climb: rec.gain, heading: rec.live.heading, g: rec.live.g, ...skyNow() })
export function numbers(ids, ink) {
  const v = rec.vehicle, r = nowOf(), c = ink ? { red: ink.red, amber: ink.amber } : colors()
  return ids.map(k => speedoStat(k, r, data, v, odo(v))).filter(Boolean).map(([l, x, u, col]) => stat(l, x, u, col && c[col]))
}

// ------------------------------------------------------------------ the dashboard
// auto: it comes when the phone is turned. on: opened with the button. off: closed until the screen is upright again. A car screen never is, and its user wants the tabs.
let mode = 'auto', box = null, parts = null, clock = 0
const wave = new Wave()
const hide = () => { parts?.drop?.(); box?.remove(); box = parts = null; clearInterval(clock); document.body.style.overflow = '' }
// Phones, tablets and car screens. A computer with a mouse keeps the page with the tabs.
const sideways = () => innerWidth > innerHeight && (matchMedia('(pointer: coarse)').matches || (innerHeight < 560 && navigator.maxTouchPoints > 0))
/** Fits a face into the space there is. */
function dial(cv, style) { const w = cv.parentNode.clientWidth, H = cv.parentNode.clientHeight, r = ratioOf(style); cv.style.width = Math.floor(Math.min(w, H * r)) + 'px'; return cv }
export const dashOpen = () => !!box
export function dashSync(leaving) {
  if (leaving && mode === 'on') mode = 'auto'
  if (mode === 'off' && !sideways()) mode = 'auto'
  const want = tab === 'speedo' && !leaving && (mode === 'on' || (mode === 'auto' && data.settings.dashTurn && sideways())) && !document.querySelector('dialog')
  if (!want) return box && hide()
  if (!box) { box = h('section.full', { id: 'dash', 'aria-label': 'Dashboard' }); document.body.append(box); document.body.style.overflow = 'hidden'; clearInterval(clock); clock = setInterval(dashPaint, 1000) }
  box.classList.toggle('turned', innerHeight > innerWidth); dashPaint()
}
const tankSays = (t, s) => !t ? T('Tap to set fuel level') : `~${t.percent}%` + (t.km == null ? '' : ` · ~${Math.round(U.distVal(t.km * 1000, s))} ${U.distUnit(s)}`), fuelName = (t, gas) => T(gas ? 'CNG' : t.two ? 'Petrol' : 'Fuel')
/** The words for the tank in use, and for the second one when something is known about it. */
export const tankLines = (t, s) => [(t.now || t.two ? fuelName(t, t.gas) + ' ' : '') + tankSays(t.now, s), t.other && `${fuelName(t, !t.gas)} ${tankSays(t.other, s)}`].filter(Boolean)
/** The user turned the switch of the kit: from here the other tank goes down. */
export const runOn = gas => { const v = rec.vehicle; store.update(d => { d.vehicles = d.vehicles.map(x => x.id === v.id ? { ...keep(d.fuel.filter(f => f.vehicleId === x.id), x, odo(x)), onPetrol: !gas } : x) }); dashPaint() }
const fuelSwitch = t => { const b = h('button.swap', { type: 'button', 'aria-label': t.gas ? 'Running on CNG' : 'Running on petrol', title: t.gas ? 'Change to petrol' : 'Change to CNG', onclick: e => { e.stopPropagation(); runOn(!t.gas) } }, icon('swap'), h('span', {}, t.gas ? 'CNG' : 'Petrol')); return b }
/** What the fuel gauge in the vehicle shows now. With it, the size of the tank and the mileage, the app counts down from there; no full tank is needed. */
export function fuelSheet() {
  const s = data.settings, v = rec.vehicle; if (!v) return
  const fills = data.fuel.filter(f => f.vehicleId === v.id), now = odo(v), gal = U.metric(s) ? 1 : 3.78541, small = x => x ? String(+x.toFixed(1)) : '', num = { inputMode: 'decimal' }
  let kg = onGas(v, fills) || !fills.length && !v.levelL && !v.gauge && !v.onPetrol, f, size, per; const kinds = h('div'), rest = h('div.row.top'), says = h('b.num'), level = h('input', { type: 'range', min: 0, max: 100, 'aria-label': 'Fuel level', oninput: () => { says.textContent = level.value + '%' } })
  const show = k => {
    kg = k; f = []; const l = left(fills, v, now, kg); level.value = l ? Math.round(l.amount / l.tank * 100) : 50; says.textContent = level.value + '%'; size = kg ? v.tankKg : v.tankL / gal; per = usual(fills, v, kg); per &&= U.perAmount(per, s, kg); kinds.replaceChildren(seg([[true, 'CNG'], [false, 'Petrol or diesel']], kg, show, 'Fuel type'))
    rest.replaceChildren(field(kg ? 'CNG cylinder (kg)' : `Fuel tank (${U.metric(s) ? 'L' : 'gal'})`, { ...num, value: small(size) }, f), field(`Mileage (${U.economyUnit(s, kg)})`, { ...num, value: small(per) }, f))
  }
  show(kg)
  sheet('Fuel level', h('div.stack', {}, kinds, h('div.row', {}, h('span.grow', {}, 'The gauge shows'), says), level, rest, h('p.sub', {}, 'Set it to what the gauge in your vehicle shows. From there the app counts down with every kilometre, until you fill up or set it again.')), { save: () => {
    const [a, b] = f.map(number); if (!(a > 0 && b > 0)) return 'Enter the tank size and the mileage'
    // What wasn't changed keeps its exact value
    const size0 = kg ? v.tankKg : v.tankL, big = f[0].value === small(size) ? size0 : kg ? a : a * gal, at = Date.now(), n = { [kg ? 'tankKg' : 'tankL']: big, [kg ? 'levelKg' : 'levelL']: { amount: big * level.value / 100, km: now, at } }; if (f[1].value !== small(per)) n[kg ? 'perKg' : 'perL'] = U.perAmount(b, s, kg, true)
    store.update(d => { d.vehicles = d.vehicles.map(x => x.id === v.id ? { ...keep(fills, x, now, at), ...n } : x) }); dashPaint()
  } })
}
const shut = () => iconBtn('x', 'Close the dashboard', () => { mode = sideways() ? 'off' : 'auto'; hide() })
export const DASHES = [['map', 'Car screen'], ['mine', 'My speedometer'], ['dials', 'Two dials']]
const change = () => { const i = DASHES.findIndex(d => d[0] === data.settings.dashStyle), b = iconBtn('speedo', 'Change the dashboard', () => { const n = DASHES[(i + 1) % 3]; set({ dashStyle: n[0] }); toast(n[1]) }); b.classList.add('other'); return b }
const action = () => { if (parts.was !== rec.status) { parts.was = rec.status; parts.act.replaceChildren(rec.status === 'idle' ? btn('Start trip', startTrip, 'main') : rec.status === 'paused' ? btn('Resume', () => rec.resume(), 'main') : btn('Stop & save', saveTrip, 'stop')) } }

/** Shows the map as the camera sees it, picture after picture until nothing moves any more. */
function film() {
  if (parts.raf || !parts.L) return
  const mine = parts, step = t => {
    mine.raf = 0; if (parts !== mine || !mine.L) return
    const v = mine.cam.frame(t); if (!v) return
    const m = mine.L, [x, y] = onScreen(v, v.car), free = !!mine.cam.free, north = data.settings.dashNorth
    m._move(L.latLng(place(v.c)), v.zoom, { pinch: true, round: false })
    // Roads and lines outside the picture are only drawn now and then
    if (mine.cam.still || t - (mine.drawn ?? 0) > 300) { mine.drawn = t; m._moveEnd(true) }
    mine.map.style.transform = `rotate(${-v.turn}deg)`; mine.car.style.transform = `translate(${mine.spot[0] + x}px, ${mine.spot[1] + y}px)`; mine.car.firstChild.style.transform = `rotate(${v.dir - v.turn}deg)`; mine.north.firstChild.style.transform = `rotate(${-v.turn}deg)`
    mine.north.classList.toggle('on', !free && north); mine.north.setAttribute('aria-label', T(free ? 'Put north at the top' : north ? 'North is up. Turn the map the way you drive' : 'The way you drive is up. Put north at the top')); mine.centre.classList.toggle('on', mine.cam.own)
    if (!mine.cam.still) mine.raf = requestAnimationFrame(step)
  }; mine.raf = requestAnimationFrame(step)
}

/** The area in large letters, the city and the state below. A tap says it. */
const whereBtn = () => h('button.where', { type: 'button', title: 'Hear where you are', onclick: sayPlace })
function paintWhere(b) {
  const p = placeNow(), [a, ...l] = p ? wordsOf(p) : [], key = [a, ...l].join('|'); if (b.dataset.key === key) return; b.dataset.key = key
  b.replaceChildren(...a ? [icon('mark'), h('span', { translate: 'no' }, h('b', {}, a), l.length && h('small', {}, l.join(', ')))] : [])
}
const voiceBtn = () => { const on = data.settings.voice, b = iconBtn(on ? 'loud' : 'quiet', on ? 'Turn the voice off' : 'Turn the voice on', () => { turnVoice(!on); toast(on ? 'The voice is off' : 'The voice is on'); dashPaint() }); b.classList.add('voice'); return b }
function paintVoice() { const s = data.settings, want = s.sayPlace !== 'off' && s.placeNames && 'speechSynthesis' in globalThis ? String(s.voice) : ''; if (parts.said !== want) { parts.said = want; parts.voice.replaceChildren(...want ? [voiceBtn()] : []) } }
const outside = () => h('canvas.weather', { 'aria-hidden': 'true' })
/** To see each kind of weather without waiting for it. */
let sample = 1
function trySky() {
  const cv = h('canvas.weather.try', { role: 'img', 'aria-label': 'How it looks' }), show = i => { sample = i; play(cv, scene(SAMPLES[i][1]), { light: document.documentElement.dataset.theme === 'light' }) }
  requestAnimationFrame(() => show(sample)); return h('div', {}, h('span.label', {}, 'How it looks'), h('div.scroll', {}, SAMPLES.map(([n], i) => h('button.chip' + (i === sample ? '.on' : ''), { type: 'button', 'aria-pressed': String(i === sample), onclick: e => { for (const b of e.currentTarget.parentNode.children) { b.classList.toggle('on', b === e.currentTarget); b.setAttribute('aria-pressed', String(b === e.currentTarget)) } show(i) } }, n))), cv)
}

/** The night dashboard: speed, the way so far on a map, and the last two minutes. */
function night() {
  const s = data.settings, v = rec.vehicle, on = gpsState() === 'ok', at = rec.live, k = at.kmh, now = Date.now(), tanks = tanksOf(data, v, odo(v)), tank = tanks.now, lit = lampsOn(data, v, odo(v), { over: rec.over, gps: gpsState(), recording: rec.status === 'recording' })
  const mine = s.dashStyle === 'mine', c = mine && colors(), ink = mine ? { back: c.bg, deep: c.surface, line: c.border, dim: c.muted, text: c.text, blue: c.accent, cyan: c.accent, orange: c.accent, red: c.red, green: c.green, amber: c.amber } : INK
  box.classList.add('night'); box.classList.toggle('mine', mine)
  if (!parts) {
    parts = { style: s.dashStyle, air: outside(), map: h('div.dmap'), clip: h('div.dclip'), car: h('div.car', { 'aria-hidden': 'true' }), north: h('button.north', { type: 'button', onclick: () => { if (parts.cam.free) { parts.cam.northUp(); return film() } const n = !data.settings.dashNorth; set({ dashNorth: n }); toast(n ? 'North is up' : 'The way you drive is up'); dashPaint() } }), centre: h('button.centre', { type: 'button', onclick: () => { parts.cam.recentre(); film() } }, icon('aim'), h('span', {}, 'Re-centre')), keys: [['plus', 'Zoom in', 1], ['minus', 'Zoom out', -1]].map(([i, t, by]) => h('button.north.zoom', { type: 'button', 'aria-label': t, title: t, onclick: () => { parts.cam.step(by); film() } }, icon(i))), where: whereBtn(), voice: h('div.voices'), cam: new Camera(), face: mine && h('canvas.face', { role: 'img' }), turn: h('div.turn'), hint: h('div.hint', { role: 'status' }), art: h('canvas', { role: 'img' }), tops: h('div.tops'), lamps: h('div.lit'), sky: h('div.sky'), fuel: h('button.level', { type: 'button', 'aria-label': 'Set the fuel level', onclick: fuelSheet }), swap: h('div.swapping'), clock: h('b.num'), way: h('b.num'), act: h('div'), was: null }
    box.replaceChildren(h('div.stage', {}, parts.clip, parts.art, parts.air, parts.face, parts.tops, parts.turn, parts.lamps, parts.sky, parts.hint, h('span.osm', { translate: 'no' }, '© OpenStreetMap contributors'), h('div.foot', {}, parts.clock, parts.act, parts.way), parts.north, ...parts.keys, parts.where, parts.centre, parts.fuel, parts.voice, parts.swap, change(), shut())); parts.clip.append(parts.map, parts.car); fingers(parts.art, parts.cam, e => { const r = parts.art.getBoundingClientRect(), [x, y] = box.classList.contains('turned') ? [e.clientY - r.top, r.right - e.clientX] : [e.clientX - r.left, e.clientY - r.top], c = places(parts.art.clientWidth, parts.art.clientHeight).car; return [x - c[0], y - c[1]] }, film)
    parts.car.innerHTML = '<svg viewBox="0 0 40 40"><defs><radialGradient id="beam" gradientUnits="userSpaceOnUse" cx="20" cy="20" r="58"><stop offset=".2" stop-color="#35d8ff" stop-opacity=".75"/><stop offset="1" stop-color="#35d8ff" stop-opacity="0"/></radialGradient></defs><path d="M20 20L-6-32A58 58 0 0 1 46-32z" fill="url(#beam)"/><circle cx="20" cy="20" r="19" fill="#35d8ff" opacity=".28"/><path d="M20 5l11 28-11-6-11 6z" fill="#fff" stroke="#0b63c9" stroke-width="2" stroke-linejoin="round"/></svg>'
    parts.north.innerHTML = '<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 5l6 15H14z" fill="#ff5a5a"/><path d="M20 35l6-15H14z" fill="var(--ink)"/></svg>'
    for (const e of [parts.clip, parts.north, ...parts.keys]) e.style.display = 'none'; parts.drop = () => { parts.L?.remove(); parts.L = null }
    if (rec.status !== 'idle') wave.fill(rec.points, now)
  }
  const w = parts.art.clientWidth, H = parts.art.clientHeight, p = prepare(parts.art); if (!p) return
  const last = rec.points.length ? null : data.trips.find(t => t.points.length)?.points.at(-1), plan = guide.plan, done = plan && guide.arrived === plan.at
  // Without GPS: on along the way for a while, then the last place. Without any place the map shows where the way begins, or the last ride.
  const far = on || done ? null : coast(guide.at, at.good, rec.last?.kmh ?? 0, now), guess = far == null ? null : placeOn(guide.at.way, far), lead = done || !guide.at ? null : guess ? { ...guide.at, along: far, ...ahead(guide.at.way, far) } : guide.at
  const known = at.lat != null ? at : rec.points.at(-1), here = guess ?? known ?? plan?.from ?? plan?.to ?? last
  const stage = box.firstChild, safe = parseFloat(getComputedStyle(stage).scrollPaddingLeft) || 0, spot = places(w, H, safe)
  const out = s.skyArt ? scene(skyNow().sky) : null; stage.classList.toggle('busy', !!(out?.cloud || out?.sun || out?.fog)); play(parts.air, out, { light: mine && document.documentElement.dataset.theme === 'light', spots: [spot.left, spot.right], r: spot.r })
  if (parts.size !== [w, H, safe].join()) { parts.size = [w, H, safe].join(); const [cx, cy] = spot.car, px = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v + 'px'])), side = 2 * Math.ceil(Math.hypot(Math.max(cx, w - cx), Math.max(cy, H - cy))); parts.spot = [cx, cy]; Object.assign(parts.map.style, px({ left: cx - side / 2, top: cy - side / 2, width: side, height: side })); [...parts.keys, parts.north].forEach((e, i) => Object.assign(e.style, px({ left: spot.keys[i][0], top: spot.keys[i][1] }))); Object.assign(parts.centre.style, px({ left: spot.back[0], top: spot.back[1] - 22 })); Object.assign(parts.swap.style, px({ left: spot.right[0] - 45, top: spot.right[1] + spot.r - 17 })); Object.assign(parts.fuel.style, px({ left: spot.right[0] - spot.r * .7, top: spot.right[1] + spot.r * .34, width: spot.r * 1.4, height: spot.r * .54 })); stage.style.setProperty('--mid', spot.between(H * .25) + 'px'); stage.style.setProperty('--slim', spot.slim + 'px'); stage.style.setProperty('--low-mid', 2 * (spot.keys[2][0] - 30 - w / 2) + 'px'); parts.L?.invalidateSize({ pan: false }); film() }
  if (here) {
    if (!parts.L) {
      for (const e of [parts.clip, parts.north, ...parts.keys]) e.style.display = ''; const day = mine && document.documentElement.dataset.theme === 'light', m = parts.L = makeMap(parts.map, day ? L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, updateWhenIdle: false }) : tintedTiles(mine ? GREY : CAR)); parts.map.classList.remove('night'); m.attributionControl.remove(); for (const x of ['dragging', 'touchZoom', 'doubleClickZoom', 'scrollWheelZoom', 'boxZoom', 'keyboard']) m[x]?.disable()
      m.setView([here.lat, here.lng], 16, { animate: false }); parts.lines = [[6, .85]].map(([weight, opacity]) => L.polyline([], { color: '#ff9a3d', weight, opacity, interactive: false }).addTo(m)); parts.ahead = [[16, .25], [6, 1]].map(([weight, opacity]) => L.polyline([], { color: mine ? '#2f6fed' : '#35d8ff', weight, opacity, interactive: false }).addTo(m)); parts.goal = L.circleMarker([0, 0], { radius: 8, color: '#fff', weight: 3, fillColor: '#d62839', fillOpacity: 1, interactive: false })
    }
    const step = Math.max(1, Math.ceil(rec.points.length / 1500)), line = rec.points.filter((_, i) => i % step === 0).map(q => [q.lat, q.lng]); if (line.length) line.push([here.lat, here.lng])
    parts.lines.forEach(q => q.setLatLngs(line)); parts.car.style.display = known ? '' : 'none'; parts.car.classList.toggle('unsure', !on)
    // The whole way before there is a place, and again after the arrival
    const to = plan?.to, way = guide.own ?? guide.shared, line2 = !way ? [] : lead && known ? [[here.lat, here.lng], ...ways(way, lead.along)] : ways(way, -1); parts.ahead.forEach(q => q.setLatLngs(line2)); if (to) parts.goal.setLatLng([to.lat, to.lng]).addTo(parts.L); else parts.goal.remove()
    // Closer before a turn
    parts.cam.fix(world(here.lat, here.lng), guess?.dir ?? at.heading, guess ? 30 : on ? k : 0, s.dashNorth, lead && lead.dist < 250 ? 17 : k > 85 ? 14.5 : k > 45 ? 15.5 : 16.5); film()
  }
  if (on) wave.add(now, k); const l = wave.list.filter(q => q.t > now - 120000), avg = l.reduce((a, q) => a + q.v, 0) / (l.length || 1)
  const ids = [...s.stats.filter(i => !['clock', 'fuel', 'range', 'heading'].includes(i)), 'distance', 'time', 'avg', 'max'].filter((i, n, a) => a.indexOf(i) === n).slice(0, 4)
  parts.tops.replaceChildren(...numbers(ids, mine ? undefined : INK)); const n = nextTurn(now, lead ?? guide.at); parts.hint.textContent = on ? '' : T(guess ? 'No GPS. This is about where you are.' : known ? 'No GPS. This is your last place.' : n && !n.turn ? '' : 'Waiting for GPS…'); parts.turn.classList.toggle('on', !!n?.turn)
  parts.turn.replaceChildren(...(n ? [n.turn && turnIcon(n.turn), h('div.grow', {}, n.turn ? h('b', {}, n.far && h('span.num', {}, n.far + '  '), h('span', {}, n.say)) : h('span', {}, n.wait), n.road && h('div.cut', { translate: 'no' }, n.road))] : [h('button', { type: 'button', onclick: () => go('live') }, icon('way'), h('span', {}, 'Where to?'))]).filter(Boolean))
  box.firstChild.classList.toggle('guided', !!n); const sg = signs(); parts.lamps.replaceChildren(...LAMPS.filter(([id]) => lit.has(id)).map(([, t, col, ic]) => h('span.' + col, { role: 'img', 'aria-label': t }, icon(ic))), ...sg.all.map(signOf(sg.said))); parts.sky.replaceChildren(...skyShort(mine ? undefined : INK))
  paintWhere(parts.where); paintVoice(); parts.clock.textContent = U.time(now); parts.way.textContent = n?.left ? n.left : at.heading == null ? '—' : T(U.compass(at.heading)); action()
  const speed = U.speed(k, s), says = tankLines(tanks, s); parts.art.setAttribute('aria-label', `${T(on ? U.spd(k, s) : 'No speed yet')}. ${says.join('. ')}`)
  if (mine) { const [cx, cy] = spot.left, r = spot.r, q = ratioOf(s.gaugeStyle), fw = Math.round(q > 1.2 ? r * 2.1 : r * 2.02), f = parts.face; Object.assign(f.style, { width: fw + 'px', left: Math.round(cx - fw / 2) + 'px', top: Math.round(cy - fw / q / 2) + 'px' }); f.setAttribute('aria-label', T(on ? U.spd(k, s) : 'No speed yet')); glide(f, k, on, x => drawFace(f, s.gaugeStyle, x, s, v?.type, on, q)) }
  const paint = (p, speed) => drawNight(p.x, p.w, p.h, { ink, mine, safe, speed, text: !on ? '—' : s.speedDecimals ? speed.toFixed(1) : String(Math.round(speed)), unit: U.speedUnit(s), max: gaugeMax(s, v?.type), limit: s.alertsOn ? U.speed(s.speedLimitKmh, s) : null, over: rec.over, live: on, foot: v ? U.odo(odo(v), s) : '',
    wave: l, now, top: Math.max(60, s.alertsOn ? s.speedLimitKmh : 0, ...l.map(q => q.v)) * 1.05, value: l.length > 1 ? `${Math.round(U.speed(avg, s))} ${U.speedUnit(s)}` : '—', label: T('Avg, last 2 minutes'),
    arc: tank ? tank.percent / 100 : null, arcColor: tank && tank.percent <= LOW ? 'amber' : 'green', arcText: says[0], second: says[1], arc2: tanks.other ? tanks.other.percent / 100 : null })
  if (mine) paint(p, speed); else { const art = parts.art; glide(art, speed, on, x => { const q = prepare(art); if (q) paint(q, x) }) }
  parts.swap.replaceChildren(...tanks.two ? [fuelSwitch(tanks)] : [])
}
export const openDash = () => { mode = 'on'; dashSync() }
export function dashPaint() {
  if (!box) return
  if (parts && parts.style !== data.settings.dashStyle) { parts.drop?.(); parts = null }
  if (data.settings.dashStyle !== 'dials') return night()

  box.classList.remove('night', 'mine'); const s = data.settings, v = rec.vehicle, on = gpsState() === 'ok', k = rec.live.kmh, tanks = tanksOf(data, v, odo(v)), tank = tanks.now, lit = lampsOn(data, v, odo(v), { over: rec.over, gps: gpsState(), recording: rec.status === 'recording' })
  const says = tankLines(tanks, s)
  // Buttons stay in place while they do the same thing, or a tap could be lost between two rounds.
  if (!parts) {
    parts = { style: s.dashStyle, air: outside(), where: whereBtn(), voice: h('div.voices'), lamps: h('div.lit'), face: h('canvas', { role: 'img' }), mid: h('div.middle'), act: h('div'), nums: h('div.grid.large'), under: h('div.under', { onclick: fuelSheet }), was: null }
    box.replaceChildren(parts.air, h('div.lamps', {}, parts.lamps, change(), parts.voice, shut()), h('div.whereline', {}, parts.where), h('div.cluster', {}, h('div.dial', {}, parts.face), h('div.middle', {}, parts.mid, parts.act), parts.nums), parts.under)
  }
  action(); paintWhere(parts.where); paintVoice(); play(parts.air, s.skyArt ? scene(skyNow().sky) : null, { light: document.documentElement.dataset.theme === 'light', quiet: .5 })
  parts.lamps.replaceChildren(...LAMPS.map(([id, t, col, ic]) => h('span' + (lit.has(id) ? '.' + col : ''), lit.has(id) ? { role: 'img', 'aria-label': t } : { 'aria-hidden': 'true' }, icon(ic))), ...signs().all.map(signOf()))
  parts.mid.replaceChildren(...[h('b.num', {}, U.time(Date.now()), rec.live.heading != null && h('span.accent', {}, '  ' + U.compass(rec.live.heading))), s.alertsOn && h('span.sign', {}, Math.round(U.speed(s.speedLimitKmh, s))), rec.over && h('b.red.small', {}, 'Over the limit'), h('span.sky', {}, skyShort())].filter(Boolean))
  parts.nums.replaceChildren(...numbers(['distance', 'time', 'avg', 'max']))
  parts.under.replaceChildren(h('div.tank' + (tank && tank.percent <= LOW ? '.low' : ''), {}, icon('fuel'), h('div.grow', {}, h('div.blocks', { 'aria-hidden': 'true' }, Array.from({ length: 12 }, (_, i) => h('i' + (tank?.percent > 0 && i < Math.max(1, Math.round(tank.percent * .12)) ? '.on' : '')))), h('div.sub', { translate: 'no' }, says.join('   |   '))), tanks.two && fuelSwitch(tanks)),
    h('div', {}, h('b.num', {}, v ? U.odo(odo(v), s) : '—'), h('div.sub.cut', {}, v?.name ?? '')))
  parts.face.setAttribute('aria-label', T(on ? U.spd(k, s) : 'No speed yet')); { const f = dial(parts.face, s.gaugeStyle); glide(f, k, on, x => drawFace(f, s.gaugeStyle, x, s, v?.type, on, ratioOf(s.gaugeStyle))) }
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
export const kindName = k => k === 'reel' ? 'All routes in 30 seconds' : k === 'top' ? 'Top speed moment' : 'The whole trip'
export function videosPage(root) {
  const box = h('div'), top = h('div'); root.replaceChildren(top, box)
  const show = async () => {
    const l = await films.all().catch(() => []); if (!box.isConnected) return
    top.replaceChildren(head('Trip videos', l.length ? `${count(l.length, 'video')} on this phone, ${Math.max(1, Math.round(l.reduce((a, f) => a + f.blob.size, 0) / 1e6))} MB` : '', () => open(null)))
    if (!l.length) return box.replaceChildren(h('div.panel.muted', {}, 'No videos yet. Open a trip and choose "Make a video" at the bottom. Finished videos are kept here.'))
    box.replaceChildren(...l.map(f => {
      const t = data.trips.find(x => x.id === f.trip), name = t ? I.title(data, t) : f.kind === 'reel' ? 'Reel: ' + f.name : f.name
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
  return [h('div', {}, h('span.label', {}, 'Numbers on the Drive tab'), h('div.wrap', {}, statNames.map(([k, n]) => { const i = s.stats.indexOf(k); return h('button.chip' + (i < 0 ? '' : '.on'), { type: 'button', 'aria-pressed': String(i >= 0), onclick: () => flip(k) }, i >= 0 && h('span', {}, `${i + 1} `), h('span', {}, n)) })), h('p.sub', {}, 'They appear in the order you tap them. For Fuel left, set the fuel level in the Garage once.')),
    toggle('Weather and air quality', 'On the Drive tab and the dashboard, with a warning for rain, fog, wind, ice, heat and poor air. Asks Open-Meteo.com for a rounded place near you while indieTrip is open', s.weather, x => up({ weather: x })),
    s.weather && toggle('Weather on the dashboard', 'Rain, snow, fog, clouds and lightning move behind the dials, as it is outside right now', s.skyArt, x => up({ skyArt: x })), s.weather && s.skyArt && trySky(),
    s.weather && h('div', {}, h('span.label', {}, 'Air quality index'), seg([['in', 'India'], ['us', 'USA']], scaleOf(s), x => up({ aqiScale: x }), 'Air quality index')),
    h('div', {}, h('span.label', {}, 'Size of the numbers'), seg([[false, 'Normal'], [true, 'Large']], s.statsBig, x => up({ statsBig: x }), 'Size of the numbers')),
    toggle('Dashboard when turned', 'Turn the phone sideways on the Drive tab for a full-screen dashboard. The button at the top opens it too', s.dashTurn, x => up({ dashTurn: x })),
    h('div', {}, h('span.label', {}, 'Landscape dashboard'), seg(DASHES, s.dashStyle, x => up({ dashStyle: x }), 'Landscape dashboard'), h('p.sub', {}, 'Car screen: its own look, always dark. My speedometer: the style and colours you chose above. Both have the map, the next turn and the graph.')), toggle('North at the top of the map', 'Off: the map turns, so the way you drive is always up. The compass on the dashboard switches it too', s.dashNorth, x => up({ dashNorth: x }))]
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
