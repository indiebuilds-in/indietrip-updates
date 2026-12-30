// All routes on a map over the whole screen. A tap on one says which trip it is; the arrows go through them all.
// The Android app has the same in ui/RoutesMap.kt.
import { U } from './core.js'
import * as I from './insights.js'
import { T } from './lang.js'
import { hidden, month, monthName, months, reel, zones } from './reel.js'
import { canFilm, record } from './film.js'
import { nearLines, pickLine, world } from './camera.js'
import { films, count, sheet, shareFile, toast, toggle, turnOff, btn, data, go, h, icon, iconBtn, makeMap, zoneRuns } from './app.js'

export function routesMap(all, when = null) {
  const list = months(all), trips = all.filter(t => t.points.length > 1 && (when == null || month(t.startedAt) === when)).sort((a, b) => b.startedAt - a.startedAt), s = data.settings; if (!trips.length) return
  const chips = list.length > 1 && h('div.scroll', {}, [null, ...list].map(m => h('button.chip' + (m === when ? '.on' : ''), { type: 'button', 'aria-pressed': String(m === when), onclick: () => { close(); routesMap(all, m) } }, m == null ? 'All months' : monthName(m))))
  const most = Math.max(40, Math.min(600, 40000 / trips.length)), lines = trips.map(t => { const e = Math.max(1, Math.floor(t.points.length / most)); return t.points.filter((_, i) => i % e === 0 || i === t.points.length - 1).map(p => [p.lat, p.lng]) }), paths = lines.map(l => l.map(p => world(...p)))
  const map = h('div.map'), name = h('b.cut'), info = h('span.sub'), openIt = h('div'), was = document.body.style.overflow; let now = null
  const close = () => { m.remove(); root.remove(); document.body.style.overflow = was; removeEventListener('keydown', key) }, key = e => { if (e.key === 'Escape') close() }
  const step = by => { pick(now == null ? by > 0 ? 0 : trips.length - 1 : (now + by + trips.length) % trips.length); fit([lines[now]]) }
  const root = h('section.full.routes', { 'aria-label': 'All routes', role: 'dialog' }, map, h('div.which', {}, chips, h('div.row', {}, iconBtn('back', 'Previous route', () => step(-1)), h('div.grow', { 'aria-live': 'polite' }, name, info), iconBtn('next', 'Next route', () => step(1))), openIt))
  document.body.append(root); document.body.style.overflow = 'hidden'; addEventListener('keydown', key)
  const m = makeMap(map), paint = L.canvas({ padding: .4 }), base = lines.map(l => L.polyline(l, { renderer: paint, color: '#1f63d6', weight: 4, opacity: .7, interactive: false }).addTo(m)), top = L.layerGroup().addTo(m)
  const fit = l => { m.invalidateSize({ pan: false }); m.fitBounds(L.latLngBounds(l.flat()).pad(.08), { animate: false, maxZoom: 17, paddingTopLeft: [0, 50] }) }
  const pick = i => {
    now = i; top.clearLayers(); base.forEach(b => b.setStyle({ opacity: i == null ? .7 : .35 })); const t = trips[i]
    name.textContent = t ? I.title(data, t) : when == null ? 'All routes' : monthName(when); name.translate = !t; info.textContent = t ? `${U.day(t.startedAt)} · ${U.time(t.startedAt)} · ${U.dist(t.distanceM, s)}` : `${count(trips.length, 'trip')} · ${U.dist(trips.reduce((a, x) => a + x.distanceM, 0), s)} · Tap a route`
    openIt.replaceChildren(...(t ? [btn('Open trip', () => { close(); go('trips', t.id) }, 'main')] : []))
    if (t) { zoneRuns(top, t.points, s); for (const [p, col] of [[lines[i][0], '#2bb673'], [lines[i].at(-1), '#0c0e10']]) L.circleMarker(p, { radius: 7, color: '#fff', weight: 2, fillColor: col, fillOpacity: 1, interactive: false }).addTo(top) }
  }
  m.on('click', e => pick(pickLine(nearLines(paths, world(e.latlng.lat, e.latlng.lng), 24 / (256 * 2 ** m.getZoom())), now)))
  map.append(h('button.fit.shut', { type: 'button', 'aria-label': 'Close', onclick: close }, icon('x')), h('button.fit', { type: 'button', 'aria-label': 'Show all routes', onclick: () => { pick(null); fit(lines) } }, icon('fit')), h('button.fit.reelbtn', { type: 'button', 'aria-label': 'Make a reel', onclick: () => reelSheet(when) }, icon('video')))
  pick(null); fit(lines); return close
}

