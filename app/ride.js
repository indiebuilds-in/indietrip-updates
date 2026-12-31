// The ride on the Live page: where it goes, the next turn, and buttons that tell the others something quickly.
import { alerts, apple, btn, count, data, gpsState, guide, h, icon, live, mapLink, place, redrawLive, sheet, startGps, toast } from './app.js'
import { U, haversine } from './core.js'
import { lasts, near, readSpot, rest, sayTurn, search } from './guide.js'
import { WORDS } from './push.js'
import { T } from './lang.js'

const NS = 'http://www.w3.org/2000/svg', ANGLE = { left: -90, right: 90, 'slight-left': -45, 'slight-right': 45, 'sharp-left': -135, 'sharp-right': 135 }
/** An arrow for a turn, or a pin for the destination. */
export function turnIcon(t) {
  const s = document.createElementNS(NS, 'svg'), add = (n, a, text) => { const e = document.createElementNS(NS, n); for (const [k, v] of Object.entries(a)) e.setAttribute(k, v); if (text) e.textContent = text; s.append(e) }
  s.setAttribute('viewBox', '0 0 40 40'); s.setAttribute('class', 'bend'); s.setAttribute('aria-hidden', 'true')
  if (t.kind === 'arrive' || t.kind === 'stop') { add('path', { d: 'M20 37s-12-11-12-20a12 12 0 0 1 24 0c0 9-12 20-12 20z' }); add('circle', { cx: 20, cy: 17, r: 4 }) }
  else if (t.kind === 'round') { add('circle', { cx: 20, cy: 18, r: 10 }); add('path', { d: 'M20 38V28' }); if (t.exit) add('text', { x: 20, y: 22.5, 'text-anchor': 'middle' }, String(t.exit)) }
  else if (t.kind === 'uturn') add('path', { d: 'M28 36V15a8 8 0 0 0-16 0v13M6 22l6 6 6-6' })
  else { const a = (ANGLE[t.kind] ?? 0) * Math.PI / 180, x = 20 + 15 * Math.sin(a), y = 20 - 15 * Math.cos(a), w = d => `${(x - 8 * Math.sin(a + d)).toFixed(1)} ${(y + 8 * Math.cos(a + d)).toFixed(1)}`; add('path', { d: `M20 37V20L${x.toFixed(1)} ${y.toFixed(1)}M${w(.75)}L${x.toFixed(1)} ${y.toFixed(1)}L${w(-.75)}` }) }
  return s
}
/** What the dashboard and the Live page say about the way: {turn, far, say, road, left}, or null. */
/** `a`: where on the way we are, if it isn't where the GPS says. */
export function nextTurn(now = Date.now(), a = guide?.at) {
  const p = guide?.plan, s = data.settings; if (!p) return null; if (guide.arrived === p.at) return { turn: { kind: 'arrive' }, far: '', say: 'You have arrived', road: p.to.n, left: '' }
  if (!a) return { wait: guide.problem ?? (guide.here ? 'Finding the way…' : 'Waiting for GPS…'), road: p.to.n }
  return { turn: a.turn, far: near(a.dist, s), say: sayTurn(a.turn), road: a.turn.kind === 'arrive' ? p.to.n : a.turn.kind === 'stop' ? guide.stops[0]?.n ?? '' : a.turn.name, left: `${near(a.left, s)} · ${lasts(a.secs)}`, eta: U.time(now + a.secs * 1000), off: a.off > 70 }
}

