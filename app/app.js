import { U, DEFAULTS, emptyData, id, Recorder, Live, Codes, FOREVER, activeVehicle, startAbove, stats, detail, histogram, haversine, gpx, tripsCsv, tripFromPoints, readBackup } from './core.js'
import { Walkie, RATE } from './walkie.js'
import { Account, Trouble } from './account.js'
import { Alerts, Rest, address, pushable } from './push.js'
import { FACES, drawFace, colors, lineChart, bars } from './gauge.js'

const LIVE_URL = 'https://indiebuildstrip-default-rtdb.asia-southeast1.firebasedatabase.app'
// Which Firebase project this is. Public names, not secrets.
const FIREBASE = { key: 'AIzaSyCDpoaEFT0Pfwg2v32Uggszs0lygFAtbVg', app: '1:746356789151:web:f673c33c4084129729f7aa', project: 'indiebuildstrip', vapid: 'BHbWEAwVeflr7tOUldhFfaEn5Jm2SuieYh3eQM_UBIzc5tBDHVZldyEWjmqjymOMAvsc8Q_RfBitozNniCTaDUo' }
// Off until Google accepts this page's address (an authorised redirect URI of the project's web OAuth client).
const GOOGLE = false
const PUSH_URL = 'https://indietrip-push-indie-builds.vercel.app/api/push'
const JOIN_URL = new URL('../join.html', location.href.split(/[?#]/)[0]).href
const standalone = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches
const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

// ------------------------------------------------------------------ small helpers
const $ = q => document.querySelector(q)
/** Builds an element. Text always goes in as text, never as HTML. */
function h(tag, props, ...kids) {
  const [name, ...cls] = tag.split('.'), e = document.createElement(name || 'div'); if (cls.length) e.className = cls.join(' ')
  for (const [k, v] of Object.entries(props ?? {})) { if (v == null || v === false) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'bg') e.style.background = v; else if (k in e && k !== 'list') e[k] = v; else e.setAttribute(k, v === true ? '' : v) }
  e.append(...kids.flat(9).filter(k => k != null && k !== false)); return e
}
const ICONS = { speedo: '<path d="M5 18a9 9 0 1 1 14 0M12 14l4-5"/>', trips: '<circle cx="6" cy="18" r="2.5"/><circle cx="18" cy="6" r="2.5"/><path d="M8.5 18H15a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h6.500"/>', live: '<circle cx="9" cy="8" r="3"/><path d="M3 19c0-3.500 2.500-5.500 6-5.500s6 2 6 5.500M16 5.200a3 3 0 0 1 0 5.600M18 14c2 .8 3 2.500 3 5"/>', garage: '<path d="M4 16v-3l2-5.500h12l2 5.500v3zM4 13h16M6 16v2.500M18 16v2.500"/>', stats: '<path d="M6 20v-7M12 20V5M18 20v-10"/>', settings: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>', back: '<path d="M15 5l-7 7 7 7"/>', plus: '<path d="M12 5v14M5 12h14"/>', edit: '<path d="M4 20l1-4L16 5l3 3L8 19z"/>', invite: '<circle cx="10" cy="8" r="3.500"/><path d="M3.500 20c0-4 2.500-6 6.500-6s6.500 2 6.500 6M19 7v6M16 10h6"/>', leave: '<path d="M10 4H5v16h5M14 8l4 4-4 4M18 12H9"/>', way: '<path d="M12 3l9 9-9 9-9-9zM9 14v-3h6M13 9l2 2-2 2"/>', fit: '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/><circle cx="12" cy="12" r="2.500"/>', mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.500 11.500a6.500 6.500 0 0 0 13 0M12 18v3"/>', loud: '<path d="M4 10v4h4l5 4V6L8 10zM16 9a4 4 0 0 1 0 6M18.500 6.500a8 8 0 0 1 0 11"/>', play: '<path d="M8 5l11 7-11 7z"/>', pause: '<path d="M8 5v14M16 5v14"/>', share: '<path d="M12 15V4M8 7.500L12 4l4 3.500M5 12v8h14v-8"/>', sos: '<path d="M12 3.500l9.500 16.500h-19zM12 10v4.500M12 17v.500"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>', moon: '<path d="M19 14.500A7.500 7.500 0 0 1 9.500 5a7.500 7.500 0 1 0 9.500 9.500z"/>' }
const icon = n => { const t = document.createElement('template'); t.innerHTML = `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n]}</svg>`; return t.content.firstChild }
const btn = (label, act, cls = '', ic) => h('button.btn' + (cls ? '.' + cls.replace(/ /g, '.') : ''), { type: 'button', onclick: act }, ic && icon(ic), label)
const iconBtn = (n, label, act) => h('button.icon', { type: 'button', 'aria-label': label, title: label, onclick: act }, icon(n))
const seg = (opts, cur, pick, label) => h('div.seg', { role: 'radiogroup', 'aria-label': label }, opts.map(([v, t]) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(v === cur), onclick: () => pick(v) }, t)))
const stat = (l, v, u, col) => { const b = h('b', {}, v, u && h('small', {}, u)); if (col) b.style.color = col; return h('div.stat', {}, h('span', {}, l), b) }
const toggle = (t, sub, on, set) => h('label.set', {}, h('span.grow', {}, t, sub && h('div.sub', {}, sub)), h('input.switch', { type: 'checkbox', role: 'switch', checked: on, onchange: e => set(e.target.checked) }))
const head = (t, sub, back) => h('div.row', {}, back && iconBtn('back', 'Back', back), h('div.grow', {}, h('h1', {}, t), h('p.sub', {}, sub)))
const count = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`
let toastT; const toast = m => { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 5500) }
$('#toast').onclick = e => e.currentTarget.classList.remove('on')
const field = (label, props, get) => { const i = h('input', { autocomplete: 'off', ...props }); get?.push(i); return h('label.field', {}, label, i) }

function sheet(title, body, { ok = 'Save', save, del, delLabel = 'Delete', stop } = {}) {
  const close = () => { d.close(); d.remove() }
  const err = h('p.red.small', { hidden: true })
  const d = h('dialog', { 'aria-label': title }, h('form.stack', { method: 'dialog', onsubmit: e => { e.preventDefault(); const m = save?.(); if (typeof m === 'string') { err.textContent = m; err.hidden = false } else close() } },
    h('h2', {}, title), body, err,
    h('div.row', {}, btn('Cancel', close), save && h('button.btn.' + (stop ? 'stop' : 'main'), { type: 'submit' }, ok)), del && btn(delLabel, () => { del(); close() }, 'danger')))
  d.addEventListener('cancel', e => { e.preventDefault(); close() }); document.body.append(d); d.showModal(); return d
}
const confirmBox = (title, text, ok, act) => sheet(title, h('p.muted', {}, text), { ok, save: act, stop: true })

async function shareFile(name, mime, text) {
  const f = new File([text], name, { type: mime })
  if (navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f] }); return } catch (e) { if (e.name === 'AbortError') return } }
  const a = h('a', { href: URL.createObjectURL(f), download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000)
}
function pickFile(accept, use) { const i = h('input', { type: 'file', accept, hidden: true, onchange: async () => { const f = i.files[0]; i.remove(); if (f) use(await f.text(), f.name) } }); document.body.append(i); i.click() }

// ------------------------------------------------------------------ storage: everything stays in this browser
const DB = {
  open: () => new Promise((ok, no) => { const r = indexedDB.open('indietrip', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(DB.db = r.result); r.onerror = () => no(r.error) }),
  all: () => new Promise((ok, no) => { const s = DB.db.transaction('kv').objectStore('kv'), out = {}; s.openCursor().onsuccess = e => { const c = e.target.result; if (!c) return ok(out); out[c.key] = c.value; c.continue() }; s.transaction.onerror = () => no(s.transaction.error) }),
  write(sets, dels = []) { return new Promise((ok, no) => { const t = DB.db.transaction('kv', 'readwrite'), s = t.objectStore('kv'); for (const k in sets) s.put(sets[k], k); dels.forEach(k => s.delete(k)); t.oncomplete = ok; t.onerror = t.onabort = () => no(t.error) }) },
}
let data = emptyData(), savedTrips = new Map(), full = false
const failed = () => { if (!full) { full = true; toast('This phone could not save. Free up some storage, then back up your data.') } }
function persist() {
  const { trips, ...rest } = data, sets = { data: rest }, now = new Map()
  for (const t of trips) { now.set(t.id, t); if (savedTrips.get(t.id) !== t) sets['trip:' + t.id] = t }
  const dels = [...savedTrips.keys()].filter(k => !now.has(k)).map(k => 'trip:' + k); savedTrips = now
  return DB.write(sets, dels).then(() => { full = false; return true }, failed)      // true once it is really stored
}
const store = { data: () => data, update(fn) { fn(data); persist(); if (tab !== 'speedo') draw() } }
const set = patch => store.update(d => Object.assign(d.settings, patch))
const editTrip = (t, patch) => store.update(d => { d.trips = d.trips.map(x => x.id === t.id ? { ...x, ...patch } : x) })

// ------------------------------------------------------------------ GPS, screen, sound
let gps = 'off', watchId = null, lock = null, audio = null
const rec = new Recorder(store, on => {
  if (on === 'alert') beep()
  if (on !== 'fix' && on !== 'alert') { saveDraft(); keepAwake(); tabs(); if (tab === 'speedo') draw() }
  if (rec.message) { toast(rec.message); rec.message = null }
  if (tab === 'speedo') paint()
})
let live = null, walkie = null, account = null, alerts = null, help = []
const rest = new Rest(haversine)
function startGps() {
  if (!navigator.geolocation) { gps = 'none'; return draw() }
  if (watchId != null) navigator.geolocation.clearWatch(watchId)
  if (gps !== 'ok') gps = 'wait'
  watchId = navigator.geolocation.watchPosition(p => {
    const c = p.coords, now = Date.now(), t = Math.abs(p.timestamp - now) < 60000 ? p.timestamp : now, was = gps
    gps = 'ok'; localStorage.gps = '1'
    rec.fix(c.latitude, c.longitude, c.speed, c.altitude, c.accuracy, t); live.fix(c.latitude, c.longitude, rec.live.kmh, c.accuracy)
    if (!live.active) rest.reset(); else if ((c.accuracy ?? 0) <= 100 && rest.fix(c.latitude, c.longitude, now)) live.circles.filter(x => live.sharing(x)).forEach(x => alerts.tell(x, 'rest', live.here))
    if (was !== 'ok' && tab === 'speedo') draw()
    if (tab === 'live') liveScreen.places?.()
  }, e => { const was = gps; if (e.code === 1) { gps = 'denied'; localStorage.removeItem('gps') } else gps = 'wait'; if (was !== gps) { if (tab === 'speedo') draw(); if (tab === 'live') liveScreen.list?.() } },
  { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 })
}
async function keepAwake() {
  const want = document.visibilityState === 'visible' && ((data.settings.keepScreenOn && rec.status === 'recording') || live?.active || walkie?.enabled)
  try {
    if (want && (!lock || lock.released)) { lock = await navigator.wakeLock?.request('screen') ?? null } else if (!want && lock) { const l = lock; lock = null; await l.release() }
  } catch { lock = null }
}
addEventListener('pointerdown', () => { try { audio ??= new (window.AudioContext ?? window.webkitAudioContext)(); if (audio.state !== 'running') audio.resume(); if (!lock || lock.released) keepAwake() } catch {} })
function beep() {
  navigator.vibrate?.([180, 120, 180]); if (!audio) return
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
  root.querySelectorAll('[data-note]').forEach(p => { p.textContent = a.problem ?? (audio?.state === 'running' ? '' : 'Tap anywhere once, so your phone lets indieTrip play sound.') })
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

const saveDraft = () => { const d = rec.draft(); DB.write(d ? { draft: d } : {}, d ? [] : ['draft']).catch(failed) }
let ticks = 0
setInterval(() => {
  if (gps === 'ok' && Date.now() - rec.live.at > 10000) { gps = 'wait'; rec.live.kmh = 0 }
  if (rec.status === 'recording' && ++ticks % 5 === 0) saveDraft()
  live?.expire(); if (tab === 'speedo') paint()
}, 1000)
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') { saveDraft(); live?.unwatch(); walkie?.release(); return }
  if (!account?.ready) { if (account?.user) account.checked().catch(() => {}); return }
  readHelp()
  if (localStorage.gps) startGps()       // iPhones stop location updates while the app is away
  keepAwake(); if (tab === 'live') live?.watch(true); live?.retry(); walkie?.sync(true); audio?.resume().catch(() => {}); draw()
})
addEventListener('pagehide', () => rec.status !== 'idle' && saveDraft())
addEventListener('online', () => { live?.retry(); walkie?.sync(true); if (tab === 'live') live?.watch(true) })

// ------------------------------------------------------------------ theme and tabs
const wantsLight = matchMedia('(prefers-color-scheme: light)')
function theme() { const t = data.settings.theme, l = t === 'light' || (t !== 'dark' && wantsLight.matches); document.documentElement.dataset.theme = l ? 'light' : 'dark'; $('meta[name=theme-color]').content = l ? '#f3f4ef' : '#0c0e10' }
wantsLight.addEventListener('change', () => { theme(); draw() })
let tab = 'speedo', tripId = null
const TABS = [['speedo', 'Speedo'], ['trips', 'Trips'], ['live', 'Live'], ['garage', 'Garage'], ['stats', 'Stats'], ['settings', 'Settings']]
function tabs() { $('#tabs').hidden = !account?.ready; $('#tabs').replaceChildren(...TABS.map(([k, t]) => h('button', { type: 'button', 'aria-current': k === tab ? 'page' : null, onclick: () => go(k) }, h('span' + ((k === 'speedo' && rec.status !== 'idle') || (k === 'live' && live?.active) ? '.badge' : ''), {}, icon(k)), t))) }
let leaveScreen = null
function go(k, trip = null) { leaveScreen?.(); leaveScreen = null; tab = k; tripId = trip; tabs(); $('#view').replaceChildren(); draw(); scrollTo(0, 0) }
function draw() { if (!account?.ready) { theme(); return loginScreen($('#view')) } if (walkie?.air.mine) { redraw = true; return } theme(); ({ speedo, trips, live: liveScreen, garage, stats: statsScreen, settings })[tab]($('#view')) }
let sizing; addEventListener('resize', () => { clearTimeout(sizing); sizing = setTimeout(() => account?.ready && tab !== 'live' && !document.querySelector('dialog') && draw(), 150) })

// ------------------------------------------------------------------ speedo
let paint = () => {}
function speedo(root) {
  const s = data.settings, v = activeVehicle(data), idle = rec.status === 'idle'
  const chip = h('span.chip'), strip = h('div.row.between'), face = h('canvas', { role: 'img' }), info = h('div.grow'), grid = h('div.grid')
  const askGps = () => { startGps(); draw() }
  const trouble = gps === 'denied' ? h('div.panel.stack', {}, h('b', {}, 'Location is blocked'), h('p.sub', {}, apple ? 'Open the iPhone Settings app → Privacy & Security → Location Services → Safari Websites, choose "While Using the App" and turn on Precise Location. Then come back and try again.' : 'Allow location for this site in your browser settings, then try again.'), btn('Try again', askGps, 'main'))
    : gps === 'none' ? h('div.panel', {}, 'This browser has no location service.')
    : gps === 'off' ? h('div.panel.stack', {}, h('b', {}, 'Turn on GPS'), h('p.sub', {}, 'indieTrip needs your location for the speedometer and to record trips. It stays on this phone unless you share it live.'), btn('Allow location', askGps, 'main')) : null
  const hint = apple && !standalone && !localStorage.hint && installHint()
  const start = () => { if (gps === 'off' || gps === 'denied') startGps(); rec.start() }
  root.replaceChildren(...[
    h('div.row', {}, h('h1.grow', {}, 'indieTrip'), chip, h('button.chip', { type: 'button', onclick: pickVehicle }, h('span.cut', {}, v?.name ?? 'No vehicle'))),
    gps !== 'ok' && hint, trouble, strip, face,
    h('div.row', {}, h('button.sign' + (s.alertsOn ? '' : '.off'), { type: 'button', 'aria-label': 'Speed alerts ' + (s.alertsOn ? 'on' : 'off'), onclick: () => { set({ alertsOn: !s.alertsOn }); draw() } }, Math.round(U.speed(s.speedLimitKmh, s))), info),
    h('div.row', {}, idle ? btn('Start trip', start, 'main big') : [rec.status === 'recording' ? btn('Pause', () => rec.pause(), 'big', 'pause') : btn('Resume', () => rec.resume(), 'main big', 'play'), btn('Stop & save', () => { const t = rec.stop(); if (t) go('trips', t) }, 'stop big')]), live?.circles.filter(c => c.talk).map(c => talkButton(c, true)), grid,
    h('p.sub', {}, 'Keep indieTrip open with the screen on. GPS stops when the phone is locked or you use another app.'), gps === 'ok' && hint,
  ].flat().filter(Boolean))
  root.querySelectorAll('.btn.big').forEach(b => { b.parentNode.style.marginTop = '14px' }); grid.nextSibling.style.marginTop = '12px'
  paint = () => {
    const s = data.settings, c = colors(), on = gps === 'ok', k = rec.live.kmh
    chip.replaceChildren(h('i.dot.' + ({ ok: 'ok', wait: 'wait', denied: 'bad', none: 'bad' }[gps] ?? 'x')), on ? `±${Math.round(rec.live.acc ?? 0)} m` : { wait: 'Searching', denied: 'Blocked' }[gps] ?? 'GPS off')
    const st = rec.status === 'recording' ? [h('b.red.small', {}, '● REC'), h('span.num.small', {}, U.dur(rec.elapsed())), rec.auto && h('span.tag.accent', {}, 'AUTO'), rec.parked >= 20 && h('span.small.amber', {}, `Parked ${U.dur(rec.parked)} / ${s.autoStopMinutes}:00`)]
      : rec.status === 'paused' ? [h('b.amber.small', {}, rec.restored ? 'Unfinished trip recovered' : 'Paused'), h('span.num.small', {}, U.dur(rec.elapsed()))]
      : [h('span.sub', {}, !s.autoStart ? 'Ready' : rec.pending > 0 ? `Drive detected… starting in ${Math.max(0, Math.round(15 - rec.pending))} s` : 'Auto-start above ' + U.spd(startAbove(s, v?.type), s))]
    strip.replaceChildren(h('div.row', {}, st.filter(Boolean)), h('span'))
    strip.style.minHeight = '40px'
    drawFace(face, s.gaugeStyle, k, s, v?.type, on); face.setAttribute('aria-label', on ? U.spd(k, s) : 'No speed yet')
    info.replaceChildren(...[rec.over ? h('b.red', {}, 'Over the limit') : h('div.sub', {}, s.alertsOn ? 'Alert above ' + U.spd(s.speedLimitKmh, s) : 'Speed alerts off. Tap the sign.'),
      rec.sprintT != null ? h('div.small.num.accent', {}, `Timing sprint… ${((rec.last.t - rec.sprintT) / 1000).toFixed(1)} s`) : rec.lastSprint && h('div.small.num', {}, `Last sprint ${rec.lastSprint.label}: ${rec.lastSprint.seconds.toFixed(2)} s`)].filter(Boolean))
    grid.replaceChildren(stat('Distance', U.distVal(rec.distance, s).toFixed(2), U.distUnit(s)), stat('Time', U.dur(rec.elapsed())), stat('Avg', Math.round(U.speed(rec.moving > 0 ? rec.distance / rec.moving * 3.6 : 0, s)), U.speedUnit(s)),
      stat('Max', Math.round(U.speed(rec.max, s)), U.speedUnit(s), c.texts[U.zone(rec.max, s.speedLimitKmh)]), stat('Altitude', ...(rec.live.alt == null ? ['—'] : U.alt(rec.live.alt, s).split(' '))), stat('Alerts', rec.viol.length, '', rec.viol.length ? c.red : null))
  }
  paint()
}
function installHint() {
  return h('div.note', {}, h('b', {}, 'Use it like an app'), h('p', {}, 'In Safari tap Share, then "Add to Home Screen", and open indieTrip from there. Do this first: the Home Screen app keeps its own trips and groups.'), h('button.accent', { type: 'button', onclick: () => { localStorage.hint = '1'; draw() } }, h('u', {}, 'Hide this')))
}
function pickVehicle() { const d = sheet('Vehicle', h('div', {}, data.vehicles.map(v => h('button.item', { type: 'button', onclick: () => { set({ activeVehicleId: v.id }); d.close(); d.remove(); draw() } }, v.name)))) }

// ------------------------------------------------------------------ maps
const ROUTE = ['#4fd88a', '#c8f53c', '#ffb53d', '#ff5a4f']
function makeMap(box) {
  const night = data.settings.mapStyle === 'night'; box.classList.toggle('night', night)
  const m = L.map(box, { zoomControl: false, attributionControl: true, zoomSnap: .5 }).setView([20, 78], 4); m.attributionControl.setPrefix('')
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors' }).addTo(m); return m
}
const fitButton = act => h('button.fit', { type: 'button', 'aria-label': 'Fit map', onclick: act }, icon('fit'))

// ------------------------------------------------------------------ trips
let filter = 'all'
function trips(root) {
  if (tripId) return tripDetail(root)
  const s = data.settings, list = data.trips.filter(t => filter === 'all' || t.tag === filter)
  let day = ''
  root.replaceChildren(head('Trips', `${count(data.trips.length, 'trip')} · ${U.dist(data.trips.filter(t => !t.imported).reduce((a, t) => a + t.distanceM, 0), s)}`),
    h('div', {}, seg([['all', 'All'], ['personal', 'Personal'], ['work', 'Work']], filter, v => { filter = v; draw() }, 'Show')),
    h('div', {}, list.length ? list.map(t => { const d = U.day(t.startedAt), title = d !== day && h('h2', {}, day = d); return [title, h('button.item', { type: 'button', onclick: () => go('trips', t.id) },
      h('span.grow', {}, h('b.cut', { }, t.name), h('div.sub', {}, `${U.time(t.startedAt)} · ${U.durShort(t.durationS)} · max ${U.spd(t.maxKmh, s)}`), (t.tag === 'work' || t.imported || t.violations.length > 0) && h('div.row', {}, t.tag === 'work' && h('span.tag', {}, 'Work'), t.imported && h('span.tag', {}, 'Imported'), t.violations.length > 0 && h('span.tag.red', {}, t.violations.length + (t.violations.length === 1 ? ' alert' : ' alerts')))), h('span.num', {}, U.dist(t.distanceM, s)))] }) : h('div.panel.muted', {}, 'No trips here yet. Start one on the Speedo tab.')),
    h('div.panel', {}, btn('Import a GPX file', importGpx, 'plain')))
}
function importGpx() {
  pickFile('.gpx,application/gpx+xml,application/xml,text/xml', (text, name) => {
    const doc = new DOMParser().parseFromString(text, 'text/xml'), q = (e, n) => e.getElementsByTagNameNS('*', n)[0]?.textContent
    const raw = [...doc.getElementsByTagNameNS('*', 'trkpt')].map(e => { const sp = q(e, 'speed'), el = q(e, 'ele'); return { t: Date.parse(q(e, 'time')), lat: +e.getAttribute('lat'), lng: +e.getAttribute('lon'), alt: el ? +el : null, kmh: sp ? sp * 3.6 : NaN } })
    const trk = doc.getElementsByTagNameNS('*', 'trk')[0], t = tripFromPoints(raw, (trk && q(trk, 'name')) || name.replace(/\.gpx$/i, ''), activeVehicle(data)?.id ?? '')
    if (!t) return toast('That file has no track with times.')
    store.update(d => d.trips.push(t) && d.trips.sort((a, b) => b.startedAt - a.startedAt)); toast('Trip imported'); go('trips', t.id)
  })
}
function tripDetail(root) {
  const t = data.trips.find(x => x.id === tripId); if (!t) return go('trips')
  leaveScreen?.(); const s = data.settings, p = t.points, d = detail(p), times = p.map(x => x.t)
  const box = h('div.map'), sp = h('canvas.chart'), al = h('canvas.chart'), hs = h('canvas.chart'), now = h('div.num'), scrub = h('input', { type: 'range', min: 0, max: Math.max(0, p.length - 1), value: 0, 'aria-label': 'Position on the trip' })
  const play = h('button.icon', { type: 'button', 'aria-label': 'Play' }, icon('play')); let speed = 10, raf = null, map, spot, i = 0
  const rename = () => { const f = []; sheet('Edit trip', h('div.stack', {}, field('Name', { value: t.name, maxLength: 80 }, f)), { save: () => editTrip(t, { name: f[0].value.trim() || t.name }), del: () => confirmBox('Delete this trip?', 'It is removed from this phone for good.', 'Delete', () => { store.update(x => { x.trips = x.trips.filter(y => y.id !== t.id) }); go('trips') }) }) }
  const alts = p.map(x => x.alt == null ? null : U.metric(s) ? x.alt : x.alt * 3.28084), hasAlt = alts.some(a => a != null), kv = p.map(x => U.speed(x.kmh, s))
  const bin = U.metric(s) ? 20 : 15, hist = histogram([p], U.toKmh(bin, s), 7)
  const show = () => {
    const c = colors(), a = p[i]; if (!a) return
    lineChart(sp, times, kv, { color: c.accent, limit: s.alertsOn ? U.speed(s.speedLimitKmh, s) : null, cursor: i }); if (hasAlt) lineChart(al, times, alts, { color: c.green, zero: false, cursor: i })
    now.textContent = `${U.time(a.t)} · ${U.spd(a.kmh, s)}${a.alt == null ? '' : ' · ' + U.alt(a.alt, s)}`; scrub.value = i; spot?.setLatLng([a.lat, a.lng])
  }
  const halt = () => { cancelAnimationFrame(raf); raf = null; play.replaceChildren(icon('play')); play.setAttribute('aria-label', 'Play') }
  scrub.oninput = () => { halt(); i = +scrub.value; show() }
  play.onclick = () => {
    if (raf) return halt(); if (i >= p.length - 1) i = 0
    play.replaceChildren(icon('pause')); play.setAttribute('aria-label', 'Pause'); let at = p[i].t, last = performance.now()
    const step = n => { at += (n - last) * speed; last = n; while (i < p.length - 1 && p[i + 1].t <= at) i++; show(); if (i >= p.length - 1) return halt(); raf = requestAnimationFrame(step) }; raf = requestAnimationFrame(step)
  }
  const speeds = h('div'), pickSpeed = v => { speed = v; speeds.replaceChildren(seg([[1, '1×'], [10, '10×'], [30, '30×'], [100, '100×']], speed, pickSpeed, 'Replay speed')) }; pickSpeed(10)
  let fit = () => {}
  root.replaceChildren(...[h('div.row', {}, iconBtn('back', 'Back', () => go('trips')), h('div.grow', {}, h('h1.cut', { style: '' }, t.name), h('p.sub', {}, `${U.day(t.startedAt)} · ${U.time(t.startedAt)} – ${U.time(t.endedAt)}`)), iconBtn('edit', 'Edit trip', rename)),
    p.length > 1 && box, p.length > 1 && h('div.panel', {}, h('div.row', {}, play, h('div.grow', {}, now, scrub)), speeds),
    h('div.grid', {}, stat('Distance', ...U.dist(t.distanceM, s).split(' ')), stat('Time', U.dur(t.durationS)), stat('Max', ...U.spd(t.maxKmh, s).split(' ')), stat('Avg moving', ...U.spd(t.movingS > 0 ? t.distanceM / t.movingS * 3.6 : 0, s).split(' ')), stat('Avg overall', ...U.spd(d.avgAll, s).split(' ')), stat('Stopped', U.durShort(d.stopped)), stat('Stops', d.stops), stat('Climb', ...U.alt(t.elevGainM, s).split(' ')), stat('Alerts', t.violations.length), stat('Hard braking', d.brk), stat('Hard accel.', d.acc), stat('Highest', ...(d.maxAlt == null ? ['—'] : U.alt(d.maxAlt, s).split(' ')))),
    h('div', {}, seg([['personal', 'Personal'], ['work', 'Work']], t.tag, v => editTrip(t, { tag: v }), 'Trip type')),
    p.length > 1 && [h('h2', {}, `Speed (${U.speedUnit(s)})`), h('div.panel', {}, sp)], hasAlt && [h('h2', {}, `Elevation (${U.metric(s) ? 'm' : 'ft'})`), h('div.panel', {}, al)],
    hist.some(Boolean) && [h('h2', {}, `Minutes at each speed (${U.speedUnit(s)})`), h('div.panel', {}, hs)],
    h('div.panel', {}, btn('Share as GPX', () => shareFile(t.name.replace(/[^\w.-]+/g, '_') + '.gpx', 'application/gpx+xml', gpx(t)), 'plain', 'share'))].flat().filter(Boolean))
  const c = colors(); bars(hs, hist.map(x => x / 60), hist.map((_, k) => k === 6 ? `${k * bin}+` : `${k * bin}`), { fills: hist.map((_, k) => c.fills[U.zone(U.toKmh((k + .5) * bin, s), s.speedLimitKmh)]) })
  if (p.length > 1) {
    map = makeMap(box); box.append(fitButton(() => fit())); const ll = p.map(x => [x.lat, x.lng])
    L.polyline(ll, { color: '#0c0e10', weight: 8, opacity: .9 }).addTo(map)
    let run = [ll[0]], z = U.zone(p[0].kmh, s.speedLimitKmh); const flush = () => run.length > 1 && L.polyline(run, { color: ROUTE[z], weight: 5 }).addTo(map)
    p.forEach((x, k) => { const q = U.zone(x.kmh, s.speedLimitKmh); run.push(ll[k]); if (q !== z) { flush(); run = [ll[k]]; z = q } }); flush()
    const pin = (at, col, r) => L.circleMarker(at, { radius: r, color: '#fff', weight: 2, fillColor: col, fillOpacity: 1 }).addTo(map)
    t.violations.forEach(v => pin([v.lat, v.lng], '#ff5a4f', 6)); pin(ll[0], '#2bb673', 8); pin(ll.at(-1), '#0c0e10', 8); spot = pin(ll[0], '#2f6fed', 8)
    fit = () => map.fitBounds(L.latLngBounds(ll).pad(.1), { animate: false, maxZoom: 17 }); fit()
  }
  leaveScreen = () => { halt(); map?.remove(); map = null }; show()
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
function liveScreen(root) {
  if (!$('#livemap')) {
    const box = h('div.map', { id: 'livemap' }), list = h('div'); root.replaceChildren(head('Live', 'See each other on the map'), box, list)
    const map = makeMap(box), marks = new Map(); let known = '', key = ''
    const everyone = () => { const seen = new Map(); live.circles.forEach(c => (live.people[c.code] ?? []).forEach(p => p.lat != null && seen.set(p.id, p))); return [...seen.values()] }
    const fit = () => { const pts = [...everyone().map(p => [p.lat, p.lng]), ...(live.here ? [[live.here.lat, live.here.lng]] : [])]; if (pts.length === 1) map.setView(pts[0], 15, { animate: false }); else if (pts.length) map.fitBounds(L.latLngBounds(pts).pad(.25), { animate: false, maxZoom: 16 }) }
    box.append(fitButton(fit))
    liveScreen.places = () => {
      const want = new Map(everyone().map(p => [p.id, [p.name, whoColor(p.id), p.lat, p.lng, Date.now() - p.at > STALE]])); if (live.here) want.set('me', ['You', '#0c0e10', live.here.lat, live.here.lng, false])
      for (const [k, m] of marks) if (!want.has(k)) { m.remove(); marks.delete(k) }
      for (const [k, [n, col, a, b, old]] of want) { const el = h('div.pin' + (old ? '.old' : ''), {}, h('i', { bg: col }, n[0].toUpperCase()), h('b', {}, n)), ic = L.divIcon({ className: '', html: el, iconSize: [0, 0] }); if (marks.has(k)) marks.get(k).setLatLng([a, b]).setIcon(ic); else marks.set(k, L.marker([a, b], { icon: ic, interactive: false, keyboard: false }).addTo(map)) }
      const k = [...want.keys()].sort().join(); if (k !== known) { known = k; fit() }
    }
    liveScreen.focus = p => { map.setView([p.lat, p.lng], 16); box.scrollIntoView({ block: 'nearest', behavior: 'smooth' }) }
    liveScreen.list = () => {
      if (walkie.air.mine) { redraw = true; return }
      box.hidden = !live.circles.length; if (!box.hidden && box.dataset.was !== '1') { box.dataset.was = '1'; map.invalidateSize(); known = '' } liveScreen.places()
      const s = data.settings, now = Date.now()
      list.replaceChildren(...[help.length > 0 && helpCards(), live.circles.length > 0 && !document.querySelector('dialog') && pushPanel(true), live.circles.length > 0 && h('div.row.gap', {}, btn('I need help', sosSheet, 'stop big', 'sos')), live.problem && h('div.note.warn', {}, live.problem), live.active && gps === 'denied' && h('div.note.warn', {}, 'Location is blocked, so others can\'t see you. Allow it on the Speedo tab.'),
        live.active && h('div.note', {}, 'Others see you move only while this app is open with the screen on. If you lock the phone, they see your last place until you come back.'),
        !live.circles.length && h('div.panel.stack', {}, h('b', {}, 'Travelling together?'), h('p.muted', {}, 'Start a group for one trip, or add friends you travel with often. You choose when they can see you. Works with Android and iPhone.')),
        live.circles.map(c => {
          const on = live.sharing(c), who = live.people[c.code] ?? [], fr = Codes.isFriend(c.code)
          return h('div.panel', {}, h('div.row', {}, h('div.grow', {}, h('b.cut', {}, c.name), h('div.sub.num', {}, c.code)), iconBtn('invite', 'Send invite', () => sendInvite(c)), iconBtn('leave', fr ? 'Remove' : 'Leave', () => confirmBox(fr ? `Remove ${c.name}?` : `Leave ${c.name}?`, 'They stop seeing you, and you stop seeing them. You need a code to join again.', fr ? 'Remove' : 'Leave', () => { live.leave(c.code); walkie.sync(); restMode(); keepAwake() }))),
            who.length ? who.map(p => {
              const vis = p.lat != null, age = Math.max(0, now - p.at) / 1000, old = age * 1000 > STALE
              const line = !vis ? 'Not sharing now' + (p.talk ? ' · walkie-talkie on' : '') : [live.here && U.dist(haversine(live.here.lat, live.here.lng, p.lat, p.lng), s) + ' away', !old && (p.kmh >= 3 ? U.spd(p.kmh, s) : 'stopped'), age < 75 ? 'now' : age < 3600 ? `seen ${Math.floor(age / 60)} min ago` : `seen ${Math.floor(age / 3600)} h ago`, p.talk && 'walkie-talkie on'].filter(Boolean).join(' · ')
              return h('div.line', {}, h('button.row.grow', { type: 'button', disabled: !vis, onclick: () => liveScreen.focus(p) }, h('span.who' + (vis ? '' : '.off'), { bg: whoColor(p.id) }, p.name[0].toUpperCase()), h('span.grow', {}, h('div.cut', {}, p.name), h('div.small' + (vis && old ? '.amber' : '.muted'), {}, line))),
                vis && h('a.icon', { href: apple ? `https://maps.apple.com/?daddr=${p.lat},${p.lng}` : `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}`, target: '_blank', rel: 'noopener noreferrer', 'aria-label': 'Directions to ' + p.name }, icon('way')))
            }) : h('p.sub', {}, fr ? 'Waiting for them to join' : 'Nobody else has joined yet'),
            toggle('Walkie-talkie', !c.talk ? 'Hold a button to talk to everyone here' : !who.length || who.some(p => p.talk) ? 'On. You hear them while this app is open' : "On. The others haven't turned it on yet", !!c.talk, x => setTalk(c, x)), c.talk && talkButton(c, false),
            h('div', {}, h('span.label', {}, 'Share my location'), seg([[0, 'Off'], [1, '1 h'], [4, '4 h'], [8, '8 h'], [-1, 'On']], on ? c.hours : 0, v => { if (v) startGps(); live.share(c.code, v); keepAwake() }, 'Share my location'),
              h('p.small.' + (on ? 'accent' : 'muted'), {}, !on ? "They can't see you" : c.until >= FOREVER ? 'They can see you until you turn it off' : 'They can see you until ' + U.time(c.until)), on && !live.here && h('p.small.amber', {}, 'Waiting for GPS…')))
        }),
        h('div.stack', {}, h('span'), btn('Start a group trip', () => joinForm('trip'), 'main', 'live'), h('div.row', {}, btn('Add a friend', () => joinForm('friend')), btn('Join with a code', () => joinForm('join')))),
        h('div', {}, h('p.sub', {}, "Locations and speech are encrypted on your phone. The server that passes them on can't read them. Anyone who has the code can, so only send it to people you trust."))].flat().filter(Boolean))
      list.lastChild.style.marginTop = '14px'
    }
    live.watch(true); const timer = setInterval(() => !document.querySelector('dialog') && liveScreen.list(), 5000)
    leaveScreen = () => { clearInterval(timer); live.unwatch(); map.remove(); liveScreen.places = liveScreen.list = null }
  }
  liveScreen.list()
}

