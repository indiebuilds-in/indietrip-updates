// Screens for sync between phones, friends' totals and trip videos.
import { U, activeVehicle } from './core.js'
import { T } from './lang.js'
import * as I from './insights.js'
import { btn, confirmBox, count, data, draw, field, films, go, h, icon, live, open, seg, sheet, shareFile, sync, toast, toggle, totals, turnOff } from './app.js'
import { SyncCode } from './sync.js'
import { began, pick } from './totals.js'
import { canFilm, film, record } from './film.js'
import { fileName, menu, page } from './pages.js'

const quiet = t => h('p.sub', {}, t), panel = (...k) => h('div.panel.stack', {}, ...k)

// ------------------------------------------------------------------ sync
let line = null
const state = () => sync.busy ? sync.total ? `Syncing ${sync.done} of ${sync.total}…` : 'Checking…' : sync.problem ?? (sync.state?.at ? `Up to date, ${U.day(sync.state.at)} ${U.time(sync.state.at)}` : 'Not synced yet')
/** Called when something about sync changed. */
export function syncChanged(on) { if (line?.isConnected) { if (line.on !== on) draw(); else { line.textContent = T(state()); line.className = 'small ' + (sync.problem ? 'amber' : 'accent') } } }
const sendCode = () => { const text = sync.code; navigator.share ? navigator.share({ text }).catch(() => {}) : navigator.clipboard.writeText(text).then(() => toast('Code copied'), () => {}) }
function join() {
  const f = [], choose = code => async n => {
    if (!n.all) return toast('Nothing is stored under that code. Check it, or start a new sync.')
    let how = 'replace'; const box = h('div.stack'), show = () => box.replaceChildren(quiet(`The cloud copy has ${count(n.trips, 'trip')}. This phone has ${count(data.trips.length, 'trip')}.`), seg([['replace', "Use the cloud's"], ['join', 'Join both']], how, x => { how = x; show() }, 'What to keep'),
      h('p.small.' + (how === 'replace' && data.trips.length ? 'amber' : 'muted'), {}, how === 'replace' ? "Trips, vehicles and costs on this phone are replaced by the cloud's. Settings stay." : 'Everything from both is kept, on all your phones.')); show()
    sheet('Sync this phone', box, { ok: 'Start', save: () => { sync.start(code, how); draw() } })
  }
  sheet('Enter your sync code', h('div.stack', {}, field('Sync code', { autocapitalize: 'characters', placeholder: 'SXXX-XXXX-XXXX-XXXX' }, f), quiet('You find it on your other phone under Settings → Sync between phones.')), { ok: 'Next', save: () => { const code = SyncCode.find(f[0].value); if (!code) return "That isn't a sync code. It has 16 letters and numbers and starts with S."; toast('Looking…'); sync.look(code).then(choose(code), () => toast('No connection. Try again.')) } })
}
export function syncPage(root) {
  const able = 'CompressionStream' in window
  if (!sync.code) { line = h('p.small.amber', {}, sync.problem ?? ''); line.on = false
    return page(root, 'Sync between phones', 'Trips, vehicles, costs and places on all your phones', panel(sync.problem && line, quiet('Keep an Android phone and an iPhone the same, or have a copy ready if you lose your phone. Changes travel whenever indieTrip is open.'), able ? [btn('Start sync', () => confirmBox2(), 'main'), btn('I have a sync code', join)] : h('p.amber', {}, 'This needs iOS 16.4 or later.')),
      panel(h('b', {}, 'Only you can read it'), quiet("Everything is encrypted on your phone with your sync code. The server can't read it, and neither can we. That also means nobody can help if you lose the code and all your phones.")), panel(quiet('Not included: trip photos, settings, live groups and your login.'))) }
  line = h('p', {}, state()); line.on = true; line.className = 'small ' + (sync.problem ? 'amber' : 'accent')
  page(root, 'Sync between phones', 'Sync is on', panel(h('span.label', {}, 'Your sync code'), h('b.code.num', {}, sync.code), line, btn('Sync now', () => sync.run(), 'main'), btn('Send the code to my other phone', sendCode)),
    panel(h('b', {}, 'Keep this code safe'), quiet('Write it down somewhere. Anyone who has it can read and change your trips. On the other phone, choose "I have a sync code" on this page.')),
    panel(btn('Stop on this phone', () => confirmBox('Stop syncing here?', 'Everything stays on this phone and in the cloud. You need the code to start again.', 'Stop', () => { sync.stop(); draw() })), btn('Delete the cloud copy', () => confirmBox('Delete the cloud copy?', 'Sync stops on all your phones. What is on the phones stays there.', 'Delete', () => sync.erase().then(() => { toast('The cloud copy is deleted'); draw() }, () => toast('No connection. Nothing was deleted.'))), 'danger')))
}
function confirmBox2() { sheet('Start sync?', quiet(`An encrypted copy of your ${count(data.trips.length, 'trip')}, vehicles, costs and places is stored on our server. You can delete it at any time.`), { ok: 'Start', save: () => { sync.start(SyncCode.make()); draw() } }) }

