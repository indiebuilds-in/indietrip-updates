// All routes on a map over the whole screen. A tap on one says which trip it is; the arrows go through them all.
// The Android app has the same in ui/RoutesMap.kt.
import { U } from './core.js'
import * as I from './insights.js'
import { nearLines, pickLine, world } from './camera.js'
import { btn, data, go, h, icon, iconBtn, makeMap, zoneRuns } from './app.js'

export function routesMap(all) {
  const trips = all.filter(t => t.points.length > 1).sort((a, b) => b.startedAt - a.startedAt), s = data.settings; if (!trips.length) return
  const most = Math.max(40, Math.min(600, 40000 / trips.length)), lines = trips.map(t => { const e = Math.max(1, Math.floor(t.points.length / most)); return t.points.filter((_, i) => i % e === 0 || i === t.points.length - 1).map(p => [p.lat, p.lng]) }), paths = lines.map(l => l.map(p => world(...p)))
  const map = h('div.map'), name = h('b.cut'), info = h('span.sub'), openIt = h('div'), was = document.body.style.overflow; let now = null
  const close = () => { m.remove(); root.remove(); document.body.style.overflow = was; removeEventListener('keydown', key) }, key = e => { if (e.key === 'Escape') close() }
  const step = by => { pick(now == null ? by > 0 ? 0 : trips.length - 1 : (now + by + trips.length) % trips.length); fit([lines[now]]) }
  const root = h('section.full.routes', { 'aria-label': 'All routes', role: 'dialog' }, map, h('div.which', {}, h('div.row', {}, iconBtn('back', 'Previous route', () => step(-1)), h('div.grow', { 'aria-live': 'polite' }, name, info), iconBtn('next', 'Next route', () => step(1))), openIt))
  document.body.append(root); document.body.style.overflow = 'hidden'; addEventListener('keydown', key)
  const m = makeMap(map), paint = L.canvas({ padding: .4 }), base = lines.map(l => L.polyline(l, { renderer: paint, color: '#1f63d6', weight: 4, opacity: .7, interactive: false }).addTo(m)), top = L.layerGroup().addTo(m)
  const fit = l => { m.invalidateSize({ pan: false }); m.fitBounds(L.latLngBounds(l.flat()).pad(.08), { animate: false, maxZoom: 17, paddingTopLeft: [0, 50] }) }
  const pick = i => {
    now = i; top.clearLayers(); base.forEach(b => b.setStyle({ opacity: i == null ? .7 : .35 })); const t = trips[i]
    name.textContent = t ? I.title(data, t) : 'All routes'; name.translate = !t; info.textContent = t ? `${U.day(t.startedAt)} · ${U.time(t.startedAt)} · ${U.dist(t.distanceM, s)}` : 'Tap a route to see which trip it is'
    openIt.replaceChildren(...(t ? [btn('Open trip', () => { close(); go('trips', t.id) }, 'main')] : []))
    if (t) { zoneRuns(top, t.points, s); for (const [p, col] of [[lines[i][0], '#2bb673'], [lines[i].at(-1), '#0c0e10']]) L.circleMarker(p, { radius: 7, color: '#fff', weight: 2, fillColor: col, fillOpacity: 1, interactive: false }).addTo(top) }
  }
  m.on('click', e => pick(pickLine(nearLines(paths, world(e.latlng.lat, e.latlng.lng), 24 / (256 * 2 ** m.getZoom())), now)))
  map.append(h('button.fit.shut', { type: 'button', 'aria-label': 'Close', onclick: close }, icon('x')), h('button.fit', { type: 'button', 'aria-label': 'Show all routes', onclick: () => { pick(null); fit(lines) } }, icon('fit')))
  pick(null); fit(lines); return close
}