// ------------------------------------------------------------------ garage
let shelf = 'fuel'
const day = t => { const d = new Date(t); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10) }, fromDay = (v, old) => { const [y, m, d] = v.split('-').map(Number); return v ? new Date(y, m - 1, d, 12).getTime() : old }
const number = i => { const v = parseFloat(i.value.replace(',', '.')); return Number.isFinite(v) && v >= 0 ? v : null }
const NUM = { inputMode: 'decimal' }
function garage(root) {
  const s = data.settings, v = activeVehicle(data), mine = k => data[k].filter(x => x.vehicleId === v?.id), km = x => U.metric(s) ? x : x * MI_, shown = x => Math.round(U.metric(s) ? x : x / MI_), MI_ = 1.609344
  const editVehicle = o => { const nu = !o; o ??= { id: id(), name: '', type: 'car', plate: null, odometerKm: 0 }; const f = [], type = h('select', {}, [['car', 'Car'], ['motorcycle', 'Motorcycle'], ['bicycle', 'Bicycle'], ['truck', 'Truck']].map(([a, b]) => h('option', { value: a, selected: a === o.type }, b)))
    sheet(nu ? 'Add vehicle' : 'Edit vehicle', h('div.stack', {}, field('Name', { value: o.name, maxLength: 40 }, f), h('label.field', {}, 'Type', type), field('Plate (optional)', { value: o.plate ?? '', maxLength: 20 }, f), field(`Odometer (${U.distUnit(s)})`, { ...NUM, value: o.odometerKm ? shown(o.odometerKm) : '' }, f)), {
      save: () => store.update(d => { const odo = number(f[2]), n = { ...o, name: f[0].value.trim() || 'My vehicle', type: type.value, plate: f[1].value.trim() || null, odometerKm: odo == null ? 0 : odo === shown(o.odometerKm) ? o.odometerKm : km(odo) }; if (nu) { d.vehicles.push(n); d.settings.activeVehicleId = n.id } else d.vehicles = d.vehicles.map(x => x.id === o.id ? n : x) }),
      del: !nu && data.vehicles.length > 1 ? () => confirmBox(`Delete ${o.name}?`, 'Its trips stay in your list.', 'Delete', () => store.update(d => { d.vehicles = d.vehicles.filter(x => x.id !== o.id); d.settings.activeVehicleId = d.vehicles[0].id })) : null }) }
  const put = (k, nu, n) => d => { d[k] = nu ? [...d[k], n] : d[k].map(x => x.id === n.id ? n : x) }, drop = (k, o) => () => store.update(d => { d[k] = d[k].filter(x => x.id !== o.id) })
  const editFuel = o => { const nu = !o; o ??= { id: id(), vehicleId: v.id, date: Date.now(), odometerKm: v.odometerKm, liters: 0, totalCost: 0, full: true, station: null }; const f = []; let fullTank = o.full
    sheet(nu ? 'Log fill-up' : 'Edit fill-up', h('div.stack', {}, field('Date', { type: 'date', value: day(o.date) }, f), field(`Odometer (${U.distUnit(s)})`, { ...NUM, value: shown(o.odometerKm) }, f), field('Litres', { ...NUM, value: o.liters || '' }, f), field(`Total (${s.currency})`, { ...NUM, value: o.totalCost || '' }, f), field('Station (optional)', { value: o.station ?? '', maxLength: 40 }, f), toggle('Filled to full', 'Needed for accurate economy', fullTank, x => { fullTank = x })), {
      save: () => { const l = number(f[2]), odo = number(f[1]); if (!l) return 'Enter how many litres you filled.'; if (odo == null) return 'Enter the odometer reading.'; store.update(d => { const k = odo === shown(o.odometerKm) ? o.odometerKm : km(odo); put('fuel', nu, { ...o, date: fromDay(f[0].value, o.date), odometerKm: k, liters: l, totalCost: number(f[3]) ?? 0, full: fullTank, station: f[4].value.trim() || null })(d); const c = d.vehicles.find(x => x.id === v.id); if (k > c.odometerKm) c.odometerKm = k }) }, del: nu ? null : drop('fuel', o) }) }
  const CATS = ['service', 'repair', 'insurance', 'parking', 'tolls', 'other'], cap = x => x[0].toUpperCase() + x.slice(1)
  const editExpense = o => { const nu = !o; o ??= { id: id(), vehicleId: v.id, date: Date.now(), category: 'service', amount: 0, note: null }; const f = [], cat = h('select', {}, CATS.map(c => h('option', { value: c, selected: c === o.category }, cap(c))))
    sheet(nu ? 'Add expense' : 'Edit expense', h('div.stack', {}, h('label.field', {}, 'Category', cat), field(`Amount (${s.currency})`, { ...NUM, value: o.amount || '' }, f), field('Date', { type: 'date', value: day(o.date) }, f), field('Note (optional)', { value: o.note ?? '', maxLength: 80 }, f)), { save: () => { const a = number(f[0]); if (!a) return 'Enter the amount.'; store.update(put('expenses', nu, { ...o, category: cat.value, amount: a, date: fromDay(f[1].value, o.date), note: f[2].value.trim() || null })) }, del: nu ? null : drop('expenses', o) }) }
  const editReminder = o => { const nu = !o; o ??= { id: id(), vehicleId: v.id, title: '', dueDate: null, dueOdometerKm: null, done: false }; const f = []
    sheet(nu ? 'Add reminder' : 'Edit reminder', h('div.stack', {}, field('What', { value: o.title, maxLength: 60, placeholder: 'Oil change' }, f), field('Due date (optional)', { type: 'date', value: o.dueDate ? day(o.dueDate) : '' }, f), field(`Due at odometer (${U.distUnit(s)}, optional)`, { ...NUM, value: o.dueOdometerKm == null ? '' : shown(o.dueOdometerKm) }, f)), { save: () => { const k = number(f[2]); store.update(put('reminders', nu, { ...o, title: f[0].value.trim() || 'Service', dueDate: fromDay(f[1].value, null), dueOdometerKm: k == null ? null : km(k) })) }, del: nu ? null : drop('reminders', o) }) }
  const chips = h('div.scroll', {}, data.vehicles.map(x => h('button.chip' + (x.id === v?.id ? '.on' : ''), { type: 'button', onclick: () => set({ activeVehicleId: x.id }) }, x.name)), h('button.chip', { type: 'button', onclick: () => editVehicle() }, icon('plus'), 'Add'))
  if (!v) return root.replaceChildren(head('Garage', 'Fuel, costs and service'), chips)
  const fuel = mine('fuel').sort((a, b) => b.odometerKm - a.odometerKm), exp = mine('expenses').sort((a, b) => b.date - a.date), rem = mine('reminders').sort((a, b) => a.done - b.done)
  const n = new Date(), cost = from => [...fuel.filter(x => x.date >= from).map(x => x.totalCost), ...exp.filter(x => x.date >= from).map(x => x.amount)].reduce((a, b) => a + b, 0)
  const fulls = fuel.filter(f => f.full), eco = fulls.length > 1 ? U.economy(fulls[0].odometerKm - fulls.at(-1).odometerKm, fuel.filter(f => f.odometerKm > fulls.at(-1).odometerKm && f.odometerKm <= fulls[0].odometerKm).reduce((a, f) => a + f.liters, 0), s).split(' ')[0] : '—'
  const due = rem.filter(r => !r.done && ((r.dueDate && r.dueDate <= Date.now() + 7 * 864e5) || (r.dueOdometerKm != null && r.dueOdometerKm <= v.odometerKm + 500)))
  const item = (t, sub, val, act) => h('button.item', { type: 'button', onclick: act }, h('span.grow', {}, h('div.cut', {}, t), h('div.sub', {}, sub)), h('span.num', {}, val))
  root.replaceChildren(...[head('Garage', 'Fuel, costs and service'), chips, h('div.panel', {}, h('div.row', {}, h('div.grow', {}, h('b', {}, v.name), h('div.sub', {}, [cap(v.type), v.plate].filter(Boolean).join(' · '))), iconBtn('edit', 'Edit vehicle', () => editVehicle(v))), h('span.label', {}, 'Odometer'), h('div.num', {}, U.odo(v.odometerKm, s))),
    h('div.grid', {}, stat('This month', U.money(cost(+new Date(n.getFullYear(), n.getMonth(), 1)), s)), stat('This year', U.money(cost(+new Date(n.getFullYear(), 0, 1)), s)), stat('Economy', eco, U.metric(s) ? 'L/100' : 'MPG')),
    due.length > 0 && h('div.note.warn', {}, 'Due soon: ' + due.map(r => r.title).join(', ')), h('div.panel', {}, seg([['fuel', 'Fuel'], ['expenses', 'Expenses'], ['service', 'Service']], shelf, x => { shelf = x; draw() }, 'Show'), h('div', {}, shelf === 'fuel' ? btn('Log fill-up', () => editFuel(), 'main') : shelf === 'expenses' ? btn('Add expense', () => editExpense(), 'main') : btn('Add reminder', () => editReminder(), 'main'))),
    shelf === 'fuel' && fuel.map((f, i) => item(`${f.liters.toFixed(1)} L${f.station ? ' · ' + f.station : ''}`, [U.date(f.date), U.odo(f.odometerKm, s), !f.full && 'partial', f.full && fuel[i + 1]?.full && U.economy(f.odometerKm - fuel[i + 1].odometerKm, f.liters, s)].filter(Boolean).join(' · '), U.money(f.totalCost, s), () => editFuel(f))),
    shelf === 'expenses' && exp.map(e => item(cap(e.category) + (e.note ? ' · ' + e.note : ''), U.date(e.date), U.money(e.amount, s), () => editExpense(e))),
    shelf === 'service' && rem.map(r => h('div.item', {}, h('input.switch', { type: 'checkbox', checked: r.done, 'aria-label': 'Done: ' + r.title, onchange: e => store.update(d => { d.reminders = d.reminders.map(x => x.id === r.id ? { ...x, done: e.target.checked } : x) }) }), h('button.grow', { type: 'button', onclick: () => editReminder(r) }, h('div.' + (r.done ? 'muted' : 'cut'), {}, r.title), h('div.sub', {}, [r.dueDate && 'by ' + U.date(r.dueDate), r.dueOdometerKm != null && 'at ' + U.odo(r.dueOdometerKm, s)].filter(Boolean).join(' or '))))),
    !{ fuel, expenses: exp, service: rem }[shelf].length && h('p.sub', { }, { fuel: 'No fill-ups yet', expenses: 'No expenses yet', service: 'No service reminders' }[shelf])].flat().filter(Boolean))
}

