// The Garage: the vehicle at a glance, and the pages for fuel, expenses and service. pages.js has the smaller pages (documents, costs, workshops, names).
import { U, activeVehicle, id } from './core.js'
import * as I from './insights.js'
import { changed, isKg, left, mileage, nextType, since } from './fuel.js'
import { LOW, tanksOf } from './cluster.js'
import * as dash from './dash.js'
import { note } from './news.js'
import * as pages from './pages.js'
import { btn, confirmBox, count, data, day, draw, field, fromDay, go, h, head, icon, iconBtn, number, open, photos, runKm, seg, set, sheet, stat, store, toast, toggle, turnOff } from './app.js'

/** A stop at a petrol pump that still has to be written down. */
export const fill = { at: null }
const NUM = { inputMode: 'decimal' }, MI = 1.609344, DAY = 864e5
const car = () => activeVehicle(data), mine = k => data[k].filter(x => x.vehicleId === car()?.id), byDate = (a, b) => b.date - a.date, cap = x => x[0].toUpperCase() + x.slice(1)
const km = x => U.metric(data.settings) ? x : x * MI, shown = x => Math.round(U.metric(data.settings) ? x : x / MI), money = v => U.money(v, data.settings), exact = v => U.money(v, { ...data.settings, currencyDecimals: 2 }), odo = x => U.odo(x, data.settings)
const total = (l, f) => l.reduce((a, x) => a + f(x), 0), unit = f => isKg(f.fuelType) ? 'kg' : 'L'
const put = (k, nu, n) => d => { d[k] = nu ? [...d[k], n] : d[k].map(x => x.id === n.id ? n : x) }, drop = (k, o) => () => store.update(d => { d[k] = d[k].filter(x => x.id !== o.id) })
/** Asks before something is deleted: there is no way back. */
const sure = (what, act) => () => confirmBox(`Delete this ${what}?`, "It can't be brought back after this.", 'Delete', act)

// ------------------------------------------------------------------ kinds of expenses
/** What is stored, what it is called, its colour and icon. The stored words are the same in the Android app. */
export const CATS = [['service', 'Maintenance', 'var(--amber)', 'tool'], ['repair', 'Repairs', 'var(--red)', 'tool'], ['insurance', 'Insurance', 'var(--blue)', 'lock'], ['parking', 'Parking', 'var(--green)', 'mark'], ['tolls', 'Toll', 'var(--silver)', 'road'], ['accessories', 'Accessories', 'var(--violet)', 'box'], ['other', 'Other', 'var(--faint)', 'note']]
const FUEL = ['fuel', 'Fuel', 'var(--lime)', 'fuel'], catOf = k => k === 'fuel' ? FUEL : CATS.find(c => c[0] === k) ?? [k, cap(k || 'other'), 'var(--faint)', 'note']
export const catName = k => catOf(k)[1]
const isService = e => e.category === 'service' || e.category === 'repair'
/** Fill-ups and expenses in one list. */
const spent = (fuel, exp) => [...fuel.map(o => ({ k: 'fuel', o, date: o.date, amount: o.totalCost })), ...exp.map(o => ({ k: o.category, o, date: o.date, amount: o.amount }))].sort(byDate)
const shares = l => [FUEL[0], ...new Set(l.map(x => x.k))].filter((k, i, a) => a.indexOf(k) === i).map(k => [k, total(l.filter(x => x.k === k), x => x.amount)]).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1])
function shareBar(l) {
  const s = shares(l); if (!s.length) return null
  return [h('div.shares', { 'aria-hidden': 'true' }, s.map(([k, v]) => { const i = h('i', { bg: catOf(k)[2] }); i.style.flex = `${v} 1 0`; return i })), h('div.legend', {}, s.map(([k, v]) => h('span', {}, h('i', { bg: catOf(k)[2] }), h('span.muted', {}, catName(k)), h('b.num', {}, money(v)))))]
}
/** With two fuels, what is sold by the litre is blue, as on its gauge. */
const pic = (k, o) => { const p = h('span.pic', {}, icon(catOf(k)[3])); p.style.color = k !== 'fuel' ? catOf(k)[2] : o && !isKg(o.fuelType) && mine('fuel').some(f => isKg(f.fuelType)) ? 'var(--blue)' : 'var(--accent)'; return p }

