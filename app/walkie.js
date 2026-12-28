// The walkie-talkie: speech codec, pieces, sending and hearing. Same as Voice.kt and Walkie.kt in the Android app.
export const SAMPLES = 960, RATE = 8000, RING = 64, MAX_MS = 30000
const IDX = [-1, -1, -1, -1, 2, 4, 6, 8]
const STEPS = [7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 21, 23, 25, 28, 31, 34, 37, 41, 45, 50, 55, 60, 66, 73, 80, 88, 97, 107, 118, 130, 143, 157, 173, 190, 209, 230, 253, 279, 307, 337, 371, 408, 449, 494, 544, 598, 658, 724, 796, 876, 963, 1060, 1166, 1282, 1411, 1552, 1707, 1878, 2066, 2272, 2499, 2749, 3024, 3327, 3660, 4026, 4428, 4871, 5358, 5894, 6484, 7132, 7845, 8630, 9493, 10442, 11487, 12635, 13899, 15289, 16818, 18500, 20350, 22385, 24623, 27086, 29794, 32767]
const move = (st, code) => {
  const s = STEPS[st.step]; let d = s >> 3
  if (code & 4) d += s; if (code & 2) d += s >> 1; if (code & 1) d += s >> 2
  st.value = Math.max(-32768, Math.min(32767, code & 8 ? st.value - d : st.value + d)); st.step = Math.max(0, Math.min(88, st.step + IDX[code & 7]))
}
export function encode(pcm, st) {
  const out = new Uint8Array((pcm.length + 1) >> 1)
  for (let i = 0; i < pcm.length; i++) {
    let d = pcm[i] - st.value, code = 0, s = STEPS[st.step]; if (d < 0) { code = 8; d = -d }
    if (d >= s) { code |= 4; d -= s } s >>= 1; if (d >= s) { code |= 2; d -= s } s >>= 1; if (d >= s) code |= 1
    move(st, code); out[i >> 1] |= code << (i & 1 ? 4 : 0)
  }
  return out
}
export function decode(b, st) { const out = new Int16Array(b.length * 2); for (let i = 0; i < out.length; i++) { move(st, i & 1 ? b[i >> 1] >> 4 : b[i >> 1] & 15); out[i] = st.value } return out }

export function pack(talk, seq, last, name, pcm, st) {
  const n = new TextEncoder().encode(name.slice(0, 24)), { value, step } = st, a = encode(pcm, st), b = new Uint8Array(12 + n.length + a.length), v = new DataView(b.buffer)
  b[0] = 1; v.setInt32(1, talk); v.setUint16(5, seq); b[7] = last ? 1 : 0; v.setInt16(8, value); b[10] = step; b[11] = n.length; b.set(n, 12); b.set(a, 12 + n.length); return b
}
export function unpack(b) {
  if (!b || b.length < 12 || b[0] !== 1 || 12 + b[11] > b.length) return null
  const v = new DataView(b.buffer, b.byteOffset); return { talk: v.getInt32(1), seq: v.getUint16(5), last: !!(b[7] & 1), name: new TextDecoder().decode(b.subarray(12, 12 + b[11])), pcm: decode(b.subarray(12 + b[11]), { value: v.getInt16(8), step: Math.min(88, b[10]) }) }
}

const place = (me, n) => me.slice(0, 12) + (n % RING).toString(16).padStart(4, '0')
const pause = ms => new Promise(r => setTimeout(r, ms))
/**
 * `live` is the Live object. `sound` is {record(got) -> Promise<stop()>, begin(), play(pcm), end(), left()}: `stop` hands over what is left first.
 * `on` is called when `air` changes: {mine, hearing, who, ready, since, problem}.
 */
export class Walkie {
  constructor({ live, sound, on, wipeAfter = 8000, silence = 3000 }) { Object.assign(this, { live, sound, on, wipeAfter, silence }); this.air = {}; this.ears = new Map(); this.slot = 0; this.wipes = {}; this.current = null; this.later = [] }
  set(a) { this.air = a; this.on() }
  get enabled() { return this.live.circles.some(c => c.talk) }

