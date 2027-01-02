// The larger screens: trips, trip details, statistics, garage pages and settings pages. app.js holds the state and the rest.
import { U, activeVehicle, detail, gpx, haversine, histogram, id, readBackup, startAbove, tripsCsv } from './core.js'
import { T, locale } from './lang.js'
import * as I from './insights.js'
import { FACES, TINTS, bars, colors, drawFace, lineChart, prepare } from './gauge.js'
import { fullReplay, numberSettings, old, shareApp, videosPage } from './dash.js'
import { reelSheet, routesMap } from './routes.js'
import { closeGap, reveal } from './motion.js'
import { VERSION, changesPage, popups } from './news.js'
import { catName, expensePage, fuelPage, servicePage, tellDue, vehiclesPage } from './garage.js'
import { mileage } from './fuel.js'
import * as safe from './safe.js'
import { cloudSays, friendsPage, syncPage, videoSheet } from './more.js'
import { $, STARTS, account, apple, btn, cloud, confirmBox, copies, count, data, day, draw, field, fitButton, follow, fromDay, go, h, head, icon, iconBtn, importGpx, live, makeMap, mapLink, number, open, photos, rec, replaceAll, seg, set, sheet, sync, shareFile, stat, store, sub, tab, toast, toggle, tripId, zoneRuns } from './app.js'

// ------------------------------------------------------------------ building blocks
let todo = []
/** A canvas that is drawn once it is on the page. */
const chart = (fn, cls = 'chart') => { const c = h('canvas.' + cls); todo.push(() => fn(c)); return c }
export function put(root, ...kids) { root.replaceChildren(...kids.flat(9).filter(Boolean)); const run = todo; todo = []; run.forEach(f => f()) }
const panel = (...k) => h('div.panel', {}, ...k), title = (t, right) => h('div.row.title', {}, h('h2.grow', {}, t), right != null && h('span.muted', {}, right)), quiet = t => h('p.sub', {}, t)
const chip = (t, on, act, ic) => h('button.chip' + (on ? '.on' : ''), { type: 'button', 'aria-pressed': String(!!on), onclick: act }, ic && icon(ic), t)
const line = (t, under, val, act, col) => { const v = h('span.num', {}, val); if (col) v.style.color = col; return h((act ? 'button' : 'div') + '.line', { onclick: act, ...(act && { type: 'button' }) }, h('span.grow', {}, h('div.cut', {}, t), under && h('div.sub.cut', {}, under)), v) }
/** The user's language, for text that is put in place by hand. */
export const say = t => T(t)
export const nameOf = t => I.title(data, t)
export const menu = (ic, t, under, act) => h('button.menu', { type: 'button', onclick: act }, h('span.pic', {}, icon(ic)), h('span.grow', {}, h('div', {}, t), under && h('div.sub.cut', {}, under)), icon('next'))
const back = () => open(null)
export const page = (root, t, under, ...kids) => put(root, head(t, under ?? '', back), ...kids)
const car = i => data.vehicles.find(v => v.id === i)?.name ?? '', cap = x => x[0].toUpperCase() + x.slice(1), pair = x => x.split(' '), OSM = () => h('p.osm', {}, 'Maps © ', h('a', { href: 'https://www.openstreetmap.org/copyright', target: '_blank', rel: 'noopener' }, 'OpenStreetMap'), ' contributors')
const g2 = v => v.toFixed(2) + ' g', monthName = (t, n = 1) => new Date(t).toLocaleDateString(locale(), { month: 'short' }).slice(0, n), dayName = i => new Date(2024, 0, 1 + i).toLocaleDateString(locale(), { weekday: 'long' }), dayShort = i => new Date(2024, 0, 1 + i).toLocaleDateString(locale(), { weekday: 'short' })
const now = () => Date.now()

