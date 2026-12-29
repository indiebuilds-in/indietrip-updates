// Movement, in one place. Times and curves are the same as in style.css (--base, --large, --out) and in ui/Motion.kt of the Android app.
// Who asked the phone for less movement gets the same changes without the travel.
export const BASE = 220, LARGE = 360, OUT = 'cubic-bezier(.2,.8,.2,1)', SPRING = 'cubic-bezier(.3,1.3,.5,1)'
const calm = matchMedia('(prefers-reduced-motion: reduce)'), free = () => !calm.matches && document.visibilityState === 'visible'

/** The speed is known once a second. The hand and the digits run to it instead of jumping. */
const shown = new WeakMap(), RUN = 600
export function glide(cv, to, live, draw) {
  const was = shown.get(cv), s = { v: to, slow: was?.slow ?? 0 }; cancelAnimationFrame(was?.frame); shown.set(cv, s)
  if (!was || !live || !was.live || !free() || s.slow > 3 || Math.abs(to - was.v) < .3) { s.live = live; return draw(to) }
  const from = was.v; s.live = true; s.v = from; let begun = null, last = -99
  const step = now => {
    if (!cv.isConnected) return; begun ??= now; const k = Math.min(1, (now - begun) / RUN)
    if (k === 1 || now - last > 30) { last = now; s.v = k === 1 ? to : from + (to - from) * (1 - (1 - k) ** 3); const t = performance.now(); draw(s.v); if (performance.now() - t > 12) s.slow++ }      // a slow car screen goes back to jumping
    if (k < 1) s.frame = requestAnimationFrame(step)
  }
  s.frame = requestAnimationFrame(step)
}

/** A marker that slides to its new place. The page may be drawn again meanwhile: the new marker goes on where the old one was. */
const slides = new Map()
export const slideFrom = (key, transform) => slides.set(key, { transform, at: performance.now() })
export function slide(key, e) {
  const s = slides.get(key); if (!s) return e; const t = performance.now() - s.at
  if (t > LARGE || !free()) { slides.delete(key); return e }
  e.animate([{ transform: s.transform }, { transform: 'none' }], { duration: LARGE, easing: SPRING }).currentTime = t; return e
}

/** A new page: tabs fade in, a page inside a tab also rises a little. */
export const enter = (root, rise) => { if (free()) root.animate(rise ? [{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }] : [{ opacity: 0 }, { opacity: 1 }], { duration: BASE, easing: OUT }) }

/** The new theme opens as a circle from the button that was tapped. */
export function reveal(e, change) {
  if (!free() || !document.startViewTransition) return change()
  const r = e?.getBoundingClientRect(), x = r ? r.left + r.width / 2 : innerWidth / 2, y = r ? r.top + r.height / 2 : innerHeight / 2, far = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))
  const t = document.startViewTransition(change); t.finished.catch(() => {})
  t.ready.then(() => document.documentElement.animate({ clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${far}px at ${x}px ${y}px)`] }, { duration: LARGE, easing: OUT, pseudoElement: '::view-transition-new(root)' })).catch(() => {})
}

/** Things were taken out of a list: what is left closes the gap, and what comes in its place rises. */
export function closeGap(change) {
  const all = () => [...document.querySelectorAll('[data-row]')], was = new Map(all().map(e => [e.dataset.row, e.getBoundingClientRect().top])); change(); if (!free()) return
  const now = all(); if (!now.length) return document.querySelector('.none')?.animate([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: BASE, easing: OUT })
  for (const e of now) { const top = e.getBoundingClientRect().top, by = (was.get(e.dataset.row) ?? top) - top; if (by && top < innerHeight) e.animate([{ transform: `translateY(${by}px)` }, { transform: 'none' }], { duration: BASE, easing: OUT }) }
}