  // ---------------------------------------------------------------- hearing
  sync(again = false) {
    const want = this.live.circles.filter(c => c.talk)
    for (const [k, e] of this.ears) if (again || !want.some(c => c.code === k)) { e.src?.close(); clearTimeout(e.timer); this.ears.delete(k) }
    want.forEach(c => this.ears.has(c.code) || this.listen(c))
    if (this.air.mine && !want.some(c => c.code === this.air.mine)) this.release()
  }
  async listen(c) {
    const ear = {}; this.ears.set(c.code, ear); const s = await this.live.seal(c.code), mine = c.me.slice(0, 12)
    const open = () => {
      if (this.ears.get(c.code) !== ear) return
      const src = ear.src = new this.live.Source(`${this.live.url}/g/${s.voice}.json`); let turn = Promise.resolve()
      const hear = e => { turn = turn.then(async () => {
        let o; try { o = JSON.parse(e.data) } catch { return }
        if (!o?.data || (e.type === 'put' && o.path === '/')) return           // what was said before we listened
        const recs = o.path === '/' ? Object.entries(o.data) : [[o.path.slice(1), o.data]]
        const got = (await Promise.all(recs.map(async ([id, r]) => { if (id.length !== 16 || id.startsWith(mine) || this.live.blocks(c.code, id.slice(0, 12)) || typeof r?.d !== 'string') return null; const p = unpack(await s.openBytes(r.d, id)); return p && { ...p, code: c.code, from: id.slice(0, 12) } }))).filter(Boolean)
        got.sort((a, b) => a.talk - b.talk || a.seq - b.seq).forEach(p => this.heard(p))
      }).catch(() => {}) }
      src.addEventListener('put', hear); src.addEventListener('patch', hear)
      src.onerror = () => { if (src.readyState === 2) ear.timer = setTimeout(open, 4000) }
    }
    open()
  }
  /** One talk at a time. A second person who starts meanwhile is heard right after. */
  heard(p) {
    const n = this.current
    if (n) { if (n.from === p.from && n.talk === p.talk) this.say(p); else if (this.later.length < 600) this.later.push(p); return }
    if (this.air.mine || this.live.blocks(p.code, p.from)) return
    this.current = { from: p.from, talk: p.talk, seq: -1 }; this.sound.begin(); this.set({ hearing: p.code, who: p.name || 'Someone' }); this.say(p)
  }
  say(p) {
    const n = this.current; if (p.seq > n.seq) { n.seq = p.seq; this.sound.play(p.pcm) }     // a repeated request isn't heard twice
    clearTimeout(n.timer); if (p.last) this.over(); else n.timer = setTimeout(() => this.over(), this.silence)
  }
  over() {
    const n = this.current; clearTimeout(n.timer); this.sound.end()
    // Shown until it has been heard, not just received.
    n.talk = null; n.timer = setTimeout(() => { this.current = null; if (this.air.hearing) this.set({}); const l = this.later; this.later = []; l.forEach(p => this.heard(p)) }, this.sound.left() * 1000)
  }

  // ---------------------------------------------------------------- talking
  async press(code) {
    const c = this.live.circles.find(x => x.code === code && x.talk); if (!c || this.air.mine || this.air.hearing) return
    const mine = {}; this.mine = mine; this.set({ mine: code, ready: false }); this.alert?.(c); clearTimeout(this.wipes[code])
    const talk = crypto.getRandomValues(new Int32Array(1))[0], st = { value: 0, step: 0 }, queue = []; let seq = 0, held = null, wake = () => {}, done = false
    const put = (pcm, last) => { queue.push([place(c.me, this.slot++), pack(talk, seq++, last, this.live.name, pcm, st)]); wake() }
    let stop; const sending = this.send(c, queue, () => done, () => new Promise(r => { wake = r }))
    try {
      stop = await this.sound.record(pcm => { if (!done) { if (held) put(held, false); held = pcm } })
      if (this.mine === mine) { this.set({ mine: code, ready: true, since: Date.now() }); await new Promise(r => { mine.end = r; mine.timer = setTimeout(r, MAX_MS) }) }
    } catch (e) { this.set({ problem: e?.name === 'NotAllowedError' ? 'Allow the microphone for this site to talk. You can still listen.' : "The microphone couldn't be used. Is a call or another app using it?" }) }
    clearTimeout(mine.timer); if (this.mine === mine) { this.mine = null; if (this.air.mine) this.set({}) }
    await stop?.(); if (seq || held) put(held ?? new Int16Array(0), true); done = true; wake()
    if (!await sending) this.set({ ...this.air, problem: "No connection. They didn't hear all of that." })
    if (seq) this.wipe(c)
  }
  release() { const m = this.mine; if (!m) return; this.mine = null; this.set({}); m.end?.() }
  /** Whatever is ready goes in one request; a slow connection simply gets bigger ones. */
  async send(c, queue, done, more) {
    const s = await this.live.seal(c.code); let fails = 0
    while (true) {
      if (!queue.length) { if (done()) return true; await more(); if (!done()) await pause(360); continue }
      const some = queue.slice(0, 24), body = {}
      for (const [id, b] of some) body[id] = { d: await s.lockBytes(b, id), t: { '.sv': 'timestamp' } }
      try { await this.patch(s, body); queue.splice(0, some.length); fails = 0 } catch { if (++fails === 3) return false; await pause(400 * fails) }
    }
  }
  async patch(s, body) { const r = await this.live.fetch(`${this.live.url}/g/${s.voice}.json?print=silent`, { method: 'PATCH', body: JSON.stringify(body), signal: AbortSignal.timeout?.(10000) }); if (!r.ok) throw Error(r.status) }
  /** Takes our speech off the server again. If that fails, it is tried when the app next starts. */
  wipe(c, after = this.wipeAfter) {
    c.said = true; this.live.save(); clearTimeout(this.wipes[c.code])
    this.wipes[c.code] = setTimeout(async () => { try { await this.patch(await this.live.seal(c.code), Object.fromEntries(Array.from({ length: RING }, (_, i) => [place(c.me, i), null]))); c.said = false; this.live.save() } catch {} }, after)
  }
  tidy() { this.live.circles.filter(c => c.said).forEach(c => this.wipe(c, 0)) }
}
