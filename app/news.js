// The Alerts tab (every notification of the rides, kept on this phone), the list of what changed in each version, and the way to the place a word stands for.
// The Android app has the same in data/Notices.kt, ui/NoticesPage.kt, ui/WhatsNew.kt and ui/Goto.kt.
import { U, activeVehicle } from './core.js'
import * as I from './insights.js'
import { account, btn, confirmBox, data, draw, go, h, head, icon, iconBtn, mapLink, open, rec, seg, set, sheet, store, tab } from './app.js'
import { page, put } from './pages.js'
import { fuelSheet, openDash } from './dash.js'
import { routesMap } from './routes.js'

export const VERSION = '1.32.0'

// ------------------------------------------------------------------ going there
/** Where a marked word or a notification can lead. "trip" is the newest one, "trip/ID" a certain one. */
export const PLACES = ['speedo', 'dash', 'trips', 'trip', 'live', 'garage', 'garage/fuel', 'garage/vehicle', 'garage/costs', 'stats', 'stats/routes', 'stats/cities', 'stats/badges', 'stats/records', 'stats/trends', 'stats/segments', 'stats/videos', 'stats/friends', 'more', 'more/rules', 'alerts', 'settings', 'garage/fuellog', 'garage/expenses', 'garage/service',
  ...['changes', 'driving', 'alerts', 'speedo', 'display', 'units', 'places', 'tags', 'privacy', 'notify', 'sync', 'data', 'deleted', 'help'].map(p => 'settings/' + p)]
export function goTo(where) {
  const [to, sub, of] = where.split('/')
  if (to === 'dash') { go('speedo'); return openDash() }
  if (to === 'trip') { const t = sub ? data.trips.find(x => x.id === sub) : data.trips[0]; return go('trips', t?.id ?? null) }
  if (to === 'garage' && of && data.vehicles.some(x => x.id === of)) set({ activeVehicleId: of })      // about a certain vehicle
  go(to); if (!sub) return
  if (where === 'garage/fuel') { const v = activeVehicle(data); return v && v.type !== 'bicycle' ? fuelSheet() : undefined }
  if (where === 'stats/routes') return routesMap(I.counted(data.trips))
  open(sub)
}

// ------------------------------------------------------------------ what changed
/** [{version, date, items: [{parts: [{text, to?}]}]}], only what is in this app. */
export function readChanges(text, column, only, hindi) {
  const out = []
  for (const l of text.split('\n')) {
    if (l.startsWith('# ')) { const [a, w, date] = l.slice(2).trim().split('|'); out.push({ version: [a, w][column], date, items: [] }) }
    else if (l.startsWith('- ') || l.startsWith(only + ' ')) { const [en, hi] = l.slice(2).split(' || '); out.at(-1).items.push(marked((hindi && hi || en).trim())) }
  }
  return out.filter(v => v.version !== '-' && v.items.length)
}
export const marked = s => s.split(/\[\[(.+?)>([\w/]+)\]\]/).reduce((l, x, i, all) => { if (i % 3 === 0) { if (x) l.push({ text: x }) } else if (i % 3 === 1) l.push({ text: x, to: all[i + 1] }); return l }, [])
let file = null
const read = async () => { if (file) return file; const r = await fetch('lang/changes.txt'); if (!r.ok) throw 0; return file = await r.text() }

// ------------------------------------------------------------------ the tour after an update
/** These open a window that would lie over the tour. */
const INSTEAD = { 'garage/fuel': 'garage', 'stats/routes': 'stats', dash: 'speedo', trip: 'trips' }
/** Everything since version `was`; the newest version alone when that isn't known. */
export const since = (all, was) => { const n = all.findIndex(v => v.version === was); return all.slice(0, n < 0 ? 1 : n).flatMap(v => v.items).slice(0, 8).map(l => { const to = l.find(p => p.to)?.to; return { text: l.map(p => p.text).join(''), to: INSTEAD[to] ?? to } }) }
const steps = was => read().then(t => since(readChanges(t, 1, 'w', document.documentElement.lang === 'hi'), was))
export function tour(l) {
  document.querySelector('.tour')?.remove(); if (!l?.length) return; let n = 0
  const box = h('section.tour', { role: 'dialog', 'aria-label': "What's new" }), end = () => box.remove(), show = () => { const s = l[n], last = n === l.length - 1, p = h('p', {}, s.text); p.translate = false; box.replaceChildren(h('b', {}, `What's new · ${n + 1} of ${l.length}`), p, h('div.row', {}, last ? '' : btn('Skip', end), h('span.grow'), n > 0 ? btn('Back', () => { n--; show() }) : '', btn(last ? 'Done' : 'Next', () => { if (last) return end(); n++; show() }, 'main'))); if (s.to) goTo(s.to) }
  document.body.append(box); show()
}
/** Offered while the vehicle stands: nobody should read this at the wheel. */
const offerTour = was => steps(was).then(l => { if (!l.length || rec.status === 'recording') return; sheet(`indieTrip is now ${VERSION}`, h('p.muted', {}, l.length === 1 ? 'One thing is new. Shall I show you where it is?' : `${l.length} things are new. Shall I show you where they are?`), { ok: 'Show me', cancel: 'Skip', save: () => { setTimeout(() => tour(l)) } }) }).catch(() => {})