// ------------------------------------------------------------------ stats
let range = 7
function statsScreen(root) {
  const s = data.settings, today = new Date().setHours(0, 0, 0, 0), back = n => { const d = new Date(today); d.setDate(d.getDate() - n); return +d }, real = data.trips.filter(t => !t.imported), list = real.filter(t => !range || t.startedAt >= back(range - 1)), sum = f => list.reduce((a, t) => a + f(t), 0), c = colors()
  const dist = sum(t => t.distanceM), mv = sum(t => t.movingS), top = Math.max(0, ...list.map(t => t.maxKmh)), al = sum(t => t.violations.length), name = i => data.vehicles.find(v => v.id === i)?.name ?? ''
  let vals, labels; const between = (a, b) => U.distVal(real.filter(t => t.startedAt >= a && t.startedAt < b).reduce((x, t) => x + t.distanceM, 0), s)
  if (range) { const ds = Array.from({ length: range }, (_, i) => range - 1 - i); vals = ds.map(d => between(back(d), back(d - 1))); labels = ds.map((d, i) => range === 7 ? new Date(back(d)).toLocaleDateString(undefined, { weekday: 'short' }) : i % 5 === 0 || !d ? String(new Date(back(d)).getDate()) : '') }
  else { const n = new Date(), ms = [5, 4, 3, 2, 1, 0]; vals = ms.map(m => between(+new Date(n.getFullYear(), n.getMonth() - m, 1), +new Date(n.getFullYear(), n.getMonth() - m + 1, 1))); labels = ms.map(m => new Date(n.getFullYear(), n.getMonth() - m, 1).toLocaleDateString(undefined, { month: 'short' })) }
  const a = h('canvas.chart'), b = h('canvas.chart'), bin = U.metric(s) ? 20 : 15, hist = histogram(list.map(t => t.points), U.toKmh(bin, s), 7), board = [...real].sort((x, y) => y.maxKmh - x.maxKmh).slice(0, 10), runs = Object.entries(data.sprints.reduce((o, x) => ((o[x.label] ??= []).push(x), o), {})).sort()
  const alerts = list.flatMap(t => t.violations.map(v => [t, v])).sort((x, y) => y[1].t - x[1].t).slice(0, 20)
  root.replaceChildren(...[head('Stats', 'Your driving at a glance'), h('div', {}, seg([[7, '7 days'], [30, '30 days'], [0, 'All time']], range, v => { range = v; draw() }, 'Period')),
    h('div.grid', {}, stat('Trips', list.length), stat('Distance', Math.round(U.distVal(dist, s)), U.distUnit(s)), stat('Drive time', U.durShort(sum(t => t.durationS))), stat('Avg moving', ...U.spd(mv > 0 ? dist / mv * 3.6 : 0, s).split(' ')), stat('Top speed', ...U.spd(top, s).split(' '), c.texts[U.zone(top, s.speedLimitKmh)]), stat('Alerts', al, '', al ? c.red : null)),
    h('h2', {}, `Distance by ${range ? 'day' : 'month'} (${U.distUnit(s)})`), h('div.panel', {}, a), hist.some(Boolean) && [h('h2', {}, `Minutes at each speed (${U.speedUnit(s)})`), h('div.panel', {}, b)],
    h('h2', {}, 'Top speeds, all time'), h('div.panel', {}, board.length ? board.map((t, i) => h('button.line', { type: 'button', onclick: () => go('trips', t.id) }, h('b.muted', {}, i + 1), h('span.grow', {}, h('div.cut', {}, t.name), h('div.sub', {}, U.date(t.startedAt) + ' · ' + name(t.vehicleId))), h('span.num', {}, U.spd(t.maxKmh, s)))) : h('p.sub', {}, 'Your fastest moments will show up here.')),
    h('h2', {}, 'Sprint records'), h('div.panel', {}, runs.length ? runs.map(([l, xs]) => [h('span.label', {}, l), xs.sort((x, y) => x.seconds - y.seconds).slice(0, 3).map(x => h('div.line', {}, h('span.grow', {}, name(x.vehicleId), h('div.sub', {}, U.date(x.at))), h('span.num', {}, x.seconds.toFixed(2) + ' s')))]) : h('p.sub', {}, 'Accelerate from a stop to time 0–60 and 0–100 runs automatically.')),
    h('h2', {}, 'Alert history'), h('div.panel', {}, alerts.length ? alerts.map(([t, v]) => h('button.line', { type: 'button', onclick: () => go('trips', t.id) }, h('span.grow', {}, h('div.cut', {}, t.name), h('div.sub', {}, U.day(v.t) + ' · ' + U.time(v.t))), h('span.num.red', {}, U.spd(v.peakKmh, s)))) : h('p.sub', {}, 'No speed alerts in this period.'))].flat().filter(Boolean))
  bars(a, vals, labels, { last: true }); bars(b, hist.map(x => x / 60), hist.map((_, k) => k === 6 ? `${k * bin}+` : `${k * bin}`), { fills: hist.map((_, k) => c.fills[U.zone(U.toKmh((k + .5) * bin, s), s.speedLimitKmh)]) })
}

