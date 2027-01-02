// Screens for sync between phones, friends' totals and trip videos.
import { U, activeVehicle } from './core.js'
import { T } from './lang.js'
import * as I from './insights.js'
import { account, btn, cloud, confirmBox, count, data, draw, field, films, go, h, icon, live, open, seg, sheet, shareFile, sync, toast, toggle, totals, turnOff } from './app.js'
import { began, pick } from './totals.js'
import { canFilm, film, record } from './film.js'
import { fileName, menu, page } from './pages.js'

const quiet = t => h('p.sub', {}, t), panel = (...k) => h('div.panel.stack', {}, ...k)

// ------------------------------------------------------------------ the copy in the account
let line = null
const on = () => !!sync?.code && !cloud.state.paused, trouble = () => sync.problem ?? cloud.problem
export const cloudSays = () => cloud.state.paused || cloud.off ? 'Off' : trouble() ?? (sync.code ? 'On' : 'Getting ready…')
const state = () => sync.busy ? sync.total ? `Syncing ${sync.done} of ${sync.total}…` : 'Checking…' : trouble() ?? (sync.state?.at ? `Up to date, ${U.day(sync.state.at)} ${U.time(sync.state.at)}` : 'Not synced yet')
/** Called when something about sync changed. */
export function syncChanged() { if (line?.isConnected && cloud) { if (line.on !== on()) draw(); else { line.textContent = T(state()); line.className = 'small ' + (trouble() ? 'amber' : 'accent') } } }
/** On again, after it was switched off on this phone or the cloud copy was deleted. */
function turnOn() {
  const go = how => cloud.turnOn(how).then(draw, () => toast('No connection. Try again.'))
  toast('Looking…'); cloud.look().then(n => {
    if (!n || cloud.blank()) return go()
    let how = 'join'; const box = h('div.stack'), show = () => box.replaceChildren(quiet(`Your account has ${count(n.trips, 'trip')}. This phone has ${count(data.trips.length, 'trip')}.`), seg([['join', 'Join both'], ['replace', "Use the account's"]], how, x => { how = x; show() }, 'What to keep'),
      h('p.small.' + (how === 'replace' ? 'amber' : 'muted'), {}, how === 'replace' ? "Trips, vehicles and costs on this phone are replaced by the account's." : 'Everything from both is kept, on all your phones.')); show()
    sheet('Turn on cloud sync', box, { ok: 'Turn on', save: () => { go(how) } })
  }, () => toast('No connection. Try again.'))
}
export function syncPage(root) {
  const able = 'CompressionStream' in window, live = on(), off = cloud.state.paused || cloud.off
  line = h('p', {}, state()); line.on = live; line.className = 'small ' + (trouble() ? 'amber' : 'accent')
  page(root, 'Cloud sync', off ? 'Off' : 'Your trips are saved in your account', panel(h('span.label', {}, 'Your account'), h('b.cut', {}, account.user?.email ?? ''), !able ? h('p.amber', {}, 'This needs iOS 16.4 or later.') : off ? [quiet(cloud.state.paused ? 'Cloud sync is off on this phone. New trips are only kept here.' : 'The cloud copy was deleted. New trips are only kept on your phones.'), btn('Turn on', turnOn, 'main')] : [line, btn('Sync now', () => cloud.link(), 'main')]),
    !off && panel(h('b', {}, 'On this phone and in your account'), h('div.counts', {}, [['Trips', 'trips'], ['Vehicles', 'vehicles'], ['Fill-ups', 'fuel'], ['Expenses', 'expenses'], ['Reminders', 'reminders'], ['Documents', 'docs'], ['Workshops', 'workshops'], ['Places', 'places'], ['Rules', 'rules'], ['Segments', 'segments']].map(([l, k]) => h('div.row', {}, h('span.grow.sub', {}, l), h('b.num', {}, String(data[k].length))))), sync.unread > 0 && h('p.small.amber', {}, `${sync.unread} in the cloud can't be read here. Update indieTrip on all your phones.`)),
    panel(h('b', {}, 'The same on every phone'), quiet('Log in with this account on another phone, Android or iPhone, and everything is there: trips, vehicles, fuel, costs, reminders, documents, rules and settings. Changes travel by themselves whenever indieTrip is open.')),
    panel(h('b', {}, 'How it is kept'), quiet('Your trips are encrypted before they leave the phone. The key is kept with your account, so logging in is all you need.')),
    panel(quiet('Not included: photos, videos and live groups. They stay on this phone.')),
    !off && panel(btn('Turn off on this phone', () => confirmBox('Turn off cloud sync here?', 'Everything stays on this phone and in your account. New trips are only kept on this phone.', 'Turn off', () => { cloud.pause(); draw() })), btn('Delete the cloud copy', () => confirmBox('Delete the cloud copy?', 'Sync stops on all your phones. What is on the phones stays there.', 'Delete', () => cloud.erase().then(() => { toast('The cloud copy is deleted'); draw() }, () => toast('No connection. Nothing was deleted.'))), 'danger')))
}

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
    : panel(quiet("Compare how far you and your friends drove this week or month. You need a group first: start a group trip or add a friend in Live."), btn('Open Live', () => go('live'), 'main', 'live')))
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
      films.keep({ trip: t.id, name: t.name, kind, file: `${fileName(t)}.${b.type.includes('mp4') ? 'mp4' : 'webm'}`, blob: b }).then(() => toast('Kept under Insights, Trip videos'), () => toast('The video could not be kept here. Share it to keep it.'))
      done.append(btn('Share', () => shareFile(`${fileName(t)}.${b.type.includes('mp4') ? 'mp4' : 'webm'}`, b.type, b), 'main', 'share'))
    }, () => { if (!stop) { bar.remove(); note.textContent = T("The video couldn't be made on this phone.") } })
  }
  const d = sheet('Make a video', h('div', {}, menu('road', 'The whole trip', 'Your route drawn from start to end, 15 seconds', () => pickOne('trip')), menu('speedo', 'Top speed moment', 'Your speedometer around the fastest point, 13 seconds', () => pickOne('top')), s.hideEnds && quiet('The first and last 500 m are left out.'))), pickOne = k => { d.close(); d.remove(); make(k) }
}
