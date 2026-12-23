// Ties the sync to the login: whoever logs in gets the trips of that account. live/Cloud.kt on Android follows the same rules.
// The database has one entry per account, a/<uid>, that only its owner can read: {code}, the sync code, or {off: true} after the
// cloud copy was deleted. A code there can't be changed into another one, so two phones that start at once end up with the same.
import { SyncCode } from './sync.js'
export class Denied extends Error {}
const OFFLINE = 'No connection. Sync tries again later.', NOT_READY = "Cloud sync isn't switched on on the server yet. Everything is safe on this phone."

export class Cloud {
  /** `load`/`save` keep {uid, paused}: whose data is on this phone. `swap(from, to)` puts one account's data away and gets the other's.
   *  `blank()`: nothing on this phone that would be missed. */
  constructor({ url, account, sync, load, save, swap, blank, on = () => {}, fetch: f = (...a) => fetch(...a) }) { Object.assign(this, { url, account, sync, persist: save, swap, blank, on, fetch: f }); this.state = load ?? { uid: null, paused: false }; this.problem = null; this.off = false; this.busy = null }
  get uid() { return this.account.ready ? this.account.user.uid : null }
  save(o) { this.state = { ...this.state, ...o }; this.persist(this.state); this.on() }
  /** Someone has logged in. Afterwards this phone shows their data and nobody else's. Needs no connection. */
  async enter() {
    const uid = this.uid; if (!uid || this.state.uid === uid) return
    this.problem = null; this.off = false
    if (this.state.uid) await this.swap(this.state.uid, uid); else this.save({ uid })
  }
  async ask(uid, how) {
    const r = await this.fetch(`${this.url}/a/${uid}.json?auth=${await this.account.token()}${how ? '&print=silent' : ''}`, { ...how, signal: AbortSignal.timeout?.(20000) })
    if (r.status === 401 || r.status === 403) throw new Denied('not allowed'); if (!r.ok) throw Error('server answered ' + r.status); return how ? null : await r.json()
  }
  put(uid, o) { return this.ask(uid, o ? { method: 'PUT', body: JSON.stringify(o) } : { method: 'DELETE' }) }
  /** The account's code. The first phone makes it, or gives the one it already used. */
  async code(uid) {
    const now = await this.ask(uid); if (now?.off) return null; if (now?.code) return now.code
    const mine = this.sync.code ?? SyncCode.make()
    try { await this.put(uid, { code: mine }); return mine } catch (e) { if (!(e instanceof Denied)) throw e; const o = await this.ask(uid); if (!o?.code) throw e; return o.code }      // another phone was quicker
  }
  /** Finds the account's copy and syncs with it. Quietly does nothing when that is switched off. */
  link() { const uid = this.uid; return this.busy ??= this.work().finally(() => { this.busy = null; this.on() }).then(() => { if (this.uid && this.uid !== uid) return this.link() }) }
  async work() {
    const uid = this.uid; if (!uid || this.state.uid !== uid || this.state.paused) return
    let code; try { code = await this.code(uid) } catch (e) { this.problem = e instanceof Denied ? NOT_READY : OFFLINE; if (this.sync.code) await this.sync.run(); return }
    if (this.uid !== uid || this.state.uid !== uid || this.state.paused) return
    this.problem = null; this.off = !code
    if (!code) { if (this.sync.code) this.sync.stop() } else if (this.sync.code === code) await this.sync.run(); else await this.sync.start(code, this.blank() ? 'replace' : 'join')
  }
  /** What the account has in the cloud, or null for nothing. */
  async look() { const o = await this.ask(this.uid); if (!o?.code) return null; const n = await this.sync.look(o.code); return n.all ? n : null }
  /** Switches it on again on this phone. */
  async turnOn(how) {
    const uid = this.uid, o = await this.ask(uid); let code = o?.code; if (!code) { code = SyncCode.make(); await this.put(uid, { code }) }
    this.problem = null; this.off = false; this.save({ paused: false }); await this.sync.start(code, how ?? (this.blank() ? 'replace' : 'join'))
  }
  /** This phone stops. The cloud and the other phones keep everything. */
  pause() { this.sync.stop(); this.save({ paused: true }) }
  /** Deletes the cloud copy. The account remembers that, so no other phone fills it again. */
  async erase(gone = false) {
    const uid = this.uid, o = await this.ask(uid), code = o?.code ?? this.sync.code; await this.put(uid, { off: true })
    if (code) try { await this.sync.erase(code) } catch (e) { await this.put(uid, { code }).catch(() => {}); throw e }
    if (gone) await this.put(uid, null); this.off = true; this.on()
  }
  /** Before the account itself is deleted. */
  async leave() { try { await this.erase(true) } catch (e) { if (!(e instanceof Denied)) throw e } }
}
