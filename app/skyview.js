// Weather, air and breaks on the screen: the line on the Speedo tab, the signs and the few letters on the dashboard. What they mean is in sky.js.
import { U } from './core.js'
import { data, h, icon, stat, store } from './app.js'
import { colors } from './gauge.js'
import { T } from './lang.js'
import { Rest, Weather, aqi, chance, look, nextSun, scaleOf, warnings } from './sky.js'

let weather = null, opened = false
export const driving = new Rest()
export const startSky = (load, save) => { weather = new Weather({ load, save, get: async u => {
  const c = new AbortController(), t = setTimeout(() => c.abort(), 15000)
  try { const r = await fetch(u, { signal: c.signal, referrerPolicy: 'no-referrer' }); if (!r.ok) throw Object.assign(Error('weather'), { status: r.status }); return await r.json() } finally { clearTimeout(t) }
} }) }
export const askSky = live => { if (data.settings.weather && document.visibilityState === 'visible') weather?.check(live.lat, live.lng) }
export const clearSky = () => weather?.clear()

/** What is known now, for the numbers. */
export const skyNow = () => { const on = weather && data.settings.weather; return { sky: on ? weather.sky : null, air: on ? weather.air : null, driven: driving.driven(Date.now()) } }
/** What to look out for: [id, words, colour]. `said`: the one the dashboard shows in words. */
export function signs() {
  const s = data.settings, { sky, air } = skyNow(), now = Date.now(), all = warnings(sky, air, scaleOf(s), now, v => U.spd(v, s)); if (driving.due(now)) all.push(['rest', 'Two hours at the wheel. Time for a break', 'amber'])
  return { all, said: weather?.words(all) ?? null }
}
export const signOf = said => ([id, words, col]) => said === id ? h('span.worded.' + col, {}, icon(id), h('span', {}, words)) : h('span.' + col, { role: 'img', 'aria-label': words }, icon(id))

/** Weather in one line; a tap opens the rest. */
export function paintSky(box) {
  const s = data.settings, { sky, air } = skyNow(), now = Date.now(), a = aqi(air, scaleOf(s)), warn = signs().all, sun = nextSun(sky, now), rain = chance(sky, now)
  const key = JSON.stringify([sky, air, warn, opened, s, rain, sun]); if (box.dataset.key === key) return; box.dataset.key = key
  const [word, pic] = sky ? look(sky.code, sky.day) : ['Air quality', 'air'], t = sky && U.temp(sky.temp, s), cell = (l, v, u = '') => v != null && stat(l, v, u), fast = (l, v) => v != null && stat(l, Math.round(U.speed(v, s)), U.speedUnit(s)), round = v => v == null ? null : Math.round(v), metric = s.units === 'metric'
  box.replaceChildren(...[(sky || a) && h('button.skyline', { type: 'button', 'aria-expanded': String(opened), onclick: () => { opened = !opened; paintSky(box) } }, icon(pic), t && h('b.num', { translate: 'no' }, t[0] + '°'), h('span.grow.cut', {}, word), a && h('span.aqi.' + a.color, {}, h('b.num', { translate: 'no' }, 'AQI ' + a.text), h('span.cut', {}, a.word))),
    ...warn.map(([id, words, col]) => h('div.warnline.' + col, {}, icon(id), h('span', {}, words))),
    opened && (sky || a) && h('div.grid', {}, sky && [cell('Feels like', sky.feels == null ? null : U.temp(sky.feels, s)[0], t[1]), cell('Rain chance', rain, '%'), cell('Humidity', round(sky.humidity), '%'), fast('Wind', sky.wind), fast('Gusts', sky.gust), cell('Visibility', sky.seeing == null ? null : +(sky.seeing / (metric ? 1000 : 1609.344)).toFixed(sky.seeing < 10000 ? 1 : 0), metric ? 'km' : 'mi'), cell('UV index', round(sky.uv)), sun && cell(sun[0], U.time(sun[1]))],
      air && [cell('PM2.5', round(air.pm25), 'µg/m³'), cell('PM10', round(air.pm10), 'µg/m³')]),
    opened && a && h('p.sub', {}, air.place ? `Air quality measured at ${air.place}, ${air.km} km from you, at ${U.time(air.at)}. It is an average of the last 24 hours, as India's index works.` : 'The ~ means an estimate: no measuring station near you answered. The real air can be much worse.'),
    opened && air?.place && h('p.sub', {}, h('a', { href: 'https://www.data.gov.in/resource/real-time-air-quality-index-various-locations', target: '_blank', rel: 'noopener', translate: 'no' }, 'Air quality data by CPCB, data.gov.in')),
    opened && (sky || a) && h('p.sub', {}, h('a', { href: 'https://open-meteo.com/', target: '_blank', rel: 'noopener', translate: 'no' }, 'Weather data by Open-Meteo.com'), weather.at && h('span.num', {}, ' · ' + U.time(weather.at)))].filter(Boolean))
}
/** Temperature and air in a few letters. */
export function skyShort(ink) {
  const s = data.settings, { sky, air } = skyNow(), a = aqi(air, scaleOf(s)), c = ink ?? colors(), q = a && h('b.num', { translate: 'no' }, 'AQI ' + a.text); if (q && a.color !== 'green') q.style.color = c[a.color]
  if (q) q.title = T(a.word); return [sky && icon(look(sky.code, sky.day)[1]), sky && h('b.num', { translate: 'no' }, U.temp(sky.temp, s)[0] + '°'), q].filter(Boolean)
}