// ------------------------------------------------------------------ a new version while the app is open
let told = null, looked = 0
/** Asks our own server which version is the newest, at most once in five minutes. */
export async function lookUpdate(now = Date.now()) {
  if (now - looked < 300000 || !navigator.onLine || !account?.ready || rec.status === 'recording' || document.querySelector('dialog')) return; looked = now
  try {
    const r = await fetch('lang/changes.txt', { cache: 'no-store' }); if (!r.ok) return; const v = readChanges(await r.text(), 1, 'w', document.documentElement.lang === 'hi')[0]
    const n = x => x.split('.').reduce((a, y) => a * 1000 + +y, 0); if (!v || !(n(v.version) > n(VERSION)) || told === v.version || document.querySelector('dialog')) return; told = v.version
    sheet(`Version ${v.version} is here`, h('div.stack', {}, h('ul', {}, v.items.slice(0, 5).map(l => { const x = h('li', {}, l.map(p => p.text).join('')); x.translate = false; return x })), h('p.sub', {}, 'Your trips and settings are kept.')), { ok: 'Update now', cancel: 'Later', save: () => location.reload() })
  } catch {}
}
export function changesPage(root) {
  const hindi = document.documentElement.lang === 'hi', box = h('div'), fill = () => box.replaceChildren(...readChanges(file, 1, 'w', hindi).map(v => h('section.panel.version', {}, h('div.row.between', {}, h('h2', {}, v.version), v.version === VERSION ? h('span.tagged', {}, 'Installed') : h('span.sub', {}, U.date(+new Date(v.date + 'T12:00')))),
    h('ul', {}, v.items.map(parts => h('li', {}, parts.map(p => p.to ? h('button.go', { type: 'button', onclick: () => goTo(p.to) }, p.text) : p.text)))))))
  page(root, "What's new", 'Tap a marked word to open it', btn("Show me what's new", () => steps(null).then(tour), '', 'star'), box)
  read().then(fill, () => box.replaceChildren(h('p.sub', {}, 'No connection. Try again.')))
}

