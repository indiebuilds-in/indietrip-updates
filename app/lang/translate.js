// Turns the app's English texts into another language. The words are in lang/<code>.txt, one "English|other" a line, {} for what changes ({0}, {1} where the order is another).
// The Android app reads the same file with util/Lang.kt. The service worker loads this file too, so it is a plain script.
globalThis.translator = file => {
  const exact = new Map(), loose = [], known = new Map(), signed = { test: x => /^[^a-z]{0,3}\d/i.test(x) && !/[a-z]{4}|\. /i.test(x) }
  for (const l of file.split('\n')) {
    const k = l.indexOf('|'); if (k < 1) continue; const en = l.slice(0, k), other = l.slice(k + 1)
    if (!en.includes('{}')) { exact.set(en, other); continue }
    const parts = en.split('{}'), solid = parts.join(''), letters = solid.replace(/[^a-z]/gi, '').length
    // Short patterns such as "{} days" only fit numbers, or they would change the names people gave to things.
    loose.push({ size: solid.length, key: parts.reduce((a, b) => b.length > a.length ? b : a), only: letters <= 8 && /^[{▲▼●]/.test(en), re: new RegExp('^' + parts.map(p => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('(.*?)') + '$', 's'), to: other.split(/\{\d?\}/), order: [...other.matchAll(/\{(\d?)\}/g)].map((x, i) => x[1] ? +x[1] : i) })
  }
  loose.sort((a, b) => b.size - a.size)
  const find = (s, deep) => {
    const e = exact.get(s); if (e != null) return e
    if (deep < 4) for (const p of loose) {
      if (!s.includes(p.key)) continue; const m = p.re.exec(s); if (!m) continue; const got = m.slice(1); if (got.some(x => x.includes(' · '))) continue; if (p.only && !got.every(x => signed.test(x))) continue
      return p.to.map((x, i) => x + (i < p.order.length ? go(got[p.order[i]], deep + 1) : '')).join('')
    }
    return s.includes(' · ') ? s.split(' · ').map(x => go(x, deep)).join(' · ') : s
  }
  const go = (s, deep) => { const t = s.trim(); return !t || !/[a-z]/i.test(t) ? s : s.replace(t, () => find(t, deep)) }
  return s => {
    if (typeof s !== 'string' || !/[a-z]/i.test(s)) return s
    let r = known.get(s); if (r == null) { r = go(s, 0); if (known.size > 2000) known.clear(); known.set(s, r) } return r
  }
}
/** Which language to show: what the user chose, or the phone's own. */
globalThis.languageOf = (chosen, phone) => chosen === 'hi' || (chosen !== 'en' && /^hi\b/i.test(phone ?? '')) ? 'hi' : 'en'