// ------------------------------------------------------------------ settings
function settings(root) {
  const s = data.settings, v = activeVehicle(data), mi = !U.metric(s), up = p => { set(p); draw() }
  const slide = (title, val, lo, hi, presets, save) => { const t = h('b', {}, `${title}: ${Math.round(val)} ${U.speedUnit(s)}`); return h('div', {}, t, h('input', { type: 'range', min: lo, max: hi, value: Math.round(val), 'aria-label': title, oninput: e => { t.textContent = `${title}: ${e.target.value} ${U.speedUnit(s)}` }, onchange: e => save(U.toKmh(+e.target.value, s)) }), seg(presets.map(p => [p, String(p)]), Math.round(val), p => save(U.toKmh(p, s)), title)) }
  const faces = h('div.faces', { role: 'radiogroup', 'aria-label': 'Speedometer' }, FACES.map(([k, n]) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(k === s.gaugeStyle), onclick: () => up({ gaugeStyle: k }) }, h('canvas', { 'data-face': k }), n)))
  const opt = (l, o, k) => h('div', {}, h('span.label', {}, l), seg(o, s[k], x => up({ [k]: x }), l)), above = startAbove(s, v?.type)
  root.replaceChildren(...[head('Settings', 'Your trips stay on this phone'), apple && !standalone && h('div.note', {}, h('b', {}, 'Your trips can be deleted by Safari'), h('p', {}, 'Safari clears websites you haven\'t opened for a week. Add indieTrip to your Home Screen (Share → Add to Home Screen) to keep them, and make backups.')),
    h('h2', {}, 'Account'), h('div.panel.stack', {}, h('div', {}, h('b.cut', {}, account.user.name || 'Logged in'), h('div.sub.cut', {}, account.user.email)), btn('Log out', () => confirmBox('Log out?', 'You stop sharing your location and get no notifications. Trips and groups stay on this phone, but you need to log in to see them.', 'Log out', () => { quiet(); account.logOut() })),
      btn('Delete account', () => confirmBox('Delete your account?', 'Your login is deleted for good. Trips and groups stay on this phone. To delete those too, use "Erase all data" and leave your groups first.', 'Delete', () => { account.remove().then(quiet, e => toast(e.message)) }), 'danger')),
    h('h2', {}, 'Notifications'), pushPanel(false),
    h('h2', {}, 'Display'), h('div.panel.stack', {}, opt('Theme', [['system', 'Match phone'], ['light', 'Light'], ['dark', 'Dark']], 'theme'), opt('Units', [['metric', 'km · km/h · L'], ['imperial', 'mi · mph · gal']], 'units'), h('div', {}, h('span.label', {}, 'Speedometer'), faces), opt('Currency', ['₹', '$', '€', '£', '¥'].map(x => [x, x]), 'currency'), opt('Map', [['standard', 'Standard'], ['night', 'Night']], 'mapStyle'), toggle('Keep screen on while recording', 'GPS needs the screen on', s.keepScreenOn, x => { up({ keepScreenOn: x }); keepAwake() })),
    h('h2', {}, 'Speed alerts'), h('div.panel', {}, toggle('Beep over the limit', 'Turn off silent mode to hear it', s.alertsOn, x => up({ alertsOn: x })), slide('Limit', U.speed(s.speedLimitKmh, s), 10, mi ? 100 : 160, mi ? [20, 30, 45, 55, 65, 75] : [30, 50, 60, 80, 100, 120], k => up({ speedLimitKmh: k }))),
    h('h2', {}, 'Trip detection'), h('div.panel', {}, toggle('Auto-start trips', 'Starts after about 15 s above the speed you pick, while indieTrip is open', s.autoStart, x => up({ autoStart: x })), s.autoStart && slide('Start above', U.speed(above, s), mi ? 3 : 5, mi ? 25 : 40, mi ? [3, 5, 10, 15, 20] : [5, 10, 15, 20, 30], k => up({ autoStartKmh: k })), s.autoStart && above < 8 && h('p.small.amber', {}, 'This is about walking speed, so a walk can start a trip too.'), toggle('Auto-stop when parked', 'Ends the trip after you stay still, and trims the parked time', s.autoStop, x => up({ autoStop: x })), s.autoStop && opt('Stop after', [2, 3, 5, 10].map(x => [x, x + ' min']), 'autoStopMinutes')),
    h('h2', {}, 'Your data'), h('div.panel.stack', {}, h('p.sub', {}, `${count(data.trips.length, 'trip')} · ${count(data.fuel.length, 'fill-up')} · ${count(data.expenses.length, 'expense')}. Backups work in the Android app too.`), btn('Back up everything', () => shareFile(`indietrip-backup-${day(Date.now())}.json`, 'application/json', JSON.stringify(data))),
      btn('Restore a backup', () => pickFile('.json,application/json', text => { const d = readBackup(text); if (!d) return toast("That file isn't an indieTrip backup."); confirmBox('Replace everything here?', `The backup has ${count(d.trips.length, 'trip')}. It replaces the ${count(data.trips.length, 'trip')} on this phone.`, 'Replace', () => { data = d; persist().then(ok => ok && toast('Backup restored')); draw() }) })), btn('Export trips (CSV)', () => shareFile('indietrip-trips.csv', 'text/csv', tripsCsv(data))),
      btn('Erase all data', () => confirmBox('Erase everything?', 'All trips, costs and settings on this phone are deleted. Live groups stay.', 'Erase', () => { data = emptyData(); persist().then(ok => ok && toast('Everything is erased')); draw() }), 'danger')),
    h('p.sub', { }, 'indieTrip for the web 1.2 · no tracking, no ads. Maps © OpenStreetMap contributors.')].filter(Boolean))
  root.lastChild.style.marginTop = '20px'
  root.querySelectorAll('[data-face]').forEach(c => drawFace(c, c.dataset.face, s.speedLimitKmh * .7, s, v?.type, true, 1.08))
}