// ------------------------------------------------------------------ choosing the way
let draft = null; export const forget = () => { draft = null }
const nameOf = (p, none) => p ? p.n || 'Point on the map' : none
export function pick(which, spot) { draft = { from: null, to: null, codes: null, ...(draft ?? (guide.plan && { from: guide.plan.from, to: guide.plan.to, codes: guide.plan.codes })), ...(which && { [which]: spot }) }; redrawLive() }
function choose(which) {
  const inp = h('input', { type: 'search', placeholder: 'Town, street or place', 'aria-label': 'Place', enterKeyHint: 'search', autocomplete: 'off' }), list = h('div.found'), here = live.here ?? guide.here
  const row = (p, more, ic, act) => h('button.item', { type: 'button', onclick: async () => { const x = act ? await act() : p; if (x === undefined) return; d.close(); d.remove(); pick(which, x && { n: x.n, lat: x.lat, lng: x.lng }) } }, icon(ic), h('span.grow', {}, h('b.cut', {}, nameOf(p)), h('div.sub', {}, more)))
  const away = p => here ? U.dist(haversine(here.lat, here.lng, p.lat, p.lng), data.settings) + ' away' : ''
  const saved = q => data.places.filter(p => p.name.toLowerCase().includes(q)).slice(0, 5).map(p => row({ n: p.name, lat: p.lat, lng: p.lng }, away(p), 'star'))
  const start = () => list.replaceChildren(...[which === 'from' && row({ n: 'Where each rider is' }, 'Everyone gets the way from their own place', 'live', async () => null), row({ n: 'My location now' }, '', 'fit', async () => { const p = await place(); if (!p) { toast("Your location isn't known yet."); return undefined } return { n: which === 'from' ? 'Starting point' : 'Meeting point', lat: p.lat, lng: p.lng } }), ...saved('')].filter(Boolean))
  let turn = 0
  const find = async () => {
    const q = inp.value.trim(), mine = ++turn; if (!q) return start(); const at = readSpot(q); if (at) return list.replaceChildren(row({ ...at, n: 'Point on the map' }, `${at.lat}, ${at.lng}`, 'mark'))
    list.replaceChildren(h('p.sub', {}, 'Searching…'))
    try { const l = await search(q, here), kept = saved(q.toLowerCase()); if (mine === turn) list.replaceChildren(...(l.length || kept.length ? [...kept, ...l.map(p => row(p, [away(p), p.more].filter(Boolean).join(' · '), 'mark'))] : [h('p.sub', {}, 'Nothing found. Try the town, or fewer words. You can also hold your finger on the map.')]), h('p.osm', { translate: 'no' }, '© OpenStreetMap contributors')) }
    catch { if (mine === turn) list.replaceChildren(h('p.amber', {}, "The search couldn't be reached. Check your connection.")) }
  }
  const d = sheet(which === 'from' ? 'From' : 'To', h('div.stack', {}, h('label.field', {}, inp), list), { ok: 'Search', save: () => { find(); return '' } }); start(); inp.focus()
}
/** Someone held a finger on the map. */
export function held(lat, lng) {
  const at = { n: 'Point on the map', lat, lng }, d = sheet('Use this place?', h('div.stack', {}, h('p.muted.num', {}, `${lat.toFixed(5)}, ${lng.toFixed(5)}`), btn('Go here', () => done('to'), 'main', 'mark'), btn('Start here', () => done('from'), '', 'fit'))), done = w => { d.close(); d.remove(); pick(w, at) }
}
const line = (label, text, act, ic) => h('button.line', { type: 'button', onclick: act, 'aria-label': `${T(label)}: ${T(text)}` }, icon(ic), h('span.grow', {}, h('span.label', {}, label), h('span.cut.spot', {}, text)), icon('search'))

export function ridePanel() {
  const p = guide.plan, groups = live.circles
  if (draft || !p) {
    const d = draft ?? { from: null, to: null, codes: null }, codes = d.codes ?? groups.filter(c => c.code[0] === 'T').map(c => c.code), flip = c => { draft = { ...d, codes: codes.includes(c) ? codes.filter(x => x !== c) : [...codes, c] }; redrawLive() }
    return h('div.panel.stack', {}, h('b', {}, 'Where are you going?'), h('div', {}, line('From', nameOf(d.from, 'Where each rider is'), () => choose('from'), 'fit'), line('To', nameOf(d.to, 'Search for a place'), () => choose('to'), 'mark')),
      groups.length > 0 && h('div', {}, h('span.label', {}, 'Show it to'), h('div.wrap', {}, groups.map(c => h('button.chip' + (codes.includes(c.code) ? '.on' : ''), { type: 'button', 'aria-pressed': String(codes.includes(c.code)), onclick: () => flip(c.code) }, h('span', { translate: 'no' }, c.name))))),
      h('p.sub', {}, groups.length ? 'They see the start, the destination and the way, and get their own directions.' : 'Your directions show here and on the dashboard. Start a group to share them.'),
      h('div.row', {}, draft && btn('Cancel', () => { draft = null; redrawLive() }), btn(codes.length ? 'Share the route' : 'Show the way', () => { if (!d.to) return choose('to'); const { from, to } = d; draft = null; if (gpsState() === 'off') startGps(); if (live.here) guide.here ??= live.here; guide.set(from, to, codes, to === guide.plan?.to ? guide.stops : []) }, 'main', 'way')))
  }
  const n = nextTurn(), end = () => p.codes.length ? sheetEnd() : guide.end(false)
  const sheetEnd = () => { const d = sheet('End the route?', h('div.stack', {}, btn('For everyone', () => { shut(); guide.end(true) }, 'stop'), btn('Only for me', () => { shut(); guide.end(false) }))), shut = () => { d.close(); d.remove() } }
  return h('div.panel.stack', {}, h('div.row', {}, h('div.grow', {}, h('span.label', {}, 'Route'), h('b.cut', {}, nameOf(p.to)), h('div.sub.cut', {}, 'From ', h('span', {}, nameOf(p.from, 'Where each rider is')))), h('a.icon', { href: mapLink(p.to, true), target: '_blank', rel: 'noopener noreferrer', 'aria-label': 'Directions in the maps app' }, icon('way'))),
    n.turn ? h('div.row.next', {}, turnIcon(n.turn), h('div.grow', {}, h('b', {}, n.far && h('span.num', {}, n.far + ' '), h('span', {}, n.say)), n.road && h('div.sub.cut', { translate: 'no' }, n.road))) : h('p.' + (guide.problem ? 'amber' : 'muted'), {}, n.wait),
    n.left && h('p.sub.num', {}, `${n.left} · ${T('Arrival')} ${n.eta}`), p.codes.length > 0 && p.n !== live.name && h('p.sub', {}, `Set by ${p.n}`), guide.state.wait.length > 0 && h('p.small.amber', {}, 'No connection. The others get the route later.'),
    h('div.row', {}, btn('Change', () => pick()), btn('End', end)), h('p.osm', { translate: 'no' }, '© OpenStreetMap contributors · OSRM · FOSSGIS'))
}

