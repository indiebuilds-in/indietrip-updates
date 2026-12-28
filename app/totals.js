// Friends' totals: how far everyone in a group drove this week and month. Totals.kt on Android sends and reads the same.
// Only for groups where the user turned it on. Never speeds, places or single trips.
const DAY = 86400000
/** When the week (from Monday) or month began, `back` of them ago. */
export function began(kind, back, now) { const d = new Date(now); d.setHours(0, 0, 0, 0); if (kind === 'week') d.setDate(d.getDate() - (d.getDay() + 6) % 7 - 7 * back); else { d.setDate(1); d.setMonth(d.getMonth() - back) } return d.getTime() }
/** [when it began, metres, trips, seconds] for this week, last week, this month and last month. */
export function report(name, trips, now) {
  const l = trips.filter(t => !t.imported && !t.skipStats), part = (kind, back) => { const a = began(kind, back, now), b = back ? began(kind, back - 1, now) : Infinity, m = l.filter(t => t.startedAt >= a && t.startedAt < b); return [a, Math.round(m.reduce((s, t) => s + t.distanceM, 0)), m.length, Math.round(m.reduce((s, t) => s + t.durationS, 0))] }
  return { n: name, w: [part('week', 0), part('week', 1)], m: [part('month', 0), part('month', 1)] }
}
/** Someone else's numbers for a period of ours. Their week may have begun some hours earlier or later, in another time zone. */
export function pick(r, kind, from) { const x = (kind === 'week' ? r.w : r.m)?.find(p => Array.isArray(p) && p.length === 4 && p.every(Number.isFinite) && Math.abs(p[0] - from) < 26 * 3600000); return x && { metres: Math.max(0, x[1]), trips: Math.max(0, x[2]), seconds: Math.max(0, x[3]) } }

export class Totals {
  constructor({ url, live, trips, load, save, fetch: f = (...a) => fetch(...a), now = () => Date.now() }) { Object.assign(this, { url, live, trips, persist: save, fetch: f, now }); this.mine = load?.mine ?? {}; this.drop = load?.drop ?? {}; this.busy = null }
  save() { this.persist({ mine: this.mine, drop: this.drop }) }
  shares(code) { return code in this.mine }
  set(code, on) { const c = this.live.circles.find(x => x.code === code); if (!c) return; if (on) { this.mine[code] = { me: c.me }; delete this.drop[code] } else if (this.mine[code]) { this.drop[code] = this.mine[code].me; delete this.mine[code] } this.save(); return this.run() }
  async ask(code, me, how) { const s = await this.live.seal(code), at = await s.place('totals'), r = await this.fetch(`${this.url}/g/${at}${me ? '/' + me : ''}.json`, { ...how, signal: AbortSignal.timeout?.(12000) }); if (!r.ok) throw Error(r.status); return how ? null : await r.json() }
  /** Sends what changed, and takes back what is no longer shared. Without a connection it is tried again next time. */
  run() {
    return this.busy = (this.busy ?? Promise.resolve()).then(async () => {
      for (const [code, x] of Object.entries(this.mine)) if (!this.live.circles.some(c => c.code === code)) { this.drop[code] = x.me; delete this.mine[code]; this.save() }
      for (const [code, me] of Object.entries(this.drop)) { await this.ask(code, me, { method: 'DELETE' }); if (this.drop[code] === me) { delete this.drop[code]; this.save() } }
      for (const [code, x] of Object.entries(this.mine)) {
        const t = JSON.stringify(report(this.live.name, this.trips(), this.now())); if (x.sent === t) continue
        await this.ask(code, x.me, { method: 'PUT', body: JSON.stringify({ d: await (await this.live.seal(code)).lock(t, x.me), t: { '.sv': 'timestamp' } }) })
        if (this.mine[code] === x) { x.sent = t; this.save() }       // else it was turned off meanwhile: the next run takes it back
      }
    }).catch(() => {})
  }
  /** Everyone's reports in a group, ours first. */
  async look(code) {
    const s = await this.live.seal(code), me = this.mine[code]?.me, l = [{ ...report(this.live.name, this.trips(), this.now()), me: true }]
    for (const [id, r] of Object.entries(await this.ask(code) ?? {})) if (id !== me && !this.live.blocks(code, id) && typeof r?.d === 'string' && this.now() - r.t < 70 * DAY) try { const o = JSON.parse(await s.open(r.d, id)); if (o) l.push({ ...o, n: String(o.n ?? '').slice(0, 24) || 'Friend' }) } catch {}
    return l
  }
}