/** Stays the same on this phone, see zones() in reel.js. */
const seed = () => { let n = +localStorage.reel; if (!(n > 0)) localStorage.reel = n = crypto.getRandomValues(new Uint32Array(1))[0] % 0x7ffffffe + 1; return n }
/** Makes the 30-second reel of a month or of everything. */
export function reelSheet(first = null) {
  const s = data.settings, all = I.counted(data.trips).filter(t => t.points.length > 1); if (!canFilm()) return toast("This browser can't make videos."); if (!all.length) return toast('No trips yet.')
  const list = months(all), places = hidden(data), hide = new Set(places.filter(p => p.on).map(p => p.key)), pick = h('div.scroll.in'), still = h('canvas.reelstill', { width: 720, height: 1280, role: 'img', 'aria-label': 'Preview' }), none = h('p.red.small', { hidden: true }, 'Nothing is left to show. Pick another month or hide fewer places.'); let when = first, mapped = true, trips = []
  const film = map => reel(trips, when == null ? T('All my trips') : monthName(when), zones(places.filter(p => hide.has(p.key)), seed()), s, map)
  const show = () => { trips = all.filter(t => when == null || month(t.startedAt) === when).map(t => I.shareable(t, s)).filter(t => t.points.length > 1); const f = film(false); none.hidden = f.plan.pieces.length > 0; f.draw(still.getContext('2d'), 29); pick.replaceChildren(...[null, ...list].map(m => h('button.chip' + (m === when ? '.on' : ''), { type: 'button', 'aria-pressed': String(m === when), onclick: () => { when = m; show() } }, m == null ? 'All my trips' : monthName(m)))) }
  const body = h('div.stack', {}, h('p.sub', {}, '30 seconds, upright, for Instagram and WhatsApp. One glowing dot drives all your routes without a cut.'), still, h('span.label', {}, 'Which trips'), pick, h('span.label', {}, 'Hidden places'), places.length ? places.map(p => toggle(p.name, null, p.on, x => { x ? hide.add(p.key) : hide.delete(p.key); show() })) : h('p.small.amber', {}, 'Nothing to hide yet: save your home and work under Saved places first.'),
    places.length > 0 && h('p.sub', {}, 'Every route is left out for about 700 m around these places. Watch the reel before you share it.'), toggle('Map behind the routes', 'Needs a connection. Off: only the glowing lines', true, x => { mapped = x }), none)
  show(); sheet('Make a reel', body, { ok: 'Make the reel', save: () => { if (!none.hidden) return 'Nothing is left to show. Pick another month or hide fewer places.'; make() } })
  const make = () => {
    let stop = false; const cv = h('canvas.film'), f = film(mapped), bar = h('progress', { max: 1, value: 0 }), note = h('p.sub', {}, 'Getting the map…'), box = h('div.stack', {}, cv, bar, note), name = `indietrip-${when ?? 'all'}-reel`, d = sheet('Your reel', box, { stop: true }); turnOff(d, () => { stop = true })
    f.load(p => { bar.value = p }, () => stop).then(() => { if (stop) return; note.textContent = T('Recording. Takes 30 seconds; keep indieTrip open.'); bar.value = 0; return record(f, cv, p => { bar.value = p }, () => stop) }).then(b => {
      if (!b || stop) return; const file = `${name}.${b.type.includes('mp4') ? 'mp4' : 'webm'}`, url = URL.createObjectURL(b); box.replaceChildren(h('video.film', { src: url, controls: true, loop: true, muted: true, autoplay: true, playsInline: true }), !b.type.includes('mp4') && h('p.sub', {}, 'This browser makes WebM videos. For an MP4, use Safari, a new Chrome or the Android app.')); turnOff(d, () => URL.revokeObjectURL(url))
      films.keep({ trip: null, name: when == null ? T('All my trips') : monthName(when), kind: 'reel', file, blob: b }).then(() => toast('Kept under Insights, Trip videos'), () => toast('The video could not be kept here. Share it to keep it.')); d.querySelector('form > .row').append(btn('Save or share', () => shareFile(file, b.type, b), 'main', 'share'))
    }).catch(() => { if (!stop) { bar.remove(); note.textContent = T("The video couldn't be made on this phone.") } }).finally(() => f.free())
  }
}
