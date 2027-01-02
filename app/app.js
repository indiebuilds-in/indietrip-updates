import { U, complete, emptyData, id, Recorder, Live, Codes, FOREVER, activeVehicle, startAbove, haversine, looking, tripsCsv, tripFromPoints, readBackup, door, BLOCK, draftBlocks, draftOf } from './core.js'
import { refresh } from './insights.js'
import { Names } from './names.js'
import { AWAY, Where, askWhere, hush, speak as aloud, speakOwn, speaks, wakeVoice, welcomeOf, wordsOf } from './where.js'
import { Pumps } from './fuel.js'
import * as pages from './pages.js'
import { fill, garage, tellDue } from './garage.js'
import { blockedPeople, personMenu } from './block.js'
import { enter, glide, slide, slideFrom } from './motion.js'
import { Walkie, RATE } from './walkie.js'
import { Account, Trouble } from './account.js'
import { Alerts, Rest, WORDS, address, changesIn, pushable } from './push.js'
import { drawFace, colors, faceRatio } from './gauge.js'
import { Sync } from './sync.js'
import { Cloud } from './cloud.js'
import { Totals } from './totals.js'
import { syncChanged } from './more.js'
import * as dash from './dash.js'
import { Guide } from './guide.js'
import * as ride from './ride.js'
import * as news from './news.js'
import { askSky, clearSky, driving, paintSky, startSky } from './skyview.js'
import { T, locale, useLanguage } from './lang.js'
import { Copies, minor, old as old30, report } from './safe.js'
import { SITE, goesOn, native, replay, wish } from './native.js'

