// What the dashboard and the Speedo tab can show: fuel that is left, warning lights and numbers. The Android app has the same in ui/Dash.kt.
import { U } from './core.js'
import { aqi, chance, nextSun, scaleOf } from './sky.js'
import { hasGas, left, onGas } from './fuel.js'
export const LOW = 12
export const statNames = [['distance', 'Distance'], ['time', 'Time'], ['avg', 'Average'], ['max', 'Top speed'], ['alt', 'Altitude'], ['alerts', 'Alerts'], ['moving', 'Moving'], ['climb', 'Climb'], ['heading', 'Direction'], ['g', 'Acceleration'], ['clock', 'Clock'], ['odo', 'Odometer'], ['fuel', 'Fuel left'], ['range', 'Range'], ['temp', 'Outside temperature'], ['aqi', 'Air quality'], ['wind', 'Wind'], ['rain', 'Rain chance'], ['sun', 'Sunset'], ['drive', 'Since a break']]

/** `now`: the tank it runs on, `other`: the second one, `two`: it runs on CNG and petrol. `km`: the odometer now, with the trip that is being recorded. */
export function tanksOf(d, v, km) {
  if (!v) return { gas: false, two: false, now: null, other: null }
  const fills = d.fuel.filter(f => f.vehicleId === v.id), gas = onGas(v, fills), two = hasGas(v, fills), of = kg => { const l = left(fills, v, km, kg); return l && { percent: Math.min(100, Math.round(l.amount / l.tank * 100)), km: l.km, kg } }
  return { gas, two, now: of(gas), other: two ? of(!gas) : null }
}
export const tankOf = (d, v, km) => tanksOf(d, v, km).now

export const LAMPS = [['fuel', 'Low fuel', 'amber', 'fuel'], ['limit', 'Over the speed limit', 'red', 'speedo'], ['service', 'Service is due', 'amber', 'tool'], ['papers', 'A document runs out', 'amber', 'note'], ['gps', 'No GPS', 'amber', 'nogps'], ['rec', 'Recording', 'red', 'rec']]
export function lampsOn(d, v, km, { over, gps, recording }, now = Date.now()) {
  const on = new Set(), of = l => l.filter(x => x.vehicleId === v?.id)
  if ((tankOf(d, v, km)?.percent ?? 100) <= LOW) on.add('fuel'); if (over) on.add('limit'); if (gps !== 'ok') on.add('gps'); if (recording) on.add('rec')
  if (of(d.reminders).some(r => !r.done && ((r.dueDate && r.dueDate <= now + 7 * 864e5) || (r.dueOdometerKm != null && r.dueOdometerKm <= km + 500)))) on.add('service')
  if (of(d.docs).some(x => x.expires && x.expires <= now + 30 * 864e5)) on.add('papers')
  return on
}

/** [label, value, unit, colour name] for one number, or null when there is no such number. `r`: what the recorder says now. */
export function speedoStat(id, r, d, v, km, now = Date.now()) {
  const s = d.settings, avg = r.moving > 0 ? r.distance / r.moving * 3.6 : 0, pair = t => { const i = t.lastIndexOf(' '); return i < 0 ? [t, ''] : [t.slice(0, i), t.slice(i + 1)] }, tank = () => tankOf(d, v, km)
  switch (id) {
    case 'distance': return ['Distance', U.distVal(r.distance, s).toFixed(2), U.distUnit(s)]
    case 'time': return ['Time', U.dur(r.elapsed)]
    case 'avg': return ['Avg', Math.round(U.speed(avg, s)), U.speedUnit(s)]
    case 'max': return ['Max', Math.round(U.speed(r.max, s)), U.speedUnit(s), ['green', 'accent', 'amber', 'red'][U.zone(r.max, s.speedLimitKmh)]]
    case 'alt': return ['Altitude', ...(r.alt == null ? ['—'] : pair(U.alt(r.alt, s)))]
    case 'alerts': return ['Alerts', r.alerts, '', r.alerts ? 'red' : null]
    case 'moving': return ['Moving', U.dur(r.moving)]
    case 'climb': return ['Climb', ...pair(U.alt(r.climb ?? 0, s))]
    case 'heading': return ['Direction', r.heading == null ? '—' : U.compass(r.heading), r.heading == null ? '' : Math.round(r.heading) % 360 + '°']
    case 'g': return ['Acceleration', (r.g < 0 ? '−' : '+') + Math.abs(r.g ?? 0).toFixed(2), 'g']
    case 'clock': return ['Clock', U.time(now)]
    case 'odo': return ['Odometer', ...(v ? pair(U.odo(km, s)) : ['—'])]
    case 'fuel': { const t = tank(); return ['Fuel left', t ? '~' + t.percent : '—', t ? '%' : '', t && t.percent <= LOW ? 'amber' : null] }
    case 'range': { const t = tank(); return ['Range', t?.km != null ? '~' + Math.round(U.distVal(t.km * 1000, s)) : '—', U.distUnit(s)] }
    case 'temp': return ['Outside', ...(r.sky ? U.temp(r.sky.temp, s) : ['—', ''])]
    case 'aqi': { const a = aqi(r.air, scaleOf(s)); return ['Air quality', a?.value ?? '—', '', a && a.color !== 'green' ? a.color : null] }
    case 'wind': return ['Wind', r.sky?.wind == null ? '—' : Math.round(U.speed(r.sky.wind, s)), U.speedUnit(s)]
    case 'rain': { const c = chance(r.sky, now); return ['Rain chance', c ?? '—', c == null ? '' : '%'] }
    case 'sun': { const n = nextSun(r.sky, now); return [n?.[0] ?? 'Sunset', n ? U.time(n[1]) : '—'] }
    case 'drive': { const m = r.driven == null ? null : Math.floor(r.driven / 60000); return ['Since a break', m == null ? '—' : `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`, m == null ? '' : 'h', m >= 120 ? 'amber' : null] }
  }
  return null
}
