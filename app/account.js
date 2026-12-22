// The login, over Firebase's web interface. Same rules as Account.kt in the Android app: once in, the phone stays logged in
// without a connection, and only a deleted or blocked account ends that.
const LOGIN = 'https://identitytoolkit.googleapis.com/v1/', TOKENS = 'https://securetoken.googleapis.com/v1/token'
const GONE = ['TOKEN_EXPIRED', 'USER_DISABLED', 'USER_NOT_FOUND', 'INVALID_REFRESH_TOKEN']
export class Trouble extends Error { constructor(message, code = '') { super(message); this.code = code } }
export const explain = code => ({
  EMAIL_EXISTS: 'This email already has an account. Log in instead, or use "Forgot password".',
  INVALID_EMAIL: "That doesn't look like an email address.", MISSING_EMAIL: "That doesn't look like an email address.",
  WEAK_PASSWORD: 'Choose a longer password: at least 8 characters.', PASSWORD_DOES_NOT_MEET_REQUIREMENTS: 'Choose a longer password: at least 8 characters.',
  INVALID_LOGIN_CREDENTIALS: 'The email or password is wrong. If you signed up with Google, choose "Forgot password" to get one.', INVALID_PASSWORD: 'The email or password is wrong. If you signed up with Google, choose "Forgot password" to get one.', EMAIL_NOT_FOUND: 'The email or password is wrong. If you signed up with Google, choose "Forgot password" to get one.',
  TOO_MANY_ATTEMPTS_TRY_LATER: 'Too many tries. Wait a few minutes and try again.', RESET_PASSWORD_EXCEED_LIMIT: 'Too many tries. Wait a few minutes and try again.', QUOTA_EXCEEDED: 'Too many tries. Wait a few minutes and try again.',
  USER_DISABLED: 'This account is blocked.', CREDENTIAL_TOO_OLD_LOGIN_AGAIN: 'For your safety, log out, log in again, and then delete the account.', OPERATION_NOT_ALLOWED: 'This way to log in is switched off.',
  TOKEN_EXPIRED: 'Your login has ended. Log in again.', USER_NOT_FOUND: 'Your login has ended. Log in again.', INVALID_REFRESH_TOKEN: 'Your login has ended. Log in again.', INVALID_ID_TOKEN: 'Your login has ended. Log in again.',
})[code] ?? "The login server couldn't do that. Try again in a moment." + (code ? ` (${code})` : '')

export class Account {
  /** `save` stores the user (or null); `on` is called whenever that changes. */
  constructor({ key, load, save, on = () => {}, fetch: f = (...a) => fetch(...a), now = () => Date.now() }) { Object.assign(this, { key, save, on, fetch: f, now }); this.user = load ?? null; this.id = null; this.until = 0 }
  get ready() { return this.user?.verified === true }
  put(u) { this.user = u; if (!u) { this.id = null; this.until = 0 } this.save(u); this.on() }
  async post(url, body) {
    let r, o; try { r = await this.fetch(`${url}?key=${this.key}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout?.(20000) }); o = await r.json().catch(() => ({})) } catch { throw new Trouble('No connection. Check your internet and try again.', 'OFFLINE') }
    if (r.ok) return o
    const code = String(o.error?.message ?? '').split(' ')[0]; throw new Trouble(explain(code), code)
  }
  call(what, body) { return this.post(LOGIN + what, { returnSecureToken: true, ...body }) }
  keep(id, seconds) { this.id = id; this.until = this.now() + (Number(seconds) || 3600) * 1000 - 300000 }
  async look(idToken) { const u = (await this.call('accounts:lookup', { idToken })).users?.[0]; if (!u) throw new Trouble(explain('USER_NOT_FOUND'), 'USER_NOT_FOUND'); return u }
  async enter(r, name) {
    if (!r.idToken || !r.refreshToken) throw new Trouble('The login server gave a strange answer. Try again.')
    const u = await this.look(r.idToken); this.keep(r.idToken, r.expiresIn)
    this.put({ uid: u.localId, email: u.email ?? '', name: (name ?? u.displayName ?? '').trim(), refresh: r.refreshToken, verified: u.emailVerified === true })
  }
  async signUp(name, email, password) {
    await this.enter(await this.call('accounts:signUp', { email: email.trim(), password }), name)
    try { await this.call('accounts:update', { idToken: this.id, displayName: name.trim() }) } catch {}
    await this.sendCheck()
  }
  async logIn(email, password) { await this.enter(await this.call('accounts:signInWithPassword', { email: email.trim(), password })) }

  /** Google: this page leaves for Google's and comes back to `back` with the answer behind the #. */
  async googleStart(back) {
    const r = await this.call('accounts:createAuthUri', { providerId: 'google.com', continueUri: back, customParameter: { prompt: 'select_account' } }), u = new URL(r.authUri)
    if (u.origin !== 'https://accounts.google.com') throw new Trouble('The login server gave a strange answer. Try again.')
    return { go: r.authUri, wait: { session: r.sessionId, state: u.searchParams.get('state'), back, at: this.now() } }
  }
  async googleEnd(hash, wait) {
    const a = new URLSearchParams(hash.replace(/^#/, ''))
    if (a.get('error')) throw new Trouble(a.get('error') === 'access_denied' ? 'Google login was cancelled.' : 'Google login failed. Use your email instead.')
    if (!wait || wait.state !== a.get('state') || this.now() - wait.at > 1800000) throw new Trouble('That Google login has expired. Try again.')
    await this.enter(await this.call('accounts:signInWithIdp', { requestUri: `${wait.back}?${a}`, sessionId: wait.session, returnIdpCredential: true }))
  }

  async sendCheck() { await this.call('accounts:sendOobCode', { requestType: 'VERIFY_EMAIL', idToken: await this.token() }) }
  /** Has the link in the email been opened? */
  async checked() {
    if (!this.user || !(await this.look(await this.token())).emailVerified || !this.user) return false
    this.until = 0; this.put({ ...this.user, verified: true }); return true
  }
  async forgot(email) { try { await this.call('accounts:sendOobCode', { requestType: 'PASSWORD_RESET', email: email.trim() }) } catch (e) { if (e.code !== 'EMAIL_NOT_FOUND') throw e } }

  /** Proves to a server who we are. Renewed about once an hour. */
  token() { return this.renewing ??= this.renew().finally(() => { this.renewing = null }) }
  async renew() {
    const u = this.user; if (!u) throw new Trouble('Log in first.')
    if (this.id && this.now() < this.until) return this.id
    let r; try { r = await this.post(TOKENS, { grant_type: 'refresh_token', refresh_token: u.refresh }) } catch (e) { if (GONE.includes(e.code) && this.user?.uid === u.uid) this.put(null); throw e }
    if (this.user?.uid !== u.uid) throw new Trouble('Log in first.')
    this.keep(r.id_token, r.expires_in); if (r.refresh_token && r.refresh_token !== u.refresh) this.put({ ...this.user, refresh: r.refresh_token })
    return this.id
  }
  logOut() { this.put(null) }
  async remove() { await this.call('accounts:delete', { idToken: await this.token() }); this.put(null) }
}