const LIVE_URL = 'https://indiebuildstrip-default-rtdb.asia-southeast1.firebasedatabase.app'
// Which Firebase project this is. Public names, not secrets.
const FIREBASE = { key: 'AIzaSyCDpoaEFT0Pfwg2v32Uggszs0lygFAtbVg', app: '1:746356789151:web:f673c33c4084129729f7aa', project: 'indiebuildstrip', vapid: 'BHbWEAwVeflr7tOUldhFfaEn5Jm2SuieYh3eQM_UBIzc5tBDHVZldyEWjmqjymOMAvsc8Q_RfBitozNniCTaDUo' }
const PUSH_URL = 'https://indietrip-push-indie-builds.vercel.app/api/push'
const JOIN_URL = native ? SITE + 'join.html' : new URL('../join.html', location.href.split(/[?#]/)[0]).href
const standalone = !!native || navigator.standalone === true || matchMedia('(display-mode: standalone)').matches
export const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

// ------------------------------------------------------------------ small helpers
export const $ = q => document.querySelector(q)
const SAID = ['aria-label', 'title', 'placeholder', 'alt']
/** Builds an element. Text always goes in as text, never as HTML, and in the user's language. */
export function h(tag, props, ...kids) {
  const [name, ...cls] = tag.split('.'), e = document.createElement(name || 'div'); if (cls.length) e.className = cls.join(' ')
  for (let [k, v] of Object.entries(props ?? {})) { if (v == null || v === false) continue; if (SAID.includes(k)) v = T(v); if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'bg') e.style.background = v; else if (k in e && k !== 'list') e[k] = v; else e.setAttribute(k, v === true ? '' : v) }
  e.append(...kids.flat(9).filter(k => k != null && k !== false).map(T)); return e
}
const ICONS = { up: '<path d="M12 19V5M6 11l6-6 6 6"/>', down: '<path d="M12 5v14M6 13l6 6 6-6"/>', cloud: '<path d="M7 18a4 4 0 0 1 0-8 5.500 5.500 0 0 1 10.500 1.200A3.500 3.500 0 0 1 17 18z"/>', rain: '<path d="M7 14a3.600 3.600 0 0 1 0-7.200A5.200 5.200 0 0 1 17 8a3 3 0 0 1 0 6zM8.500 17l-1 3M12.500 17l-1 3M16.500 17l-1 3"/>', storm: '<path d="M7 14a3.600 3.600 0 0 1 0-7.200A5.200 5.200 0 0 1 17 8a3 3 0 0 1 0 6M13 11l-3 5h4l-2.500 5"/>', fog: '<path d="M7 12a3.300 3.300 0 0 1 0-6.600A5.200 5.200 0 0 1 17 6.600a2.700 2.700 0 0 1 0 5.400zM4 16h16M7 20h10"/>', wind: '<path d="M4 9h10a2.500 2.500 0 1 0-2.500-2.500M4 13h14a2.500 2.500 0 1 1-2.500 2.500M4 17h7a2 2 0 1 1-2 2"/>', ice: '<path d="M12 3v18M4.200 7.500l15.600 9M19.800 7.500l-15.600 9M9.500 4.500L12 7l2.500-2.500M9.500 19.500L12 17l2.500 2.500"/>', hot: '<path d="M10 13.500V6a2 2 0 0 1 4 0v7.500a4 4 0 1 1-4 0zM12 10v7"/>', dusk: '<path d="M3 18h18M6 14a6 6 0 0 1 12 0M12 3v2.500M4.500 7.500l1.500 1.500M19.500 7.500L18 9"/>', air: '<path d="M4 8c2.500-2 5-2 8 0s5.500 2 8 0M4 12.500c2.500-2 5-2 8 0s5.500 2 8 0M4 17c2.500-2 5-2 8 0s5.500 2 8 0"/>', rest: '<path d="M5 9h11v5a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4zM16 10.500h1.500a2 2 0 0 1 0 4H16M8.500 3.500v2.500M12.500 3.500v2.500"/>', ring: '<path d="M6 10a6 6 0 0 1 12 0c0 5 2 6 2 7H4c0-1 2-2 2-7zM10 20a2 2 0 0 0 4 0"/>', swap: '<path d="M4 8h14M14 4l4 4-4 4M20 16H6M10 12l-4 4 4 4"/>', aim: '<path d="M12 3l7 17-7-4-7 4z"/>', minus: '<path d="M5 12h14"/>', quiet: '<path d="M4 10v4h4l5 4V6L8 10zM16.500 9.500l5 5M21.500 9.500l-5 5"/>', here: '<circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="1.500"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/>', plate: '<path d="M7 3v18M4 3v5a3 3 0 0 0 6 0V3M17 21v-7M17 14c-2 0-3-2-3-5.500S15.500 3 17 3z"/>', turn: '<rect x="3" y="9" width="18" height="10" rx="2.500"/><path d="M8 5h7a3 3 0 0 1 3 1.500M8 5l2-2M8 5l2 2"/>', nogps: '<path d="M12 21s6-5.500 6-10.500A6 6 0 0 0 8 6.200M6.200 9c-.900 5 5.800 12 5.800 12M4 4l16 16"/>', rec: '<circle cx="12" cy="12" r="6"/>', wide: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>', sync: '<path d="M5 11a7 7 0 0 1 12.500-3.500L20 10M20 5v5h-5M19 13a7 7 0 0 1-12.500 3.500L4 14M4 19v-5h5"/>', video: '<rect x="3" y="6" width="12" height="12" rx="2.500"/><path d="M15 11l6-3.500v9L15 13"/>', fuel: '<path d="M5 20V5h9v15M4 20h11M7.500 8h4v3h-4zM14 11h2.500v5.500a1.500 1.500 0 0 0 3 0V9L17 6.500"/>', road: '<path d="M4 18c4 0 4-5 8-5s4-6 8-6"/><circle cx="4" cy="18" r="1.500"/><circle cx="20" cy="7" r="1.500"/>', camera: '<path d="M4 8h4l1.500-2.500h5L16 8h4v11H4z"/><circle cx="12" cy="13" r="3.200"/>', next: '<path d="M9 5l7 7-7 7"/>', more: '<path d="M12 6h.01M12 12h.01M12 18h.01" stroke-width="3"/>', check: '<path d="M5 12.500l4.500 4.500L19 7.500"/>', search: '<circle cx="11" cy="11" r="6"/><path d="M15.500 15.500L20 20"/>', star: '<path d="M12 4l2.400 5.200 5.600.600-4.200 3.800 1.200 5.600-5-2.900-5 2.900 1.200-5.600L4 9.800l5.600-.600z"/>', tag: '<path d="M4 5v6l8.500 8.500 6.500-6.500L10.500 4.500H4.500z"/><path d="M8 8.500h.01" stroke-width="3"/>', compare: '<path d="M4 9h13l-3-3M20 15H7l3 3"/>', bin: '<path d="M5 7h14M10 7V4.500h4V7M7 7l1 13h8l1-13"/>', open: '<path d="M4 19V6h5l2 2h9v11z"/>', note: '<path d="M6 4h9l4 4v12H6zM9 11h6M9 15h6"/>', cut: '<circle cx="7" cy="7" r="2.500"/><circle cx="7" cy="17" r="2.500"/><path d="M9 8.500L20 17M9 15.500L20 7"/>', picture: '<path d="M4 5h16v14H4zM4 16l5-5 4 4 2.500-2.500L20 17"/>', download: '<path d="M12 4v11M8 11l4 4 4-4M5 19h14"/>', mark: '<path d="M7 4h10v16l-5-4-5 4z"/>', city: '<path d="M4 20V10h6V5h6v15M16 11h4v9M3 20h18M7 13h.01M7 16h.01M13 9h.01M13 13h.01"/>', cup: '<path d="M8 4h8v6a4 4 0 0 1-8 0zM8 6H4.500c0 3 1.500 4.500 4 5M16 6h3.500c0 3-1.500 4.500-4 5M12 14v4M8.500 20h7"/>', clock: '<circle cx="12" cy="12" r="8"/><path d="M12 7.500V12l3 2"/>', trend: '<path d="M4 17l5.500-5.500 3.500 3.500L20 8M15 8h5v5"/>', hill: '<path d="M3 19l6-10 4 6 2.500-3.500L21 19z"/>', fire: '<path d="M12 3c1 4 5.500 5.500 5.500 11a5.500 5.500 0 0 1-11 0c0-2.500 1.500-3.500 2-5.500 1.500.500 2 1.500 2.500 2.500C12 8.500 11 6 12 3z"/>', leaf: '<path d="M5 19c0-9 5-14 14-14 0 9-4 14-11 13M5 19l8-8"/>', sun: '<circle cx="12" cy="12" r="3.500"/><path d="M12 4v1.500M12 18.500V20M4 12h1.500M18.500 12H20M6.500 6.500l1 1M16.500 16.500l1 1M17.500 6.500l-1 1M7.500 16.500l-1 1"/>', day: '<path d="M5 6h14v14H5zM5 10h14M9 4v3M15 4v3"/>', tool: '<path d="M14 7a4 4 0 0 1 5-3l-2.500 2.500 1 1L20 5a4 4 0 0 1-5.500 5.500L7 18.500a1.800 1.800 0 0 1-2.500-2.500L12.500 9"/>', rule: '<path d="M11 4l1.700 5.300L18 11l-5.300 1.700L11 18l-1.700-5.300L4 11l5.300-1.700zM18.500 15v5M16 17.500h5"/>', bell: '<path d="M12 4l9 15H3zM12 10v4M12 16.500h.01"/>', lock: '<path d="M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 7 0v3"/>', box: '<path d="M4 6h16v4H4zM5 10v9h14v-9M10 14h4"/>', ask: '<circle cx="12" cy="12" r="8"/><path d="M9.800 9.700a2.300 2.300 0 1 1 3.200 2.300c-.700.300-1 .800-1 1.500M12 16.500h.01"/>', speedo: '<path d="M5 18a9 9 0 1 1 14 0M12 14l4-5"/>', trips: '<circle cx="6" cy="18" r="2.5"/><circle cx="18" cy="6" r="2.5"/><path d="M8.5 18H15a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h6.500"/>', live: '<circle cx="9" cy="8" r="3"/><path d="M3 19c0-3.500 2.500-5.500 6-5.500s6 2 6 5.500M16 5.200a3 3 0 0 1 0 5.600M18 14c2 .8 3 2.500 3 5"/>', garage: '<path d="M4 16v-3l2-5.500h12l2 5.500v3zM4 13h16M6 16v2.500M18 16v2.500"/>', stats: '<path d="M6 20v-7M12 20V5M18 20v-10"/>', settings: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>', back: '<path d="M15 5l-7 7 7 7"/>', plus: '<path d="M12 5v14M5 12h14"/>', edit: '<path d="M4 20l1-4L16 5l3 3L8 19z"/>', invite: '<circle cx="10" cy="8" r="3.500"/><path d="M3.500 20c0-4 2.500-6 6.500-6s6.500 2 6.500 6M19 7v6M16 10h6"/>', leave: '<path d="M10 4H5v16h5M14 8l4 4-4 4M18 12H9"/>', way: '<path d="M12 3l9 9-9 9-9-9zM9 14v-3h6M13 9l2 2-2 2"/>', fit: '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/><circle cx="12" cy="12" r="2.500"/>', mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.500 11.500a6.500 6.500 0 0 0 13 0M12 18v3"/>', loud: '<path d="M4 10v4h4l5 4V6L8 10zM16 9a4 4 0 0 1 0 6M18.500 6.500a8 8 0 0 1 0 11"/>', play: '<path d="M8 5l11 7-11 7z"/>', pause: '<path d="M8 5v14M16 5v14"/>', share: '<path d="M12 15V4M8 7.500L12 4l4 3.500M5 12v8h14v-8"/>', sos: '<path d="M12 3.500l9.500 16.500h-19zM12 10v4.500M12 17v.500"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>', moon: '<path d="M19 14.500A7.500 7.500 0 0 1 9.500 5a7.500 7.500 0 1 0 9.500 9.500z"/>' }
export const icon = n => { const t = document.createElement('template'); t.innerHTML = `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n]}</svg>`; return t.content.firstChild }
export const btn = (label, act, cls = '', ic) => h('button.btn' + (cls ? '.' + cls.replace(/ /g, '.') : ''), { type: 'button', onclick: act }, ic && icon(ic), label)
export const iconBtn = (n, label, act) => h('button.icon', { type: 'button', 'aria-label': label, title: label, onclick: act }, icon(n))
/** `id` tells apart two of these with the same label. */
export function seg(opts, cur, pick, label, id = '') {
  const at = opts.findIndex(o => o[0] === cur), key = `${label}|${id}|${opts[0][0]}`, mark = at >= 0 && h('i', { 'aria-hidden': 'true' })
  const e = h('div.seg', { role: 'radiogroup', 'aria-label': label }, mark, opts.map(([v, t], i) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(v === cur), onclick: x => { if (at >= 0 && i !== at) slideFrom(key, `translateX(calc(${at - i} * (100% + 2px)))`); pick(v, x.currentTarget) } }, t)))
  e.style.setProperty('--n', opts.length); if (mark) { e.style.setProperty('--at', at); slide(key, mark) } return e
}
export const stat = (l, v, u, col) => { const b = h('b', {}, v, u && h('small', {}, u)); if (col) b.style.color = col; return h('div.stat', {}, h('span', {}, l), b) }
export const toggle = (t, sub, on, set) => h('label.set', {}, h('span.grow', {}, t, sub && h('div.sub', {}, sub)), h('input.switch', { type: 'checkbox', role: 'switch', checked: on, onchange: e => set(e.target.checked) }))
export const head = (t, sub, back) => h('div.row', {}, back && iconBtn('back', 'Back', back), h('div.grow', {}, h('h1', {}, t), h('p.sub', {}, sub)))
export const count = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`
let toastT; export const toast = m => { const t = $('#toast'); t.textContent = T(m); t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 5500) }
$('#toast').onclick = e => e.currentTarget.classList.remove('on')
export const field = (label, props, get) => { const i = h('input', { autocomplete: 'off', ...props }); get?.push(i); return h('label.field', {}, label, i) }

export function sheet(title, body, { ok = 'Save', cancel = 'Cancel', save, del, delLabel = 'Delete', stop, only } = {}) {
  const close = () => { d.close(); d.remove() }
  const err = h('p.red.small', { hidden: true })
  const d = h('dialog', { 'aria-label': title }, h('form.stack', { method: 'dialog', onsubmit: e => { e.preventDefault(); const m = save?.(); if (typeof m === 'string') { err.textContent = T(m); err.hidden = false } else close() } },
    h('h2', {}, title), body, err,
    h('div.row.acts', {}, !only && btn(cancel, close), save && h('button.btn.' + (stop ? 'stop' : 'main'), { type: 'submit' }, ok)), del && btn(delLabel, () => { del(); close() }, 'danger')))
  d.addEventListener('cancel', e => { e.preventDefault(); close() }); document.body.append(d); d.showModal(); return d
}
/** An iPhone lays its keyboard over the page. So sheets are told how much of the screen can still be seen, and stay inside it. */
if (window.visualViewport) {
  const v = visualViewport, fit = () => { if (v.scale > 1.05) return; const e = document.documentElement.style, under = Math.max(0, innerHeight - v.offsetTop - v.height); e.setProperty('--seen', v.height + 'px'); e.setProperty('--over', Math.max(0, v.offsetTop) + 'px'); e.setProperty('--under', under + 'px'); const i = document.activeElement; if (under > 100 && i?.closest?.('dialog')) i.scrollIntoView({ block: 'center' }) }
  v.addEventListener('resize', fit); v.addEventListener('scroll', fit)
}
/** Does something once a sheet is closed. */
export const turnOff = (d, fn) => { const o = new MutationObserver(() => { if (!d.isConnected) { o.disconnect(); fn() } }); o.observe(document.body, { childList: true }) }
export const confirmBox = (title, text, ok, act) => sheet(title, h('p.muted', {}, text), { ok, save: act, stop: true })

export async function shareFile(name, mime, text) {
  const f = new File([text], name, { type: mime })
  if (navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f] }); return } catch (e) { if (e.name === 'AbortError') return } }
  const a = h('a', { href: URL.createObjectURL(f), download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000)
}
function pickFile(accept, use) { const i = h('input', { type: 'file', accept, hidden: true, onchange: async () => { const f = i.files[0]; i.remove(); if (f) use(await f.text(), f.name) } }); document.body.append(i); i.click() }

// ------------------------------------------------------------------ storage in this browser; sync.js has a copy in the account
const DB = {
  open: () => new Promise((ok, no) => { const r = indexedDB.open('indietrip', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(DB.db = r.result); r.onerror = () => no(r.error) }),
  all: () => new Promise((ok, no) => { const s = DB.db.transaction('kv').objectStore('kv'), out = {}; for (const r of [IDBKeyRange.upperBound('photo:', true), IDBKeyRange.bound('photo;', 'stash:', false, true), IDBKeyRange.lowerBound('stash;')]) s.openCursor(r).onsuccess = e => { const c = e.target.result; if (c) { out[c.key] = c.value; c.continue() } }; s.transaction.oncomplete = () => ok(out); s.transaction.onerror = () => no(s.transaction.error) }),
  get: k => new Promise((ok, no) => { const r = DB.db.transaction('kv').objectStore('kv').get(k); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error) }),
  keys: (a, b) => new Promise((ok, no) => { const r = DB.db.transaction('kv').objectStore('kv').getAllKeys(IDBKeyRange.bound(a, b)); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error) }),
  write(sets, dels = []) { return new Promise((ok, no) => { const t = DB.db.transaction('kv', 'readwrite'), s = t.objectStore('kv'); for (const k in sets) s.put(sets[k], k); dels.forEach(k => s.delete(k)); t.oncomplete = ok; t.onerror = t.onabort = () => no(t.error) }) },
}
export const copies = new Copies(DB, t => day(t))
export let data = emptyData(); let savedTrips = new Map(), full = false
const failed = () => { if (!full) { full = true; toast('This phone could not save. Free up some storage, then back up your data.') } }
let spoken = null
/** Loads the words when the language was changed, also by a backup. */
const speak = async () => { if (spoken === data.settings.language) return; spoken = data.settings.language; await useLanguage(spoken); if (begun) { tabs(); draw() } }
let savedTrash = null
function persist(more = {}, less = []) {
  speak();   nameLater(); syncLater(); const { trips, trash, ...rest } = data, sets = { ...more, data: rest }, now = new Map()
  if (trash !== savedTrash) sets.trash = savedTrash = trash
  if (begun && account.ready) copies.keep(data, cloud?.state.uid)
  for (const t of trips) { now.set(t.id, t); if (savedTrips.get(t.id) !== t) sets['trip:' + t.id] = t }
  const dels = [...savedTrips.keys()].filter(k => !now.has(k)).map(k => 'trip:' + k).concat(less); savedTrips = now
  return DB.write(sets, dels).then(() => { full = false; return true }, failed)      // true once it is really stored
}
export const store = { data: () => data, update(fn) { fn(data); persist(); if (tab !== 'speedo') draw() } }
/** Trip videos made on this phone. They lie next to the photos, so "Erase all data" takes them along. */
export const films = {
  all: () => new Promise((ok, no) => { const r = DB.db.transaction('kv').objectStore('kv').getAll(IDBKeyRange.bound('photo:video:', 'photo:video;', false, true)); r.onsuccess = () => ok(r.result.sort((a, b) => b.at - a.at)); r.onerror = () => no(r.error) }),
  keep: f => { const n = id(); return DB.write({ ['photo:video:' + n]: { ...f, id: n, at: Date.now() } }) }, drop: n => DB.write({}, ['photo:video:' + n]),
}
/** Smaller copies of the pictures added to trips. They stay on this phone and are not part of backups. */
export const photos = {
  urls: new Map(),
  pick: use => { const i = h('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true, onchange: () => { const l = [...i.files]; i.remove(); if (l.length) use(l) } }); document.body.append(i); i.click() },
  async add(file) {
    const url = URL.createObjectURL(file), img = new Image()
    try {
      img.src = url; await img.decode(); const k = Math.min(1, 1800 / Math.max(img.naturalWidth, img.naturalHeight)), c = h('canvas', { width: Math.round(img.naturalWidth * k), height: Math.round(img.naturalHeight * k) })
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); const b = await new Promise(r => c.toBlob(r, 'image/jpeg', .85)), n = id(); if (!b) return null
      await DB.write({ ['photo:' + n]: b }); return n
    } catch { return null } finally { URL.revokeObjectURL(url) }
  },
  /** An address for an <img>, or null when the picture isn't on this phone. */
  async url(n) { if (!photos.urls.has(n)) { const b = await DB.get('photo:' + n).catch(() => null); if (!photos.urls.has(n)) photos.urls.set(n, b ? URL.createObjectURL(b) : null) } return photos.urls.get(n) },
  /** Deletes these unless a trip still shows them. */
  drop(l) { const kept = new Set([...data.trips, ...data.expenses, ...data.trash.map(x => x.trip)].flatMap(t => t.photos ?? [])), gone = l.filter(n => !kept.has(n)); for (const n of gone) { const u = photos.urls.get(n); if (u) URL.revokeObjectURL(u); photos.urls.delete(n) } if (gone.length) DB.write({}, gone.map(n => 'photo:' + n)).catch(() => {}) },
}
/** Place names arrive one by one. Only a list that shows them is drawn again, so nobody is interrupted. */
const names = new Names({ store: { data: () => data, save(i, from, to) { data.trips = data.trips.map(t => t.id === i ? { ...t, from: from ?? t.from, to: to ?? t.to } : t); persist(); if (!document.querySelector('dialog')) pages.repaint?.() } } })
let nameT; function nameLater() { clearTimeout(nameT); nameT = setTimeout(() => account?.ready && navigator.onLine && names.run(), 1500) }
/** Sends changes a little after the last one. */
let syncT, synced = 0; function syncLater(ms = 8000) { clearTimeout(syncT); syncT = setTimeout(() => { if (!account?.ready || !navigator.onLine) return; synced = Date.now(); 'CompressionStream' in window && cloud?.link(); totals?.run() }, ms) }
export const set = patch => store.update(d => Object.assign(d.settings, patch))
const editTrip = (t, patch) => store.update(d => { d.trips = d.trips.map(x => x.id === t.id ? { ...x, ...patch } : x) })

// ------------------------------------------------------------------ GPS, screen, sound
let gps = 'off', watchId = null, lock = null, audio = null
let late = false       // positions from the time when the iPhone app was in the background are being gone through
export const rec = new Recorder(store, on => {
  if (late && (on === 'fix' || on === 'alert')) return
  if (on === 'alert') beep()
  if (on === 'calm') return void news.note('speed', 'Over the speed limit', `You reached ${U.spd(rec.fast.peak, data.settings)}. Your limit is ${U.spd(rec.fast.limit, data.settings)}.`, past())
  if (on === 'start') news.note('start', 'Trip started', rec.byRule ? 'By your rule: ' + rec.chosen(T) : rec.auto ? "indieTrip noticed you're moving and is recording." : 'Recording started by hand.', { calm: !rec.auto, ...past() })
  if (on === 'start' && !late && data.settings.voice && data.settings.welcome === 'trip') greeting()
  if (on === 'stop') { const t = rec.done; news.note(t ? 'saved' : 'short', t ? 'Trip saved' : 'Trip not saved', t ? `${U.dist(t.distanceM, data.settings)} · ${U.durShort(t.durationS)}` : 'It was too short.', { ...(t && { to: 'trip/' + t.id, calm: !t.auto }), ...past() }) }
  if (on !== 'fix' && on !== 'alert') { if (!late) tellNative(); saveDraft(); keepAwake(); tabs(); if (tab === 'speedo') draw() }
  if (on === 'stop' && rec.done) tellDue()       // the odometer moved on
  if (rec.message) { if (on !== 'start' || !news.popups.on) toast(rec.message); rec.message = null }
  if (tab === 'speedo') paint()
})
/** For the list of notifications: when it really was, and without a popup for each. */
const past = () => late ? { at: rec.now(), calm: true } : {}
export let account = null, live = null, sync = null, cloud = null, totals = null, alerts = null, guide = null; let walkie = null, help = []
const rest = new Rest(haversine)
/** Driven on the trip that is still being recorded: the odometer only gets it at the end. */
export const runKm = v => rec.status !== 'idle' && rec.vehicleId === v ? rec.distance / 1000 : 0
let pumps = null
/** The pump the user saved around here. */
const pumpAt = at => data.places.filter(p => p.pump && haversine(p.lat, p.lng, at.lat, at.lng) <= 100)[0]
function atPump(at) {
  const text = `You stopped at ${at.name || 'a petrol pump'} at ${U.time(at.at)}`, note = r => r?.getNotifications?.({ tag: 'pump' }).then(l => l.forEach(n => n.close())).catch(() => {})
  if (window.Notification?.permission === 'granted') navigator.serviceWorker?.ready.then(r => r.showNotification('Filling up?', { body: text + '. Tap to log the fuel.', tag: 'pump', icon: 'icon-180.png', data: { pump: true } })).catch(() => {})
  news.note('pump', 'Filling up?', text + '.', { to: 'garage', calm: true })
  document.querySelector('dialog.pump')?.remove(); const keep = h('div')
  const show = edit => {
    const old = pumpAt(at); if (old && !edit) return keep.replaceChildren(h('div.row', {}, icon('check'), h('span.grow', {}, `Saved as ${old.name}`), h('button.accent', { type: 'button', onclick: () => show(true) }, 'Rename')))
    const f = [], box = field('Name of this pump', { value: old?.name ?? at.name, maxLength: 40 }, f)
    keep.replaceChildren(h('div.stack', {}, box, btn('Save the name and place', () => { at.name = f[0].value.trim() || T('Petrol pump'); store.update(d => { d.places = old ? d.places.map(p => p.id === old.id ? { ...p, name: at.name } : p) : [...d.places, { id: id(), name: at.name, lat: at.lat, lng: at.lng, radiusM: 100, pump: true }] }); show() }, '', 'mark'), h('p.sub', {}, 'indieTrip then knows this pump the next time you stop here.')))
  }; show()
  const d = sheet('Filling up?', h('div.stack', {}, h('p.muted', {}, text + '. Fill in the fuel details to keep your log complete.'), keep), { ok: 'Fill in details', cancel: 'Not now', save: () => { fill.at = at; if (data.vehicles.some(v => v.id === at.vehicleId)) set({ activeVehicleId: at.vehicleId }); go('garage') } })
  d.classList.add('pump'); turnOff(d, () => navigator.serviceWorker?.ready.then(note))
}
const LOST = 10000; let fixedAt = 0
// ---- where we are: shown on the dashboard, and said when we come into a new area, city or state
const tongue = () => locale() === 'hi-IN' ? 'hi' : 'en'
let where = new Where({ look: askWhere(() => speaks(tongue())), on: () => dash.dashPaint() })
export const placeNow = () => data.settings.placeNames ? where.here(rec.live.lat, rec.live.lng) : null
/** The voice on or off. Turned on, it says the place right away. */
export const turnVoice = on => { set({ voice: on }); if (on) sayPlace(); else hush() }
export const sayPlace = () => { const p = placeNow(); if (p && !aloud(`You are in ${wordsOf(p).join(', ')}`, T, tongue())) toast("This browser can't speak") }
/** The welcome, when the app is opened after a while or when a trip starts. Browsers only let a page speak after a tap, so an opened app waits for the first one. */
const greeting = () => { const s = data.settings, t = welcomeOf(s.welcomeText, new Date().getHours()); return s.welcomeText?.trim() ? speakOwn(t) : aloud(t, T, tongue()) }
let hello = Date.now() - (+localStorage.seen || 0) > AWAY
function greet() { if (!hello || !account?.ready) return; hello = false; if (data.settings.voice && data.settings.welcome === 'open' && rec.status === 'idle') greeting() }
addEventListener('pointerup', () => setTimeout(greet))
function lookAround(lat, lng, acc) {
  const s = data.settings, loud = s.voice && s.sayPlace !== 'off', run = rec.status === 'recording'; if (!s.placeNames || gps !== 'ok' || (acc ?? 0) > 150) return
  if (dash.dashOpen() || run && loud) where.fix(lat, lng)
  // Not while somebody talks on the walkie-talkie
  if (loud && (run || rec.live.kmh >= 10) && !walkie?.air.mine && !walkie?.air.hearing) { const say = where.news(lat, lng, s.sayPlace); if (say) aloud(say, T, tongue()) }
}
/** Every second: a GPS that went silent doesn't show its last speed any more, and after a while it is asked anew, because some browsers forget. */
function listen() {
  const now = Date.now(); if (watchId == null || gps === 'denied') return
  if (gps === 'ok' && now - (rec.live.good ?? 0) > LOST) { gps = 'wait'; rec.live.kmh = 0; if (tab === 'speedo') draw() }
  if (document.visibilityState === 'visible' && now - fixedAt > 60000) { fixedAt = now; startGps() }
}
const stopGps = () => { if (watchId != null && !native) navigator.geolocation.clearWatch(watchId); watchId = null; gps = 'off'; tellNative() }
export function startGps() {
  if (native) { if (gps !== 'ok') gps = 'wait'; fixedAt = Date.now(); watchId = 0; return tellNative() }
  if (!navigator.geolocation) { gps = 'none'; return draw() }
  if (watchId != null) navigator.geolocation.clearWatch(watchId)
  if (gps !== 'ok') gps = 'wait'; fixedAt = Date.now()
  watchId = navigator.geolocation.watchPosition(heardGps, noGps, { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 })
}
function heardGps(p) {
    const c = p.coords, now = Date.now(), t = Math.abs(p.timestamp - now) < 60000 ? p.timestamp : now, was = gps
    fixedAt = now; localStorage.gps = '1'
    rec.fix(c.latitude, c.longitude, c.speed, c.altitude, c.accuracy, t); driving.fix(t, rec.live.kmh ?? 0); gps = now - (rec.live.good ?? 0) < LOST ? 'ok' : 'wait'; if (gps !== 'ok') rec.live.kmh = 0; live.fix(c.latitude, c.longitude, rec.live.kmh, c.accuracy); guide.fix(c.latitude, c.longitude, c.accuracy); if ((c.accuracy ?? 0) <= 40) pumps.fix(c.latitude, c.longitude, rec.live.kmh, t)
    lookAround(c.latitude, c.longitude, c.accuracy)
    if (!live.active) rest.reset(); else if ((c.accuracy ?? 0) <= 100 && rest.fix(c.latitude, c.longitude, now)) live.circles.filter(x => live.sharing(x)).forEach(x => alerts.tell(x, 'rest', live.here))
    if (was !== gps && tab === 'speedo') draw()
    if (tab === 'live') liveScreen.places?.()
}
function noGps(e) { const was = gps; if (e.code === 1) { gps = 'denied'; localStorage.removeItem('gps') } else gps = 'wait'; if (was !== gps) { if (tab === 'speedo') draw(); if (tab === 'live') liveScreen.list?.() } }
// ---- in the iPhone app
/** Notice drives while the app is closed. A choice of this phone, so it isn't in the settings that travel with a backup. */
const detects = () => localStorage.detect === '1'
function tellNative() {
  if (!native || !account) return; const s = data.settings
  native.state(wish(rec, s, { gps: watchId != null && account.ready, detect: detects(), above: startAbove(s, activeVehicle(data)?.type), look: looking(data),
    words: { drive: T("You're driving. indieTrip is recording the trip."), parked: T('Parked. Your trip is saved when you open indieTrip.'), speeding: T(`Over your limit of ${U.spd(s.speedLimitKmh, s)}`) } }))
}
if (native) {
  native.hear = l => {
    // After a drive was noticed with the app closed, nobody has tapped "Allow location" on this page yet.
    if (watchId == null && account?.ready) { watchId = 0; localStorage.gps = '1' }
    if (!account?.ready) return
    const status = rec.status; let last = null
    replay(rec, l, (f, old) => {
      late = old; if (!old) return heardGps({ timestamp: f.t, coords: { latitude: f.lat, longitude: f.lng, speed: f.speed ?? null, altitude: f.alt ?? null, accuracy: f.acc } })
      rec.fix(f.lat, f.lng, f.speed ?? null, f.alt ?? null, f.acc, f.t); if (f.acc <= 40) pumps.fix(f.lat, f.lng, rec.live.kmh, f.t); last = f
    })
    late = false; if (last) { rec.live.at = rec.live.good = last.t; if (rec.status !== 'idle' || status !== rec.status) saveDraft(); if (tab === 'speedo') draw() }
    tellNative()
  }
  native.refuse = () => noGps({ code: 1 })
}
async function keepAwake() {
  const want = document.visibilityState === 'visible' && ((data.settings.keepScreenOn && rec.status === 'recording') || live?.active || walkie?.enabled)
  if (native) return native.awake(want).catch(() => {})
  try {
    if (want && (!lock || lock.released)) { lock = await navigator.wakeLock?.request('screen') ?? null } else if (!want && lock) { const l = lock; lock = null; await l.release() }
  } catch { lock = null }
}
addEventListener('pointerdown', () => { try { audio ??= new (window.AudioContext ?? window.webkitAudioContext)(); if (audio.state !== 'running') audio.resume(); if (!lock || lock.released) keepAwake() } catch {} })
function beep() {
  if (native && document.visibilityState === 'hidden') return       // the app itself warns then
  native?.buzz(); navigator.vibrate?.([180, 120, 180]); if (!audio) return
  for (const at of [0, .22]) { const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + at; o.frequency.value = 1150; g.gain.setValueAtTime(.35, t); g.gain.exponentialRampToValueAtTime(.001, t + .16); o.connect(g).connect(audio.destination); o.start(t); o.stop(t + .17) }
}
// ------------------------------------------------------------------ walkie-talkie: microphone and speaker
/** iPhones need to be told: 'playback' is heard with the silent switch on, and the microphone needs its own mode. */
const audioMode = m => { try { if (navigator.audioSession) navigator.audioSession.type = m } catch {} }
const restMode = () => audioMode(walkie?.enabled ? 'playback' : 'auto')
let nextAt = 0
const speaker = {
  async record(got) {
    if (!navigator.mediaDevices?.getUserMedia) throw Error('no microphone')
    audioMode('play-and-record'); let stream, chain = []
    const off = () => { chain.forEach(n => n.disconnect()); stream?.getTracks().forEach(t => t.stop()); restMode() }
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: true, autoGainControl: true, channelCount: 1 } })
      if (audio.state !== 'running') await audio.resume()
      if (!audio.mic) { await audio.audioWorklet.addModule('mic.js'); audio.mic = true }
      const src = audio.createMediaStreamSource(stream), node = new AudioWorkletNode(audio, 'mic', { numberOfOutputs: 1 }), band = (type, frequency) => new BiquadFilterNode(audio, { type, frequency })
      chain = [src, band('highpass', 150), band('lowpass', 3400), band('lowpass', 3400), node]; chain.reduce((a, b) => a.connect(b)); node.connect(audio.destination)     // silent, but some browsers only run what is connected
      let ended; node.port.onmessage = e => { if (e.data) e.data.length && got(e.data); else ended?.() }
      return async () => { await new Promise(r => setTimeout(r, 120)); await new Promise(r => { ended = r; node.port.postMessage(0); setTimeout(r, 500) }); off() }
    } catch (e) { off(); throw e }
  },
  begin() { if (audio) nextAt = audio.currentTime + .4 },       // slack for pieces that arrive late
  play(pcm) {
    if (!audio || audio.state !== 'running' || !pcm.length) return
    const b = audio.createBuffer(1, pcm.length, RATE), d = b.getChannelData(0); for (let i = 0; i < pcm.length; i++) d[i] = pcm[i] / 32768
    const s = audio.createBufferSource(); s.buffer = b; s.connect(audio.destination); nextAt = Math.max(nextAt, audio.currentTime + .05); s.start(nextAt); nextAt += b.duration
  },
  end() { this.play(Int16Array.from({ length: 1200 }, (_, i) => i < 300 ? 0 : Math.sin(i * 2 * Math.PI * 1100 / RATE) * 5000)) },      // "over"
  left() { return audio ? Math.max(0, nextAt - audio.currentTime) + .1 : 0 },
}
/** Press and hold. Letting go is caught on the window, because the page may be redrawn meanwhile. */
function talkButton(c, showName) {
  const b = h('button.talk', { type: 'button', 'data-talk': c.code, 'data-name': showName ? c.name : '', oncontextmenu: e => e.preventDefault(), onpointerdown: e => { e.preventDefault(); if (walkie.air.hearing) return; walkie.press(c.code) },
    onkeydown: e => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); walkie.press(c.code) } }, onkeyup: () => walkie.release(), onclick: e => { if (e.detail === 0 && !e.pointerType) walkie.air.mine ? walkie.release() : walkie.press(c.code) } })
  const box = h('div', {}, b, h('p.small.amber', { 'data-note': c.code })); paintTalk(box); return box
}
for (const e of ['pointerup', 'pointercancel', 'blur']) addEventListener(e, () => walkie?.release())
// Without this an iPhone starts selecting text or scrolling after half a second.
addEventListener('touchstart', e => { if (e.target.closest?.('.talk')) e.preventDefault() }, { passive: false })
function paintTalk(root = document) {
  const a = walkie.air
  root.querySelectorAll('[data-talk]').forEach(b => {
    const mine = a.mine === b.dataset.talk, on = a.hearing === b.dataset.talk; b.className = 'talk' + (mine ? a.ready ? ' mine' : ' wait' : on ? ' on' : '')
    b.replaceChildren(icon(on ? 'loud' : 'mic'), h('span.cut', {}, mine ? a.ready ? `Talk now… ${Math.floor((Date.now() - a.since) / 1000)} s` : 'Wait…' : on ? `${a.who} is talking` : 'Hold to talk' + (b.dataset.name && ' · ' + b.dataset.name)))
  })
  root.querySelectorAll('[data-note]').forEach(p => { p.textContent = T(a.problem ?? (audio?.state === 'running' ? '' : 'Tap anywhere once, so your phone lets indieTrip play sound.')) })
}
let redraw = false
function walkieChanged() {
  if (!walkie) return
  paintTalk(); if (redraw && !walkie.air.mine) { redraw = false; draw() }
}
setInterval(() => walkie?.enabled && paintTalk(), 500)
async function setTalk(c, on) {
  live.talk(c.code, on); restMode(); walkie.sync(); keepAwake(); if (tab === 'live') liveScreen.list()
  if (on) try { (await navigator.mediaDevices.getUserMedia({ audio: true })).getTracks().forEach(t => t.stop()) } catch { toast('You can listen. To talk, allow the microphone for this site.') } finally { restMode() }
}

let blocks = 0, made = 0, drafting = null      // blocks that are stored for sure, and that may be there
const saveDraft = () => {
  const d = rec.draft()
  if (!d) { const gone = ['draft', ...Array.from({ length: made }, (_, i) => 'draft:' + i)]; blocks = made = 0; drafting = null; return DB.write({}, gone).catch(failed) }
  if (drafting !== d.tripId) { drafting = d.tripId; blocks = 0 }
  const n = Math.ceil(d.points.length / BLOCK); made = Math.max(made, n); DB.write(draftBlocks(d, blocks - 1)).then(() => { if (drafting === d.tripId) blocks = Math.max(blocks, n) }, failed)
}
let ticks = 0
setInterval(() => {
  listen(); tellNative()
  if (rec.status === 'recording' && ++ticks % 5 === 0) saveDraft()
  live?.expire(); if (tab === 'speedo') { if (account?.ready) askSky(rec.live); paint() }
}, 1000)
setInterval(() => !native && document.visibilityState === 'visible' && news.lookUpdate(), 30000)      // it asks the server every five minutes
/** Looks for what other phones sent, as long as the app is open. */
setInterval(() => document.visibilityState === 'visible' && Date.now() - synced > 90000 && syncLater(0), 30000)
document.addEventListener('visibilitychange', () => {
  if (!native && document.visibilityState === 'visible') setTimeout(() => news.lookUpdate(), 1500)
  if (document.visibilityState === 'hidden') { localStorage.seen = Date.now(); saveDraft(); tellNative(); live?.unwatch(); walkie?.release(); return }
  if (!account?.ready) { if (account?.user) account.checked().catch(() => {}); return }
  readHelp(); hello ||= Date.now() - (+localStorage.seen || 0) > AWAY; if (navigator.userActivation?.hasBeenActive) greet()
  if (localStorage.gps) startGps()       // iPhones stop location updates while the app is away
  if (Date.now() - synced > 60000) syncLater(500); keepAwake(); follow(true); live?.retry(); walkie?.sync(true); audio?.resume().catch(() => {}); draw(); tellDue()
})
addEventListener('pagehide', () => rec.status !== 'idle' && saveDraft())
addEventListener('online', () => { nameLater(); syncLater(1500); live?.retry(); walkie?.sync(true); follow(true) })

// ------------------------------------------------------------------ theme and tabs
const wantsLight = matchMedia('(prefers-color-scheme: light)')
function theme() { const t = data.settings.theme, l = t === 'light' || (t !== 'dark' && wantsLight.matches); document.documentElement.dataset.theme = l ? 'light' : 'dark'; $('meta[name=theme-color]').content = l ? '#f3f4ef' : '#090b0e' }
wantsLight.addEventListener('change', () => { theme(); draw() })
export let tab = 'speedo', playing = false
export let tripId = null, sub = null      // sub: the page inside a tab
export const TABS = [['speedo', 'Drive'], ['trips', 'Trips'], ['garage', 'Garage'], ['stats', 'Insights'], ['more', 'More']]
/** Pages of their own that are reached from More. */
const UNDER = ['live', 'alerts', 'settings'], home = k => UNDER.includes(k) ? 'more' : k
/** Where the app can open. */
export const STARTS = [...TABS.slice(0, 4), ['live', 'Live'], ['settings', 'Settings']]
function tabs() {
  const fresh = news.unread(), at = home(tab)
  $('#tabs').hidden = !account?.ready; $('#tabs').replaceChildren(...TABS.map(([k, t]) => h('button', { type: 'button', 'aria-current': k === at ? 'page' : null, onclick: () => go(k) }, h('span' + ((k === 'speedo' && rec.status !== 'idle') || (k === 'more' && live?.active) ? '.badge' : ''), {}, k === at && slide('tabs', h('i.mark')), icon(k === 'more' ? 'box' : k), k === 'more' && fresh > 0 && h('i.number', { 'aria-label': `${fresh} new` }, fresh > 9 ? '9+' : String(fresh))), t)))
}
let leaveScreen = null
/** Listens to the groups on the Live tab, and on the others too when no notifications would tell us. */
export function follow(again) {
  if (!account?.ready || !live) return live?.unwatch()
  if (tab === 'live' && again) live.watch(true)
  else if (!live.key && news.popups.on && live.circles.length && document.visibilityState === 'visible') live.watch(!!again); else live.unwatch()
}
function heard(c, before, list) {
  if (live.key || document.visibilityState !== 'visible') return
  for (const x of changesIn(before, list, Date.now())) { news.note(x.k, x.title, c.name, { lat: x.lat, lng: x.lng }); if (x.k === 'say') beep() }
}
export const open = page => { sub = page; $('#view').replaceChildren(); draw(); scrollTo(0, 0); enter($('#view'), true) }
export function go(k, trip = null, play = false) {
  const mark = n => document.querySelectorAll('#tabs button')[TABS.findIndex(t => t[0] === n)]?.getBoundingClientRect(), a = mark(home(tab)), b = mark(home(k)); if (a && b && home(k) !== home(tab)) slideFrom('tabs', `translate(${a.left - b.left}px, ${a.top - b.top}px)`)
  if (k !== 'speedo') dash.dashSync(true); leaveScreen?.(); leaveScreen = null; pages.leave(); if (k === 'alerts') news.enterNotices(); tab = k; tripId = trip; sub = null; playing = play; tabs(); $('#view').replaceChildren(); draw(); scrollTo(0, 0); enter($('#view'), !!trip)
}
export function draw() { if (!account?.ready) { theme(); return loginScreen($('#view')) } if (walkie?.air.mine) { redraw = true; return } theme(); ({ speedo, trips, live: liveScreen, garage, stats: pages.statsScreen, alerts: r => news.alertsPage(r, pushPanel(true)), settings, more: r => pages.moreScreen(r, { sharing: !!live?.active, fresh: news.unread() }) })[tab]($('#view')); dash.dashSync() }
/** Car screens have few dots per inch and are looked at from an arm's length: the page is laid out for a smaller window and so comes out bigger. */
function carSize() {
  const side = Math.min(screen.width, screen.height), big = matchMedia('(pointer: coarse)').matches && devicePixelRatio <= 1.5 && side >= 540 && screen.width > screen.height
  $('meta[name=viewport]').content = (big ? 'width=' + Math.round(screen.width / Math.min(1.6, side / 480)) : 'width=device-width,initial-scale=1') + ',viewport-fit=cover'
}
carSize(); screen.orientation?.addEventListener?.('change', carSize)
const wide = () => matchMedia('(orientation:landscape) and (min-width:540px)').matches
let sizing; addEventListener('resize', () => { clearTimeout(sizing); sizing = setTimeout(() => account?.ready && tab !== 'live' && !document.querySelector('dialog') && draw(), 150) })

// ------------------------------------------------------------------ speedo
let paint = () => {}
export const gpsState = () => gps, startTrip = () => { if (gps === 'off' || gps === 'denied') startGps(); rec.start() }, saveTrip = () => { const t = rec.stop(); if (t) go('trips', t) }
function speedo(root) {
  const s = data.settings, v = rec.vehicle, idle = rec.status === 'idle'
  const chip = h('span.chip'), strip = h('div.row.between'), run = [h('b.num'), h('b.num')], way = h('button.way', { type: 'button', onclick: () => s.showCoords && rec.live.lat != null && pages.copyText(U.coords(rec.live.lat, rec.live.lng, s)) }), face = h('canvas', { role: 'img' }), info = h('div.grow'), grid = h('div.grid' + (s.statsBig ? '.large' : '')), sky = h('div.sky')
  const askGps = () => { startGps(); draw() }
  const trouble = gps === 'denied' ? h('div.panel.stack', {}, h('b', {}, 'Location is blocked'), h('p.sub', {}, native ? 'indieTrip needs it for your speed and your trips. Open the settings, tap Location, choose "While Using the App" and turn on Precise Location.' : apple ? 'Open the iPhone Settings app → Privacy & Security → Location Services → Safari Websites, choose "While Using the App" and turn on Precise Location. Then come back and try again.' : 'Allow location for this site in your browser settings, then try again.'), native ? btn('Open the settings', native.settings, 'main') : btn('Try again', askGps, 'main'))
    : gps === 'none' ? h('div.panel', {}, 'This browser has no location service.')
    : gps === 'off' ? h('div.panel.stack', {}, h('b', {}, 'Turn on GPS'), h('p.sub', {}, 'indieTrip needs your location for the speedometer and to record trips. Your trips are saved in your account. Others only see where you are when you share it live.'), btn('Allow location', askGps, 'main')) : null
  const hint = apple && !standalone && !localStorage.hint && installHint()
  // What this trip is. Under the strip when upright; on a wide screen the dial needs the height, so it is on the right (style.css)
  const mine = k => !idle && h('button.tripnow', { type: 'button', 'aria-label': 'Change tags and vehicle', onclick: () => pages.nowSheet() }, icon(rec.byRule ? 'rule' : 'tag'), h('span.grow.cut', {}, [rec.tag === 'work' ? 'Work' : 'Personal', ...rec.tags, v?.name].filter(Boolean).map(T).join(' · ')), run[k])
  // Upright one under the other; on a wide screen the dial on the left and the rest on the right (style.css)
  const kids = l => l.flat().filter(Boolean)
  root.replaceChildren(h('div.drive', {}, h('div.top1', {}, kids([h('div.row', {}, h('h1.grow', {}, 'indieTrip'), iconBtn('turn', 'Landscape dashboard', dash.openDash), chip, h('button.chip', { type: 'button', onclick: pickVehicle }, h('span.cut', {}, v?.name ?? 'No vehicle'))), gps !== 'ok' && hint, trouble])),
    h('div.dials', {}, strip, mine(0), h('div.facebox', {}, face), way),
    h('div.side', {}, kids([sky, h('div.panel.row.limit', {}, h('button.sign' + (s.alertsOn ? '' : '.off'), { type: 'button', 'aria-label': 'Speed alerts ' + (s.alertsOn ? 'on' : 'off'), onclick: () => { set({ alertsOn: !s.alertsOn }); draw() } }, Math.round(U.speed(s.speedLimitKmh, s))), info, h('button.chip' + (live?.active ? '.on' : ''), { type: 'button', onclick: () => go('live') }, icon('live'), 'Live')),
      // The button for the trip stays in sight: over the tabs when upright, above the numbers on a wide screen
      h('div.row.tripkeys', {}, idle ? btn('Start trip', startTrip, 'main big') : [rec.status === 'recording' ? btn('Pause', () => rec.pause(), 'big', 'pause') : btn('Resume', () => rec.resume(), 'main big', 'play'), btn('Stop & save', saveTrip, 'stop big')]), mine(1), pumps?.here && btn('At a petrol pump? Tap here', () => pumps.yes(), 'wide', 'fuel'), live?.circles.filter(c => c.talk).map(c => talkButton(c, true)), idle && pages.todayCard(), grid,
      h('p.sub.gap', {}, native ? 'A running trip goes on when you lock the phone or use another app. Don\'t swipe indieTrip away meanwhile.' : 'Keep indieTrip open with the screen on. GPS stops when the phone is locked or you use another app.'), gps === 'ok' && hint]))))
  paint = () => {
    const s = data.settings, c = colors(), on = gps === 'ok', k = rec.live.kmh
    chip.replaceChildren(h('i.dot.' + ({ ok: 'ok', wait: 'wait', denied: 'bad', none: 'bad' }[gps] ?? 'x')), on ? `±${Math.round(rec.live.acc ?? 0)} m` : T({ wait: 'Searching', denied: 'Blocked' }[gps] ?? 'GPS off'))
    const st = rec.status === 'recording' ? [h('b.red.small', {}, '● REC'), h('span.num.small', {}, U.dur(rec.elapsed())), rec.auto && h('span.tag.accent', {}, 'AUTO'), rec.parked >= 20 && h('span.small.amber', {}, `Parked ${U.dur(rec.parked)} / ${s.autoStopMinutes}:00`)]
      : rec.status === 'paused' ? [h('b.amber.small', {}, rec.restored ? 'Unfinished trip recovered' : 'Paused'), h('span.num.small', {}, U.dur(rec.elapsed()))]
      : [h('span.sub', {}, !s.autoStart ? looking(data) ? 'Your rules start trips' : 'Ready' : rec.pending > 0 ? `Drive detected… starting in ${Math.max(0, Math.round(15 - rec.pending))} s` : 'Auto-start above ' + U.spd(startAbove(s, v?.type), s))]
    strip.replaceChildren(h('div.row', {}, st.filter(Boolean)), h('span'))
    strip.style.minHeight = '40px'; if (v) for (const e of run) e.textContent = U.odo(v.odometerKm + runKm(v.id), s)
    const fb = face.parentNode; face.style.width = wide() ? Math.floor(Math.min(fb.clientWidth, fb.clientHeight * faceRatio(s.gaugeStyle))) + 'px' : ''
    glide(face, k, on, q => drawFace(face, s.gaugeStyle, q, s, v?.type, on)); face.setAttribute('aria-label', T(on ? U.spd(k, s) : 'No speed yet'))
    const L = rec.live, facts = [s.showCompass && L.heading != null && `${U.compass(L.heading)} ${Math.round(L.heading) % 360}°`, s.showG && on && `${L.g < 0 ? '−' : '+'}${Math.abs(L.g ?? 0).toFixed(2)} g`, s.showCoords && L.lat != null && U.coords(L.lat, L.lng, s)].filter(Boolean); way.textContent = facts.join('  ·  '); way.hidden = !facts.length
    info.replaceChildren(...[rec.over ? h('b.red', {}, 'Over the limit') : h('div.sub', {}, s.alertsOn ? 'Alert above ' + U.spd(s.speedLimitKmh, s) : 'Speed alerts off. Tap the sign.'),
      rec.sprintT != null ? h('div.small.num.accent', {}, `Timing sprint… ${((rec.last.t - rec.sprintT) / 1000).toFixed(1)} s`) : rec.lastSprint && h('div.small.num', {}, `Last sprint ${rec.lastSprint.label}: ${rec.lastSprint.seconds.toFixed(2)} s`)].filter(Boolean))
    grid.replaceChildren(...dash.numbers(s.stats)); paintSky(sky); dash.dashPaint()
  }
  paint()
}
function installHint() {
  return h('div.note', {}, h('b', {}, 'Use it like an app'), h('p', {}, 'In Safari tap Share, then "Add to Home Screen", and open indieTrip from there. Do this first: the Home Screen app keeps its own trips and groups.'), h('button.accent', { type: 'button', onclick: () => { localStorage.hint = '1'; draw() } }, h('u', {}, 'Hide this')))
}
function pickVehicle() { const d = sheet('Vehicle', h('div', {}, data.vehicles.map(v => h('button.item', { type: 'button', onclick: () => { set({ activeVehicleId: v.id }); rec.choose({ vehicle: v.id }); d.close(); d.remove(); draw() } }, v.name)))) }

// ------------------------------------------------------------------ maps
const ROUTE = ['#4fd88a', '#c8f53c', '#ffb53d', '#ff5a4f']
export function makeMap(box, tiles) {
  const night = data.settings.mapStyle === 'night'; box.classList.toggle('night', night)
  const m = L.map(box, { zoomControl: false, attributionControl: true, zoomSnap: .5 }).setView([20, 78], 4); m.attributionControl.setPrefix('')
  if (tiles) tiles.addTo(m); else L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors' }).addTo(m); return m
}
/** The route on a map, coloured by speed. Returns its corners. */
export function zoneRuns(map, p, s) {
  const ll = p.map(x => [x.lat, x.lng]); L.polyline(ll, { color: '#0c0e10', weight: 8, opacity: .9 }).addTo(map)
  let run = [ll[0]], z = U.zone(p[0].kmh, s.speedLimitKmh); const flush = () => run.length > 1 && L.polyline(run, { color: ROUTE[z], weight: 5 }).addTo(map)
  p.forEach((x, k) => { const q = U.zone(x.kmh, s.speedLimitKmh); run.push(ll[k]); if (q !== z) { flush(); run = [ll[k]]; z = q } }); flush(); return ll
}
export const fitButton = act => h('button.fit', { type: 'button', 'aria-label': 'Fit map', onclick: act }, icon('fit'))

// ------------------------------------------------------------------ trips
function trips(root) { if (!tripId) return pages.trips(root); leaveScreen?.(); const play = playing; playing = false; leaveScreen = null; leaveScreen = pages.tripDetail(root, play) ?? leaveScreen }
export function importGpx() {
  pickFile('.gpx,application/gpx+xml,application/xml,text/xml', (text, name) => {
    const doc = new DOMParser().parseFromString(text, 'text/xml'), q = (e, n) => e.getElementsByTagNameNS('*', n)[0]?.textContent
    const raw = [...doc.getElementsByTagNameNS('*', 'trkpt')].map(e => { const sp = q(e, 'speed'), el = q(e, 'ele'); return { t: Date.parse(q(e, 'time')), lat: +e.getAttribute('lat'), lng: +e.getAttribute('lon'), alt: el ? +el : null, kmh: sp ? sp * 3.6 : NaN } })
    const trk = doc.getElementsByTagNameNS('*', 'trk')[0], t = tripFromPoints(raw, (trk && q(trk, 'name')) || name.replace(/\.gpx$/i, ''), activeVehicle(data)?.id ?? '')
    if (!t) return toast('That file has no track with times.')
    store.update(d => d.trips.push(t) && d.trips.sort((a, b) => b.startedAt - a.startedAt)); toast('Trip imported'); go('trips', t.id)
  })
}

// ------------------------------------------------------------------ live
const WHO = ['#2f6fed', '#d6336c', '#0b8a6a', '#b3560a', '#7a3fe0', '#0a7f9e', '#b02a2a', '#4f6b12'], STALE = 150000
const whoColor = i => WHO[[...i].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 0) % 8]
function sendInvite(c) {
  const what = Codes.isFriend(c.code) ? "Let's see each other on the map in indieTrip." : `Join my trip "${c.name}" in indieTrip and we can all see each other on the map.`
  const text = `${what}\n\n${JOIN_URL}#${c.code}\n\nCode: ${c.code}\nWorks on Android and iPhone.\n\nOnly share this with people you trust: anyone with the code can see and hear us.`
  if (navigator.share) navigator.share({ text }).catch(e => { if (e.name !== 'AbortError') copy(text) }); else copy(text)
}
const copy = t => navigator.clipboard.writeText(t).then(() => toast('Invite copied. Paste it in a chat.'), () => sheet('Send this invite', h('p', {}, t)))
const HOURS = [[1, '1 h'], [4, '4 h'], [8, '8 h'], [-1, 'Until I stop']]
function joinForm(mode, code = '') {
  const f = []; let hours = 4; const joining = mode === 'join'
  const later = h('p.sub', {}, "You're not visible yet. After adding each other, both choose when to share."), pick = h('div'), again = v => { hours = v; pick.replaceChildren(h('span.label', {}, 'Share my location for'), seg(HOURS, hours, again, 'Share for')) }
  const body = h('div.stack', {}, joining ? field('Code or invite message', { value: code, autocapitalize: 'characters' }, f) : mode === 'trip' ? field('Trip name', { maxLength: 40 }, f) : null, field('Your name, as others see it', { value: live.name || (account.user?.name ?? '').slice(0, 24), maxLength: 24, autocomplete: 'given-name' }, f), later, pick)
  const isFriend = () => joining ? Codes.find(f[0].value)?.[0] === 'F' : mode === 'friend', kind = () => { later.hidden = !isFriend(); pick.hidden = isFriend() }; again(4); kind(); if (joining) f[0].addEventListener('input', kind)
  sheet({ join: 'Join a trip or friend', trip: 'Start a group trip', friend: 'Add a friend' }[mode], body, { ok: joining ? 'Join' : 'Send invite', save() {
    const me = f.at(-1).value.trim(); if (joining && !Codes.find(f[0].value)) return "There's no valid code in this text."; if (!me) return 'Enter your name so others know who you are.'
    const c = joining ? live.join(f[0].value, me) : live.create(mode === 'friend', mode === 'trip' ? f[0].value : '', me)
    if (!Codes.isFriend(c.code)) { startGps(); live.share(c.code, hours) }
    if (!joining) sendInvite(c); draw()
  } })
}
export const redrawLive = () => { if (tab === 'live' && account.ready && !document.querySelector('dialog')) liveScreen.list?.() }
function liveScreen(root) {
  if (!$('#livemap')) {
    const box = h('div.map', { id: 'livemap' }), list = h('div'); root.replaceChildren(head('Live', 'See each other on the map', () => go('more')), box, list)
    const map = makeMap(box), marks = new Map(); let known = '', path = []
    const everyone = () => { const seen = new Map(); live.circles.forEach(c => (live.people[c.code] ?? []).forEach(p => p.lat != null && seen.set(p.id, p))); return [...seen.values()] }
    const fit = () => { const pts = [...everyone().map(p => [p.lat, p.lng]), ...(live.here ? [[live.here.lat, live.here.lng]] : []), ...path, ...corners]; if (pts.length === 1) map.setView(pts[0], 15, { animate: false }); else if (pts.length) map.fitBounds(L.latLngBounds(pts).pad(.25), { animate: false, maxZoom: 16 }) }
    box.append(fitButton(fit), h('button.fit.me', { type: 'button', 'aria-label': 'Show my location', onclick: () => { const p = rec.live.lat != null ? rec.live : live.here; if (p) map.flyTo([p.lat, p.lng], Math.max(16, map.getZoom()), { duration: .6 }); else toast('Waiting for GPS…') } }, icon('here'))); map.on('contextmenu', e => ride.held(e.latlng.lat, e.latlng.lng)); const plan = L.layerGroup().addTo(map); let ways = null, corners = []
    /** The plan is drawn again only when it or the way changed. */
    const paintPlan = () => { const k = [guide.plan?.at, guide.shared, guide.own, guide.own && Math.round((guide.at?.along ?? 0) / 100)]; if (ways && k.every((x, i) => x === ways[i])) return; const fresh = !ways || k[0] !== ways[0] || k[1] !== ways[1]; ways = k; corners = ride.drawPlan(map, plan); if (fresh) fit() }
    let way = null; liveScreen.route = () => { way?.remove(); way = null; path = []; const t = data.trips.find(x => x.id === dash.old.id); if (!t || t.points.length < 2) { dash.old.id = null; return } const ll = path = t.points.map(p => [p.lat, p.lng]), pin = (at, col) => L.circleMarker(at, { radius: 7, color: '#fff', weight: 2, fillColor: col, fillOpacity: 1 }); way = L.layerGroup([L.polyline(ll, { color: '#fff', weight: 8, opacity: .9 }), L.polyline(ll, { color: '#2f6fed', weight: 5 }), pin(ll[0], '#2bb673'), pin(ll.at(-1), '#0c0e10')]).addTo(map) }
    liveScreen.places = () => {
      const want = new Map(everyone().map(p => [p.id, [p.name, whoColor(p.id), p.lat, p.lng, Date.now() - p.at > STALE]])); if (live.here) want.set('me', ['You', '#0c0e10', live.here.lat, live.here.lng, false])
      for (const [k, m] of marks) if (!want.has(k)) { m.remove(); marks.delete(k) }
      for (const [k, [n, col, a, b, old]] of want) { const el = h('div.pin' + (old ? '.old' : ''), {}, h('i', { bg: col }, n[0].toUpperCase()), h('b', {}, n)), ic = L.divIcon({ className: '', html: el, iconSize: [0, 0] }); if (marks.has(k)) marks.get(k).setLatLng([a, b]).setIcon(ic); else marks.set(k, L.marker([a, b], { icon: ic, interactive: false, keyboard: false }).addTo(map)) }
      const k = [...want.keys()].sort().join(); if (k !== known) { known = k; fit() }
    }
    liveScreen.focus = p => { map.setView([p.lat, p.lng], 16); box.scrollIntoView({ block: 'nearest', behavior: 'smooth' }) }
    liveScreen.list = () => {
      if (walkie.air.mine) { redraw = true; return }
      const shown = data.trips.find(t => t.id === dash.old.id); if (box.dataset.route !== (shown?.id ?? '')) { box.dataset.route = shown?.id ?? ''; map.invalidateSize(); liveScreen.route(); known = null } if (box.dataset.was !== '1') { box.dataset.was = '1'; map.invalidateSize(); known = '' } liveScreen.places(); paintPlan()
      const s = data.settings, now = Date.now()
      list.replaceChildren(...[shown && h('div.row', {}, icon('road'), h('span.grow.cut', {}, pages.nameOf(shown)), h('button.accent', { type: 'button', onclick: () => { dash.old.id = null; liveScreen.list() } }, h('b', {}, 'Hide route'))), help.length > 0 && helpCards(), live.circles.length > 0 && !document.querySelector('dialog') && pushPanel(true), ride.ridePanel(), live.circles.length > 0 && ride.wordsPanel(), live.circles.length > 0 && h('div.row.gap', {}, btn('I need help', sosSheet, 'stop big', 'sos')), ride.nearPanel(), live.problem && h('div.note.warn', {}, live.problem), live.active && gps === 'denied' && h('div.note.warn', {}, 'Location is blocked, so others can\'t see you. Allow it on the Drive tab.'),
        live.active && h('div.note', {}, 'Others see you move only while this app is open with the screen on. If you lock the phone, they see your last place until you come back.'),
        !live.circles.length && h('div.panel.stack', {}, h('b', {}, 'Travelling together?'), h('p.muted', {}, 'Start a group for one trip, or add friends you travel with often. You choose when they can see you. Works with Android and iPhone.')),
        live.circles.map(c => {
          const on = live.sharing(c), who = live.people[c.code] ?? [], fr = Codes.isFriend(c.code)
          return h('div.panel', {}, h('div.row', {}, h('div.grow', {}, h('b.cut', {}, c.name), h('div.sub.num', {}, c.code)), iconBtn('invite', 'Send invite', () => sendInvite(c)), iconBtn('leave', fr ? 'Remove' : 'Leave', () => confirmBox(fr ? `Remove ${c.name}?` : `Leave ${c.name}?`, 'They stop seeing you, and you stop seeing them. You need a code to join again.', fr ? 'Remove' : 'Leave', () => { live.leave(c.code); totals.run(); walkie.sync(); restMode(); keepAwake() }))),
            who.length ? who.map(p => {
              const vis = p.lat != null, age = Math.max(0, now - p.at) / 1000, old = age * 1000 > STALE
              const line = !vis ? 'Not sharing now' + (p.talk ? ' · walkie-talkie on' : '') : [live.here && U.dist(haversine(live.here.lat, live.here.lng, p.lat, p.lng), s) + ' away', !old && (p.kmh >= 3 ? U.spd(p.kmh, s) : 'stopped'), age < 75 ? 'now' : age < 3600 ? `seen ${Math.floor(age / 60)} min ago` : `seen ${Math.floor(age / 3600)} h ago`, p.talk && 'walkie-talkie on'].filter(Boolean).join(' · ')
              return h('div.line', {}, h('button.row.grow', { type: 'button', disabled: !vis, onclick: () => liveScreen.focus(p) }, h('span.who' + (vis ? '' : '.off'), { bg: whoColor(p.id) }, p.name[0].toUpperCase()), h('span.grow', {}, h('div.cut', {}, p.name), p.said && Object.hasOwn(WORDS, p.said.what) && h('div.said', {}, h('b', {}, WORDS[p.said.what][0]), ' ', h('span', {}, now - p.said.at < 60000 ? 'now' : `${Math.floor((now - p.said.at) / 60000)} min ago`)), h('div.small' + (vis && old ? '.amber' : '.muted'), {}, line))),
                vis && h('a.icon', { href: apple ? `https://maps.apple.com/?daddr=${p.lat},${p.lng}` : `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}`, target: '_blank', rel: 'noopener noreferrer', 'aria-label': 'Directions to ' + p.name }, icon('way')),
                iconBtn('more', 'Block or report ' + p.name, () => personMenu(c, p, forget)))
            }) : h('p.sub', {}, fr ? 'Waiting for them to join' : 'Nobody else has joined yet'), blockedPeople(c),
            toggle('Walkie-talkie', !c.talk ? 'Hold a button to talk to everyone here' : !who.length || who.some(p => p.talk) ? 'On. You hear them while this app is open' : "On. The others haven't turned it on yet", !!c.talk, x => setTalk(c, x)), c.talk && talkButton(c, false),
            h('div', {}, h('span.label', {}, 'Share my location'), seg([[0, 'Off'], [1, '1 h'], [4, '4 h'], [8, '8 h'], [-1, 'On']], on ? c.hours : 0, v => { if (v) startGps(); live.share(c.code, v); keepAwake() }, 'Share my location', c.code),
              h('p.small.' + (on ? 'accent' : 'muted'), {}, !on ? "They can't see you" : c.until >= FOREVER ? 'They can see you until you turn it off' : 'They can see you until ' + U.time(c.until)), on && !live.here && h('p.small.amber', {}, 'Waiting for GPS…')))
        }),
        h('div.stack', {}, h('span'), btn('Start a group trip', () => joinForm('trip'), 'main', 'live'), h('div.row', {}, btn('Add a friend', () => joinForm('friend')), btn('Join with a code', () => joinForm('join'))), !shown && data.trips.some(t => t.points.length > 1) && btn('Show the route of an old trip', () => dash.pickRoute(() => liveScreen.list()), 'plain', 'road')),
        h('div', {}, h('p.sub', {}, "Locations and speech are encrypted on your phone. The server that passes them on can't read them. Anyone who has the code can, so only send it to people you trust."))].flat().filter(Boolean))
      list.lastChild.style.marginTop = '14px'
    }
    live.watch(true); guide.look(); const timer = setInterval(() => { guide.work(); if (!document.querySelector('dialog')) liveScreen.list() }, 5000)
    leaveScreen = () => { clearInterval(timer); follow(); map.remove(); ride.forget(); liveScreen.places = liveScreen.list = null }
  }
  liveScreen.list()
}