// ------------------------------------------------------------------ login
let way = 'in', typed = { name: '', email: '' }, said = null, askJoin = null
const APP_URL = location.href.split(/[?#]/)[0]
/** Shown before everything else until someone is logged in with a confirmed email address. */
function loginScreen(root) {
  const u = account.user, f = [], note = h('p.small', { role: 'alert' }), tell = (t, ok) => { note.textContent = t ?? ''; note.className = 'small ' + (ok ? 'accent' : 'red') }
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
    const google = act(async () => { const { go, wait } = await account.googleStart(APP_URL); localStorage.google = JSON.stringify({ ...wait, invite: askJoin }); location.assign(go); await new Promise(r => setTimeout(r, 8000)) })
    body = [h('h2', {}, { in: 'Log in', up: 'Create an account', forgot: 'Forgot password' }[way]),
      way === 'forgot' ? h('p.muted', {}, "We'll send you a link to choose a new one.") : GOOGLE && [btn([h('b.accent', {}, 'G'), ' Continue with Google'], google), h('p.sub.or', {}, 'or with email')],
      h('form.stack', { onsubmit: e => { e.preventDefault(); go() } }, way === 'up' && field('Your name', { value: typed.name, maxLength: 40, autocomplete: 'name', oninput: keep('name') }), field('Email', { type: 'email', value: typed.email, autocomplete: 'email', autocapitalize: 'none', oninput: keep('email') }),
        way !== 'forgot' && field('Password', { type: 'password', autocomplete: way === 'up' ? 'new-password' : 'current-password' }), h('button.btn.main', { type: 'submit' }, { in: 'Log in', up: 'Create account', forgot: 'Send the link' }[way])),
      way === 'in' ? [link('New here? Create an account', to('up')), link('Forgot password', to('forgot'), true)] : link('Back to log in', to('in')), note]
    tell(said)
  }
  root.replaceChildren(h('div.login.stack', {}, h('h1', {}, 'indieTrip'), h('p.sub', {}, 'Speedometer, trips and live location'), h('div.panel.stack', {}, body), apple && !standalone && h('div.note', {}, h('b', {}, 'On iPhone, do this first'), h('p', {}, 'Tap Share, then "Add to Home Screen", and open indieTrip from there. Notifications only work that way, and the Home Screen app has its own login.')),
    h('p.sub', {}, (askJoin ? 'Your invite is waiting: log in to join. ' : '') + 'Your account holds only your name and email. Trips stay on this phone. You need the internet for this once, and stay logged in after that.')))
}

// ------------------------------------------------------------------ notifications and calls for help
let pushOn = null       // {token, endpoint, at} when this phone gets them
async function startPush(asked) {
  if (!pushable() || (Notification.permission !== 'granted' && !asked)) return
  const reg = await navigator.serviceWorker.ready, was = pushOn?.token
  const a = await address(reg, FIREBASE, pushOn); if (!account.ready) return
  const day = Date.now() - (a.told ?? 0) > 864e5; pushOn = a; live.key = a.token
  if (a.token !== was || day) { a.told = Date.now(); live.announce() }       // also once a day, so our place in a group isn't tidied away
  DB.write({ push: { ...a } }).catch(() => {})
}
function stopPush() { pushOn = null; live.key = null; DB.write({}, ['push']).catch(() => {}); navigator.serviceWorker?.getRegistration().then(r => r?.pushManager?.getSubscription()).then(s => s?.unsubscribe()).catch(() => {}) }
function quiet() { live.stopAll(); live.circles.filter(c => c.talk).forEach(c => live.talk(c.code, false)); stopPush(); live.announce(); walkie.sync(); restMode(); keepAwake() }
function pushPanel(onlyIfOff) {
  const on = !!pushOn && pushable() && Notification.permission === 'granted'
  if (on) return onlyIfOff ? null : h('div.panel', {}, toggle('Notifications', 'Walkie-talkie calls, joining and sharing, someone who has stopped, and calls for help', true, () => { stopPush(); live.announce(); draw() }))
  if (!pushable()) return h('div.note', {}, h('b', {}, 'Notifications are off'), h('p', {}, apple && !standalone ? 'On iPhone they work only in the Home Screen app: tap Share → Add to Home Screen, then open indieTrip from there.' : apple ? 'They need iOS 16.4 or newer. Update your iPhone in Settings → General → Software Update.' : "This browser doesn't support them."))
  if (Notification.permission === 'denied') return h('div.note.warn', {}, h('b', {}, 'Notifications are blocked'), h('p', {}, apple ? 'Open the iPhone Settings app → Notifications → indieTrip and allow them.' : 'Allow them for this site in your browser settings.'))
  const b = btn('Turn on', async () => { b.disabled = true; try { if (await Notification.requestPermission() === 'granted') { await startPush(true); toast('Notifications are on') } } catch { toast("Notifications couldn't be turned on. Check your connection and try again.") } draw() }, 'main')
  return h('div.panel.stack', {}, h('b', {}, 'Turn on notifications'), h('p.sub', {}, 'Walkie-talkie calls, joining and sharing, someone who has stopped, and calls for help. They arrive with the app closed too.'), b)
}
const mapLink = (p, dir) => apple ? `https://maps.apple.com/?${dir ? 'daddr' : 'q'}=${p.lat},${p.lng}` : dir ? `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}` : `https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lng}`
const readHelp = async () => { try { help = (await DB.all()).help ?? [] } catch {} if (tab === 'live') liveScreen.list?.() }
const helpCards = () => help.toSorted((a, b) => b.at - a.at).map(x => h('div.help.row', {}, h('div.grow', {}, h('b', {}, x.name + ' needs help!'), h('div.small', {}, `${x.circle} · ${U.day(x.at)}, ${U.time(x.at)}${x.lat == null ? ' · location not known' : ''}`)),
  x.lat != null && h('a.icon', { href: mapLink(x, true), target: '_blank', rel: 'noopener noreferrer', 'aria-label': 'Directions to ' + x.name }, icon('way')), iconBtn('x', 'Dismiss', () => { help = help.filter(o => o !== x); DB.write({ help }).catch(() => {}); liveScreen.list() })))
/** The live position, or a new one if that is old. */
const place = () => live.here && Date.now() - rec.live.at < 60000 ? Promise.resolve(live.here) : new Promise(ok => { if (!navigator.geolocation?.getCurrentPosition) return ok(live.here); const t = setTimeout(() => ok(live.here), 9000); navigator.geolocation.getCurrentPosition(p => { clearTimeout(t); ok({ lat: p.coords.latitude, lng: p.coords.longitude }) }, () => { clearTimeout(t); ok(live.here) }, { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 }) })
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
navigator.serviceWorker?.addEventListener('message', e => { if (!account?.ready) return; if (e.data?.help) { toast(e.data.help); beep(); readHelp() } if (e.data?.live) readHelp().then(() => { if (!document.querySelector('dialog')) go('live') }) })

// ------------------------------------------------------------------ start
let begun = false
/** Everything that waits for the login. */
function begin(first) {
  if (!account.ready) { if (begun) { rec.pause(); if (watchId != null) navigator.geolocation.clearWatch(watchId); watchId = null; gps = 'off'; document.querySelectorAll('dialog').forEach(d => d.remove()); go('speedo') } else { tabs(); draw() } return }
  if (localStorage.gps) startGps()
  begun = true; way = 'in'; go(first ?? (askJoin ? 'live' : 'speedo')); if (askJoin) { joinForm('join', askJoin); askJoin = null }
  startPush().catch(() => {}); keepAwake()
}
async function main() {
  const hash = location.hash, google = /[#&](state|id_token|error)=/.test(hash)
  askJoin = google ? null : Codes.find(decodeURIComponent(hash.slice(1).replace(/%(?![0-9a-f]{2})/gi, '')))
  if (hash) history.replaceState(null, '', location.pathname)     // neither a code nor a login should stay in the address bar
  let kv = {}
  try { await DB.open(); kv = await DB.all() } catch { DB.write = () => Promise.reject(); toast("This browser can't save data (private browsing?). Trips are lost when you close it.") }
  if (kv.data) { const t = Object.keys(kv).filter(k => k.startsWith('trip:')).map(k => kv[k]).sort((a, b) => b.startedAt - a.startedAt); data = { ...emptyData(), ...kv.data, trips: t, settings: { ...DEFAULTS, ...kv.data.settings } }; savedTrips = new Map(t.map(x => [x.id, x])) }
  help = kv.help ?? []; pushOn = kv.push ?? null
  let was = kv.account?.verified === true
  account = new Account({ key: FIREBASE.key, load: kv.account, save: u => DB.write(u ? { account: u } : {}, u ? [] : ['account']).catch(failed), on: () => { if (account.ready !== was) { was = account.ready; begin() } else if (!was) draw() } })
  live = new Live({ url: LIVE_URL, load: kv.live, save: v => DB.write({ live: JSON.parse(JSON.stringify(v)) }).catch(failed), on: () => { tabs(); if (tab === 'live' && account.ready && !document.querySelector('dialog')) liveScreen.list?.() } })
  alerts = new Alerts({ live, server: PUSH_URL, bearer: () => account.token() }); live.key = pushOn?.token ?? null; live.tell = (c, k) => account.ready && alerts.tell(c, k)
  walkie = new Walkie({ live, sound: speaker, on: walkieChanged }); walkie.alert = c => alerts.talking(c); walkie.tidy(); walkie.sync(); restMode()
  live.expire(); live.retry(); if (kv.draft) rec.restore(kv.draft)
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {})
  navigator.storage?.persist?.().catch(() => {})
  if (google) {
    const wait = JSON.parse(localStorage.google ?? 'null'); localStorage.removeItem('google'); askJoin = wait?.invite ?? null
    if (!account.ready) { $('#view').replaceChildren(h('p.sub', {}, 'Logging in…')); try { await account.googleEnd(hash, wait) } catch (e) { said = e instanceof Trouble ? e.message : 'Something went wrong. Try again.' } }
  }
  if (!begun) begin(hash === '#live' ? 'live' : null)
  if (account.ready) account.token().catch(() => {}); else if (account.user) account.checked().catch(() => {})       // notices a deleted account, or a link opened meanwhile
}
main()