const mx = lng => (lng + 180) / 360, my = lat => { const r = Math.max(-85, Math.min(85, lat)) * Math.PI / 180; return (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 }
const seen = 'IntersectionObserver' in window ? new IntersectionObserver(l => l.forEach(e => { if (e.isIntersecting) { seen.unobserve(e.target); e.target.fill() } }), { rootMargin: '400px' }) : null
/** A map that doesn't move: tiles that fit `places`, and `paint(context, at, scale)` on top. It loads when it comes into view. */
function still(cls, places, paint) {
  const box = h('div.still.' + cls + (data.settings.mapStyle === 'night' ? '.night' : ''))
  if (!places.length) return box
  box.fill = () => {
    const w = box.clientWidth, H = box.clientHeight, T = 160; if (!w || !H) return
    const xs = places.map(p => mx(p[1])), ys = places.map(p => my(p[0])), lo = a => a.reduce((x, y) => Math.min(x, y)), hi = a => a.reduce((x, y) => Math.max(x, y)), a = lo(xs), b = hi(xs), c = lo(ys), d = hi(ys)
    const span = Math.max((b - a) / (w - 28), (d - c) / (H - 28)), z = Math.max(1, Math.min(15, span <= 0 ? 15 : Math.floor(Math.log2(1 / (span * T))))), n = 2 ** z, world = T * n, left = (a + b) / 2 * world - w / 2, top = (c + d) / 2 * world - H / 2
    const tiles = h('div.tiles')
    for (let x = Math.floor(left / T); x <= (left + w) / T; x++) for (let y = Math.max(0, Math.floor(top / T)); y <= Math.min(n - 1, (top + H) / T); y++) {
      const i = h('img', { alt: '', src: `https://tile.openstreetmap.org/${z}/${(x % n + n) % n}/${y}.png`, onerror: () => i.remove() }); i.style.left = Math.round(x * T - left) + 'px'; i.style.top = Math.round(y * T - top) + 'px'; tiles.append(i)
    }
    const cv = h('canvas'); box.replaceChildren(tiles, cv); const p = prepare(cv); if (p) paint(p.x, (lat, lng) => [mx(lng) * world - left, my(lat) * world - top])
  }
  todo.push(() => seen ? seen.observe(box) : box.fill()); return box
}
const ROUTE = ['#4fd88a', '#c8f53c', '#ffb53d', '#ff5a4f']
function paintRoute(x, at, pts, thick = 1) {
  const every = Math.max(1, Math.floor(pts.length / 160)), p = pts.filter((_, i) => i % every === 0 || i === pts.length - 1), q = p.map(a => at(a.lat, a.lng)), lim = data.settings.speedLimitKmh
  x.lineCap = x.lineJoin = 'round'; x.strokeStyle = '#0c0e10e6'; x.lineWidth = 5.5 * thick; x.beginPath(); q.forEach((a, i) => i ? x.lineTo(...a) : x.moveTo(...a)); x.stroke(); x.lineWidth = 3 * thick
  for (let i = 1; i < q.length; i++) { x.strokeStyle = ROUTE[U.zone(p[i].kmh, lim)]; x.beginPath(); x.moveTo(...q[i - 1]); x.lineTo(...q[i]); x.stroke() }
  for (const [a, c] of [[q[0], '#2bb673'], [q.at(-1), '#0c0e10']]) for (const [r, f] of [[5, '#fff'], [3.4, c]]) { x.fillStyle = f; x.beginPath(); x.arc(a[0], a[1], r * thick, 0, 7); x.fill() }
}
const thumb = (pts, cls) => still(cls, pts.length > 1 ? pts.map(p => [p.lat, p.lng]) : [], (x, at) => paintRoute(x, at, pts))

function donut(parts, middle, value) {
  const all = parts.reduce((a, p) => a + p[1], 0) || 1, c = colors()
  return h('div.row.donut', {}, h('div.ring', {}, chart(cv => {
    const { x, w } = prepare(cv); let a = -Math.PI / 2; const gap = parts.filter(p => p[1] > 0).length > 1 ? .04 : 0; x.lineWidth = 17
    parts.forEach(([, v, f]) => { const s = v / all * 2 * Math.PI; if (s > .003) { x.strokeStyle = f; x.beginPath(); x.arc(w / 2, w / 2, w / 2 - 10, a + gap / 2, a + Math.max(gap / 2 + .01, s - gap / 2)); x.stroke() } a += s })
  }, 'pie'), h('b.num', {}, middle)), h('div.grow', {}, parts.map(([l, v, f]) => h('div.key', {}, h('i', { bg: f }), h('span.grow.muted', {}, l), h('span.num', {}, `${value(v)}  ${Math.round(v / all * 100)}%`)))))
}
/** How long, or how far, at each kind of speed. */
function speedShare(lists) {
  const s = data.settings, c = colors(), secs = [0, 0, 0, 0], far = [0, 0, 0, 0], box = h('div')
  for (const p of lists) for (let i = 1; i < p.length; i++) { const a = p[i - 1], b = p[i], dt = (b.t - a.t) / 1000; if (b.kmh <= 3 || dt <= 0 || dt > 30) continue; const z = U.zone(b.kmh, s.speedLimitKmh); secs[z] += dt; far[z] += haversine(a.lat, a.lng, b.lat, b.lng) }
  const all = l => l.reduce((a, b) => a + b, 0); if (!all(secs)) return quiet('Not enough driving yet.')
  const show = by => { const f = by === 'far' ? v => U.dist(v, s) : U.durShort, v = by === 'far' ? far : secs, keep = todo; todo = []; const d = donut(['Slow', 'Cruising', 'Near limit', 'Over limit'].map((l, i) => [l, v[i], c.fills[i]]), f(all(v)), f); const run = todo; todo = keep; box.replaceChildren(seg([['time', 'By time'], ['far', 'By distance']], by, show, 'Measure'), d); if (box.isConnected) run.forEach(f => f()); else todo.push(...run) }
  show('time'); return box
}
const histChart = lists => { const s = data.settings, bin = U.metric(s) ? 20 : 15, v = histogram(lists, U.toKmh(bin, s), 7); return v.some(Boolean) && [title(`Minutes at each speed (${U.speedUnit(s)})`), panel(chart(cv => bars(cv, v.map(x => x / 60), v.map((_, k) => k === 6 ? `${k * bin}+` : `${k * bin}`), { fills: v.map((_, k) => colors().fills[U.zone(U.toKmh((k + .5) * bin, s), s.speedLimitKmh)]) })))] }
function hourChart(metres) {
  const s = data.settings, top = metres.indexOf(Math.max(...metres)); if (!metres[top]) return quiet('Not enough driving yet.')
  return [chart(cv => bars(cv, metres.map(m => U.distVal(m, s)), metres.map((_, i) => i % 6 ? '' : i + ':00'))), quiet(`Most driving between ${top}:00 and ${top + 1}:00: ${U.dist(metres[top], s)}`)]
}
const split3 = (parts, value) => { const all = parts.reduce((a, p) => a + p[1], 0) || 1; return [h('div.split', {}, parts.filter(p => p[1] / all > .004).map(p => { const e = h('i', { bg: p[2] }); e.style.flexGrow = p[1] / all; return e })), h('div.row.keys', {}, parts.map(([l, v, f]) => h('div.grow', {}, h('div.key', {}, h('i', { bg: f }), h('span.muted', {}, l)), h('b.num', {}, value(v)))))] }

// ------------------------------------------------------------------ changes to trips
/** What a rule or the user decides about trips: see `give` and `tag` in insights.js. */
const sort = fn => { store.update(d => { Object.assign(d, fn(d)) }); tellDue() }
const editTrips = (ids, fn) => store.update(d => { d.trips = d.trips.map(t => ids.has(t.id) ? { ...t, ...fn(t) } : t) })
/** Changes the deleted trips, and removes pictures that no trip shows any more. */
const trash = fn => { const pics = data.trash.flatMap(x => x.trip.photos ?? []); store.update(fn); photos.drop(pics) }
const dropTrips = ids => trash(d => safe.drop(d, ids))
const change = fn => store.update(d => Object.assign(d, fn(d)))
export const fileName = t => `indietrip-${day(t.startedAt)}-${t.id.slice(0, 4)}`
function shareRoute(t) { const x = I.shareable(t, data.settings); x.points.length < 2 ? toast('Too short to share with the start and end hidden.') : shareFile(fileName(t) + '.gpx', 'application/gpx+xml', gpx(x)) }
/** Everything about these trips in one file, for another program. */
export function tripsJson(l) { const x = l.map(t => { const { photos: _, ...r } = I.shareable(t, data.settings); return r }); return JSON.stringify({ app: 'indieTrip', kind: 'trips', exported: new Date().toISOString(), vehicles: data.vehicles.filter(v => x.some(t => t.vehicleId === v.id)).map(v => ({ id: v.id, name: v.name, type: v.type })), trips: x }) }
const saveJson = l => shareFile(l.length === 1 ? fileName(l[0]) + '.json' : `indietrip-${l.length}-trips-${day(Date.now())}.json`, 'application/json', tripsJson(l))
/** Draws the route inside a box, without a map. */
function routeIn(g, p, bx, by, bw, bh, thick) {
  if (p.length < 2) return
  const xs = p.map(q => mx(q.lng)), ys = p.map(q => my(q.lat)), lo = a => a.reduce((m, v) => Math.min(m, v)), hi = a => a.reduce((m, v) => Math.max(m, v)), k = Math.min(bw / (hi(xs) - lo(xs) || 1e-9), bh / (hi(ys) - lo(ys) || 1e-9)), ox = bx + bw / 2 - (hi(xs) + lo(xs)) / 2 * k, oy = by + bh / 2 - (hi(ys) + lo(ys)) / 2 * k
  paintRoute(g, (a, b) => [mx(b) * k + ox, my(a) * k + oy], p, thick)
}
/** The user's own picture with the route and the numbers over it. */
function sharePhoto(t, img) {
  const s = data.settings, x = I.shareable(t, s), c = h('canvas', { width: 1080, height: 1350 }), g = c.getContext('2d'), k = Math.max(1080 / img.naturalWidth, 1350 / img.naturalHeight), w = img.naturalWidth * k, H = img.naturalHeight * k
  const text = (v, a, b, size, col, bold, max = 600) => { g.font = `${bold ? 700 : 500} ${size}px system-ui, sans-serif`; g.fillStyle = col; let q = v; while (q.length > 1 && g.measureText(q).width > max) q = q.slice(0, q.endsWith('…') ? -2 : -1) + '…'; g.fillText(q, a, b) }
  g.drawImage(img, (1080 - w) / 2, (1350 - H) / 2, w, H); const shade = g.createLinearGradient(0, 600, 0, 1350); [[0, '00'], [.42, 'c8'], [1, 'f0']].forEach(([k, a]) => shade.addColorStop(k, '#0c0e10' + a)); g.fillStyle = shade; g.fillRect(0, 600, 1080, 750)
  routeIn(g, x.points, 690, 800, 320, 240, 2.2); text(s.hideEnds ? t.name : I.title(data, t), 64, 985, 58, '#fff', 1); text([U.day(t.startedAt), car(t.vehicleId)].filter(Boolean).join(' · '), 64, 1034, 31, '#d5dadd')
  ;[['Distance', U.dist(t.distanceM, s)], ['Time', U.durShort(t.durationS)], ['Top speed', U.spd(t.maxKmh, s)]].forEach(([l, v], i) => { text(l, 64 + i * 325, 1130, 26, '#d5dadd', 0, 305); text(v, 64 + i * 325, 1192, 52, '#fff', 1, 305) })
  if (s.brand) text('indieTrip', 64, 1284, 32, '#c8f53c', 1); c.toBlob(b => shareFile(fileName(t) + '.jpg', 'image/jpeg', b), 'image/jpeg', .92)
}
/** Pictures of a trip, a way to add more, and a card made from one. */
function photoStrip(t) {
  const box = h('div'), set1 = l => editTrips(new Set([t.id]), () => ({ photos: l })), mine = () => data.trips.find(x => x.id === t.id)?.photos ?? []
  const add = () => photos.pick(async l => { toast('Adding…'); const got = []; for (const f of l.slice(0, 10)) { const n = await photos.add(f); if (n) got.push(n) } toast(got.length === l.length ? count(got.length, 'photo') + ' added' : l.length > 10 ? 'Ten at a time, please. The first ones are added.' : `${l.length - got.length} of the pictures couldn't be added.`); set1([...mine(), ...got]) })
  const view = url => n => { const img = h('img.photo', { src: url, alt: 'Photo of this trip' }); sheet('Photo', img, { ok: 'Share with trip details', save: () => { img.decode().then(() => sharePhoto(t, img)) }, del: () => { set1(mine().filter(x => x !== n)); photos.drop([n]) }, delLabel: 'Remove' }) }
  const empty = () => box.replaceChildren(title('Photos'), panel(quiet("Add pictures from this trip. You can share one with the route and the numbers on it. They stay on this phone and aren't in backups."), btn('Add photos', add, 'plain', 'camera')))
  empty(); const l = mine(); if (l.length) Promise.all(l.map(async n => [n, await photos.url(n)])).then(a => { a = a.filter(x => x[1]); if (a.length) box.replaceChildren(title('Photos', a.length), h('div.scroll.photos', {}, a.map(([n, u], i) => h('button', { type: 'button', onclick: () => view(u)(n) }, h('img', { src: u, alt: 'Photo ' + (i + 1) }))), h('button', { type: 'button', onclick: add }, icon('camera'), 'Add'))) })
  return box
}
/** A picture with the route and the numbers, without a map behind it. */
function sharePicture(t) {
  const s = data.settings, x = I.shareable(t, s), c = h('canvas', { width: 1080, height: 1350 }), g = c.getContext('2d'), p = x.points, text = (v, a, b, size, col, bold) => { g.font = `${bold ? 700 : 500} ${size}px system-ui, sans-serif`; g.fillStyle = col; g.fillText(v, a, b, 960) }
  g.fillStyle = '#0c0e10'; g.fillRect(0, 0, 1080, 1350); text(s.hideEnds ? t.name : I.title(data, t), 60, 130, 62, '#edeff0', 1); text(`${U.date(t.startedAt)} · ${car(t.vehicleId)}`, 60, 190, 34, '#969ea4')
  routeIn(g, p, 90, 260, 900, 660, 3)
  ;[['Distance', U.dist(t.distanceM, s)], ['Time', U.durShort(t.durationS)], ['Avg moving', U.spd(t.movingS > 0 ? t.distanceM / t.movingS * 3.6 : 0, s)], ['Top speed', U.spd(t.maxKmh, s)]].forEach(([l, v], i) => { const a = 60 + i % 2 * 500, b = 1040 + (i >> 1) * 130; text(l, a, b, 30, '#969ea4'); text(v, a, b + 58, 54, '#edeff0', 1) })
  if (s.brand) text('indieTrip', 60, 1310, 34, '#c8f53c', 1); c.toBlob(b => shareFile(fileName(t) + '.png', 'image/png', b))
}
const removeTrips = (ids, then) => confirmBox(ids.size === 1 ? 'Delete this trip?' : `Delete ${ids.size} trips?`, 'They stay in Recently deleted for 30 days (Settings, Your data). The distance stays on the odometer.', 'Delete', () => { closeGap(() => dropTrips(ids)); then?.() })
/** What belongs to a trip: personal or work, the user's own tags and the vehicle. `has`: whether a tag is on. */
const belongs = (kind, has, vehicleId, onTag, onVehicle) => [seg([['personal', 'Personal'], ['work', 'Work']], kind, onTag, 'Trip type'), data.tags.length ? h('div.wrap', {}, data.tags.map(g => chip(g, has(g), () => onTag(g), 'tag'))) : quiet('Make your own tags in Settings → Tags and rules.'),
  ...data.vehicles.length > 1 ? [h('span.label', {}, 'Vehicle'), h('div.wrap', {}, data.vehicles.map(v => chip(v.name, v.id === vehicleId, () => onVehicle(v.id), 'garage')))] : []]
/** Tags and vehicle of one trip or many. With the vehicle go the kilometres. */
function tagSheet(ids) {
  const box = h('div.stack'), mine = () => data.trips.filter(t => ids.has(t.id)), one = l => new Set(l).size === 1 ? l[0] : null
  const show = () => {
    const t = mine(), has = g => t.every(x => x.tags.includes(g)), at = one(t.map(x => x.vehicleId)), v = data.vehicles.find(x => x.id === at), far = t.filter(x => !x.imported).reduce((a, x) => a + x.distanceM, 0)
    box.replaceChildren(...belongs(one(t.map(x => x.tag)), has, at, g => { const on = !has(g); sort(d => I.tag(d, ids, g, on)); show() }, x => { sort(d => I.give(d, ids, x)); show() }), data.vehicles.length > 1 ? h('p.sub', {}, v && far > 0 ? `${U.dist(far, data.settings)} are on this odometer, now ${U.odo(v.odometerKm, data.settings)}.` : 'The kilometres move to the vehicle you choose.') : '')
  }
  show(); sheet('Tags', box, { ok: 'Done', save: () => {}, only: true })
}
/** The same for the trip that is being recorded. */
export function nowSheet() {
  if (rec.status === 'idle') return
  const box = h('div.stack'), show = () => box.replaceChildren(...belongs(rec.tag, g => rec.tags.includes(g), rec.vehicleId, g => { rec.choose(g === 'work' || g === 'personal' ? { kind: g } : { own: g }); show() }, v => { rec.choose({ vehicle: v }); show() }), h('p.sub', {}, "The kilometres go to this vehicle's odometer. What you choose here stays, also when a rule says something else."))
  show(); sheet('This trip', box, { ok: 'Done', save: () => {}, only: true })
}
/** Another vehicle for a trip, with its kilometres or without. */
function vehicleSheet(t) {
  let km = true
  const v = sheet('Vehicle', h('div', {}, data.vehicles.map(x => menu('garage', x.name, x.id === t.vehicleId ? 'This trip' : null, () => { v.close(); v.remove(); sort(d => I.give(d, new Set([t.id]), x.id, km)) })), !t.imported && toggle('Move its kilometres too', `${U.dist(t.distanceM, data.settings)} go from one odometer to the other`, true, x => { km = x })))
}
/** A list of things to do with one trip. */
function actions(t, inside) {
  const ids = new Set([t.id]), close = f => () => { d.close(); d.remove(); f() }, row = (ic, l, f) => menu(ic, l, null, close(f)), text = (k, l, max) => () => { const f = []; sheet(l, field(l, { value: t[k] ?? '', maxLength: max }, f), { save: () => editTrips(ids, () => ({ [k]: f[0].value.trim() || (k === 'name' ? t.name : null) })) }) }
  const d = sheet(I.title(data, t), h('div', {}, !inside && t.points.length > 1 && row('play', 'Play the drive', () => go('trips', t.id, true)), row('star', t.fav ? 'Not a favourite' : 'Favourite', () => editTrips(ids, () => ({ fav: !t.fav }))), row('edit', 'Rename', text('name', 'Name', 80)), row('note', 'Note', text('note', 'Note', 500)), row('tag', 'Tags', () => tagSheet(ids)),
    data.vehicles.length > 1 && row('garage', 'Vehicle', () => vehicleSheet(t)),
    t.points.length > 3 && [row('cut', 'Trim start or end', () => trimSheet(t)), row('cut', 'Split in two', () => splitSheet(t)), row('road', 'Save a segment', () => segmentSheet(t))], !t.imported && row('stats', t.skipStats ? 'Count in stats' : 'Leave out of stats', () => editTrips(ids, () => ({ skipStats: !t.skipStats }))),
    row('picture', 'Share a picture', () => sharePicture(t)), t.points.length > 2 && row('video', 'Make a video', () => videoSheet(t)), row('share', 'Share as GPX', () => shareRoute(t)), row('download', 'Download (JSON)', () => saveJson([t])), t.points.length > 1 && row('live', 'Show on the live map', () => { old.id = t.id; go('live') }), row('bin', 'Delete', () => removeTrips(ids, () => inside && go('trips')))))
}
const preview = (box, pts) => { const keep = todo; todo = []; box.replaceChildren(thumb(pts, 'small')); const run = todo; todo = keep; run.forEach(f => f()) }
function trimSheet(t) {
  const n = t.points.length - 1, s = data.settings, box = h('div'), info = h('div'), slide = (l, v) => h('input', { type: 'range', min: 0, max: n, value: v, 'aria-label': l, oninput: () => show() }), a = slide('Start', 0), b = slide('End', n), ends = () => { const x = +a.value, y = +b.value; return x < y ? [x, y] : [Math.max(0, y - 1), Math.max(1, y)] }
  const show = () => { const [x, y] = ends(), p = t.points.slice(x, y + 1); preview(box, p); info.replaceChildren(h('b.num', {}, `${U.time(p[0].t)} – ${U.time(p.at(-1).t)}`), quiet(`${U.dist(p.reduce((m, q, i) => i ? m + haversine(p[i - 1].lat, p[i - 1].lng, q.lat, q.lng) : 0, 0), s)} · ${U.durShort((p.at(-1).t - p[0].t) / 1000)}`)) }
  sheet('Trim the trip', h('div.stack', {}, box, info, h('label.field', {}, 'Start', a), h('label.field', {}, 'End', b), quiet('What you cut off is gone for good. The odometer stays as it is.')), { ok: 'Trim', save: () => { const [x, y] = ends(); if (x === 0 && y === n) return 'Move the start or the end first.'; change(d => I.trim(d, t.id, x, y)) } }); show()
}
function splitSheet(t) {
  const n = t.points.length - 1, a = h('div.grow'), b = h('div.grow'), info = h('b.num'), at = h('input', { type: 'range', min: 1, max: n - 1, value: n >> 1, 'aria-label': 'Split at', oninput: () => show() }), show = () => { preview(a, t.points.slice(0, +at.value + 1)); preview(b, t.points.slice(+at.value)); info.textContent = 'Split at ' + U.time(t.points[+at.value].t) }
  sheet('Split into two trips', h('div.stack', {}, h('div.row', {}, a, b), info, at), { ok: 'Split', save: () => change(d => I.split(d, t.id, +at.value, id())) }); show()
}
/** Marks a part of a trip as a segment. */
function segmentSheet(t) {
  const n = t.points.length - 1, s = data.settings, box = h('div'), info = h('div'), f = [], slide = (l, v) => h('input', { type: 'range', min: 0, max: n, value: v, 'aria-label': l, oninput: () => show() }), a = slide('Start', Math.round(n * .25)), b = slide('End', Math.round(n * .75)), ends = () => { const x = Math.min(+a.value, +b.value), y = Math.max(+a.value, +b.value); return x < y ? [x, y] : [Math.max(0, y - 1), Math.max(1, y)] }, made = () => I.segment(id(), f[0].value.trim() || 'Segment', t.points, ...ends())
  const show = () => { const [x, y] = ends(); preview(box, t.points.slice(x, y + 1)); info.replaceChildren(h('b.num', {}, U.dist(made().lengthM, s))) }
  sheet('Save a segment', h('div.stack', {}, box, info, h('label.field', {}, 'Start', a), h('label.field', {}, 'End', b), field('Name, such as Way to work', { maxLength: 40 }, f), quiet('The trip itself stays as it is. You find segments in Stats.')), { save: () => { const g = made(); if (g.lengthM < 200) return 'Choose at least 200 m.'; putIn('segments', g) } }); show()
}
const known = new WeakMap()
/** Runs of a segment in one trip. Points never change in place, so the answer is kept. */
const runsIn = (g, t) => { let m = known.get(t.points); if (!m) known.set(t.points, m = new Map()); if (!m.has(g.id)) m.set(g.id, I.runs(g, t.points)); return m.get(g.id) }

// ------------------------------------------------------------------ trips
/** "12.4 km" with the unit small, for a big number. */
const split = v => { const k = v.lastIndexOf(' '); return k < 0 ? [v] : [v.slice(0, k), h('small', {}, v.slice(k + 1))] }, inAll = x => `${count(x.trips, 'trip')} · ${U.durShort(x.durationS)}`
/** The last seven days in one card, for the top of the Trips tab. A tap opens Insights. */
function weekCard() {
  const s = data.settings, n = now(), days = [6, 5, 4, 3, 2, 1, 0].map(k => I.period('day', k, n)), l = I.within(I.counted(data.trips), [days[0][0], days[6][1]]); if (!l.length) return null
  const x = I.sum(l), each = days.map(r => I.sum(I.within(l, r)).distanceM), top = Math.max(...each)
  return h('button.panel.weekly', { type: 'button', onclick: () => go('stats') }, h('span', {}, h('span.label', {}, 'Last 7 days'), h('b.figure.num', {}, ...split(U.dist(x.distanceM, s))), h('span.sub', {}, inAll(x))),
    h('span.sticks', { 'aria-hidden': 'true' }, each.map((m, i) => { const bar = h('i' + (m > 0 ? '.some' : '')); bar.style.height = Math.max(6, top ? m / top * 100 : 0) + '%'; return h('span' + (i === 6 ? '.now' : ''), {}, h('span', {}, bar), new Date(days[i][0]).toLocaleDateString(locale(), { weekday: 'short' }).slice(0, 1)) })))
}
/** While nothing is recorded, on the Drive tab: what was driven today, and the newest trip. */
export function todayCard() {
  const s = data.settings, last = data.trips.filter(t => !t.imported).reduce((a, t) => !a || t.startedAt > a.startedAt ? t : a, null); if (!last) return null
  const x = I.sum(I.within(I.counted(data.trips), I.period('day', 0, now())))
  return h('div.panel.today', {}, h('div.row', {}, h('div.grow', {}, h('span.label', {}, 'Today'), h('b.figure.num', {}, ...split(U.dist(x.distanceM, s)))), h('span.sub', {}, x.trips ? inAll(x) : 'No trips yet today')), h('span.label.last', {}, 'Last trip'),
    menu('trips', I.title(data, last), `${U.day(last.startedAt)} · ${U.time(last.startedAt)} · ${U.dist(last.distanceM, s)}`, () => go('trips', last.id)))
}
let query = '', filter = 'all', vehicle = 'all', chosen = null, most = 40, twins = null
export let repaint = null
export const leave = () => { repaint = null; chosen = null; most = 40 }
export const searchTrips = q => { query = q; filter = vehicle = 'all'; go('trips') }
export function trips(root) {
  if (sub === 'compare') return compare(root)
  const s = data.settings, box = h('div'), chips = h('div.scroll'), sum = h('p.sub'), week = h('div'), bar = h('div'), tools = h('div.row')
  const pick = () => I.search(data, data.trips, query).filter(t => (vehicle === 'all' || t.vehicleId === vehicle) && (filter === 'all' || (filter === 'fav' ? t.fav : filter === 'gpx' ? t.imported : filter === 'personal' || filter === 'work' ? t.tag === filter : t.tags.includes(filter.slice(1))))).sort((a, b) => b.startedAt - a.startedAt)
  const fill = () => {
    if (chosen) chosen = new Set([...chosen].filter(i => data.trips.some(t => t.id === i)))
    const list = pick(), f = (k, l, ic) => chip(l, filter === k, () => { filter = filter === k ? 'all' : k; fill() }, ic), days = new Map(); list.forEach(t => { const k = I.dayNo(t.startedAt); days.set(k, [...days.get(k) ?? [], t]) })
    sum.textContent = T(`${count(list.length, 'trip')} · ${U.dist(list.filter(t => !t.imported).reduce((a, t) => a + t.distanceM, 0), s)}`)
    tools.replaceChildren(...[!chosen && list.length > 0 && iconBtn('check', 'Select trips', () => { chosen = new Set(); fill() }), iconBtn('more', 'More', () => { const d = sheet('Trips', h('div', {}, [['open', 'Import a GPX file', importGpx], ['share', 'Export this list (CSV)', () => shareFile('indietrip-trips.csv', 'text/csv', tripsCsv({ ...data, trips: list }))], ['download', 'Download this list (JSON)', () => list.length && saveJson(list)], ['road', 'All trips on a map', () => routesMap(I.counted(data.trips))], ['video', 'Make a reel', () => reelSheet()], ['note', 'Report of this list (print or PDF)', () => report(list)]].map(([ic, l, act]) => menu(ic, l, null, () => { d.close(); d.remove(); act() })))) })].filter(Boolean))
    put(week, !chosen && filter === 'all' && vehicle === 'all' && !query && [weekCard(), data.trips.some(t => t.points.length > 1) && h('div.pair.gap', {}, btn('Map by month', () => routesMap(I.counted(data.trips)), '', 'road'), btn('Make a reel', () => reelSheet(), '', 'video'))])
    chips.replaceChildren(chip('All', filter === 'all' && vehicle === 'all', () => { filter = vehicle = 'all'; fill() }), f('fav', 'Favourites', 'star'), f('personal', 'Personal'), f('work', 'Work'), ...data.tags.map(t => f('#' + t, t, 'tag')), ...(data.vehicles.length > 1 ? data.vehicles.map(v => chip(v.name, vehicle === v.id, () => { vehicle = vehicle === v.id ? 'all' : v.id; fill() }, 'garage')) : []), ...(data.trips.some(t => t.imported) ? [f('gpx', 'Imported')] : []))
    let left = most
    const groups = [...days.values()].map(l => { if (left <= 0) return null; const x = I.sum(l), cut = l.slice(0, left); left -= l.length; return [h('div.day.row', {}, h('b.grow', {}, U.day(l[0].startedAt)), h('span.sub.num', {}, `${U.dist(x.distanceM, s)} · ${U.durShort(x.durationS)}`)), h('div.trips', {}, cut.map(card))] })
    put(box, list.length ? groups : h('div.panel.muted.none', {}, data.trips.length ? 'No trips match.' : sync.busy ? 'Getting your trips from your account…' : 'No trips here yet. Start one on the Drive tab, or import a GPX file.'), list.length > most && btn('Show more', () => { most += 40; fill() }), list.length > 0 && OSM())
    bar.replaceChildren(...(!chosen ? [] : [h('div.choose', {}, iconBtn('x', 'Stop selecting', () => { chosen = null; fill() }), h('span.grow', {}, chosen.size ? `${chosen.size} selected` : 'Tap trips to select'), ...(!chosen.size ? [h('button.accent', { type: 'button', onclick: () => { chosen = new Set(list.map(t => t.id)); fill() } }, h('b', {}, 'All'))] : [chosen.size === 2 && iconBtn('compare', 'Compare', () => { twins = list.filter(t => chosen.has(t.id)).map(t => t.id); chosen = null; open('compare') }), iconBtn('download', 'Download (JSON)', () => { const l = list.filter(t => chosen.has(t.id)); chosen = null; fill(); saveJson(l) }), iconBtn('tag', 'Tag', () => tagSheet(new Set(chosen))), iconBtn('star', 'Favourite', () => { const all = list.filter(t => chosen.has(t.id)).every(t => t.fav); editTrips(chosen, () => ({ fav: !all })) }), iconBtn('bin', 'Delete', () => removeTrips(new Set(chosen), () => { chosen = null; draw() }))].filter(Boolean)))]))
  }
  const card = t => {
    const a = I.fromName(data, t), b = I.toName(data, t), named = I.title(data, t) === t.name, on = chosen?.has(t.id), at = (c, x) => h('div.at', {}, h('i', { bg: c }), h('b.cut', {}, x)), marks = [t.tag === 'work' && 'Work', t.auto && 'Auto', t.imported && 'Imported', t.skipStats && 'Not in stats', t.violations.length > 0 && count(t.violations.length, 'alert'), ...t.tags].filter(Boolean), c = colors(), max = h('span', {}, `max ${Math.round(U.speed(t.maxKmh, s))}`); max.style.color = c.texts[U.zone(t.maxKmh, s.speedLimitKmh)]
    return h('div.trip' + (on ? '.on' : ''), { 'data-row': t.id }, h('button.body', { type: 'button', 'aria-pressed': chosen ? String(!!on) : null, onclick: () => { if (chosen) { on ? chosen.delete(t.id) : chosen.add(t.id); fill() } else go('trips', t.id) } }, thumb(t.points, 'thumb'), t.fav && h('span.fav', {}, icon('star')),
      h('span.grow', {}, named ? [h('b.cut', {}, t.name), a && b && h('div.sub.cut', {}, I.route(data, t))] : [at('#2bb673', a), at(c.text, b)], h('div.sub.cut', {}, [`${U.time(t.startedAt)} – ${U.time(t.endedAt)}`, car(t.vehicleId)].filter(Boolean).join(' · ')), h('div.nums.num', {}, h('b.went', {}, ...split(U.dist(t.distanceM, s))), h('span.muted', {}, U.durShort(t.durationS)), max), marks.length > 0 && h('div.wrap', {}, marks.map(m => h('span.tag', {}, m))))),
      chosen ? h('span.icon', {}, on && icon('check')) : iconBtn('more', 'Trip menu', () => actions(t)))
  }
  const find = h('input', { type: 'search', placeholder: 'Name, place, date, tag…', 'aria-label': 'Search trips', value: query, autocomplete: 'off', oninput: () => { query = find.value; most = 40; fill() } })
  root.replaceChildren(h('div.halves', {}, h('div.finder', {}, h('div.row', {}, h('div.grow', {}, h('h1', {}, 'Trips'), sum), tools), week, h('div.search', {}, icon('search'), find), chips), box), bar); fill(); repaint = () => { if (!sub) fill() }
}

export function tripDetail(root, play) {
  const t = data.trips.find(x => x.id === tripId); if (!t) return go('trips')
  const s = data.settings, p = t.points, d = detail(p), m = I.more(p), times = p.map(x => x.t), c = colors(), has = p.length > 1, ids = new Set([t.id])
  const box = h('div.map'), info = h('div.num'), scrub = h('input', { type: 'range', min: 0, max: Math.max(0, p.length - 1), value: 0, 'aria-label': 'Position on the trip' }), force = h('canvas.chart.low'), sp = h('canvas.chart'), al = h('canvas.chart')
  const playing = h('button.icon', { type: 'button', 'aria-label': 'Play' }, icon('play')); let speed = 30, raf = null, map, spot, i = 0
  const alts = p.map(x => x.alt == null ? null : U.metric(s) ? x.alt : x.alt * 3.28084), hasAlt = alts.some(a => a != null), kv = p.map(x => U.speed(x.kmh, s))
  const show = () => {
    const a = p[i]; if (!a) return
    lineChart(sp, times, kv, { color: c.accent, limit: s.alertsOn ? U.speed(s.speedLimitKmh, s) : null, cursor: i }); if (hasAlt) lineChart(al, times, alts, { color: c.green, zero: false, cursor: i }); forceChart(force, times, m.g, i)
    info.textContent = [U.time(a.t), U.spd(a.kmh, s), a.alt != null && U.alt(a.alt, s), (m.g[i] < 0 ? '−' : '+') + g2(Math.abs(m.g[i]))].filter(Boolean).join(' · '); scrub.value = i; spot?.setLatLng([a.lat, a.lng])
  }
  const halt = () => { cancelAnimationFrame(raf); raf = null; playing.replaceChildren(icon('play')); playing.setAttribute('aria-label', T('Play')) }
  const jump = k => { halt(); i = Math.max(0, k); show(); box.scrollIntoView({ block: 'center', behavior: 'smooth' }) }
  scrub.oninput = () => { halt(); i = +scrub.value; show() }
  playing.onclick = () => {
    if (raf) return halt(); if (i >= p.length - 1) i = 0
    playing.replaceChildren(icon('pause')); playing.setAttribute('aria-label', T('Pause')); let at = p[i].t, last = performance.now()
    const step = n => { at += (n - last) * speed; last = n; while (i < p.length - 1 && p[i + 1].t <= at) i++; show(); if (i >= p.length - 1) return halt(); raf = requestAnimationFrame(step) }; raf = requestAnimationFrame(step)
  }
  const speeds = h('div'), pickSpeed = v => { speed = v; speeds.replaceChildren(seg([[1, '1×'], [10, '10×'], [30, '30×'], [100, '100×']], speed, pickSpeed, 'Replay speed')) }; pickSpeed(speed)
  const end = (x, name, city, col) => h('div.line', {}, h('i.bead', { bg: col }), h('span.grow', {}, h('div.cut', {}, name ?? U.coords(x.lat, x.lng, s)), city && city !== name && h('div.sub', {}, city)), h('span.num.muted', {}, U.time(x.t)), iconBtn('mark', 'Save as a place', () => placeSheet(I.savedPlace(data, x.lat, x.lng) ?? { id: id(), name: '', lat: x.lat, lng: x.lng, radiusM: 150 })))
  const named = h('h1.cut'), ends = h('div'), tell = () => { const x = data.trips.find(y => y.id === t.id); if (!x) return; named.textContent = I.title(data, x); if (p.length) ends.replaceChildren(end(p[0], I.fromName(data, x), x.from?.city, '#2bb673'), end(p.at(-1), I.toName(data, x), x.to?.city, c.text)) }; tell(); repaint = tell
  const top = p[d.peak], marks = [t.tag === 'work' ? 'Work' : 'Personal', ...t.tags, t.skipStats && 'Not in stats', car(t.vehicleId)].filter(Boolean), stops = [...m.stops].sort((a, b) => b.seconds - a.seconds).slice(0, 12).sort((a, b) => a.t - b.t), runs = data.sprints.filter(x => x.tripId === t.id); let fit = () => {}
  put(root, h('div.row', {}, iconBtn('back', 'Back', () => go('trips')), h('div.grow', {}, named, h('p.sub.cut', {}, `${U.day(t.startedAt)} · ${U.time(t.startedAt)} – ${U.time(t.endedAt)}`)), h('button.icon' + (t.fav ? '.gold' : ''), { type: 'button', 'aria-label': 'Favourite', 'aria-pressed': String(t.fav), onclick: () => editTrips(ids, () => ({ fav: !t.fav })) }, icon('star')), iconBtn('more', 'More', () => actions(t, true))),
    has && box, has && panel(h('div.row', {}, playing, h('div.grow', {}, info, scrub)), speeds, btn('Replay on the whole screen', () => { halt(); fullReplay(t, m, i, k => { i = k; show() }) }, '', 'wide')),
    p.length > 0 && panel(ends, t.note && h('p.memo', {}, t.note), h('div.wrap', {}, marks.map(x => h('span.tag', {}, x)))),
    h('div.grid', {}, stat('Distance', ...pair(U.dist(t.distanceM, s))), stat('Time', U.dur(t.durationS)), stat('Moving', U.dur(t.movingS)), stat('Avg moving', ...pair(U.spd(t.movingS > 0 ? t.distanceM / t.movingS * 3.6 : 0, s))), stat('Max', ...pair(U.spd(t.maxKmh, s)), c.texts[U.zone(t.maxKmh, s.speedLimitKmh)]), stat('Idle', U.dur(d.stopped)), stat('Stops', m.stops.length), stat('Avg overall', ...pair(U.spd(d.avgAll, s))), stat('Climb', ...pair(U.alt(t.elevGainM, s)))),
    photoStrip(t), (l => l.length > 0 && [title('Segments'), panel(l)])(data.segments.flatMap(g => runsIn(g, t).map(r => line(g.name, `${U.time(r.t)} · ${U.dist(g.lengthM, s)}`, U.dur(r.seconds), () => { shown = g.id; go('stats'); open('segment') })))),
    t.engine?.at?.length > 1 && enginePanel(t, s),
    has && [title(`Speed (${U.speedUnit(s)})`), panel(sp), hasAlt && [title(`Elevation (${U.metric(s) ? 'm' : 'ft'})`), panel(al)], title('Time at speed'), panel(speedShare([p])), histChart([p]),
      title('Speeding up and braking'), panel(h('div.row.keys', {}, [['Hardest pull', g2(m.peakAccelG), c.green], ['Hardest braking', g2(m.peakBrakeG), c.red], ['Sudden', `${d.acc} / ${d.brk}`]].map(([l, v, col]) => { const b = h('b.num', {}, v); if (col) b.style.color = col; return h('div.grow', {}, h('div.sub', {}, l), b) })), force, quiet("Worked out from GPS speed, so short jolts don't show. Sudden: pulls / hard braking of more than 11 km/h in a second.")),
      m.upM + m.flatM + m.downM > 0 && [title('Up and down'), panel(split3([['Climbing', m.upM, c.fills[0]], ['Flat', m.flatM, c.faint], ['Descending', m.downM, c.fills[2]]], v => U.dist(v, s)))],
      title('Turns'), panel(m.left + m.right ? split3([['Left', m.left, c.fills[1]], ['Right', m.right, c.faint]], String) : quiet('No clear turns on this trip.')),
      top?.kmh > 3 && [title('Where you were fastest'), panel(line(U.time(top.t), U.coords(top.lat, top.lng, s), U.spd(top.kmh, s), () => jump(d.peak), c.texts[U.zone(top.kmh, s.speedLimitKmh)]), h('a.link.accent', { href: mapLink(top), target: '_blank', rel: 'noopener noreferrer' }, 'Open in maps'))],
      title('Stops on the way', m.stops.length), panel(stops.length ? stops.map(x => line(U.time(x.t), I.savedPlace(data, x.lat, x.lng)?.name ?? U.coords(x.lat, x.lng, s), U.dur(x.seconds), () => jump(p.findLastIndex(q => q.t <= x.t)))) : quiet("You didn't stop on the way.")),
      t.durationS > 5400 && [title('Distance by hour'), panel(hourChart(I.hours([t])))]],
    runs.length > 0 && [title('Sprints'), panel(runs.map(x => line(x.label, null, x.seconds.toFixed(2) + ' s')))], t.violations.length > 0 && [title('Speed alerts', t.violations.length), panel(t.violations.map(v => line(U.time(v.t), 'limit ' + U.spd(v.limitKmh, s), U.spd(v.peakKmh, s), null, c.red)))],
    panel(h('div.stack', {}, btn('Share a picture', () => sharePicture(t), 'main', 'picture'), t.points.length > 2 && btn('Make a video', () => videoSheet(t), '', 'video'), btn('Share as GPX', () => shareRoute(t), '', 'share'), btn('Download (JSON)', () => saveJson([t]), '', 'download'), s.hideEnds && quiet('The first and last 500 m are left out of what you share.'))))
  if (has) {
    map = makeMap(box); box.append(fitButton(() => fit())); const ll = zoneRuns(map, p, s), pin = (at, col, r) => L.circleMarker(at, { radius: r, color: '#fff', weight: 2, fillColor: col, fillOpacity: 1 }).addTo(map)
    t.violations.forEach(v => pin([v.lat, v.lng], '#ff5a4f', 6)); pin(ll[0], '#2bb673', 8); pin(ll.at(-1), '#0c0e10', 8); spot = pin(ll[0], '#2f6fed', 8)
    fit = () => map.fitBounds(L.latLngBounds(ll).pad(.1), { animate: false, maxZoom: 17 }); fit()
  }
  show(); if (play && has) playing.click(); return () => { halt(); map?.remove(); map = null }
}
/** What an OBD-II adapter told the Android app on this trip; it gets here by sync or a backup. */
function enginePanel(t, s) {
  const e = t.engine, m = U.metric(s), hot = e.maxTemp == null ? null : m ? e.maxTemp : Math.round(e.maxTemp * 9 / 5 + 32), c = colors()
  return [title('Engine'), h('div.grid', {}, e.fuelL != null && stat('Fuel used', (m || e.kg ? e.fuelL : e.fuelL / 3.78541).toFixed(2), e.kg ? 'kg' : m ? 'L' : 'gal'), e.fuelL > 0 && e.km >= .5 && stat('Mileage', ...U.economy(e.km, e.fuelL, s, e.kg)), stat('Highest', e.maxRpm, 'rpm'), hot != null && stat('Hottest', hot, m ? '°C' : '°F', e.maxTemp >= 115 ? c.red : ''), stat('Idling', U.dur(e.idleS))),
    panel(h('div.sub', {}, 'Engine speed (rpm)'), chart(cv => lineChart(cv, e.at.map(x => x.t), e.at.map(x => x.rpm), { color: c.fills[1] })), quiet('Read from the car by the Android app. Fuel is an estimate.'))]
}
function forceChart(cv, times, g, cursor) {
  const q = prepare(cv); if (!q || times.length < 2) return
  const { x, w, h: H } = q, c = colors(), top = Math.max(.3, g.reduce((a, b) => Math.max(a, Math.abs(b)), 0)) * 1.1, mid = H / 2, X = i => (times[i] - times[0]) / (times.at(-1) - times[0] || 1) * w, step = Math.max(1, Math.floor(g.length / 500))
  for (const [sign, col] of [[1, c.green], [-1, c.red]]) { x.beginPath(); x.moveTo(0, mid); for (let i = 0; i < g.length; i += step) { let v = 0; for (let j = i; j < Math.min(g.length, i + step); j++) if (g[j] * sign > Math.abs(v)) v = g[j]; x.lineTo(X(i), mid - v / top * mid) } x.lineTo(w, mid); x.closePath(); x.globalAlpha = .4; x.fillStyle = col; x.fill(); x.globalAlpha = 1; x.strokeStyle = col; x.lineWidth = 1; x.stroke() }
  x.strokeStyle = c.muted; x.beginPath(); x.moveTo(X(cursor), 0); x.lineTo(X(cursor), H); x.stroke()
}

function compare(root) {
  const s = data.settings, l = (twins ?? []).map(i => data.trips.find(t => t.id === i)); if (l.length !== 2 || !l[0] || !l[1]) return page(root, 'Compare', '', h('div.panel.muted', {}, 'One of these trips was deleted.'))
  const m = l.map(t => I.more(t.points)), avg = t => t.movingS > 0 ? t.distanceM / t.movingS * 3.6 : 0, row = (n, f, show) => { const [a, b] = [f(l[0], m[0]), f(l[1], m[1])]; const same = show(a) === show(b); return h('div.line.versus', {}, h('b.num' + (!same && a > b ? '.accent' : ''), {}, show(a)), h('span.sub', {}, n), h('b.num' + (!same && b > a ? '.accent' : ''), {}, show(b))) }, dist = v => U.dist(v, s), spd = v => U.spd(v, s)
  page(root, 'Compare', '', h('div.row.top', {}, l.map(t => h('div.grow', {}, thumb(t.points, 'small'), h('b', {}, I.title(data, t)), h('div.sub', {}, U.date(t.startedAt))))), panel(row('Distance', t => t.distanceM, dist), row('Duration', t => t.durationS, U.durShort), row('Driving', t => t.movingS, U.durShort), row('Idle', t => t.durationS - t.movingS, U.durShort), row('Average moving', avg, spd), row('Top speed', t => t.maxKmh, spd), row('Stops', (_, x) => x.stops.length, String), row('Climb', t => t.elevGainM, v => U.alt(v, s)), row('Hardest pull', (_, x) => x.peakAccelG, g2), row('Hardest braking', (_, x) => x.peakBrakeG, g2), row('Speed alerts', t => t.violations.length, String)))
}

/** A printable list. The phone's print window can save it as a PDF. */
export function report(list) {
  const s = data.settings, l = [...list].sort((a, b) => a.startedAt - b.startedAt), all = I.sum(l), w = I.sum(l.filter(t => t.tag === 'work')); $('#print')?.remove()
  document.body.append(h('section', { id: 'print' }, h('h1', {}, 'Trip report'), h('p', {}, l.length ? `${U.date(l[0].startedAt)} – ${U.date(l.at(-1).startedAt)}` : 'No trips'), h('p', {}, h('b', {}, `${count(all.trips, 'trip')} · ${U.dist(all.distanceM, s)} · ${U.durShort(all.movingS)} driving`)), h('p', {}, `Work: ${count(w.trips, 'trip')}, ${U.dist(w.distanceM, s)} · Personal: ${count(all.trips - w.trips, 'trip')}, ${U.dist(all.distanceM - w.distanceM, s)}`),
    h('table', {}, h('thead', {}, h('tr', {}, ['Date', 'Trip', 'Distance', 'Time', 'Tags'].map(x => h('th', {}, x)))), h('tbody', {}, l.map(t => { const n = I.title(data, t); return h('tr', {}, [`${day(t.startedAt)} ${U.time(t.startedAt)}`, [n, car(t.vehicleId), n === t.name && I.route(data, t), t.note].filter(Boolean).join(' · '), U.dist(t.distanceM, s), U.durShort(t.durationS), [t.tag === 'work' ? 'Work' : 'Personal', ...t.tags].join(', ')].map(x => h('td', {}, x))) }))), h('p', {}, 'Made with indieTrip. Distances come from GPS.')))
  window.print()
}

// ------------------------------------------------------------------ stats
let kind = 'week', ago = 0, whose = 'all', from = null, till = null
export const periodName = (k, [a, b]) => k === 'day' ? U.day(a) : k === 'month' ? U.month(a) : k === 'year' ? String(new Date(a).getFullYear()) : k === 'all' ? 'All time' : `${new Date(a).toLocaleDateString(locale(), { day: 'numeric', month: 'short' })} – ${U.date(b - 1)}`
export const periodBar = (kinds, k, n, label, pick, step) => [h('div.scroll', {}, kinds.map(([v, l]) => chip(l, v === k, () => pick(v)))), k !== 'all' && h('div.row.period', {}, k !== 'custom' && iconBtn('back', 'Earlier', () => step(n + 1)), h('b.grow', {}, label), k !== 'custom' && h('button.icon', { type: 'button', 'aria-label': 'Later', disabled: !n, onclick: () => step(n - 1) }, icon('next')))]
const tile = (ic, t, under, act) => h('button.tile', { type: 'button', onclick: act }, icon(ic), h('span.grow', {}, h('b.cut', {}, t), h('span.sub.cut', {}, under)))
export function statsScreen(root) { ({ cities, badges, records, trends, segments, segment: segmentPage, videos: r => { videosPage(r); return true }, friends: r => { friendsPage(r); return true } })[sub]?.(root) ?? (sub || overview(root)) }
const dates = (a, b, onA, onB) => { const date = (l, v, use) => h('label.field.grow', {}, l, h('input', { type: 'date', value: day(v), onchange: e => { const [y, m, d] = e.target.value.split('-').map(Number); if (y) { use(+new Date(y, m - 1, d)); draw() } } })); return h('div.row', {}, date('From', a, onA), date('To', b, onB)) }
const between = (a, b) => [Math.min(a, b), I.period('day', 0, Math.max(a, b))[1]]
let shown = null, quick = false
const allRuns = g => data.trips.flatMap(t => runsIn(g, t).map(r => [t, r])).sort((a, b) => b[1].t - a[1].t), times = n => n === 1 ? 'driven once' : `driven ${n} times`
function segments(root) {
  page(root, 'Segments', 'The same road, trip after trip', panel(data.segments.length ? data.segments.map(g => menu('road', g.name, `${U.dist(g.lengthM, data.settings)} · ${times(allRuns(g).length)}`, () => { shown = g.id; open('segment') })) : quiet('A segment is a stretch of road you drive often, such as the last part of your way to work. Open a trip, tap the three dots and choose "Save a segment". indieTrip then finds every trip that went that way.'))); return true
}
function segmentPage(root) {
  const s = data.settings, g = data.segments.find(x => x.id === shown), c = colors(); if (!g) { open('segments'); return true }
  const l = allRuns(g), secs = l.map(x => x[1].seconds), mean = secs.reduce((a, b) => a + b, 0) / l.length, f = [], edit = () => { f.length = 0; sheet('Edit segment', h('div.stack', {}, field('Name', { value: g.name, maxLength: 40 }, f), quiet("Deleting a segment doesn't change any trip.")), { save: () => putIn('segments', { ...g, name: f[0].value.trim() || g.name }), del: () => { shown = null; dropFrom('segments', g)() } }) }
  put(root, h('div.row', {}, iconBtn('back', 'Back', () => open('segments')), h('div.grow', {}, h('h1.cut', {}, g.name), h('p.sub', {}, U.dist(g.lengthM, s))), iconBtn('edit', 'Edit segment', edit)), still('mid.low', g.path.map(p => [p.lat, p.lng]), (x, at) => paintRoute(x, at, g.path.map(p => ({ ...p, kmh: 0 })))), OSM(),
    !l.length ? h('div.panel.muted', {}, 'No trip follows this road from start to end any more.') : [h('div.grid', {}, stat('Driven', l.length + '×'), stat('Usual time', U.dur(mean)), stat('Quickest', U.dur(Math.min(...secs))), stat('Slowest', U.dur(Math.max(...secs))), stat('Usual speed', ...pair(U.spd(g.lengthM / mean * 3.6, s))), stat('Last time', U.dur(secs[0]))),
      l.length > 1 && [title('Minutes, oldest to newest'), panel(chart(cv => { const v = secs.slice(0, 12).reverse().map(x => x / 60); bars(cv, v, v.map(() => ''), { last: true }) }))],
      title('Each time'), seg([[false, 'Newest first'], [true, 'Quickest first']], quick, v => { quick = v; draw() }, 'Order'), panel((quick ? [...l].sort((a, b) => a[1].seconds - b[1].seconds) : l).slice(0, 50).map(([t, r]) => line(`${U.date(r.t)}, ${U.time(r.t)}`, ['max ' + U.spd(r.maxKmh, s), car(t.vehicleId)].filter(Boolean).join(' · '), U.dur(r.seconds), () => go('trips', t.id), r.maxKmh > s.speedLimitKmh ? c.amber : null))), quiet('Times are for planning your day, not for racing. Amber: over your speed alert.')]); return true
}
function overview(root) {
  const s = data.settings, n = now(), real = I.counted(data.trips).filter(t => whose === 'all' || t.vehicleId === whose); from ??= I.period('day', 13, n)[0]; till ??= I.period('day', 0, n)[0]
  const r = kind === 'custom' ? between(from, till) : I.period(kind, ago, n, s.weekStart), l = I.within(real, r), x = I.sum(l), c = colors(), vals = I.badgeValues(data, n), got = I.badges.reduce((a, b) => a + b.goals.filter(g => vals[b.id] >= g).length, 0), pts = l.map(t => t.points)
  const was = ['day', 'week', 'month', 'year'].includes(kind) ? I.sum(I.within(real, I.period(kind, ago + 1, n, s.weekStart))).distanceM : 0, diff = x.distanceM - was
  const when = () => {
    if (kind === 'day') return hourChart(I.hours(l)); if (kind === 'month') return monthGrid(r, I.byDay(l))
    const months = kind === 'all' || kind === 'year' || r[1] - r[0] > 62 * 864e5, st = kind === 'all' ? [...Array(12).keys()].reverse().map(k => I.period('month', k, n)[0]).concat(I.period('month', 0, n)[1]) : months && kind === 'custom' ? I.steps('year', [I.period('month', 0, r[0])[0], r[1]]) : I.steps(kind, r), k = st.length - 1, gap = Math.max(1, Math.floor((k + 9) / 10))
    return chart(cv => bars(cv, st.slice(0, -1).map((a, i) => U.distVal(l.filter(t => t.startedAt >= a && t.startedAt < st[i + 1]).reduce((m, t) => m + t.distanceM, 0), s)), st.slice(0, -1).map((a, i) => months ? monthName(a, k > 6 ? 1 : 3) : k <= 7 ? new Date(a).toLocaleDateString(locale(), { weekday: 'short' }) : i % gap ? '' : String(new Date(a).getDate())), { fills: Array(k).fill(c.fills[1]) }))
  }
  const wd = I.weekdays(l), order = [...Array(7).keys()].map(i => (i + s.weekStart - 1) % 7), busiest = wd.indexOf(Math.max(...wd))
  const against = ['day', 'week', 'month', 'year'].includes(kind) && (was > 0 || x.distanceM > 0), byWhat = `Distance by ${kind === 'day' ? 'hour' : kind === 'year' || kind === 'all' ? 'month' : 'day'}`
  // The one number people come for, how it compares, and when it was driven
  const hero = h('div.panel.hero', {}, h('span.label', {}, 'Distance'), h('b.figure.num', {}, Math.round(U.distVal(x.distanceM, s)), h('small', {}, U.distUnit(s))), against && h('p.small.move' + (diff >= 0 ? '.accent' : '.muted'), {}, icon(diff >= 0 ? 'up' : 'down'), h('span', {}, `${U.dist(Math.abs(diff), s)} ${diff >= 0 ? 'more' : 'less'} than the ${kind} before`)),
    l.length ? [h('span.label.by', {}, byWhat), when()] : h('p.muted.gap', {}, 'No trips in this period.'))
  const numbers = l.length > 0 && h('div.grid', {}, stat('Trips', x.trips), stat('Driving', U.durShort(x.movingS)), stat('Idle', U.durShort(x.idleS)), stat('Avg moving', ...pair(U.spd(x.avgKmh, s))), stat('Top speed', ...pair(U.spd(x.maxKmh, s)), c.texts[U.zone(x.maxKmh, s.speedLimitKmh)]), stat('Total time', U.durShort(x.durationS)), stat('Climb', ...pair(U.alt(x.climbM, s))), stat('Alerts', x.alerts, '', x.alerts ? c.red : null), stat('Longest trip', ...pair(U.dist(Math.max(...l.map(t => t.distanceM)), s))))
  const explore = [title('Explore'), h('div.tiles2', {}, tile('city', 'Towns', `${I.cities(I.counted(data.trips)).length} visited`, () => open('cities')), tile('cup', 'Badges', `${got} of ${I.badges.length * 5}`, () => open('badges')), tile('clock', 'Records', 'Speed, sprints, days', () => open('records')), tile('trend', 'Trends', 'Month by month', () => open('trends')), tile('road', 'Segments', 'Same road, many trips', () => open('segments')), tile('video', 'Trip videos', 'Made on this phone', () => open('videos')), tile('invite', "Friends' totals", 'How far everyone in your groups drove', () => open('friends')))]
  const speeds = l.length > 0 && [title('Time at speed'), panel(speedShare(pts)), histChart(pts),
    kind !== 'day' && [title('When you drive'), panel(weekHeat(I.week(l), order)), panel(hourChart(I.hours(l))), kind !== 'week' && panel(chart(cv => bars(cv, order.map(i => U.distVal(wd[i], s)), order.map(i => dayShort(i)))), quiet(`Most on ${dayName(busiest)}s: ${U.dist(wd[busiest], s)}`))], title('All routes'), allRoutes(l), OSM()]
  const longest = l.length > 0 && [title('Trips', l.length), panel([...l].sort((a, b) => b.distanceM - a.distanceM).slice(0, 5).map(t => line(I.title(data, t), `${U.day(t.startedAt)} · ${U.time(t.startedAt)}`, U.dist(t.distanceM, s), () => go('trips', t.id))), l.length > 5 && quiet('The five longest. All of them are in the Trips tab.'))]
  put(root, head('Insights', 'Your driving at a glance'),
    periodBar([['day', 'Day'], ['week', 'Week'], ['month', 'Month'], ['year', 'Year'], ['all', 'All time'], ['custom', 'Custom']], kind, ago, periodName(kind, r), k => { kind = k; ago = 0; draw() }, k => { ago = k; draw() }), kind === 'custom' && dates(from, till, v => { from = v }, v => { till = v }),
    data.vehicles.length > 1 && h('div.scroll', {}, [['all', 'All vehicles'], ...data.vehicles.map(v => [v.id, v.name])].map(([k, t]) => chip(t, whose === k, () => { whose = k; draw() }))),
    h('div.cols.wide2', {}, h('div', {}, hero, numbers, explore), h('div.right', {}, speeds), h('div', {}, longest)))
}
function allRoutes(l) {
  const lines = l.slice(0, 200).map(t => { const e = Math.max(1, Math.floor(t.points.length / 100)); return t.points.filter((_, i) => i % e === 0 || i === t.points.length - 1) }).filter(p => p.length > 1)
  return h('div.opens', { onclick: () => routesMap(l) }, still('mid', lines.flat().map(p => [p.lat, p.lng]), (x, at) => { x.strokeStyle = '#1f63d6b3'; x.lineWidth = 3; x.lineJoin = 'round'; for (const p of lines) { x.beginPath(); p.forEach((q, i) => i ? x.lineTo(...at(q.lat, q.lng)) : x.moveTo(...at(q.lat, q.lng))); x.stroke() } }), lines.length > 0 && h('button.fit', { type: 'button', 'aria-label': 'Open the map' }, icon('wide')))
}
function heat(e, share) { if (share > 0) { const k = Math.round(25 + 75 * share); e.style.background = `color-mix(in srgb, var(--f2) ${k}%, var(--surface2))`; if (k > 35 && document.documentElement.dataset.theme === 'dark') e.style.color = '#12160a' } return e }
function monthGrid(r, metres) {
  const s = data.settings, days = I.steps('month', r).slice(0, -1), top = Math.max(0, ...metres.values()), note = quiet('Tap a day to see its distance'), lead = (((I.dayNo(days[0]) + 3) % 7 + 7) % 7 - (s.weekStart - 1) + 7) % 7, m = t => metres.get(I.dayNo(t)) ?? 0
  return [h('div.month', {}, [...Array(7).keys()].map(i => h('span.sub', {}, dayName((i + s.weekStart - 1) % 7)[0])), Array.from({ length: lead }, () => h('span')), days.map(t => heat(h('button' + (m(t) ? '.some' : ''), { type: 'button', 'aria-label': `${U.day(t)}, ${U.dist(m(t), s)}`, onclick: () => { note.textContent = T(`${U.day(t)}: ${U.dist(m(t), s)}`) } }, String(new Date(t).getDate())), top && m(t) / top))), note]
}
function weekHeat(w, order) {
  const top = Math.max(...w.flat()); let best = [0, 0]; w.forEach((r, d) => r.forEach((v, k) => { if (v > w[best[0]][best[1]]) best = [d, k] }))
  return [h('div.week', { role: 'img', 'aria-label': 'Driving by weekday and hour' }, order.map(d => [h('span', {}, dayShort(d)), w[d].map(v => heat(h('i'), top && v / top))]), h('span'), ['0:00', '6:00', '12:00', '18:00'].map(x => h('span.hour', {}, x))), top > 0 && quiet(`Busiest: ${dayName(best[0])}s from ${best[1]}:00 to ${best[1] + 1}:00`)]
}

let cKind = 'all', cAgo = 0, recent = false
const progress = (share, col) => { const i = h('i', { bg: col }); i.style.width = Math.min(100, share * 100) + '%'; return h('div.progress', {}, i) }
function cities(root) {
  repaint = () => { if (sub === 'cities') cities(root) }; const n = now(), all = I.counted(data.trips), r = I.period(cKind, cAgo, n), l = I.cities(I.within(all, r)), wait = data.trips.filter(t => t.points.length && (!t.from || !t.to)).length, goal = I.cityGoals.find(g => g > l.length) ?? l.length, newest = [...l].sort((a, b) => b.firstAt - a.firstAt)[0], was = cKind === 'all' ? 0 : I.cities(I.within(all, I.period(cKind, cAgo + 1, n))).length, diff = l.length - was
  page(root, 'Towns visited', 'Where your trips started and ended', periodBar([['all', 'All time'], ['year', 'Year'], ['month', 'Month']], cKind, cAgo, periodName(cKind, r), k => { cKind = k; cAgo = 0; draw() }, k => { cAgo = k; draw() }),
    !data.settings.placeNames ? panel(h('p.amber', {}, 'Place names are off, so new trips have no towns.'), btn('Turn on place names', () => set({ placeNames: true }), 'plain')) : wait > 0 && panel(quiet(`${count(wait, 'trip')} still ${wait === 1 ? 'needs its' : 'need their'} place names. They are looked up while indieTrip is open.`)),
    !l.length ? h('div.panel.muted', {}, 'No towns in this period yet.') : [still('mid', l.map(c => [c.lat, c.lng]), (x, at) => [...l].sort((a, b) => a.visits - b.visits).forEach(c => { const [a, b] = at(c.lat, c.lng), rad = 11 + Math.min(9, c.visits * .6); for (const [q, f] of [[rad + 2, '#fff'], [rad, '#1f63d6']]) { x.fillStyle = f; x.beginPath(); x.arc(a, b, q, 0, 7); x.fill() } x.fillStyle = '#fff'; x.font = '700 12px system-ui'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(c.visits, a, b) })), OSM(),
      panel(h('div', {}, h('b.huge.num', {}, l.length), h('span.muted', {}, ` of ${goal} towns`)), progress(l.length / goal, 'var(--f2)'), h('p.gap', {}, `Newest: ${newest.name}, ${U.date(newest.firstAt)}`), cKind !== 'all' && h('p.sub' + (diff > 0 ? '.accent' : ''), {}, diff ? `${count(Math.abs(diff), 'town')} ${diff > 0 ? 'more' : 'fewer'} than the ${cKind} before` : `As many as the ${cKind} before`)),
      h('div.gap', {}, seg([[false, 'Most visited'], [true, 'Most recent']], recent, v => { recent = v; draw() }, 'Order')), panel(l.sort((a, b) => (recent ? 0 : b.visits - a.visits) || b.lastAt - a.lastAt).map(c => line(c.name, 'Last on ' + U.date(c.lastAt), count(c.visits, 'trip'), () => searchTrips(c.name))))]); return true
}
const PICS = { distance: 'trips', longest: 'way', trips: 'garage', hours: 'clock', climb: 'hill', cities: 'city', streak: 'fire', calm: 'leaf', early: 'sun', night: 'moon', weekend: 'day', logs: 'note' }
function badges(root) {
  const v = I.badgeValues(data, now()), run = I.streak(I.counted(data.trips), now()), lv = b => b.goals.filter(g => v[b.id] >= g).length, light = document.documentElement.dataset.theme === 'light', col = n => ['var(--faint)', light ? '#96561f' : '#d49a6a', light ? '#5b6874' : '#b9c3cc', 'var(--amber)', light ? '#00766b' : '#45d6c8', light ? '#1f63d6' : '#5aa2ff'][n]
  page(root, 'Badges', `${I.badges.reduce((a, b) => a + lv(b), 0)} of ${I.badges.length * 5} levels reached`, h('div.grid.two', {}, stat('Streak now', run.now, run.now === 1 ? 'day' : 'days'), stat('Best streak', run.best, run.best === 1 ? 'day' : 'days')),
    [...I.badges].sort((a, b) => lv(b) - lv(a)).map(b => { const n = lv(b), has = v[b.id], next = b.goals[n], k = Math.floor(has), pic = h('span.pic.round', {}, icon(PICS[b.id])), name = h('b.small', {}, n ? I.levels[n - 1] : ''); pic.style.color = name.style.color = col(n); return h('div.panel.row', {}, pic, h('div.grow', {}, h('div.row', {}, h('b.grow', {}, b.title), name), h('div.sub', {}, `${k.toLocaleString('en-US')} ${k === 1 ? b.what.replace(/^(trip|hour|town|day)s/, '$1') : b.what}`), progress(next ? has / next : 1, col(n)), h('div.sub', {}, next ? `${I.levels[n]} at ${next.toLocaleString('en-US')}` : 'All levels reached'))) }), h('p.sub.gap', {}, 'Driving fast earns nothing here.')); return true
}
function records(root) {
  const s = data.settings, real = I.counted(data.trips), c = colors(), by = (f, n) => [...real].sort((a, b) => f(b) - f(a)).slice(0, n), row = (t, v, i, col) => line(`${i + 1}.  ${I.title(data, t)}`, [U.date(t.startedAt), car(t.vehicleId)].filter(Boolean).join(' · '), v, () => go('trips', t.id), col), board = (n, l, none) => [title(n), panel(l.length ? l : quiet(none))]
  const runs = Object.entries(data.sprints.reduce((o, x) => ((o[x.label] ??= []).push(x), o), {})).sort(), [a, b] = U.metric(s) ? [20, 60] : [15 * 1.609344, 40 * 1.609344], roll = real.map(t => [t, I.rolling(t.points, a, b)]).filter(x => x[1] != null).sort((x, y) => x[1] - y[1]).slice(0, 3)
  const days = Object.values(real.reduce((o, t) => ((o[I.dayNo(t.startedAt)] ??= []).push(t), o), {})).map(l => [l, l.reduce((m, t) => m + t.distanceM, 0)]).sort((x, y) => y[1] - x[1]).slice(0, 5), al = real.flatMap(t => t.violations.map(v => [t, v])).sort((x, y) => y[1].t - x[1].t).slice(0, 20)
  page(root, 'Records', 'All time', board('Top speeds', by(t => t.maxKmh, 10).map((t, i) => row(t, U.spd(t.maxKmh, s), i, c.texts[U.zone(t.maxKmh, s.speedLimitKmh)])), 'Your fastest moments will show up here.'),
    title('Sprints'), panel(!runs.length && !roll.length && quiet('Accelerate from a stop to time 0–60 and 0–100 runs automatically.'), runs.map(([l, xs]) => [h('span.label.gap', {}, `${l} · ${count(xs.length, 'run')}, average ${(xs.reduce((m, x) => m + x.seconds, 0) / xs.length).toFixed(2)} s`), [...xs].sort((x, y) => x.seconds - y.seconds).slice(0, 3).map((x, i, o) => line(`${i + 1}.  ${car(x.vehicleId)}`, U.date(x.at) + (i ? ` · +${(x.seconds - o[0].seconds).toFixed(2)} s` : ''), x.seconds.toFixed(2) + ' s', x.tripId && data.trips.some(t => t.id === x.tripId) ? () => go('trips', x.tripId) : null, i ? null : c.accent))]),
      roll.length > 0 && [h('span.label.gap', {}, `${Math.round(U.speed(a, s))}–${Math.round(U.speed(b, s))} ${U.speedUnit(s)} while rolling`), roll.map(([t, x], i) => line(`${i + 1}.  ${car(t.vehicleId)}`, U.date(t.startedAt), x.toFixed(2) + ' s', () => go('trips', t.id)))], runs.length > 0 && quiet("GPS gives one speed a second, so expect a few tenths either way. Only try this where it's safe and allowed.")),
    board('Longest trips', by(t => t.distanceM, 5).map((t, i) => row(t, U.dist(t.distanceM, s), i)), 'No trips yet.'), board('Biggest driving days', days.map(([l, m], i) => line(`${i + 1}.  ${U.date(l[0].startedAt)}`, `${count(l.length, 'trip')} · ${U.durShort(l.reduce((x, t) => x + t.movingS, 0))} driving`, U.dist(m, s))), 'No trips yet.'), board('Most climbing', by(t => t.elevGainM, 3).filter(t => t.elevGainM >= 10).map((t, i) => row(t, U.alt(t.elevGainM, s), i)), 'No trips yet.'),
    board('Speed alerts', al.map(([t, v]) => line(I.title(data, t), `${U.day(v.t)} · ${U.time(v.t)}`, U.spd(v.peakKmh, s), () => go('trips', t.id), c.red)), 'No speed alerts. Well done.')); return true
}
let tKind = 'month'
function trends(root) {
  const s = data.settings, real = I.counted(data.trips), n = now(), st = [...Array(12).keys()].reverse().map(k => I.period(tKind, k, n, s.weekStart)), sums = st.map(r => I.sum(I.within(real, r))), names = st.map((r, i) => tKind === 'month' ? monthName(r[0]) : i % 2 ? new Date(r[0]).toLocaleDateString(locale(), { day: 'numeric', month: 'numeric' }) : '')
  const one = (t, v, mean, f) => { const had = v.filter(x => x > 0); return [title(t, f(v.at(-1))), panel(chart(cv => bars(cv, v, names, { last: true, fmt: () => '' })), quiet(!had.length ? 'Nothing yet' : mean ? 'Usual: ' + f(had.reduce((a, b) => a + b, 0) / had.length) : 'Highest: ' + f(Math.max(...v))))] }
  page(root, 'Trends', `The last twelve ${tKind}s`, seg([['week', 'Weeks'], ['month', 'Months']], tKind, v => { tKind = v; draw() }, 'Step'), one('Distance', sums.map(x => x.distanceM), true, v => U.dist(v, s)), one('Time driving', sums.map(x => x.movingS), true, U.durShort), one('Average moving speed', sums.map(x => x.avgKmh), true, v => U.spd(v, s)), one('Top speed', sums.map(x => x.maxKmh), false, v => U.spd(v, s)), one('Climb', sums.map(x => x.climbM), true, v => U.alt(v, s)),
    one('Hardest pull or braking', st.map(r => I.within(real, r).reduce((m, t) => { const x = I.more(t.points); return Math.max(m, x.peakAccelG, x.peakBrakeG) }, 0)), false, g2)); return true
}

// ------------------------------------------------------------------ garage pages
export const putIn = (k, o) => store.update(d => { d[k] = d[k].some(x => x.id === o.id) ? d[k].map(x => x.id === o.id ? o : x) : [...d[k], o] }), dropFrom = (k, o) => () => store.update(d => { d[k] = d[k].filter(x => x.id !== o.id) })
/** A text field with the usual answers below it. */
export function suggest(label, value, options, f, props = {}) { const box = field(label, { value: value ?? '', maxLength: 24, ...props }, f), i = f.at(-1); return h('div', {}, box, h('div.scroll.in', {}, [...new Set(options.filter(Boolean))].slice(0, 12).map(o => chip(o, false, () => { i.value = i.value === o ? '' : o })))) }
export const usual = kind => I.names(data, kind).map(x => x[0])
export const docState = t => { const n = I.dayNo(t) - I.dayNo(now()); return n < 0 ? 'Ran out on ' + U.date(t) : n === 0 ? 'Runs out today' : n <= 30 ? `Runs out in ${count(n, 'day')}` : 'Until ' + U.date(t) }
/** The page that is open inside the Garage, if any. */
export const inGarage = () => tab === 'garage' ? sub : null
/** Label, number and unit of the mileage: one line for each fuel. */
export function economy(fuel) { const s = data.settings, l = mileage(fuel); return l.length ? l.map(m => [l.length === 1 ? 'Mileage' : m.kg ? 'CNG mileage' : 'Petrol mileage', ...U.economy(m.km, m.amount, s, m.kg)]) : [['Mileage', '—', U.economyUnit(s)]] }
export function garagePage(root, eco) { ({ vehicle: r => vehiclePage(r, eco), fuellog: fuelPage, expenses: expensePage, service: servicePage, vehicles: vehiclesPage, costs, workshops, places, tags, names, onlytags: r => tags(r, 'tags'), rules: r => tags(r, 'rules'), fueltypes: r => names(r, 'fuel'), payments: r => names(r, 'pay'), stations: r => names(r, 'station') })[sub]?.(root) }
/** What has no tab of its own, and everything the user can set up. */
export function moreScreen(root, { sharing, fresh }) {
  if (sub) return garagePage(root)
  const list = (l, none) => l.length ? l.slice(0, 4).map(T).join(', ') + (l.length > 4 ? '…' : '') : none, of = k => I.names(data, k).map(x => x[0]), on = data.rules.filter(r => !r.off).length
  const top = (k, ic, t, under, mark) => { const m = menu(ic, t, under, () => go(k)); m.dataset.to = k; if (mark) m.lastChild.before(mark); return m }
  put(root, head('More', 'Live, alerts, settings and your lists'), panel(top('live', 'live', 'Live', sharing ? 'You are sharing your location' : 'Groups, friends and calls for help', sharing && h('span.number.on', {}, 'On')), top('alerts', 'ring', 'Alerts', 'Everything you were notified about', fresh > 0 && h('span.number', { 'aria-label': `${fresh} new` }, String(fresh))), top('settings', 'settings', 'Settings', 'Driving, display, sync and your data')),
    title('Vehicle and fuel'), panel(menu('garage', 'Vehicles', data.vehicles.map(v => v.name).join(', '), () => open('vehicles')), menu('fuel', 'Fuel types', list(of('fuel'), 'What you can pick when you fill up'), () => open('fueltypes')), menu('note', 'Payment methods', list(of('pay'), 'Cash, card and others'), () => open('payments')), menu('city', 'Fuel stations', list(of('station'), 'The stations you use'), () => open('stations')), menu('tool', 'Workshops', data.workshops.map(w => w.name).join(', ') || 'Names and phone numbers', () => open('workshops'))),
    title('Trips'), panel(menu('mark', 'Saved places', data.places.map(p => p.name).join(', ') || 'Home, work and others', () => open('places')), menu('tag', 'Tags', ['Work', 'Personal', ...data.tags].map((t, i) => i < 2 ? T(t) : t).join(', '), () => open('onlytags')), menu('rule', 'Automation rules', data.rules.length ? `${count(data.rules.length, 'rule')} · ${on} on` : 'Tag trips by themselves', () => open('rules'))))
}
function docSheet(o) {
  const f = [], old = data.docs.some(x => x.id === o.id)
  sheet(old ? 'Edit document' : 'Add a document', h('div.stack', {}, suggest('What', o.kind, ['Insurance', 'Registration', 'Pollution certificate', 'Permit', 'Warranty'], f), field('Number (optional)', { value: o.number ?? '', maxLength: 40 }, f), field('Valid until (optional)', { type: 'date', value: o.expires ? day(o.expires) : '' }, f), field('Note (optional)', { value: o.note ?? '', maxLength: 120 }, f)), { save: () => putIn('docs', { ...o, kind: f[0].value.trim() || 'Document', number: f[1].value.trim() || null, expires: fromDay(f[2].value, null), note: f[3].value.trim() || null }), del: old ? dropFrom('docs', o) : null })
}
function vehiclePage(root, economy) {
  const s = data.settings, v = activeVehicle(data), l = I.counted(data.trips).filter(t => t.vehicleId === v.id).sort((a, b) => b.startedAt - a.startedAt), x = I.sum(l), high = l.reduce((m, t) => t.points.reduce((a, p) => p.alt != null && (a == null || p.alt > a) ? p.alt : a, m), null), docs = data.docs.filter(o => o.vehicleId === v.id).sort((a, b) => (a.expires ?? 9e15) - (b.expires ?? 9e15))
  const last = data.trips.filter(t => t.vehicleId === v.id && !t.imported && t.points.length).sort((a, b) => b.endedAt - a.endedAt)[0], p = last?.points.at(-1)
  page(root, v.name, [cap(v.type), v.plate].filter(Boolean).join(' · '), h('div.grid', {}, stat('Odometer', ...pair(U.odo(v.odometerKm, s))), stat('Trips', x.trips), stat('Recorded', ...pair(U.dist(x.distanceM, s))), stat('Driving', U.durShort(x.movingS)), stat('Total cost', U.money(I.costs(data, [-9e15, 9e15], v.id).total, s)), economy.map(e => stat(...e)), stat('Top speed', ...pair(U.spd(x.maxKmh, s))), stat('Highest', ...(high == null ? ['—'] : pair(U.alt(high, s)))), stat('Alerts', x.alerts)),
    p && [title('Last parked'), still('mid.low', [[p.lat, p.lng]], (g, at) => { const [a, b] = at(p.lat, p.lng); for (const [r, f] of [[11, '#fff'], [8, '#1f63d6']]) { g.fillStyle = f; g.beginPath(); g.arc(a, b, r, 0, 7); g.fill() } }), OSM(), h('b', {}, I.toName(data, last) ?? U.coords(p.lat, p.lng, s)), quiet(`Since ${U.day(p.t)}, ${U.time(p.t)}, where your last trip ended`), h('div.row.gap', {}, h('a.btn.main', { href: mapLink(p, true), target: '_blank', rel: 'noopener noreferrer' }, 'Directions'), btn('Copy coordinates', () => copyText(`${p.lat.toFixed(6)}, ${p.lng.toFixed(6)}`)))],
    title('Documents'), panel(docs.length ? docs.map(o => menu('note', o.kind, [o.expires && docState(o.expires), o.number].filter(Boolean).join(' · '), () => docSheet(o))) : quiet("Insurance, registration, permits: note the number and when it runs out. You'll see a warning in the Garage 30 days before."), btn('Add a document', () => docSheet({ id: id(), vehicleId: v.id, kind: '', number: null, expires: null, note: null }), 'plain')),
    l.length > 0 && [title('Latest trips'), panel(l.slice(0, 5).map(t => line(I.title(data, t), `${U.day(t.startedAt)} · ${U.time(t.startedAt)}`, U.dist(t.distanceM, s), () => go('trips', t.id))))])
}
export const copyText = t => navigator.clipboard?.writeText(t).then(() => toast('Copied'), () => toast(t)) ?? toast(t)
/** The user's own lists of fuels, ways to pay and stations. */
function names(root, only) {
  const edit = (kind, old, n = 0) => { const f = []; sheet(old ? 'Edit name' : 'Add a name', h('div.stack', {}, field('Name', { value: old ?? '', maxLength: 24 }, f), n > 0 && quiet(`A new name also changes the ${n === 1 ? 'entry' : n + ' entries'} that use it. If you delete it, those stay but lose this detail.`)), { save: () => { const v = f[0].value.trim(); if (!v) return 'Enter a name.'; if (v !== old) change(d => I.rename(d, kind, old, v)) }, del: old ? () => change(d => I.rename(d, kind, old, null)) : null }) }
  page(root, { fuel: 'Fuel types', pay: 'Payment methods', station: 'Fuel stations' }[only] ?? 'Fuel, payment, stations', 'What you can pick when you log costs', [['fuel', 'Fuel types', 'fuel', 'Add a fuel type'], ['pay', 'Ways to pay', 'note', 'Add a way to pay'], ['station', 'Stations', 'mark', 'Add a station']].filter(x => !only || x[0] === only).map(([k, t, ic, add]) => { const l = I.names(data, k); return [!only && title(t), panel(l.length ? l.map(([n, c]) => menu(ic, n, !c ? 'Not used yet' : c === 1 ? 'Used once' : `Used ${c} times`, () => edit(k, n, c))) : quiet('Stations you type in a fill-up show up here.'), btn(add, () => edit(k, null), 'plain'))] }))
}
let mFrom = null, mTill = null, mKind = 'month', mAgo = 0, mCar = 'all', mShow = 'all', big = false
function costs(root) {
  mFrom ??= I.period('month', 0, now())[0]; mTill ??= I.period('day', 0, now())[0]
  const s = data.settings, n = now(), r = mKind === 'custom' ? between(mFrom, mTill) : I.period(mKind, mAgo, n), who = mCar === 'all' ? null : mCar, x = I.costs(data, r, who), c = colors(), again = f => v => { f(v); draw() }, km = I.sum(I.within(I.counted(data.trips), r).filter(t => !who || t.vehicleId === who)).distanceM, mine = l => l.filter(o => o.date >= r[0] && o.date < r[1] && (!who || o.vehicleId === who)), months = [...Array(12).keys()].reverse().map(k => I.period('month', k, n)), info = o => [U.date(o.date), car(o.vehicleId), data.workshops.find(w => w.id === o.workshopId)?.name, o.paidWith].filter(Boolean).join(' · ')
  const rows = [...mine(data.fuel).map(f => ['fuel', [f.fuelType ?? 'Fuel', f.station].filter(Boolean).join(' · '), info(f), f.date, f.totalCost]), ...mine(data.expenses).map(e => [e.category === 'service' || e.category === 'repair' ? 'service' : 'other', [catName(e.category), e.note].filter(Boolean).join(' · '), info(e), e.date, e.amount])].filter(o => mShow === 'all' || o[0] === mShow).sort((a, b) => big ? b[4] - a[4] : b[3] - a[3])
  page(root, 'Costs', 'Fuel, service and everything else', periodBar([['month', 'Month'], ['year', 'Year'], ['all', 'All time'], ['custom', 'Custom']], mKind, mAgo, periodName(mKind, r), again(k => { mKind = k; mAgo = 0 }), again(k => { mAgo = k })), mKind === 'custom' && dates(mFrom, mTill, v => { mFrom = v }, v => { mTill = v }), data.vehicles.length > 1 && seg([['all', 'All vehicles'], ...data.vehicles.map(v => [v.id, v.name])], mCar, again(v => { mCar = v }), 'Vehicle'),
    h('div.grid', {}, stat('Spent', U.money(x.total, s)), stat('Driven', ...pair(U.dist(km, s))), stat('Per ' + U.distUnit(s), km > 1000 ? U.money(x.total / U.distVal(km, s), { ...s, currencyDecimals: 2 }) : '—')), panel(x.total > 0 ? donut([['Fuel', x.fuel, c.fills[1]], ['Service', x.service, c.fills[2]], ['Other', x.other, c.faint]], U.money(x.total, s), v => U.money(v, s)) : quiet('Nothing spent in this period.')),
    title('Month by month'), panel(chart(cv => bars(cv, months.map(m => I.costs(data, m, who).total), months.map(m => monthName(m[0])), { last: true, fmt: () => '' }))), title('What you paid'), seg([['all', 'All'], ['fuel', 'Fuel'], ['service', 'Service'], ['other', 'Other']], mShow, again(v => { mShow = v }), 'Kind'), seg([[false, 'Newest first'], [true, 'Biggest first']], big, again(v => { big = v }), 'Order'), panel(rows.length ? rows.slice(0, 100).map(o => line(o[1], o[2], U.money(o[4], s))) : quiet('Nothing here.')))
}
function workshops(root) {
  const edit = w => { const f = [], old = data.workshops.some(x => x.id === w.id); sheet(old ? 'Edit workshop' : 'Add a workshop', h('div.stack', {}, field('Name', { value: w.name, maxLength: 40 }, f), field('Phone (optional)', { type: 'tel', value: w.phone ?? '', maxLength: 20 }, f), field('Address or note (optional)', { value: w.note ?? '', maxLength: 120 }, f)), { save: () => putIn('workshops', { id: w.id, name: f[0].value.trim() || 'Workshop', phone: f[1].value.trim() || null, note: f[2].value.trim() || null }), del: old ? () => store.update(d => { d.workshops = d.workshops.filter(x => x.id !== w.id); d.expenses = d.expenses.map(e => e.workshopId === w.id ? { ...e, workshopId: null } : e) }) : null }) }
  page(root, 'Workshops', 'Pick one when you add a service expense', h('div.gap', {}, btn('Add a workshop', () => edit({ id: id(), name: '' }), 'main', 'plus')), data.workshops.map(w => { const l = data.expenses.filter(e => e.workshopId === w.id); return panel(menu('tool', w.name, [w.note, l.length > 0 && `${count(l.length, 'visit')}, ${U.money(l.reduce((a, e) => a + e.amount, 0), data.settings)}`].filter(Boolean).join(' · '), () => edit(w)), w.phone && h('a.link.accent', { href: 'tel:' + w.phone.replace(/[^\d+*#]/g, '') }, 'Call ' + w.phone)) }))
}

// ------------------------------------------------------------------ places, tags, settings pages
function placeSheet(p, done) {
  const f = [], old = data.places.some(x => x.id === p.id); let r = p.radiusM, pump = !!p.pump; const sizes = h('div'), show = () => sizes.replaceChildren(h('span.label', {}, 'How close counts'), seg([[100, '100 m'], [150, '150 m'], [300, '300 m'], [1000, '1 km']], r, v => { r = v; show() }, 'How close counts')); show()
  sheet(old ? 'Edit place' : 'Save a place', h('div.stack', {}, field('Name, such as Home', { value: p.name, maxLength: 40 }, f), field('Coordinates', { value: p.lat == null ? '' : `${p.lat.toFixed(6)}, ${p.lng.toFixed(6)}` }, f), rec.live.lat != null && btn('Use where I am now', () => { f[1].value = `${rec.live.lat.toFixed(6)}, ${rec.live.lng.toFixed(6)}` }, 'plain'), sizes, toggle('This is a petrol pump', 'Asks about the fuel when you stop here', pump, x => { pump = x })), {
    save: () => { const m = f[1].value.match(/(-?\d{1,3}(?:\.\d+)?)\s*[, ]\s*(-?\d{1,3}(?:\.\d+)?)/); if (!f[0].value.trim()) return 'Give it a name.'; if (!m || Math.abs(m[1]) > 90 || Math.abs(m[2]) > 180) return 'Enter coordinates such as 12.9716, 77.5946.'; putIn('places', { ...p, name: f[0].value.trim(), lat: +m[1], lng: +m[2], radiusM: r, pump }); done?.(p.id) },
    del: old ? () => store.update(d => { d.places = d.places.filter(x => x.id !== p.id); d.rules = d.rules.filter(x => ![x.placeId, x.fromPlaceId, x.toPlaceId].includes(p.id)) }) : null })
}
function places(root) {
  page(root, 'Saved places', 'Your own names for places', h('div.gap', {}, btn('Add a place', () => placeSheet({ id: id(), name: '', lat: rec.live.lat ?? null, lng: rec.live.lng ?? null, radiusM: 150 }), 'main', 'plus')), panel(data.places.length ? data.places.map(p => menu(p.pump ? 'fuel' : 'mark', p.name, U.coords(p.lat, p.lng, data.settings), () => placeSheet(p))) : quiet("Open a trip and tap the bookmark beside its start or end. That's the quickest way to save home or work.")))
}
/** Minutes of the day as the phone writes them. */
const clock = m => U.time(new Date(2026, 0, 1, Math.floor(m / 60) % 24, m % 60)), since0 = r => r.fromHour == null ? null : r.fromHour * 60 + (r.fromMin ?? 0), until = r => r.toHour == null ? null : r.toHour * 60 + (r.toMin ?? 0)
const words = r => {
  const days = [...r.days].sort().join(''), place = i => data.places.find(p => p.id === i)?.name ?? 'a deleted place', a = r.fromPlaceId, b = r.toPlaceId, far = x => U.dist(x * 1000, data.settings)
  return [r.placeId && 'at ' + place(r.placeId), a && b ? `${place(a)} ${r.bothWays ? '↔' : '→'} ${place(b)}` : a ? 'starting at ' + place(a) : b && 'ending at ' + place(b), r.vehicleId && 'with ' + (car(r.vehicleId) || 'a deleted vehicle'),
    days && days !== '1234567' && (days === '12345' ? 'on weekdays' : days === '67' ? 'on weekends' : 'on ' + [...days].map(d => dayShort(d - 1)).join(', ')), (r.fromHour != null || r.toHour != null) && `from ${clock(since0(r) ?? 0)} to ${clock(until(r) ?? 1440)}`,
    r.minKm != null && `longer than ${far(r.minKm)}`, r.maxKm != null && `shorter than ${far(r.maxKm)}`].filter(Boolean).map(T).join(', ') || 'every trip'
}
/** What a rule does, as its name. */
const does = r => [I.kindOf(r) && cap(I.kindOf(r)), ...I.ownTags(r), r.setVehicleId && (car(r.setVehicleId) || 'a deleted vehicle'), r.fav && 'Favourite', r.noStats && 'Not in stats', r.start && 'Starts the trip'].filter(Boolean).map(T).join(' + ')
const IDEAS = ['School', 'Client', 'Holiday'], WEEK = [1, 2, 3, 4, 5, 6, 7]
/** When this, then that. The rules run in insights.js: `begun` when a trip starts, `tagged` when it is saved. */
function ruleSheet(o) {
  const r = structuredClone(o), old = data.rules.some(x => x.id === r.id), f = [], box = h('div.stack'), s = data.settings, km = U.metric(s) ? 1 : 1.609344, show1 = v => v == null ? '' : String(Math.round(v / km * 10) / 10)
  let kind = I.kindOf(r), own = I.ownTags(r)
  const choose = (label, opts, k) => { const e = h('select', { 'data-key': k, onchange: () => { r[k] = opts[e.selectedIndex][0]; show() } }, opts.map(([v, n]) => h('option', { selected: (r[k] ?? null) === v }, n))); return h('label.field', {}, label, e) }
  /** A saved place, or a new one made on the spot. */
  const where = (label, k) => {
    const opts = [[null, 'Anywhere'], ...data.places.filter(p => !p.pump || p.id === r[k]).map(p => [p.id, p.name]), ['+', 'Save a new place…']]
    const e = h('select', { 'data-key': k, onchange: () => { const v = opts[e.selectedIndex][0]; if (v !== '+') { r[k] = v; return show() } show(); placeSheet({ id: id(), name: '', lat: rec.live.lat ?? null, lng: rec.live.lng ?? null, radiusM: 150 }, n => { r[k] = n; show() }) } }, opts.map(([v, n]) => h('option', { selected: (r[k] ?? null) === v }, n))); return h('label.field', {}, label, e)
  }
  const time = (label, a, b, now) => h('label.field', {}, label, h('input', { type: 'time', value: now == null ? '' : `${String(Math.floor(now / 60) % 24).padStart(2, '0')}:${String(now % 60).padStart(2, '0')}`, onchange: e => { const [x, y] = e.target.value.split(':').map(Number); if (e.target.value === '') r[a] = null; else { r[a] = b === 'toMin' && !x && !y ? 24 : x } r[b] = e.target.value === '' ? 0 : y } }))
  const fresh = field('Or a new tag', { value: '', maxLength: 24 }, f), lo = field(`At least (${U.distUnit(s)})`, { inputMode: 'decimal', value: show1(r.minKm) }, f), hi = field(`At most (${U.distUnit(s)})`, { inputMode: 'decimal', value: show1(r.maxKm) }, f), days = l => { r.days = l; show() }
  const some = data.vehicles.length > 1
  const show = () => {
    const at = document.activeElement?.dataset?.key
    box.replaceChildren(h('div.block', {}, h('b.when', {}, 'WHEN'), h('div.pair.gap', {}, where('From', 'fromPlaceId'), where('To', 'toPlaceId')), r.fromPlaceId && r.toPlaceId ? toggle('Also the way back', null, !!r.bothWays, x => { r.bothWays = x }) : '', data.places.length ? where('Or: starts or ends at', 'placeId') : '',
      h('span.label.gap', {}, 'Day (none picked: every day)'), h('div.week7', {}, WEEK.map(d => h('button' + (r.days.includes(d) ? '.on' : ''), { type: 'button', 'data-key': 'd' + d, 'aria-pressed': String(r.days.includes(d)), 'aria-label': dayName(d - 1), onclick: () => days(r.days.includes(d) ? r.days.filter(x => x !== d) : [...r.days, d].sort()) }, dayShort(d - 1)))),
      h('div.wrap', {}, chip('Weekdays', r.days.join('') === '12345', () => days([1, 2, 3, 4, 5])), chip('Weekend', r.days.join('') === '67', () => days([6, 7]))), h('span.label.gap', {}, 'When the trip starts'), h('div.pair', {}, time('Not before', 'fromHour', 'fromMin', since0(r)), time('Not after', 'toHour', 'toMin', until(r))),
      h('span.label.gap', {}, 'Distance (optional)'), h('div.pair', {}, lo, hi), some ? choose('Vehicle', [[null, 'Any vehicle'], ...data.vehicles.map(v => [v.id, v.name])], 'vehicleId') : ''), h('p.sub.join', {}, 'If all of this fits a new trip'),
    h('div.block.then', {}, h('b.when', {}, 'THEN'), toggle('Start the trip by itself', 'When you drive off and the place, day and time fit, also with auto-start switched off', !!r.start, x => { r.start = x }), h('span.label.gap', {}, 'Give it these tags'), h('div.wrap', {}, [['work', 'Work'], ['personal', 'Personal']].map(([v, n]) => chip(n, kind === v, () => { kind = kind === v ? null : v; show() })), [...new Set([...data.tags, ...own, ...IDEAS])].map(t => chip(t, own.includes(t), () => { own = own.includes(t) ? own.filter(x => x !== t) : [...own, t]; show() }))), fresh,
      some ? choose('Vehicle and odometer', [[null, (v => v ? `As the tag says: ${car(v)}` : 'Leave as recorded')([...own, kind].map(t => t && I.vehicleOf(data, t)).find(Boolean))], ...data.vehicles.map(v => [v.id, v.name])], 'setVehicleId') : '', toggle('Mark as favourite', null, !!r.fav, x => { r.fav = x }), toggle('Leave out of the statistics', null, !!r.noStats, x => { r.noStats = x })), h('p.sub', {}, 'Tags and vehicle are set as soon as the trip starts. With a place under To or a distance, that happens when the trip ends.'), toggle('Rule is on', 'Turn it off to keep it without using it', !r.off, x => { r.off = !x })); if (at) box.querySelector(`[data-key=${at}]`)?.focus()
  }
  show()
  sheet(old ? 'Edit rule' : 'New rule', box, { save: () => {
    const typed = f[0].value.trim(), word = /^(work|personal)$/i.test(typed) ? typed.toLowerCase() : null, k = word ?? kind, tags = [...new Set([...own, ...(typed && !word ? [data.tags.find(t => t.toLowerCase() === typed.toLowerCase()) ?? typed] : [])])], a = number(f[1]), b = number(f[2])
    if (f[1].value.trim() && a == null || f[2].value.trim() && b == null) return 'Distances are numbers, such as 12.5.'; if (a != null && b != null && a >= b) return 'The first distance has to be the smaller one.'; if (since0(r) != null && since0(r) === until(r)) return 'Pick two different times.'
    if (!k && !tags.length && !r.setVehicleId && !r.fav && !r.noStats && !r.start) return 'Pick what should happen: a tag, a vehicle or one of the switches.'
    const n = { ...r, tag: k ?? tags[0] ?? '', tags: k ? tags : tags.slice(1), minKm: a == null ? null : a * km, maxKm: b == null ? null : b * km, bothWays: !!(r.bothWays && r.fromPlaceId && r.toPlaceId) }; if (!n.off) delete n.off
    store.update(d => { d.tags = [...new Set([...d.tags, ...tags])]; d.rules = d.rules.some(x => x.id === n.id) ? d.rules.map(x => x.id === n.id ? n : x) : [...d.rules, n] })
  }, del: old ? () => confirmBox('Delete this rule?', 'Trips that already have the tag keep it.', 'Delete', dropFrom('rules', r)) : null })
}
function tags(root, only) {
  const ideas = IDEAS.filter(t => !data.tags.some(x => x.toLowerCase() === t.toLowerCase()))
  const turn = r => h('input.switch', { type: 'checkbox', role: 'switch', checked: !r.off, 'aria-label': 'Rule is on: ' + words(r), onchange: e => { const on = e.target.checked; store.update(d => { d.rules = d.rules.map(x => { if (x.id !== r.id) return x; const { off, ...n } = x; return on ? n : { ...n, off: true } }) }) } })
  const edit = old => {
    const f = [], fixed = old === 'work' || old === 'personal', some = data.vehicles.length > 1; let to = old ? I.vehicleOf(data, old) : null
    const opts = [[null, 'None'], ...data.vehicles.map(v => [v.id, v.name])], pick = h('select', { onchange: e => { to = opts[e.target.selectedIndex][0] } }, opts.map(([v, n]) => h('option', { selected: v === to }, n)))
    sheet(fixed ? cap(old) : old ? 'Edit tag' : 'New tag', h('div.stack', {}, fixed ? '' : field('Name', { value: old, maxLength: 24 }, f), some && [h('label.field', {}, 'Vehicle for this tag', pick), h('p.sub', {}, 'From now on a trip that gets this tag goes to that vehicle, with its kilometres. Trips that already have the tag stay where they are.')]), { save: () => {
      const n = fixed ? old : f[0].value.trim(); if (!n) return 'Give it a name.'; if (!fixed && /^(work|personal)$/i.test(n)) return 'Work and Personal are always there.'
      store.update(d => { Object.assign(d, I.link(fixed ? d : old ? I.renameTag(d, old, n) : { ...d, tags: [...new Set([...d.tags, n])] }, n, to)) })
    }, del: old && !fixed ? () => store.update(d => { Object.assign(d, I.renameTag(d, old, null)) }) : null })
  }
  const under = (t, l) => [T(count(l.length, 'trip')), car(I.vehicleOf(data, t))].filter(Boolean).join(' · ')
  page(root, { tags: 'Tags', rules: 'Automation rules' }[only] ?? 'Tags and rules', only === 'rules' ? 'They run when a trip starts and when it ends' : 'Personal and Work are always there',
    only !== 'rules' && [title('Your tags'), panel(data.tags.length ? data.tags.map(t => menu('tag', t, under(t, data.trips.filter(x => x.tags.includes(t))), () => edit(t))) : quiet('For example School, Client, Holiday.'), data.vehicles.length > 1 && ['work', 'personal'].map(k => menu('tag', cap(k), under(k, data.trips.filter(x => x.tag === k)), () => edit(k))), ideas.length > 0 && h('div.wrap', {}, ideas.map(t => chip(t, false, () => store.update(d => { d.tags = [...d.tags, t] }), 'plus'))), btn('Add a tag', () => edit(''), 'plain')), data.vehicles.length > 1 && h('p.sub', {}, 'Give a tag a vehicle: a trip that gets the tag, from you or from a rule, goes to that vehicle with its kilometres.')],
    only !== 'tags' && [title('Rules for new trips'), panel(data.rules.length ? data.rules.map(r => h('div.ruled' + (r.off ? '.off' : ''), {}, menu('rule', does(r), words(r), () => ruleSheet(r)), turn(r))) : quiet('A rule sorts trips by itself. For example: from home to the office on weekdays gets the tag Work and goes to your car.'), btn('Add a rule', () => ruleSheet({ id: id(), tag: '', placeId: null, fromPlaceId: null, toPlaceId: null, bothWays: false, vehicleId: null, days: [], fromHour: null, fromMin: 0, toHour: null, toMin: 0, minKm: null, maxKm: null, tags: [], setVehicleId: null, fav: false, noStats: false, start: false }), 'plain'))])
}
const HELP = [['How do I get the landscape dashboard?', 'Turn the phone sideways on the Drive tab, or tap the phone symbol at the top. If nothing turns, switch off the portrait lock in the Control Centre, or use the button. There are three looks: Car screen, My speedometer (the style you chose) and Two dials. Choose one under Settings, Speedometer, or tap the button in the top left corner.'], ['How do I move the dashboard map?', 'Drag it with one finger, pinch to zoom, turn it with two fingers, or tap twice to zoom in. The map then stays where you put it. Tap Re-centre and it follows you again. Only do this when you stand still, or let someone else do it.'], ['How do I keep north at the top of the dashboard map?', 'Tap the compass next to the arrow. Its red tip shows north. Tap it again and the map turns with you, so the way you drive is up. Your choice stays, also while you follow a route.'], ['How do I set a route for everyone?', 'Open Live. Tap From and To and search for a place, or hold your finger on the map. Then tap Share the route. Everyone in the group sees both places and the way on their map, with their own next turn. Leave From as it is if you all start from different places. The others need this version too.'], ['Where do the directions come from?', 'From OpenStreetMap, free and without an account. They don\'t know about traffic, and new roads or closures can be missing. Follow the signs on the road. For spoken directions, tap the arrow next to the destination and use your maps app.'], ['What do the buttons under Tell the others do?', 'One tap sends a short message such as Need fuel, with your location, to the groups you share your location with. It arrives as a notification, and stands next to your name on the Live page for 30 minutes.'], ['How does it know how much fuel is left?', 'Tap the fuel on the dashboard, or Fuel level in the Garage, and set what the gauge in your vehicle shows. From there the app counts down with the distance and your mileage. That is why it has a ~ in front. Logging a full tank sets it to full again. A car with CNG and petrol has a level for each. Set both once, and tap the CNG or Petrol button when you change the fuel: only the one in use goes down. It starts on CNG. Browsers on the iPhone cannot talk to a car adapter.'], ["indieTrip didn't ask at a petrol pump", 'It asks after the stop you chose under Settings, Driving, while indieTrip is open. Some pumps are missing on OpenStreetMap. When you stand at one, open the Drive tab and tap "At a petrol pump?" to save it.'], ['Mileage of a car that runs on CNG and petrol', 'Log both, and choose the fuel each time. indieTrip splits the distance by the energy in each fuel, counting 1 kg of CNG as 1.39 litres of petrol. CNG amounts are in kilograms.'], ["Trips don't start by themselves", 'indieTrip has to be open with the screen on. iPhones stop GPS for web apps as soon as you lock the phone or open another app. The Android app can start trips in the background.'], ["The speed differs from my car's", 'Cars show a few percent more than the real speed, by law. GPS is usually closer to the truth, but it lags about a second and is weak in tunnels.'], ['A trip has no place names', 'They need an internet connection once, and are looked up while indieTrip is open. You can also save your own places under Settings → Saved places.'], ['The route has straight lines', 'GPS was lost there, for example in a tunnel or because you left the app.'], ['Moving to another phone', 'Log in with the same account on the new phone: your trips come along by themselves. Without a connection: Settings → Your data → Back up everything, send the file to the new phone, and restore it there. Backups work on Android too. Trip photos are not in the file.'], ['Can it read data from my car (OBD-II)?', 'Not on an iPhone: Safari can\'t talk to these adapters. The Android app can. With cloud sync, the engine data of those trips shows up here too.'], ['A segment misses a trip', 'A trip counts when it passes the start, the middle and the end of the segment in that order, over about the same distance. Detours and gaps in the GPS track are left out.'], ['How do I block or report someone?', 'Open Live and tap the three dots next to their name. After blocking you no longer see or hear them. In a group they still see you while you share your location there, so leave the group to stop that. A report is an email to the makers of indieTrip.'], ['Who can see my trips?', 'Only someone with your login. Your trips are on your phones and, encrypted, in your account. Live sharing sends your location, encrypted, to groups you join.']]
/** Pages of the settings menu that don't need anything special from app.js. */
export function settingsPage(root, extra) {
  const s = data.settings, up = p => set(p), type = activeVehicle(data)?.type, mi = !U.metric(s), opt = (l, o, k) => h('div', {}, h('span.label', {}, l), seg(o, s[k], (x, e) => k === 'theme' ? reveal(e, () => up({ theme: x })) : up({ [k]: x }), l))
  const signs = ['₹', '$', '€', '£', '¥'], tops = mi ? [0, 80, 100, 120, 160, 200] : [0, 120, 160, 180, 240, 320], own = h('input', { value: signs.includes(s.currency) ? '' : s.currency, maxLength: 5, autocomplete: 'off', onchange: () => own.value.trim() && up({ currency: own.value.trim() }) })
  const P = {
    display: () => page(root, 'Display', '', panel(h('div.stack', {}, opt('Language', [['auto', "Phone's language"], ['en', 'English'], ['hi', 'हिन्दी']], 'language'), opt('Theme', [['system', 'Match phone'], ['light', 'Light'], ['dark', 'Dark']], 'theme'), opt('Map', [['standard', 'Standard'], ['night', 'Night']], 'mapStyle'), h('div', {}, h('span.label', {}, 'Open the app on'), [0, 3].map(i => seg(STARTS.slice(i, i + 3), s.startTab, x => up({ startTab: x }), 'Open the app on'))), extra.awake))),
    units: () => page(root, 'Units and format', '', panel(h('div.stack', {}, opt('Units', [['metric', 'km · km/h · L'], ['imperial', 'mi · mph · gal']], 'units'), U.metric(s) && opt('Mileage', [['perUnit', 'km/L · km/kg'], ['per100', 'L/100 km']], 'economy'), opt('Currency', signs.map(x => [x, x]), 'currency'), h('label.field', {}, 'Another currency, such as AED', own), opt('Where it stands', [[false, 'Before the number'], [true, 'After it']], 'currencyAfter'), opt('Decimals', [[0, 'None'], [2, 'Two']], 'currencyDecimals'), h('b.accent.num', {}, 'Looks like ' + U.money(1250.5, s)), opt('Coordinates', [['decimal', '12.97160'], ['dms', '12°58′18″N']], 'coordStyle'), opt('Week starts on', [[1, 'Monday'], [7, 'Sunday']], 'weekStart')))),
    speedo: () => page(root, 'Speedometer', '', h('div.demo', {}, chart(cv => drawFace(cv, s.gaugeStyle, s.speedLimitKmh * .7, s, type, true), 'face')), panel(h('div.stack', {}, h('div', {}, h('span.label', {}, 'Style'), h('div.faces', { role: 'radiogroup', 'aria-label': 'Speedometer' }, FACES.map(([k, n]) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(k === s.gaugeStyle), onclick: () => up({ gaugeStyle: k }) }, chart(cv => drawFace(cv, k, s.speedLimitKmh * .7, s, type, true, 1.08), 'face'), n)))),
      h('div', {}, h('span.label', {}, 'Colour'), [0, 3].map(i => seg(Object.entries(TINTS).slice(i, i + 3).map(([k, v]) => [k, v[0]]), s.gaugeColor, x => up({ gaugeColor: x }), 'Colour')), quiet('Over the limit it always turns red.')), h('div', {}, h('span.label', {}, `Top of the scale (${U.speedUnit(s)})`), seg(tops.map(x => [x, x ? String(x) : 'Auto']), s.gaugeMaxKmh ? Math.round(U.speed(s.gaugeMaxKmh, s)) : 0, x => up({ gaugeMaxKmh: x ? U.toKmh(x, s) : null }), 'Top of the scale')), numberSettings(up), toggle('One decimal', 'Shows 62.4 instead of 62. GPS itself is only about that exact', s.speedDecimals, x => up({ speedDecimals: x })),
      h('div', {}, h('span.label', {}, 'Show below it'), toggle('Direction', "Which way you're heading, while moving", s.showCompass, x => up({ showCompass: x })), toggle('Acceleration', 'In g, worked out from GPS', s.showG, x => up({ showG: x })), toggle('Coordinates', 'Tap them on the Drive tab to copy', s.showCoords, x => up({ showCoords: x })))))),
    alerts: () => page(root, 'Speed alerts', '', extra.alerts), driving: () => page(root, 'Driving', 'When trips start and stop', extra.driving), data: () => page(root, 'Your data', sync.code ? 'Kept on this phone and in your account' : 'Everything is kept on this phone', extra.data), notify: () => page(root, 'Notifications and SOS', '', extra.notify, panel(toggle('Popups in the app', 'A message at the top while indieTrip is open. Calls for help are always shown.', popups.on, x => { popups.on = x; live.people = {}; follow(); draw() })), panel(toggle('Service and documents', 'When a service is due, or a document such as the insurance runs out. indieTrip looks when you open it and after a trip.', data.settings.dueNotes, x => { set({ dueNotes: x }); if (x) tellDue() })), title('Asking for help'), panel(quiet('Open Live and tap "I need help". Everyone in your groups gets an alert with your location. 112 is one tap away there too.'))),
    places: () => places(root), tags: () => tags(root),
    privacy: () => page(root, 'Location and sharing', '', panel(toggle('Place names', "Shows where trips start and end, and the towns you've visited", s.placeNames, x => up({ placeNames: x })), quiet('To find the names, the first and last point of each trip are sent to OpenStreetMap\'s search service. To show and say where you are, a place rounded to about 100 m is sent too, at most once a kilometre: while the dashboard is open, and during a trip when the voice is on. Your name and account are never sent.'), quiet("When you stop at a petrol pump, the place is compared with the pumps on OpenStreetMap. Its map servers are asked for all pumps in the area, from a place rounded to about 1 km. If they don't answer, OpenStreetMap's search service gets the place itself. You can turn this off under Driving."), btn(s.placeNames ? 'Look all names up again' : 'Remove the names found so far', () => { store.update(d => { d.trips = d.trips.map(t => ({ ...t, from: null, to: null })) }); toast(s.placeNames ? 'Looking the names up again' : 'Names removed') }, 'plain')),
      panel(toggle('Hide start and end when sharing', 'Leaves the first and last 500 m out of pictures and GPX files of a trip, so nobody sees where you live', s.hideEnds, x => up({ hideEnds: x })), toggle('Name of the app on pictures', 'A small "indieTrip" on what you share', s.brand, x => up({ brand: x }))), panel(quiet("When you search for a place, the words go to OpenStreetMap's search service. To find the way, the start or your position and the destination go to a free routing service based on OpenStreetMap. Your name and account are not sent. The route you share is encrypted for your group.")), panel(quiet('Live location is only shared with groups you choose, for as long as you choose, and is encrypted on the way. Set it in Live.'))),
    sync: () => syncPage(root), changes: () => changesPage(root),
    deleted: () => page(root, 'Recently deleted', 'Trips stay here for 30 days', data.trash.length ? [panel(data.trash.map(x => h('div.row', {}, h('div.grow', {}, h('b.cut', {}, I.title(data, x.trip)), h('div.sub', {}, `${U.day(x.trip.startedAt)} · ${U.dist(x.trip.distanceM, s)}`), h('div.sub', {}, `Gone after ${count(safe.left(x), 'day')}`)), btn('Restore', () => trash(d => safe.back(d, x.trip.id)), 'plain.side')))),
      btn('Delete these now', () => confirmBox('Delete these for good?', "They can't be brought back after this.", 'Delete', () => trash(d => { d.trash = [] })), 'danger')] : panel(quiet('Nothing here. Trips you delete on this phone can be brought back from here.'))),
    help: () => page(root, 'Help', '', panel(h('b', {}, 'Something not working?'), quiet(localStorage.wrong ? 'Send the last error report. It has no trips, places or names.' : 'Send a message with your phone and version, and write what happened.'), btn('Send report', () => { const text = localStorage.wrong ?? `indieTrip web ${VERSION}\n${navigator.userAgent}\n\n`; navigator.share ? navigator.share({ text }).catch(() => {}) : navigator.clipboard.writeText(text).then(() => toast('Copied')) }, 'plain')), HELP.map(([q, a]) => h('details.panel', {}, h('summary', {}, q), h('p.sub', {}, a)))),
  }
  P[sub]?.()
}
/** The copies the app makes by itself. */
export function copiesList() {
  const box = h('div.stack', {}, title('Automatic backups'), quiet('One copy a day, the last 7 days you used indieTrip. They are only on this phone, so make a backup file too.')), name = d => U.date(+new Date(d + 'T12:00'))
  copies.list(cloud.state.uid).then(l => box.append(...l.map(c => menu('sync', name(c.day), 'Restore', async () => {
    const d = readBackup(await copies.read(c.key) ?? ''); if (!d) return toast("This copy can't be read")
    confirmBox(`Go back to ${name(c.day)}?`, `The copy has ${count(d.trips.length, 'trip')}. It replaces the ${count(data.trips.length, 'trip')} on this phone.${sync.code ? ' Cloud sync is turned off here.' : ''}`, 'Restore', () => replaceAll(d))
  })), ...l.length ? [] : [quiet('No copies yet. The first one is made with your next trip or change.')])).catch(() => {})
  return box
}
export function settingsMenu(root, top, foot) {
  const s = data.settings, places = data.places.map(p => p.name).join(', ')
  put(root, head('Settings', sync.code ? 'Your trips are saved in your account' : 'Your trips stay on this phone', () => go('more')), top, title('Driving'), panel(menu('garage', 'Driving', s.autoStart ? `Starts by itself above ${U.spd(startAbove(s, activeVehicle(data)?.type), s)}` : I.starters(data) ? 'Your rules start trips' : 'Trips start by hand', () => open('driving')), menu('bell', 'Speed alerts', s.alertsOn ? 'Above ' + U.spd(s.speedLimitKmh, s) : 'Off', () => open('alerts')), menu('speedo', 'Speedometer', FACES.find(f => f[0] === s.gaugeStyle)?.[1], () => open('speedo'))),
    title('How it looks'), panel(menu('sun', 'Display', { light: 'Light theme', dark: 'Dark theme' }[s.theme] ?? 'Theme follows the phone', () => open('display')), menu('way', 'Units and format', `${U.distUnit(s)}, ${U.speedUnit(s)}, ${U.money(1250, s)}`, () => open('units'))),
    title('Trips'), panel(menu('mark', 'Saved places', places || 'Home, work and others', () => open('places')), menu('tag', 'Tags and rules', `${count(data.tags.length, 'tag')} · ${count(data.rules.length, 'rule')}`, () => open('tags')), menu('lock', 'Location and sharing', s.placeNames ? 'Place names on' : 'Place names off', () => open('privacy')), menu('loud', 'Notifications and SOS', 'Calls, joining, calls for help', () => open('notify'))),
    title('App'), panel(menu('sync', 'Cloud sync', cloudSays(), () => open('sync')), menu('box', 'Your data', 'Back up, export, restore, erase', () => open('data')), menu('star', "What's new", 'What changed in each update', () => open('changes')), menu('ask', 'Help', 'Common questions', () => open('help')), menu('lock', 'Privacy policy', 'What is kept, and how to delete it', () => window.open('../privacy.html', '_blank', 'noopener')), menu('share', 'Share indieTrip', 'Send the app to a friend', async () => { if (await shareApp()) toast('Copied') })), foot)
}