// ------------------------------------------------------------------ dates and numbers in forms
export const day = t => { const d = new Date(t); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10) }, fromDay = (v, old) => { const [y, m, d] = v.split('-').map(Number); return v ? new Date(y, m - 1, d, 12).getTime() : old }
export const number = i => { const v = parseFloat(i.value.replace(',', '.')); return Number.isFinite(v) && v >= 0 ? v : null }

// ------------------------------------------------------------------ settings
function settings(root) {
  const s = data.settings, v = activeVehicle(data), mi = !U.metric(s), up = p => { set(p); draw() }
  const slide = (title, val, lo, hi, presets, save) => { const t = h('b', {}, `${title}: ${Math.round(val)} ${U.speedUnit(s)}`); return h('div', {}, t, h('input', { type: 'range', min: lo, max: hi, value: Math.round(val), 'aria-label': title, oninput: e => { t.textContent = T(`${title}: ${e.target.value} ${U.speedUnit(s)}`) }, onchange: e => save(U.toKmh(+e.target.value, s)) }), seg(presets.map(p => [p, String(p)]), Math.round(val), p => save(U.toKmh(p, s)), title)) }
  const opt = (l, o, k) => h('div', {}, h('span.label', {}, l), seg(o, s[k], x => up({ [k]: x }), l)), above = startAbove(s, v?.type)
  if (sub) return pages.settingsPage(root, {
    awake: toggle('Keep screen on while recording', native ? 'Not needed for recording. It only keeps the speed in sight' : 'GPS needs the screen on', s.keepScreenOn, x => { up({ keepScreenOn: x }); keepAwake() }),
    alerts: h('div.panel', {}, toggle('Beep over the limit', 'Turn off silent mode to hear it', s.alertsOn, x => up({ alertsOn: x })), slide('Limit', U.speed(s.speedLimitKmh, s), 10, mi ? 100 : 160, mi ? [20, 30, 45, 55, 65, 75] : [30, 50, 60, 80, 100, 120], k => up({ speedLimitKmh: k }))),
    driving: h('div.panel', {}, toggle('Auto-start trips', 'Starts after about 15 s above the speed you pick, while indieTrip is open', s.autoStart, x => up({ autoStart: x })), s.autoStart && slide('Start above', U.speed(above, s), mi ? 3 : 5, mi ? 25 : 40, mi ? [3, 5, 10, 15, 20] : [5, 10, 15, 20, 30], k => up({ autoStartKmh: k })), native && looking(data) && toggle('Also when indieTrip is closed', 'Notices a drive after about half a kilometre and records it. Needs the location permission "Always"', detects(), noticeDrives), s.autoStart && above < 8 && h('p.small.amber', {}, 'This is about walking speed, so a walk can start a trip too.'), toggle('Auto-stop when parked', 'Ends the trip after you stay still, and trims the parked time', s.autoStop, x => up({ autoStop: x })), s.autoStop && opt('Stop after', [2, 3, 5, 10].map(x => [x, x + ' min']), 'autoStopMinutes'), toggle('Ask at petrol pumps', 'When you stop at a pump on the map or one you saved, offers to log the fill-up. indieTrip has to be open', s.pumpCheck, x => up({ pumpCheck: x })), s.pumpCheck && opt('Ask after a stop of', [[30, '30 s'], [60, '1 min'], [120, '2 min'], [180, '3 min'], [300, '5 min']], 'pumpAfterS'),
      h('div', {}, opt('Say where I am', [['area', 'Every area'], ['city', 'City, state'], ['off', 'Off']], 'sayPlace'), h('p.sub', {}, 'Says the area, city and state when you come into a new one. The dashboard shows them too.'), !s.placeNames && h('p.small.amber', {}, 'Needs "Place names" under Location and sharing'), s.sayPlace !== 'off' && !s.voice && h('p.small.amber', {}, 'The voice is off'), s.sayPlace !== 'off' && btn(s.voice ? 'Hear an example' : 'Turn the voice on', () => { if (!s.voice) up({ voice: true }); aloud('You are in Indiranagar, Bengaluru, Karnataka', T, tongue()) }, 'plain')),
      h('div.stack', {}, opt('Welcome voice', [['open', 'App opens'], ['trip', 'Trip starts'], ['off', 'Off']], 'welcome'), s.welcome !== 'off' && field('What to say', { value: s.welcomeText, maxLength: 200, placeholder: 'Good morning. Welcome to indieTrip. Have a safe journey.', oninput: e => { data.settings.welcomeText = e.target.value.trim(); persist() } }),
        s.welcome !== 'off' && h('p.sub', {}, s.welcome === 'open' ? 'Write your own words, in English or Hindi, or leave it empty. You hear it at your first tap after indieTrip was away for 30 minutes.' : 'Write your own words, in English or Hindi, or leave it empty.'), s.welcome !== 'off' && !s.voice && h('p.small.amber', {}, 'The voice is off'), s.welcome !== 'off' && btn('Hear the welcome', () => greeting() || toast("This browser can't speak"), 'plain'))),
    notify: pushPanel(false),
    data: h('div.panel.stack', {}, h('p.sub', {}, `${count(data.trips.length, 'trip')} · ${count(data.fuel.length, 'fill-up')} · ${count(data.expenses.length, 'expense')}. Backups work in the Android app too. Trip and invoice photos stay on this phone and are not in the backup file.`), btn('Back up everything', () => shareFile(`indietrip-backup-${day(Date.now())}.json`, 'application/json', JSON.stringify(data))),
      btn('Restore a backup', () => pickFile('.json,application/json', text => { const d = readBackup(text); if (!d) return toast("That file isn't an indieTrip backup."); confirmBox('Replace everything here?', `The backup has ${count(d.trips.length, 'trip')}. It replaces the ${count(data.trips.length, 'trip')} on this phone.${sync.code ? ' Cloud sync is turned off here; the cloud copy stays as it is.' : ''}`, 'Replace', () => replaceAll(d)) })), btn('Export trips (CSV)', () => shareFile('indietrip-trips.csv', 'text/csv', tripsCsv(data))),
      btn('Trip report (print or PDF)', () => pages.report(data.trips.filter(t => !t.imported))), btn('Work out all trip numbers again', () => confirmBox('Refresh all trips?', 'Distance, top speed and climb are worked out again from the GPS points. Trips with pauses may show slightly more distance than before.', 'Refresh', () => { store.update(d => Object.assign(d, refresh(d))); toast('Trips refreshed') }), 'plain'),
      pages.menu('box', 'Recently deleted', data.trash.length ? count(data.trash.length, 'trip') : 'Trips stay here for 30 days', () => open('deleted')), pages.copiesList(),
      btn('Erase all data', () => confirmBox('Erase everything?', 'All trips, costs and settings on this phone are deleted. Live groups stay.' + (sync.code ? ' Cloud sync is turned off here, but the cloud copy and your other phones keep everything.' : ''), 'Erase', () => { cloud.pause(); const pics = [...data.trips, ...data.expenses, ...data.trash.map(x => x.trip)].flatMap(t => t.photos ?? []); copies.clear(cloud.state.uid).catch(() => {}); data = emptyData(); photos.drop(pics); news.clearNotices(); clearSky(); persist().then(ok => ok && toast('Everything is erased')); draw() }), 'danger')) })
  pages.settingsMenu(root, [apple && !standalone && h('div.note', {}, h('b', {}, 'Your trips can be deleted by Safari'), h('p', {}, 'Safari clears websites you haven\'t opened for a week. Add indieTrip to your Home Screen (Share → Add to Home Screen) to keep them, and make backups.')), h('div.panel.stack', {}, h('div', {}, h('b.cut', {}, account.user.name || 'Logged in'), h('div.sub.cut', {}, account.user.email)), btn('Log out', () => confirmBox('Log out?', 'You stop sharing your location and get no notifications. Your trips stay in your account and come back when you log in.', 'Log out', async () => { quiet(); if (navigator.onLine && sync.code) { toast('Saving to your account…'); await Promise.race([sync.run(), new Promise(r => setTimeout(r, 8000))]) } await told(); account.logOut() })),
      btn('Delete account', () => confirmBox('Delete your account?', 'Your login and the cloud copy of your trips are deleted for good. Trips and groups stay on this phone. To delete those too, use "Erase all data" and leave your groups first.', 'Delete', () => { cloud.leave().then(() => { quiet(); return told() }).then(() => account.remove()).then(() => { cloud.save({ uid: null, paused: false }) }, e => toast(e instanceof Trouble ? e.message : 'No connection. Nothing was deleted.')) }), 'danger'))],
    h('p.sub.gap', {}, (native ? 'indieTrip for iPhone · ' : 'indieTrip for the web ') + news.VERSION + ' · no tracking, no ads. Maps and place names © OpenStreetMap contributors.'))
}