// ------------------------------------------------------------------ buttons for the ride
let last = 0, busy = null
async function say(what) {
  if (busy || Date.now() - last < 3000) return; busy = what; redrawLive(); const on = live.circles.filter(c => live.sharing(c)), to = on.length ? on : [...live.circles]
  live.say(what, to.map(c => c.code)); const at = await Promise.race([place(), new Promise(r => setTimeout(() => r(live.here), 2500))]), r = await alerts.all(to, 'say', at, what); busy = null; last = Date.now(); redrawLive()
  toast(r.phones ? `Sent to ${count(r.phones, 'phone')}` : !r.people ? 'Nobody else has joined yet' : r.failed ? "It couldn't be sent. Check your connection." : 'Nobody has notifications on. They see it on their Live page.')
}
const NEAR = [['Petrol pump', 'petrol pump', 'fuel'], ['Food', 'restaurant', 'plate'], ['Hospital', 'hospital', 'plus'], ['Repair', 'vehicle repair', 'tool'], ['ATM', 'atm', 'city']]
export const wordsPanel = () => h('div.panel.stack', {}, h('b', {}, 'Tell the others'), h('div.words', {}, Object.entries(WORDS).map(([k, [t, ic]]) => h('button' + (busy === k ? '.on' : '') + '.w-' + k, { type: 'button', disabled: !!busy, onclick: () => say(k) }, icon(ic), h('span', {}, t)))), h('p.sub', {}, 'One tap sends it with your location.'))
export const nearPanel = () => { const c = live.here ?? guide.here; return h('div.panel.stack', {}, h('b', {}, 'Find nearby'), h('div.wrap', {}, NEAR.map(([t, q, ic]) => h('a.chip', { href: apple ? `https://maps.apple.com/?q=${encodeURIComponent(q)}${c ? `&sll=${c.lat},${c.lng}` : ''}` : `https://www.google.com/maps/search/${encodeURIComponent(q)}${c ? `/@${c.lat},${c.lng},14z` : ''}`, target: '_blank', rel: 'noopener noreferrer' }, icon(ic), h('span', {}, t)))), h('p.sub', {}, 'Opens your maps app.')) }

// ------------------------------------------------------------------ on a map
const pin = (at, col) => L.circleMarker(at, { radius: 8, color: '#fff', weight: 3, fillColor: col, fillOpacity: 1, interactive: false })
/** Draws the plan on the live map again. Returns its corners. */
export function drawPlan(map, layer) {
  layer.clearLayers(); const p = guide.plan; if (!p) return []; const all = [], add = (l, col, w) => { if (l.length > 1) { L.polyline(l, { color: '#fff', weight: w + 4, opacity: .9, interactive: false }).addTo(layer); L.polyline(l, { color: col, weight: w, interactive: false }).addTo(layer); all.push(...l) } }
  if (guide.shared) add(guide.shared.pts, '#2f6fed', 6); if (guide.own) add(guide.at?.way === guide.own ? rest(guide.own, guide.at.along) : guide.own.pts, '#d6336c', 5)
  for (const [s, col] of [[p.from, '#2bb673'], [p.to, '#d62839'], ...guide.stops.map(x => [x, '#e8930c'])]) if (s) { all.push([s.lat, s.lng]); pin([s.lat, s.lng], col).addTo(layer).bindTooltip(T(nameOf(s)), { permanent: true, direction: 'top', offset: [0, -8], className: 'spotname' }) }
  return all
}