// ------------------------------------------------------------------ friends' totals
let span = 'week0', got = {}
export function friendsPage(root) {
  const s = data.settings, kind = span.slice(0, -1), back = +span.at(-1), from = began(kind, back, Date.now()), again = () => friendsPage(root)
  const board = c => {
    const box = h('div'), fill = l => {
      const rows = l.map(r => ({ r, x: pick(r, kind, from) })).filter(x => x.x).sort((a, b) => b.x.metres - a.x.metres), top = Math.max(1, ...rows.map(x => x.x.metres))
      box.replaceChildren(...rows.map(({ r, x }) => { const bar = h('i.far' + (r.me ? '.me' : '')); bar.style.width = Math.max(1, x.metres / top * 100) + '%'; return h('div.rank', {}, h('div.row', {}, h('b.grow.cut', {}, r.me ? 'You' : r.n), h('b.num', {}, U.dist(x.metres, s))), bar, h('div.sub', {}, `${count(x.trips, 'trip')} · ${U.durShort(x.seconds)}`)) }), l.length < 2 ? quiet('Nobody else shares totals here yet.') : '')
    }
    if (got[c.code]) fill(got[c.code]); else box.append(quiet('Loading…'))
    totals.busy?.then(() => totals.look(c.code)).then(l => { got[c.code] = l; if (box.isConnected) fill(l) }, () => { if (!got[c.code] && box.isConnected) box.replaceChildren(quiet('No connection. Try again later.')) }); return box
  }
  page(root, "Friends' totals", 'How far everyone drove', live.circles.length ? [seg([['week0', 'This week'], ['week1', 'Last week'], ['month0', 'This month'], ['month1', 'Last month']], span, v => { span = v; again() }, 'Period'),
    live.circles.map(c => { const on = totals.shares(c.code); return panel(toggle(c.name, on ? 'You share your totals' : 'Turn on to share yours and see theirs', on, v => { delete got[c.code]; totals.set(c.code, v); again() }), on && board(c)) }),
    panel(quiet('Shared: your name, distance, time and number of trips for these four periods. Never your speed, places or single trips. Weeks run from Monday. It is encrypted, and only your group can read it.'))]
    : panel(quiet("Compare how far you and your friends drove this week or month. You need a group first: start a group trip or add a friend on the Live tab."), btn('Open Live', () => go('live'), 'main', 'live')))
}

// ------------------------------------------------------------------ videos
export function videoSheet(t) {
  const s = data.settings, x = I.shareable(t, s); if (!canFilm()) return toast("This browser can't make videos."); if (x.points.length < 3) return toast('Too short for a video.')
  const v = data.vehicles.find(y => y.id === t.vehicleId) ?? activeVehicle(data), about = kind => film({ t: x, title: s.hideEnds ? t.name : I.title(data, t), under: [U.day(t.startedAt), v?.name].filter(Boolean).join(' · '), s, type: v?.type, kind })
  const make = kind => {
    let stop = false; const cv = h('canvas.film'), f = about(kind), bar = h('progress', { max: 1, value: 0 }), note = h('p.sub', {}, `Recording. Takes ${Math.round(f.seconds)} seconds; keep indieTrip open.`), box = h('div.stack', {}, cv, bar, note)
    const d = sheet('Trip video', box, { stop: true }), gone = new MutationObserver(() => { if (!d.isConnected) { stop = true; gone.disconnect() } }); gone.observe(document.body, { childList: true })
    record(f, cv, p => { bar.value = p }, () => stop).then(b => {
      if (!b || stop) return; const url = URL.createObjectURL(b), done = d.querySelector('form > .row')
      box.replaceChildren(h('video.film', { src: url, controls: true, loop: true, muted: true, autoplay: true, playsInline: true })); turnOff(d, () => URL.revokeObjectURL(url))
      films.keep({ trip: t.id, name: t.name, kind, file: `${fileName(t)}.${b.type.includes('mp4') ? 'mp4' : 'webm'}`, blob: b }).then(() => toast('Kept under Stats, Trip videos'), () => toast('The video could not be kept here. Share it to keep it.'))
      done.append(btn('Share', () => shareFile(`${fileName(t)}.${b.type.includes('mp4') ? 'mp4' : 'webm'}`, b.type, b), 'main', 'share'))
    }, () => { if (!stop) { bar.remove(); note.textContent = T("The video couldn't be made on this phone.") } })
  }
  const d = sheet('Make a video', h('div', {}, menu('road', 'The whole trip', 'Your route drawn from start to end, 15 seconds', () => pickOne('trip')), menu('speedo', 'Top speed moment', 'Your speedometer around the fastest point, 13 seconds', () => pickOne('top')), s.hideEnds && quiet('The first and last 500 m are left out.'))), pickOne = k => { d.close(); d.remove(); make(k) }
}
