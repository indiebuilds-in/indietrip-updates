import './lang/translate.js'
let words = null, now = 'en', chosen = 'auto'
/** A text of the app in the user's language. */
export const T = s => words ? words(s) : s
/** For dates. undefined: as the phone does it. */
export const locale = () => now === 'hi' ? 'hi-IN' : chosen === 'en' && /^hi/i.test(navigator.language) ? 'en-IN' : undefined
export async function useLanguage(pick) {
  chosen = pick; const want = globalThis.languageOf(pick, globalThis.navigator?.language); if (want === now) return
  if (want === 'en') words = null; else { try { const r = await fetch(`lang/${want}.txt`); if (!r.ok) throw 0; words = globalThis.translator(await r.text()) } catch { return } }
  now = want; document.documentElement.lang = want
}