// ------------------------------------------------------------------ forms
export function editVehicle(o) {
  const s = data.settings, nu = !o; o ??= { id: id(), name: '', type: 'car', plate: null, odometerKm: 0, tankL: null, tankKg: null, perL: null, perKg: null, gauge: null, levelL: null, levelKg: null, onPetrol: false, tags: [] }
  const gal = U.metric(s) ? 1 : 3.78541, tank = (i, was, per) => { const x = number(i); return !x ? null : was && Math.abs(x - +(was / per).toFixed(1)) < .001 ? was : x * per }, small = x => x ? String(+x.toFixed(1)) : ''
  const f = [], type = h('select', {}, [['car', 'Car'], ['motorcycle', 'Motorcycle'], ['bicycle', 'Bicycle'], ['truck', 'Truck']].map(([a, b]) => h('option', { value: a, selected: a === o.type }, b)))
  sheet(nu ? 'Add vehicle' : 'Edit vehicle', h('div.stack', {}, field('Name', { value: o.name, maxLength: 40 }, f), h('label.field', {}, 'Type', type), field('Plate (optional)', { value: o.plate ?? '', maxLength: 20 }, f), field(`Odometer (${U.distUnit(s)})`, { ...NUM, value: o.odometerKm ? shown(o.odometerKm) : '' }, f),
    h('div.row.top', {}, field(`Fuel tank (${U.metric(s) ? 'L' : 'gal'})`, { ...NUM, value: small(o.tankL / gal) }, f), field('CNG cylinder (kg)', { ...NUM, value: small(o.tankKg) }, f)), h('p.sub', {}, 'Optional. With the tank size, indieTrip can work out how much fuel is left.')), {
    save: () => store.update(d => {
      const at = number(f[2]), n = { ...o, name: f[0].value.trim() || 'My vehicle', type: type.value, plate: f[1].value.trim() || null, odometerKm: at == null ? 0 : at === shown(o.odometerKm) ? o.odometerKm : km(at), tankL: tank(f[3], o.tankL, gal), tankKg: tank(f[4], o.tankKg, 1) }
      if (nu) { d.vehicles.push(n); d.settings.activeVehicleId = n.id } else { const l = d.fuel.filter(x => x.vehicleId === o.id); d.vehicles = d.vehicles.map(x => x.id === o.id ? changed(o, l, n, l, o.odometerKm + runKm(o.id)) : x) }
    }),
    del: !nu && data.vehicles.length > 1 ? () => confirmBox(`Delete ${o.name}?`, 'Its trips stay in your list.', 'Delete', () => store.update(d => { d.vehicles = d.vehicles.filter(x => x.id !== o.id); d.docs = d.docs.filter(x => x.vehicleId !== o.id); if (d.settings.activeVehicleId === o.id) d.settings.activeVehicleId = d.vehicles[0].id })) : null })
}
/** `at`: a stop at a petrol pump. */
function editFuel(o, at) {
  const s = data.settings, v = car(), nu = !o, before = mine('fuel').sort(byDate)[0], run = runKm(v.id), f = []
  o ??= { id: id(), vehicleId: v.id, date: at?.at ?? Date.now(), odometerKm: v.odometerKm + run, liters: 0, totalCost: 0, full: true, station: at?.name || null, fuelType: at?.cng ? 'CNG' : nextType(v, mine('fuel')), paidWith: before?.paidWith ?? null }
  let fullTank = o.full
  const parts = [field('Date', { type: 'date', value: day(o.date) }, f), field(`Odometer (${U.distUnit(s)})`, { ...NUM, value: shown(o.odometerKm) }, f), field('Litres', { ...NUM, value: o.liters || '' }, f), field(`Total (${s.currency})`, { ...NUM, value: o.totalCost || '' }, f), pages.suggest('Station (optional)', o.station, [...mine('fuel').sort(byDate).map(x => x.station), ...pages.usual('station')], f, { maxLength: 40 }), pages.suggest('Fuel (optional)', o.fuelType, pages.usual('fuel'), f), pages.suggest('Paid with (optional)', o.paidWith, pages.usual('pay'), f)]
  const each = h('p.sub', { hidden: true }), label = parts[2].firstChild, words = () => { const kg = isKg(f[5].value), l = number(f[2]), c = number(f[3]); label.textContent = pages.say(kg ? 'Kilograms' : 'Litres'); each.hidden = !(l > 0 && c > 0); each.textContent = each.hidden ? '' : pages.say(`${exact(c / l)} per ${kg ? 'kg' : 'litre'}`) }
  const [date, odoIn, litres, sum, station, fuelType, paid] = parts, body = h('div.stack', { oninput: words, onclick: () => setTimeout(words) }, date, odoIn, fuelType, litres, sum, each, station, paid, toggle('Filled to full', 'Needed for accurate mileage', fullTank, x => { fullTank = x })); words()
  sheet(nu ? 'Log fill-up' : 'Edit fill-up', body, {
    save: () => {
      const l = number(f[2]), read = number(f[1]); if (!l) return isKg(f[5].value) ? 'Enter how many kilograms you filled.' : 'Enter how many litres you filled.'; if (read == null) return 'Enter the odometer reading.'
      store.update(d => {
        const k = read === shown(o.odometerKm) ? o.odometerKm : km(read), was = mine('fuel'), i = d.vehicles.findIndex(x => x.id === v.id); d.vehicles[i] = changed(v, was, d.vehicles[i], [...was, { fuelType: f[5].value.trim() }], v.odometerKm + run)
        put('fuel', nu, { ...o, date: fromDay(f[0].value, o.date), odometerKm: k, liters: l, totalCost: number(f[3]) ?? 0, full: fullTank, station: f[4].value.trim() || null, fuelType: f[5].value.trim() || null, paidWith: f[6].value.trim() || null })(d)
        const c = d.vehicles.find(x => x.id === v.id); if (k - run > c.odometerKm) c.odometerKm = k - run
      })
    }, del: nu ? null : sure('fill-up', drop('fuel', o)) })
}
/** `kind`: what a new expense starts as. A service also has the odometer, the workshop and pictures of the invoice. */
function editExpense(o, kind = 'other') {
  const s = data.settings, v = car(), nu = !o, run = runKm(v.id); o ??= { id: id(), vehicleId: v.id, date: Date.now(), category: kind, amount: 0, note: null, paidWith: null, workshopId: null, ...(kind === 'service' && { odometerKm: v.odometerKm + run }) }
  const f = [], shop = h('select', {}, [['', 'None'], ...data.workshops.map(w => [w.id, w.name])].map(([a, b]) => h('option', { value: a, selected: a === (o.workshopId ?? '') }, b))), kinds = CATS.some(c => c[0] === o.category) ? CATS : [...CATS, catOf(o.category)], cat = h('select', { onchange: () => show() }, kinds.map(c => h('option', { value: c[0], selected: c[0] === o.category }, c[1])))
  const was = o.photos ?? [], added = []; let pics = [...was], saved = false
  const strip = h('div'), paint = () => Promise.all(pics.map(async n => [n, await photos.url(n)])).then(l => strip.replaceChildren(h('span.label', {}, 'Invoice'), h('div.scroll.in.photos', {}, l.filter(x => x[1]).map(([n, u]) => h('button', { type: 'button', 'aria-label': 'Remove this picture', onclick: () => confirmBox('Remove this picture?', 'It is taken off when you save.', 'Remove', () => { pics = pics.filter(x => x !== n); paint() }) }, h('img', { src: u, alt: 'Invoice' }))),
    h('button', { type: 'button', onclick: () => photos.pick(async l => { for (const x of l.slice(0, 5)) { const n = await photos.add(x); if (n) { pics.push(n); added.push(n) } else toast("This picture couldn't be added.") } paint(); if (!d.isConnected) photos.drop(added) }) }, icon('camera'), 'Add')), h('p.sub', {}, "Pictures stay on this phone. They aren't in backups or on your other phones.")))
  const main = [h('label.field', {}, 'Category', cat), field(`Amount (${s.currency})`, { ...NUM, value: o.amount || '' }, f), field('Date', { type: 'date', value: day(o.date) }, f), field('Note (optional)', { value: o.note ?? '', maxLength: 80, placeholder: kind === 'service' ? 'Oil and filter' : '' }, f)], paid = pages.suggest('Paid with (optional)', o.paidWith, pages.usual('pay'), f), read = field(`Odometer (${U.distUnit(s)}, optional)`, { ...NUM, value: o.odometerKm == null ? '' : shown(o.odometerKm) }, f)
  const show = () => { read.hidden = !isService({ category: cat.value }) }; show(); paint()
  const title = kind === 'service' && nu ? 'Log service' : nu ? 'Add expense' : 'Edit expense'
  const d = sheet(title, h('div.stack', {}, main, read, data.workshops.length > 0 && h('label.field', {}, 'Workshop', shop), paid, strip), {
    save: () => {
      const a = number(f[0]); if (!a) return 'Enter the amount.'
      const at = read.hidden ? null : number(f[4]), n = { ...o, category: cat.value, amount: a, date: fromDay(f[1].value, o.date), note: f[2].value.trim() || null, paidWith: f[3].value.trim() || null, workshopId: shop.value || null }
      delete n.odometerKm; delete n.photos; if (at != null) n.odometerKm = o.odometerKm != null && at === shown(o.odometerKm) ? o.odometerKm : km(at); if (pics.length) n.photos = pics
      saved = true; store.update(d => { put('expenses', nu, n)(d); const c = d.vehicles.find(x => x.id === o.vehicleId); if (c && n.odometerKm != null && n.odometerKm - run > c.odometerKm) c.odometerKm = n.odometerKm - run }); photos.drop([...was, ...added])
    }, del: nu ? null : sure('expense', () => { drop('expenses', o)(); photos.drop([...was, ...added]) }) })
  turnOff(d, () => { if (!saved) photos.drop(added) })
}
function editReminder(o) {
  const s = data.settings, nu = !o; o ??= { id: id(), vehicleId: car().id, title: '', dueDate: null, dueOdometerKm: null, done: false }; const f = []
  sheet(nu ? 'Add reminder' : 'Edit reminder', h('div.stack', {}, field('What', { value: o.title, maxLength: 60, placeholder: 'Oil change' }, f), field('Due date (optional)', { type: 'date', value: o.dueDate ? day(o.dueDate) : '' }, f), field(`Due at odometer (${U.distUnit(s)}, optional)`, { ...NUM, value: o.dueOdometerKm == null ? '' : shown(o.dueOdometerKm) }, f)), {
    save: () => { const k = number(f[2]); store.update(put('reminders', nu, { ...o, title: f[0].value.trim() || 'Service', dueDate: fromDay(f[1].value, null), dueOdometerKm: k == null ? null : km(k) })) }, del: nu ? null : sure('reminder', drop('reminders', o)) })
}