// ------------------------------------------------------------------ login
let way = 'in', typed = { name: '', email: '' }, said = null, askJoin = null
const APP_URL = native ? SITE + 'app/' : location.href.split(/[?#]/)[0]
/** Shown before everything else until someone is logged in with a confirmed email address. */
function loginScreen(root) {
  const u = account.user, f = [], note = h('p.small', { role: 'alert' }), tell = (t, ok) => { note.textContent = T(t ?? ''); note.className = 'small ' + (ok ? 'accent' : 'red') }
  const pass = () => root.querySelector('input[type=password]')?.value ?? ''
  const act = fn => async () => {
    if (root.dataset.busy) return
    root.dataset.busy = '1'; tell(); root.querySelectorAll('button').forEach(b => { b.disabled = true })
    try { const t = await fn(); if (t) tell(t, true) } catch (e) { tell(e instanceof Trouble ? e.message : 'Something went wrong. Try again.') }
    delete root.dataset.busy; root.querySelectorAll('button').forEach(b => { b.disabled = false })
  }
  const to = w => () => { way = w; said = null; draw() }, link = (t, fn, muted) => h('button.link' + (muted ? '.muted' : '.accent'), { type: 'button', onclick: fn }, t)
  const keep = k => e => { typed[k] = e.target.value }
  let body
  if (u) {
    const look = act(async () => { if (!await account.checked()) throw new Trouble("The address isn't confirmed yet. Open the link in the email first.") })
    body = [h('h2', {}, 'Check your email'), h('p.muted', {}, `We sent a link to ${u.email}. Open it, then come back here. If you don't see it, look in the spam folder.`), btn("I've opened the link", look, 'main'), link('Send the email again', act(async () => { await account.sendCheck(); return 'Sent again.' })), link('Use another account', () => { way = 'in'; account.logOut() }, true), note]
  } else {
    const go = act(async () => {
      const { name, email } = typed, p = pass()
      if (way === 'up' && !name.trim()) throw new Trouble('Enter your name.')
      if (!email.includes('@')) throw new Trouble('Enter your email address.')
      if (way === 'up' && p.length < 8) throw new Trouble('Choose a password with at least 8 characters.')
      if (way === 'in') { if (!p) throw new Trouble('Enter your password.'); await account.logIn(email, p) }
      else if (way === 'up') await account.signUp(name.trim().slice(0, 40), email, p)
      else { await account.forgot(email); return `If ${email} has an account, a link is on its way. Look in the spam folder too.` }
    })
    const google = act(async () => { const { go, wait } = await account.googleStart(APP_URL); if (native) { const back = await native.login(go); if (!back) return; return account.googleEnd(back, wait) } localStorage.google = JSON.stringify({ ...wait, invite: askJoin }); location.assign(go); await new Promise(r => setTimeout(r, 8000)) })
    body = [h('h2', {}, { in: 'Log in', up: 'Create an account', forgot: 'Forgot password' }[way]),
      way === 'forgot' ? h('p.muted', {}, "We'll send you a link to choose a new one.") : [btn([h('b.accent', {}, 'G'), ' Continue with Google'], google), h('p.sub.or', {}, 'or with email')],
      h('form.stack', { onsubmit: e => { e.preventDefault(); go() } }, way === 'up' && field('Your name', { value: typed.name, maxLength: 40, autocomplete: 'name', oninput: keep('name') }), field('Email', { type: 'email', value: typed.email, autocomplete: 'email', autocapitalize: 'none', oninput: keep('email') }),
        way !== 'forgot' && field('Password', { type: 'password', autocomplete: way === 'up' ? 'new-password' : 'current-password' }), h('button.btn.main', { type: 'submit' }, { in: 'Log in', up: 'Create account', forgot: 'Send the link' }[way])),
      way === 'in' ? [link('New here? Create an account', to('up')), link('Forgot password', to('forgot'), true)] : link('Back to log in', to('in')), note]
    tell(said)
  }
  root.replaceChildren(h('div.login.stack', {}, h('h1', {}, 'indieTrip'), h('p.sub', {}, 'Speedometer, trips and live location'), h('div.panel.stack', {}, body), apple && !standalone && h('div.note', {}, h('b', {}, 'On iPhone, do this first'), h('p', {}, 'Tap Share, then "Add to Home Screen", and open indieTrip from there. Notifications only work that way, and the Home Screen app has its own login.')),
    h('p.sub', {}, (askJoin ? 'Your invite is waiting: log in to join. ' : '') + 'Your trips are saved in your account and come back when you log in on another phone. You need the internet for this once, and stay logged in after that.'), h('a.accent.small', { href: '../privacy.html', target: '_blank', rel: 'noopener' }, 'Privacy policy')))
}

// ------------------------------------------------------------------ notifications and calls for help
let pushOn = null       // {token, endpoint, at} when this phone gets them
async function startPush(asked) {
  if (!pushable() || (Notification.permission !== 'granted' && !asked)) return
  const reg = await navigator.serviceWorker.ready, was = pushOn?.token
  const a = await address(reg, FIREBASE, pushOn); if (!account.ready) return
  const day = Date.now() - (a.told ?? 0) > 864e5; pushOn = a; live.key = a.token; if (tab !== 'live') follow()
  if (a.token !== was || day) { a.told = Date.now(); live.announce() }       // also once a day, so our place in a group isn't tidied away
  DB.write({ push: { ...a } }).catch(() => {})
}
function stopPush() { pushOn = null; live.key = null; follow(); DB.write({}, ['push']).catch(() => {}); navigator.serviceWorker?.getRegistration().then(r => r?.pushManager?.getSubscription()).then(s => s?.unsubscribe()).catch(() => {}) }
/** Waits a little until the server knows that we stopped: after logging out it no longer listens to us. */
const told = () => Promise.race([live.queue, new Promise(r => setTimeout(r, 5000))])
function quiet() { live.stopAll(); live.circles.filter(c => c.talk).forEach(c => live.talk(c.code, false)); stopPush(); live.announce(); walkie.sync(); restMode(); keepAwake() }
function pushPanel(onlyIfOff) {
  if (native) return h('div.note', {}, h('b', {}, 'Messages from your groups'), h('p', {}, 'They arrive while indieTrip is open. Notifications for them with the app closed are not in the iPhone app yet.'))
  const on = !!pushOn && pushable() && Notification.permission === 'granted'
  if (on) return onlyIfOff ? null : h('div.panel', {}, toggle('Notifications', 'Walkie-talkie calls, joining and sharing, someone who has stopped, and calls for help', true, () => { stopPush(); live.announce(); draw() }))
  if (!pushable()) return h('div.note', {}, h('b', {}, 'Notifications are off'), h('p', {}, apple && !standalone ? 'On iPhone they work only in the Home Screen app: tap Share → Add to Home Screen, then open indieTrip from there.' : apple ? 'They need iOS 16.4 or newer. Update your iPhone in Settings → General → Software Update.' : "This browser doesn't support them."))
  if (Notification.permission === 'denied') return h('div.note.warn', {}, h('b', {}, 'Notifications are blocked'), h('p', {}, apple ? 'Open the iPhone Settings app → Notifications → indieTrip and allow them.' : 'Allow them for this site in your browser settings.'))
  const b = btn('Turn on', async () => { b.disabled = true; try { if (await Notification.requestPermission() === 'granted') { await startPush(true); toast('Notifications are on') } } catch { toast("Notifications couldn't be turned on. Check your connection and try again.") } draw() }, 'main')
  return h('div.panel.stack', {}, h('b', {}, 'Turn on notifications'), h('p.sub', {}, 'Walkie-talkie calls, joining and sharing, someone who has stopped, and calls for help. They arrive with the app closed too.'), b)
}
export const mapLink = (p, dir) => apple ? `https://maps.apple.com/?${dir ? 'daddr' : 'q'}=${p.lat},${p.lng}` : dir ? `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}` : `https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lng}`
async function noticeDrives(on) {
  if (!on) { localStorage.removeItem('detect'); tellNative(); return draw() }
  const p = await native.always().catch(() => 'no')
  if (p === 'always') localStorage.detect = '1'; else sheet('Allow "Always"', h('p.muted', {}, 'iPhones only let apps notice drives with this permission. Open the settings, tap Location and choose "Always". Then switch this on again.'), { ok: 'Open the settings', save: () => { native.settings() } })
  tellNative(); draw()
}
const readHelp = async () => { try { help = (await DB.all()).help ?? [] } catch {} if (tab === 'live') liveScreen.list?.() }
/** Takes away what a blocked person sent. */
const forget = p => { help = help.filter(x => !x.id.endsWith(p.id)); DB.write({ help }).catch(() => {}); totals.run(); walkie.sync(); restMode(); keepAwake() }
const helpCards = () => help.toSorted((a, b) => b.at - a.at).map(x => h('div.help.row', {}, h('div.grow', {}, h('b', {}, x.name + ' needs help!'), h('div.small', {}, `${x.circle} · ${U.day(x.at)}, ${U.time(x.at)}${x.lat == null ? ' · location not known' : ''}`)),
  x.lat != null && h('a.icon', { href: mapLink(x, true), target: '_blank', rel: 'noopener noreferrer', 'aria-label': 'Directions to ' + x.name }, icon('way')), iconBtn('x', 'Dismiss', () => { help = help.filter(o => o !== x); DB.write({ help }).catch(() => {}); liveScreen.list() })))
/** The live position, or a new one if that is old. */
export const place = () => live.here && Date.now() - rec.live.at < 60000 ? Promise.resolve(live.here) : new Promise(ok => { if (!navigator.geolocation?.getCurrentPosition) return ok(live.here); const t = setTimeout(() => ok(live.here), 9000); navigator.geolocation.getCurrentPosition(p => { clearTimeout(t); ok({ lat: p.coords.latitude, lng: p.coords.longitude }) }, () => { clearTimeout(t); ok(live.here) }, { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 }) })
function sosSheet() {
  const box = h('div.stack'), to = [...live.circles], call = h('a.btn', { href: 'tel:112' }, 'Call 112'); let busy = false
  const d = h('dialog', { 'aria-label': 'Ask for help' }, box), close = () => { if (!busy) { d.close(); d.remove(); draw() } }
  const send = async () => { busy = true; box.replaceChildren(h('h2', {}, 'Sending…'), h('p.muted', {}, 'Finding your location and alerting everyone.'), call); const r = await alerts.sos(to, await place()); busy = false; done(r) }
  const done = r => {
    const text = r.failed && !r.phones ? "The alert couldn't be sent. Check your connection, or call or message someone." : !r.phones && !r.people ? 'Nobody else has joined your groups yet. Call or message someone.' : !r.phones ? "The others can't get notifications yet: they need the newest indieTrip, logged in, with notifications on. Call or message someone."
      : r.phones < r.people ? `${r.people - r.phones} of ${r.people} people couldn't be reached. Call or message them too.` : 'A sent alert can still go unseen. If nobody answers, call.'
    const msg = 'I need help.' + (r.at ? `\nI'm here: https://maps.google.com/?q=${r.at.lat},${r.at.lng}` : '')
    box.replaceChildren(...[h('h2', {}, r.phones ? `Sent to ${count(r.phones, 'phone')}` : 'Nobody was alerted'), h('p.muted', {}, text), r.phones > 0 && !r.at && h('p.amber', {}, "Your location wasn't known, so it isn't in the alert."), btn('Ask by message too', () => navigator.share ? navigator.share({ text: msg }).catch(() => {}) : copy(msg)), call, h('div.row', {}, btn('Close', close), (r.failed || !r.phones) && btn('Try again', send, 'stop'))].filter(Boolean))
  }
  box.replaceChildren(h('h2', {}, 'Ask for help?'), h('p.muted', {}, `Everyone in ${to.map(c => c.name).join(', ')} gets an alert with your location.`), call, h('div.row', {}, btn('Cancel', close), btn('Send alert', send, 'stop')))
  d.addEventListener('cancel', e => { e.preventDefault(); close() }); document.body.append(d); d.showModal()
}
navigator.serviceWorker?.addEventListener('message', e => { if (!account?.ready) return; if (e.data?.news) { if (e.data.note) news.pop(e.data.note); news.lookNotices() } if (e.data?.said) { if (!news.popups.on) toast(e.data.said); if (e.data.plan) guide.look() } if (e.data?.help) { beep(); readHelp() } if (e.data?.live) readHelp().then(() => { if (!document.querySelector('dialog')) go('live') }) })

// ------------------------------------------------------------------ start
let begun = false, old = false
/** Everything that waits for the login. */
function begin(first) {
  if (!account.ready) { news.clearPops(); live.unwatch(); if (begun) { rec.pause(); stopGps(); document.querySelectorAll('dialog').forEach(d => d.remove()); go('speedo') } else { tabs(); draw() } return }
  if (localStorage.gps) startGps()
  begun = true; way = 'in'; go(first ?? (askJoin ? 'live' : rec.status === 'idle' && STARTS.some(x => x[0] === data.settings.startTab) ? data.settings.startTab : 'speedo')); if (askJoin) { joinForm('join', askJoin); askJoin = null }
  news.saidUpdate(old); tellDue(); startPush().catch(() => {}); if (tab !== 'live') follow(); guide.look(); keepAwake(); nameLater(); syncLater(1500)
}
/** Notes the last thing that went wrong, for "Send report" in Help. */
const wrong = e => { if (!minor(e)) try { localStorage.wrong = report(e, news.VERSION, navigator.userAgent, new Date().toString().slice(0, 21)) } catch {} }
addEventListener('error', e => wrong(e.error)); addEventListener('unhandledrejection', e => wrong(e.reason))
/** Puts a copy or a backup in place of what is here. */
export function replaceAll(d) { cloud.pause(); data = d; persist().then(ok => ok && toast('Backup restored')); draw() }
/** The iPhone app opens this page in a login window, because Google only answers to this address. The answer goes back to the app. */
function forApp(hash, google) {
  if (hash.startsWith('#ios=')) { let u; try { u = new URL(decodeURIComponent(hash.slice(5))) } catch { return false } if (u.origin !== 'https://accounts.google.com') return false; sessionStorage.ios = '1'; location.replace(u.href); return true }
  if (!google || !sessionStorage.ios) return false
  sessionStorage.removeItem('ios'); location.replace('indietrip-login://back?' + hash.slice(1)); return true
}
async function main() {
  const hash = location.hash, google = /[#&](state|id_token|error)=/.test(hash)
  if (!native && forApp(hash, google)) return
  askJoin = google ? null : Codes.find(decodeURIComponent(hash.slice(1).replace(/%(?![0-9a-f]{2})/gi, '')))
  if (hash) history.replaceState(null, '', location.pathname)     // neither a code nor a login should stay in the address bar
  let kv = {}
  try { await DB.open(); kv = await DB.all() } catch { DB.write = () => Promise.reject(); toast("This browser can't save data (private browsing?). Trips are lost when you close it.") }
  if (kv.data) { const t = Object.keys(kv).filter(k => k.startsWith('trip:')).map(k => kv[k]).sort((a, b) => b.startedAt - a.startedAt); data = complete({ ...emptyData(), ...kv.data, trips: t, trash: kv.trash }); const pics = data.trash.flatMap(x => x.trip.photos); if (old30(data)) photos.drop(pics); savedTrash = kv.trash === undefined ? null : data.trash; savedTrips = new Map(data.trips.map(x => [x.id, x])) }
  news.startNotices(DB.db, kv, tabs); await speak(); help = kv.help ?? []; pushOn = kv.push ?? null
  let was = kv.account?.verified === true; old = !!kv.data
  account = new Account({ key: FIREBASE.key, load: kv.account, save: u => DB.write(u ? { account: u } : {}, u ? [] : ['account']).catch(failed), on: () => { if (account.ready !== was) { was = account.ready; cloud.enter().catch(failed).then(() => begin()) } else if (!was) draw() } })
  const ours = door(LIVE_URL, async () => account.user ? account.token() : null)
  live = new Live({ url: LIVE_URL, ...ours, load: kv.live, save: v => DB.write({ live: JSON.parse(JSON.stringify(v)) }).catch(failed), on: () => { tabs(); if (tab === 'live') redrawLive() } })
  alerts = new Alerts({ live, server: PUSH_URL, bearer: () => account.token(), ...(native && { fetch: native.push }) }); live.key = pushOn?.token ?? null; live.heard = heard; live.tell = (c, k) => account.ready && alerts.tell(c, k)
  guide = new Guide({ url: LIVE_URL, fetch: ours.fetch, live, load: kv.guide, save: v => { DB.write({ guide: v }).catch(failed) }, tell: (c, to) => account.ready && alerts.tell(c, 'plan', null, to || 'Point on the map'), kind: () => activeVehicle(data)?.type === 'bicycle' ? 'bike' : 'car', on: () => { if (tab === 'live') redrawLive(); else if (tab === 'speedo') dash.dashPaint() } })
  let beat = 0; setInterval(() => { if (account.ready && document.visibilityState === 'visible' && live.circles.length && (tab === 'live' || (guide.plan || live.active) && beat++ % 3 === 0)) guide.look() }, 20000)
  walkie = new Walkie({ live, sound: speaker, on: walkieChanged }); walkie.alert = c => alerts.talking(c); walkie.tidy(); walkie.sync(); restMode()
  // If this phone's data is gone but sync isn't, everything would look deleted: take it all from the cloud instead.
  sync = new Sync({ url: LIVE_URL, fetch: ours.fetch, load: kv.sync && !kv.data ? { ...kv.sync, base: {}, mode: 'replace' } : kv.sync, save: v => { DB.write(v ? { sync: v } : {}, v ? [] : ['sync']).catch(failed) }, data: () => data, removed: l => photos.drop(l),
    change: f => { f(data); theme(); return persist().then(ok => ok === true) }, on: () => { syncChanged(); if (sync && !sync.busy && !document.querySelector('dialog')) pages.repaint?.() } })
  cloud = new Cloud({ url: LIVE_URL, account, sync, load: kv.cloud, save: v => { DB.write({ cloud: v }).catch(failed) }, on: () => syncChanged(),
    blank: () => !data.trips.length && !data.fuel.length && !data.expenses.length && !data.reminders.length && !data.docs.length && !data.places.length && !data.workshops.length && !data.segments.length && !data.rules.length && data.vehicles.length < 2,
    // One step in the database, so a phone that dies halfway has either everything of the one or everything of the other.
    swap: async (from, to) => {
      if (rec.status !== 'idle') rec.stop()
      const next = await DB.get('stash:' + to), old = { data, sync: sync.state && structuredClone(sync.state), paused: cloud.state.paused }; sync.state = null; sync.problem = null
      data = complete(next?.data ? { ...next.data, settings: { ...data.settings, activeVehicleId: next.data.settings.activeVehicleId } } : (e => ({ ...e, settings: { ...data.settings, activeVehicleId: e.settings.activeVehicleId } }))(emptyData()))
      sync.state = next?.sync ?? null; cloud.state = { uid: to, paused: next?.paused ?? false }
      await persist({ ['stash:' + from]: old, cloud: cloud.state, ...(sync.state && { sync: sync.state }) }, ['stash:' + to, 'draft', ...(sync.state ? [] : ['sync'])])
    } })
  await cloud.enter().catch(failed)
  totals = new Totals({ url: LIVE_URL, fetch: ours.fetch, live, trips: () => data.trips, load: kv.totals, save: v => { DB.write({ totals: structuredClone(v) }).catch(failed) } })
  pumps = new Pumps({ data: () => data, vehicle: () => rec.status === 'idle' ? activeVehicle(data) : data.vehicles.find(x => x.id === rec.vehicleId), load: kv.pumps, save: v => { DB.write({ pumps: v }).catch(failed) }, found: atPump, unknown: () => { if (tab === 'speedo') draw() } })
  wakeVoice()
  startSky(kv.sky, v => { DB.write(v ? { sky: v } : {}, v ? [] : ['sky']).catch(failed) })
  live.expire(); live.retry(); if (kv.draft) { made = kv.draft.blocks ?? 0; rec.restore(draftOf(kv)) }
  if (native) { const n = await native.ready(); if (account.ready && goesOn(n, draftOf(kv))) { rec.message = null; const c = rec.now; if (n.first < Date.now() - 5000) rec.now = () => n.first; rec.resume(); rec.now = c } if (n.permission === 'no') localStorage.removeItem('gps'); else if (n.permission !== 'ask') localStorage.gps = '1' }
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {})
  navigator.storage?.persist?.().catch(() => {})
  if (google) {
    const wait = JSON.parse(localStorage.google ?? 'null'); localStorage.removeItem('google'); askJoin = wait?.invite ?? null
    if (!account.ready) { $('#view').replaceChildren(h('p.sub', {}, 'Logging in…')); try { await account.googleEnd(hash, wait) } catch (e) { said = e instanceof Trouble ? e.message : 'Something went wrong. Try again.' } }
  }
  if (!begun) begin(hash === '#live' ? 'live' : null)
  if (account.ready) account.token().catch(() => {}); else if (account.user) account.checked().catch(() => {})       // notices a deleted account, or a link opened meanwhile
}
addEventListener('touchstart', () => {}, { passive: true })       // iPhones only show a pressed button when someone listens
main()