// ------------------------------------------------------------------ notifications
const MOST = 300, GROUP = ['talk', 'join', 'leave', 'share', 'rest', 'plan', 'say', 'sos'], ICON = { start: 'play', saved: 'check', short: 'x', speed: 'bell', pump: 'fuel', talk: 'mic', join: 'invite', leave: 'leave', share: 'live', rest: 'pause', plan: 'road', say: 'loud', sos: 'sos', update: 'star', due: 'tool' }
let db = null, all = [], seen = 0, which = 'all', changed = () => {}
/** `on` hears that the number of unread ones may have changed. */
export function startNotices(database, kv, on) { db = database; all = kv.notices ?? []; seen = kv.noticesSeen ?? 0; changed = on }
const mine = () => all.filter(n => (n.u ?? null) === (account?.user?.uid ?? null))
export const unread = () => mine().filter(n => n.at > seen).length
/** The service worker adds to the same list, so it is read and written in one step. */
const edit = fn => new Promise((ok, no) => { const t = db.transaction('kv', 'readwrite'), s = t.objectStore('kv'), r = s.get('notices'); r.onsuccess = () => { all = fn(r.result ?? []); s.put(all, 'notices') }; t.oncomplete = ok; t.onerror = t.onabort = () => no(t.error) }).catch(() => {})
const fresh = () => { if (tab === 'alerts' && !document.querySelector('dialog')) draw(); else changed() }
export function note(k, title, text = '', { calm, ...more } = {}) {
  const n = { at: Date.now(), k, title, text, u: account?.user?.uid ?? null, ...more }; if (!calm) pop(n)
  if (!db) { all = [n, ...all].slice(0, MOST); fresh(); return Promise.resolve() }
  return edit(l => [n, ...l].slice(0, MOST)).then(fresh)
}
/** One came in while the app was closed or in the background. */
export const lookNotices = () => db ? edit(l => l).then(fresh) : Promise.resolve()
const markSeen = () => { const at = mine()[0]?.at ?? 0; if (at <= seen) return; seen = at; if (db) db.transaction('kv', 'readwrite').objectStore('kv').put(seen, 'noticesSeen') }
export const clearNotices = () => db ? edit(() => []).then(fresh) : (all = [], fresh())
let showNew = 0
/** Which ones were new when the tab was opened stays visible until it is opened again. */
export const enterNotices = () => { showNew = seen; which = 'all' }
export function alertsPage(root, permission) {
  const l = mine().filter(n => which === 'all' || GROUP.includes(n.k) === (which === 'group')), fresh = mine().filter(n => n.at > showNew).length; markSeen(); changed()
  const rows = []; let last = null
  for (const n of l) {
    const d = U.day(n.at); if (d !== last) { last = d; const today = U.day(Date.now()), yest = U.day(Date.now() - 864e5); rows.push(h('h2', {}, d === today ? 'Today' : d === yest ? 'Yesterday' : d)) }
    const to = n.to ?? (GROUP.includes(n.k) ? 'live' : null)
    rows.push(h('div.notice' + (n.at > showNew ? '.new' : '') + (n.k === 'sos' ? '.urgent' : ''), {}, h(to ? 'button.row.grow' : 'div.row.grow', { ...(to && { type: 'button', onclick: () => goTo(to) }) }, h('span.pic', {}, icon(ICON[n.k] ?? 'ring')), h('span.grow', {}, h('div.what', {}, n.title), n.text && h('div.sub', {}, n.text)), h('span.sub.when', {}, U.time(n.at))),
      n.lat != null && h('a.icon', { href: mapLink(n, true), target: '_blank', rel: 'noopener noreferrer', 'aria-label': 'Directions' }, icon('way'))))
  }
  put(root, head('Notifications', fresh ? `${fresh} new` : 'Everything from your rides', () => go('more')), permission, seg([['all', 'All'], ['ride', 'My rides'], ['group', 'Group']], which, x => { which = x; draw() }, 'Notifications'), rows.length ? rows : h('div.panel.muted', {}, 'Nothing here yet. Trips, petrol stops, speed alerts and messages from your groups are listed here.'),
    l.length > 0 && btn('Clear all', () => confirmBox('Clear all notifications?', 'The list on this phone is emptied. Your trips stay.', 'Clear all', () => { clearNotices() }), 'plain'), h('p.sub.gap', {}, `The newest ${MOST} are kept, only on this phone.`))
}
// ------------------------------------------------------------------ popups
export const popups = { get on() { return localStorage.popups !== 'off' }, set on(x) { x ? localStorage.removeItem('popups') : localStorage.popups = 'off' } }
/** Shows a notification over whatever is open. A call for help is always shown, and stays until it is closed. */
export function pop(n) {
  const sos = n.k === 'sos'; if (!account?.ready || document.visibilityState !== 'visible' || Date.now() - n.at > 60000 || !popups.on && !sos) return false
  let box = document.querySelector('#pops'); if (!box) document.body.append(box = h('div', { id: 'pops', popover: 'manual', role: 'status' }))
  const key = n.k + n.title, to = n.to ?? (GROUP.includes(n.k) ? 'live' : 'alerts'), one = h('div.pop' + (sos ? '.urgent' : ''), { 'data-key': key }, h('button.row.grow', { type: 'button', onclick: () => { close(); goTo(to) } }, h('span.pic', {}, icon(ICON[n.k] ?? 'ring')), h('span.grow', {}, h('div.what', {}, n.title), n.text && h('div.sub', {}, n.text))),
    n.lat != null && h('a.icon', { href: mapLink(n, true), target: '_blank', rel: 'noopener noreferrer', 'aria-label': 'Directions' }, icon('way')), iconBtn('x', 'Close', () => close()))
  const close = () => { one.remove(); if (!box.children.length && opened(box)) box.hidePopover() }
  for (const x of [...box.children]) if (x.dataset.key === key) x.remove()
  box.prepend(one); const calm = [...box.querySelectorAll('.pop:not(.urgent)')]; calm.slice(document.querySelector('#dash') ? 1 : 2).forEach(x => x.remove())
  box.className = document.querySelector('#dash.turned:not([hidden])') ? 'turned' : ''
  if (box.showPopover) { if (opened(box)) box.hidePopover(); box.showPopover() }      // again, so that it lies over a dialog opened since
  if (!sos) setTimeout(close, 7000); return true
}
const opened = b => !!b.showPopover && b.matches(':popover-open')
export const clearPops = () => document.querySelector('#pops')?.remove()
/** Once after an update. */
export function saidUpdate(old) {
  const was = localStorage.version; localStorage.version = VERSION
  if (was ? was !== VERSION : old) { note('update', `indieTrip is now ${VERSION}`, "See what's new", { to: 'settings/changes', calm: true }); offerTour(was) }
}