// ------------------------------------------------------------------ looking at one entry
const fact = (t, v, cls = '') => h('div' + cls, {}, h('span', {}, t), h('b', {}, v))
function details(title, rows, edit, del, more) {
  sheet(title, h('div', {}, h('div', {}, rows.filter(r => r[1] != null && r[1] !== '').map(([t, v]) => h('div.line', {}, h('span.grow.muted', {}, t), h('b.num', {}, v)))), more), { ok: 'Edit', cancel: 'Close', save: () => { setTimeout(edit) }, del })
}
const perOf = (fuel, f) => { const m = since(fuel, f); return m && U.economy(m.km, m.amount, data.settings, m.kg).join(' ') }
function viewFuel(f) {
  const per = perOf(mine('fuel'), f)
  details(f.fuelType ?? 'Fuel', [['Amount paid', money(f.totalCost)], ['Quantity', `${f.liters.toFixed(1)} ${unit(f)}`], ['Price', f.totalCost > 0 ? `${exact(f.totalCost / f.liters)} per ${isKg(f.fuelType) ? 'kg' : 'litre'}` : null], ['Date', U.date(f.date)], ['Odometer', odo(f.odometerKm)], ['Station', f.station], ['Mileage', per || (f.full ? 'From the next full tank on' : 'Not worked out')], ['Tank', f.full ? 'Filled to full' : 'Partly filled'], ['Paid with', f.paidWith]], () => editFuel(f), sure('fill-up', drop('fuel', f)))
}
function viewExpense(e) {
  const w = data.workshops.find(x => x.id === e.workshopId), box = h('div')
  if (e.photos?.length) Promise.all(e.photos.map(n => photos.url(n))).then(l => box.replaceChildren(h('span.label.gap', {}, 'Invoice'), ...l.filter(Boolean).map(u => h('img.photo', { src: u, alt: 'Invoice' }))))
  details(e.note || catName(e.category), [['Category', catName(e.category)], ['Amount paid', money(e.amount)], ['Date', U.date(e.date)], ['Odometer', e.odometerKm == null ? null : odo(e.odometerKm)], ['Workshop', w?.name], ['Paid with', e.paidWith]], () => editExpense(e), sure('expense', () => { drop('expenses', e)(); photos.drop(e.photos ?? []) }), [w?.phone && h('a.btn.gap', { href: 'tel:' + w.phone.replace(/[^\d+*#]/g, '') }, 'Call ' + w.name), box])
}
const choices = (title, view, edit, del) => { const d = sheet(title, h('div', {}, [['search', 'View', view], ['edit', 'Edit', edit], ['bin', 'Delete', del]].map(([i, t, act]) => pages.menu(i, t, '', () => { d.close(); d.remove(); act() }))), { cancel: 'Close' }); return d }

// ------------------------------------------------------------------ reminders
const kmNow = v => v.odometerKm + runKm(v.id)
/** How urgent a reminder is: what is left of the distance or the time, whichever ends first. */
function dueOf(r, v) {
  const says = [], left = []
  if (r.dueOdometerKm != null) { const x = r.dueOdometerKm - kmNow(v); left.push(x / 500); says.push(x >= 0 ? `${odo(x)} left` : `${odo(-x)} over`) }
  if (r.dueDate) { const n = I.dayNo(r.dueDate) - I.dayNo(Date.now()); left.push(n / 7); says.push(n > 0 ? `${count(n, 'day')} left` : n === 0 ? 'today' : `${count(-n, 'day')} over`) }
  return { rank: Math.min(...left, 999), soon: left.some(x => x <= 1), now: left.some(x => x <= 0), says: says.join(' · ') }
}

/** What is due or runs out, for every vehicle; Dues.kt has the same. The key changes with the date or the distance, the stage grows as it comes closer. */
export const dues = () => data.vehicles.flatMap(v => {
  const of = data.vehicles.length > 1 ? v.name + ' · ' : ''
  return [...data.reminders.filter(r => r.vehicleId === v.id && !r.done).map(r => { const x = dueOf(r, v); return { key: `${r.id}/${r.dueDate}/${r.dueOdometerKm}`, stage: x.now ? 2 : x.soon ? 1 : 0, title: (x.now ? 'Due now: ' : 'Due soon: ') + r.title, text: of + x.says, to: 'garage/service/' + v.id } }),
    ...data.docs.filter(o => o.vehicleId === v.id && o.expires).map(o => { const n = I.dayNo(o.expires) - I.dayNo(Date.now()); return { key: `${o.id}/${o.expires}`, stage: n <= 0 ? 3 : n <= 7 ? 2 : n <= 30 ? 1 : 0, title: o.kind, text: of + pages.docState(o.expires), to: 'garage/vehicle/' + v.id } })]
})
/** Tells once about everything that came closer. A web app can only look while it is open: at the start, when it is opened again, and after a trip. */
export function tellDue() {
  if (!data.settings.dueNotes) return
  let told; try { told = JSON.parse(localStorage.dues ?? '{}') } catch { told = {} }
  for (const x of dues()) { if (!x.stage) delete told[x.key]; else if (x.stage > (told[x.key] ?? 0)) { told[x.key] = x.stage; note('due', x.title, x.text, { to: x.to }) } }
  localStorage.dues = JSON.stringify(told)
}

// ------------------------------------------------------------------ the vehicle at a glance
function gauges(v, t) {
  const s = data.settings, l = mine('fuel'), gal = U.metric(s) ? 1 : 3.78541, last = [...l].sort(byDate)[0]
  const of = kg => { const x = left(l, v, kmNow(v), kg); return x && { ...x, share: Math.min(1, x.amount / x.tank) } }, kinds = t.two ? [true, false] : [t.gas], known = kinds.map(kg => [kg, of(kg)])
  if (!known.some(x => x[1])) return pages.menu('fuel', 'Fuel level', 'Set what the gauge shows', dash.fuelSheet)
  const col = (kg, x) => {
    const bar = h('i', { bg: !x || x.share * 100 <= LOW ? 'var(--amber)' : kg ? 'var(--f2)' : 'var(--blue)' }), n = y => +(kg ? y : y / gal).toFixed(1); bar.style.width = (x ? x.share * 100 : 0) + '%'
    return h('span', {}, h('span.row.between', {}, h('b', {}, t.two ? kg ? 'CNG' : 'Petrol' : last?.fuelType ?? 'Fuel'), t.two && kg === t.gas ? h('span.inuse', {}, 'In use') : h('span.sub.num', {}, x ? `~${Math.round(x.share * 100)}%` : '')), h('span.progress', {}, bar), h('span.sub', {}, x ? [`~${n(x.amount)} of ${n(x.tank)} ${kg ? 'kg' : U.metric(s) ? 'L' : 'gal'}`, x.km != null && kg === t.gas && `~${U.dist(x.km * 1000, s)}`].filter(Boolean).join(' · ') : 'Not set yet'))
  }
  return h('button.gauges', { type: 'button', 'aria-label': 'Set the fuel level', onclick: dash.fuelSheet }, known.map(x => col(...x)))
}
/** What a kilometre costs in fuel: the usual price over the mileage. */
function fuelCost(m, fuel) {
  const paid = fuel.filter(f => isKg(f.fuelType) === m.kg && f.totalCost > 0 && f.liters > 0); if (!paid.length || !m.km) return null
  return total(paid, f => f.totalCost) / total(paid, f => f.liters) * m.amount / U.distVal(m.km * 1000, data.settings)
}
export function garage(root) {
  const s = data.settings, v = car()
  if (fill.at && v) { const x = fill.at; fill.at = null; setTimeout(() => editFuel(null, x)) }
  const chips = h('div.scroll', {}, data.vehicles.map(x => h('button.chip' + (x.id === v?.id ? '.on' : ''), { type: 'button', 'aria-pressed': String(x.id === v?.id), onclick: () => set({ activeVehicleId: x.id }) }, x.name)), h('button.chip', { type: 'button', onclick: () => editVehicle() }, icon('plus'), 'Add'))
  if (!v) return root.replaceChildren(head('Garage', 'Fuel, costs and service'), chips)
  const fuel = mine('fuel'), exp = mine('expenses'), eco = pages.economy(fuel), kinds = mileage(fuel)
  if (pages.inGarage()) return pages.garagePage(root, eco)
  const t = tanksOf(data, v, kmNow(v)), n = Date.now(), all = spent(fuel, exp), within = r => all.filter(x => x.date >= r[0] && x.date < r[1]), month = within(I.period('month', 0, n)), sum = l => total(l, x => x.amount), bike = v.type === 'bicycle'
  const due = mine('reminders').filter(r => !r.done && dueOf(r, v).soon), driven = I.sum(I.within(I.counted(data.trips), I.period('month', 0, n)).filter(x => x.vehicleId === v.id)).distanceM
  const act = (ic, label, fn, main) => h('button' + (main ? '.main' : ''), { type: 'button', onclick: fn }, icon(ic), label)
  const hero = h('div.panel.car', {}, h('div.row', {}, h('div.grow', {}, h('b.name', {}, v.name), h('div.sub', {}, [cap(v.type), v.plate].filter(Boolean).join(' · '))), iconBtn('edit', 'Edit vehicle', () => editVehicle(v))), h('span.label', {}, 'Odometer'), h('div.num.odo', {}, ...(x => [x[0] + ' ', h('small', {}, x[1])])(odo(v.odometerKm).split(' '))),
    !bike && gauges(v, t), !bike && t.two && h('div.gap', {}, h('span.label', {}, 'Running on'), seg([[true, 'CNG'], [false, 'Petrol']], t.gas, x => { if (x !== t.gas) dash.runOn(x) }, 'Running on'), h('p.sub', {}, 'Change this when you flip the switch of your kit. Only the fuel in use goes down.')))
  const warn = (text, to) => h('button.note.warn.row', { type: 'button', onclick: () => open(to) }, icon('bell'), h('span.grow', {}, text))
  const costs = kinds.map(m => [m, fuelCost(m, fuel)]).filter(x => x[1])
  root.replaceChildren(head('Garage', 'Fuel, costs and service'), chips, h('div.cols.wide2', {}, h('div', {}, ...[hero,
    h('div.quick', {}, !bike && act('fuel', 'Log fuel', () => editFuel(), true), act('plus', 'Add expense', () => editExpense()), act('tool', 'Log service', () => editExpense(null, 'service'))),
    ...data.docs.filter(x => x.vehicleId === v.id && x.expires && x.expires <= n + 30 * DAY).map(x => { const w = pages.docState(x.expires); return warn(`${x.kind}: ${w[0].toLowerCase()}${w.slice(1)}`, 'vehicle') }), due.length > 0 && warn('Due soon: ' + due.map(r => r.title).join(', '), 'service')].filter(Boolean)),
  h('div.right', {}, ...[h('button.panel', { type: 'button', onclick: () => open('expenses') }, h('div.row', {}, h('div.grow', {}, h('span.label', {}, 'This month'), h('div.num.sum', {}, money(sum(month)))), h('div', {}, h('span.label', {}, 'This year'), h('div.num', {}, money(sum(within(I.period('year', 0, n)))))), icon('next')), shareBar(month) ?? h('p.sub.gap', {}, 'Nothing spent this month yet')),
    h('div.grid.two', {}, !bike && eco.map(e => stat(...e)), costs.map(([m, c]) => stat(kinds.length === 1 ? 'Fuel cost' : m.kg ? 'CNG cost' : 'Petrol cost', exact(c), 'per ' + U.distUnit(s))), stat('Driven this month', ...U.dist(driven, s).split(' '))), kinds.some(m => m.shared) && h('p.sub', {}, 'This vehicle uses two fuels. How far it went on each is an estimate.'),
    h('div.row.title', {}, h('h2.grow', {}, 'Recent activity'), all.length > 5 && h('button.accent', { type: 'button', onclick: () => open('expenses') }, h('b', {}, 'See all'))), h('div.panel', {}, all.length ? all.slice(0, 5).map(row) : h('p.sub', {}, 'Fill-ups, services and other costs show up here.'))].filter(Boolean)), h('div', {}, h('div.panel', {}, !bike && pages.menu('fuel', 'Fuel', fuel.length ? count(fuel.length, 'fill-up') : 'No fill-ups yet', () => open('fuellog')), pages.menu('note', 'Expenses', exp.length ? count(exp.length, 'expense') : 'No expenses yet', () => open('expenses')), pages.menu('tool', 'Service', 'History, workshops and reminders', () => open('service')), pages.menu('garage', 'Vehicle page', 'Last parked, documents, totals', () => open('vehicle')), pages.menu('stats', 'Costs', 'By month, year and kind', () => open('costs'))))))
}
/** One line in a list of everything that was paid. */
const row = x => { const o = x.o, f = x.k === 'fuel', shop = !f && data.workshops.find(w => w.id === o.workshopId)?.name; return h('button.menu', { type: 'button', onclick: () => f ? viewFuel(o) : viewExpense(o) }, pic(x.k, o), h('span.grow', {}, h('div.cut', {}, f ? `${o.liters.toFixed(1)} ${unit(o)}${o.fuelType ? ' ' + o.fuelType : ''}` : o.note || catName(x.k)), h('div.sub.cut', {}, [U.date(x.date), f ? o.station : o.note && catName(x.k), shop].filter(Boolean).join(' · '))), h('b.num', {}, money(x.amount))) }

// ------------------------------------------------------------------ fuel
const roomy = matchMedia('(orientation:landscape) and (min-width:900px)'); roomy.addEventListener('change', () => { if (pages.inGarage() === 'fuellog') draw() })
const KINDS = [['month', 'Month'], ['year', 'Year'], ['all', 'All time']], again = f => v => { f(v); draw() }
let fKind = 'month', fAgo = 0, fType = 'all', big = false
const order = l => big ? l.sort((a, b) => (b.amount ?? b.totalCost) - (a.amount ?? a.totalCost)) : l.sort(byDate), sorting = () => h('div.gap', {}, seg([[false, 'Newest first'], [true, 'Biggest first']], big, again(v => { big = v }), 'Order'))
const chipRow = (l, cur, pick) => h('div.scroll', { role: 'group' }, l.map(([k, t]) => h('button.chip' + (k === cur ? '.on' : ''), { type: 'button', 'aria-pressed': String(k === cur), onclick: () => pick(k) }, t)))
/** Nothing to show, and the way to what there is. */
const none = (text, some, wider) => h('div.panel.stack', {}, h('p.muted', {}, text), some && btn('Show everything', wider, 'plain'))
export function fuelPage(root) {
  const s = data.settings, all = mine('fuel'), types = [...new Set(all.map(f => f.fuelType ?? 'Fuel'))]; if (fType !== 'all' && !types.includes(fType)) fType = 'all'
  const r = I.period(fKind, fAgo, Date.now()), l = order(all.filter(f => f.date >= r[0] && f.date < r[1] && (fType === 'all' || (f.fuelType ?? 'Fuel') === fType))), amount = kg => total(l.filter(f => isKg(f.fuelType) === kg), f => f.liters), sums = [[true, 'CNG', 'kg'], [false, (l => l.length === 1 ? l[0] : 'Litres')(types.filter(t => !isKg(t))), 'L']].map(([kg, t, u]) => [t, amount(kg), u]).filter(x => x[1] > 0)
  const card = f => h('div.panel.fillup', {}, h('div.row', {}, h('button.row.grow', { type: 'button', onclick: () => viewFuel(f) }, pic('fuel', f), h('span.grow', {}, h('b.cut', {}, f.fuelType ?? 'Fuel'), h('div.sub.cut', {}, f.station ?? 'No station')), h('span.paid', {}, h('b.num', {}, money(f.totalCost)), h('div.sub', {}, U.date(f.date)))), h('button.icon.more', { type: 'button', 'aria-label': 'More', onclick: () => choices(`${f.fuelType ?? 'Fuel'} · ${U.date(f.date)}`, () => viewFuel(f), () => editFuel(f), sure('fill-up', drop('fuel', f))) }, icon('more'))),
    h('div.facts', {}, fact('Quantity', `${f.liters.toFixed(1)} ${unit(f)}`), fact('Odometer', odo(f.odometerKm)), fact('Mileage', perOf(all, f) || (f.full ? '—' : 'Partly filled'))))
  const table = () => h('div.panel', {}, h('table.rows', {}, h('thead', {}, h('tr', {}, ['Date', 'Fuel', 'Station', 'Quantity', 'Odometer', 'Mileage'].map(x => h('th', {}, x)), h('th.end', {}, 'Paid'))), h('tbody', {}, l.map(f => h('tr', { onclick: () => viewFuel(f) }, h('td', {}, h('button', { type: 'button' }, U.date(f.date))), [f.fuelType ?? 'Fuel', f.station ?? '—', `${f.liters.toFixed(1)} ${unit(f)}`, odo(f.odometerKm), perOf(all, f) || (f.full ? '—' : 'Partly filled')].map(x => h('td', {}, x)), h('td.end', {}, money(f.totalCost)))))))
  pages.page(root, 'Fuel', car().name, h('div.gap', {}, btn('Log fill-up', () => editFuel(), 'main', 'fuel')), types.length > 1 && chipRow([['all', 'All fuels'], ...types.map(t => [t, t])], fType, again(v => { fType = v })), pages.periodBar(KINDS, fKind, fAgo, pages.periodName(fKind, r), again(k => { fKind = k; fAgo = 0 }), again(k => { fAgo = k })),
    l.length > 0 && h('div.panel', {}, h('div.facts.bare', {}, fact('Spent', money(total(l, f => f.totalCost)), '.big'), sums.map(([t, x, u]) => fact(t, `${x.toFixed(1)} ${u}`, '.big')), sums.length < 2 && fact('Fill-ups', String(l.length), '.big'))), all.length > 0 && h('div.grid.two', {}, pages.economy(all).map(e => stat(...e))), mileage(all).some(m => m.shared) && h('p.sub', {}, 'This vehicle uses two fuels. How far it went on each is an estimate.'),
    l.length > 1 && sorting(), l.length ? roomy.matches ? h('div.wide2', {}, table()) : l.map(card) : none(all.length ? 'No fill-ups here.' : 'No fill-ups yet', all.length > 0, () => { fKind = 'all'; fType = 'all'; draw() }))
}

// ------------------------------------------------------------------ expenses
let eKind = 'month', eAgo = 0, eCat = 'all'
export function expensePage(root) {
  const all = spent(mine('fuel'), mine('expenses')), r = I.period(eKind, eAgo, Date.now()), here = all.filter(x => x.date >= r[0] && x.date < r[1]), cats = [FUEL[0], ...CATS.map(c => c[0]), ...all.map(x => x.k)].filter((k, i, a) => a.indexOf(k) === i && all.some(x => x.k === k)); if (eCat !== 'all' && !cats.includes(eCat)) eCat = 'all'
  const l = order(here.filter(x => eCat === 'all' || x.k === eCat)), was = eKind === 'all' ? 0 : total(all.filter(x => { const p = I.period(eKind, eAgo + 1, Date.now()); return x.date >= p[0] && x.date < p[1] && (eCat === 'all' || x.k === eCat) }), x => x.amount), diff = total(l, x => x.amount) - was
  pages.page(root, 'Expenses', car().name, h('div.gap', {}, btn('Add expense', () => editExpense(null, eCat === 'all' || eCat === 'fuel' ? 'other' : eCat), 'main', 'plus')), pages.periodBar(KINDS, eKind, eAgo, pages.periodName(eKind, r), again(k => { eKind = k; eAgo = 0 }), again(k => { eAgo = k })), cats.length > 1 && chipRow([['all', 'All'], ...cats.map(k => [k, catName(k)])], eCat, again(v => { eCat = v })),
    l.length > 0 && h('div.panel', {}, h('span.label', {}, 'Spent'), h('div.num.sum', {}, money(total(l, x => x.amount))), was > 0 && h('p.sub', {}, `${money(Math.abs(diff))} ${diff >= 0 ? 'more' : 'less'} than the ${eKind} before`), shareBar(l)),
    l.length > 1 && sorting(), l.length ? h('div.panel', {}, l.map(row)) : none(all.length ? 'No expenses here.' : 'No expenses yet', all.length > 0, () => { eKind = 'all'; eCat = 'all'; draw() }))
}

// ------------------------------------------------------------------ service
export function servicePage(root) {
  const v = car(), rem = mine('reminders').map(r => ({ r, due: dueOf(r, v) })).sort((a, b) => a.due.rank - b.due.rank), todo = rem.filter(x => !x.r.done), done = rem.filter(x => x.r.done), past = mine('expenses').filter(isService).sort(byDate), last = past.find(e => e.odometerKm != null)?.odometerKm
  const tick = r => h('input.switch', { type: 'checkbox', checked: r.done, 'aria-label': 'Done: ' + r.title, onchange: e => store.update(d => { d.reminders = d.reminders.map(x => x.id === r.id ? { ...x, done: e.target.checked } : x) }) })
  const next = ({ r, due }) => { const from = last != null && r.dueOdometerKm != null && last < r.dueOdometerKm ? last : null, bar = h('i', { bg: due.soon ? 'var(--amber)' : 'var(--f2)' }); if (from != null) bar.style.width = Math.max(0, Math.min(100, (kmNow(v) - from) / (r.dueOdometerKm - from) * 100)) + '%'
    return h('div.panel', {}, h('div.row', {}, h('button.grow', { type: 'button', onclick: () => editReminder(r) }, h('b', {}, r.title), h('div.sub', {}, [r.dueDate && 'by ' + U.date(r.dueDate), r.dueOdometerKm != null && 'at ' + odo(r.dueOdometerKm)].filter(Boolean).join(' or ')), due.says && h('div.small' + (due.soon ? '.amber' : '.muted'), {}, due.says)), tick(r)), from != null && h('div.progress', {}, bar)) }
  const card = e => { const w = data.workshops.find(x => x.id === e.workshopId); return h('div.panel.fillup', {}, h('div.row', {}, h('button.row.grow', { type: 'button', onclick: () => viewExpense(e) }, pic(e.category), h('span.grow', {}, h('b.cut', {}, e.note || catName(e.category)), h('div.sub.cut', {}, w?.name ?? 'No workshop')), h('b.num.paid', {}, money(e.amount))), h('button.icon.more', { type: 'button', 'aria-label': 'More', onclick: () => choices(e.note || catName(e.category), () => viewExpense(e), () => editExpense(e), sure('expense', () => { drop('expenses', e)(); photos.drop(e.photos ?? []) })) }, icon('more'))),
    h('div.facts', {}, fact('Date', U.date(e.date)), fact('Odometer', e.odometerKm == null ? '—' : odo(e.odometerKm)), fact('Invoice', e.photos?.length ? count(e.photos.length, 'picture') : '—'))) }
  pages.page(root, 'Service', v.name, h('div.row.gap', {}, btn('Log service', () => editExpense(null, 'service'), 'main', 'tool'), btn('Add reminder', () => editReminder())), h('div.row.title', {}, h('h2.grow', {}, 'Next service')), todo.length ? todo.map(next) : h('div.panel.muted', {}, 'No service reminders'),
    h('div.row.title', {}, h('h2.grow', {}, 'History'), past.length > 0 && h('span.muted', {}, money(total(past, e => e.amount)))), past.length ? past.map(card) : h('div.panel.muted', {}, 'No services yet. Log one to keep its cost, odometer and invoice.'),
    done.length > 0 && [h('div.row.title', {}, h('h2.grow', {}, 'Done')), done.map(({ r }) => h('div.panel.row', {}, h('button.grow.muted', { type: 'button', onclick: () => editReminder(r) }, r.title), tick(r)))], h('div.panel', {}, pages.menu('tool', 'Workshops', data.workshops.map(w => w.name).join(', ') || 'Names and phone numbers', () => open('workshops'))))
}

// ------------------------------------------------------------------ all vehicles, from More
export function vehiclesPage(root) {
  pages.page(root, 'Vehicles', 'Tap one to change it', h('div.gap', {}, btn('Add vehicle', () => editVehicle(), 'main', 'plus')), h('div.panel', {}, data.vehicles.map(x => pages.menu('garage', x.name, [cap(x.type), x.plate, odo(x.odometerKm), x.id === car()?.id && 'chosen now'].filter(Boolean).join(' · '), () => editVehicle(x)))), h('div', {}, btn('Open the Garage', () => go('garage'), 'plain')))
}
