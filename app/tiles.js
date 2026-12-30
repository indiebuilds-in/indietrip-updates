// OpenStreetMap's pictures in the colours of the dashboard: dark ground, bright roads, light names.
// A plain inversion makes white roads darker than the ground, so every colour is looked at by itself.
// The Android app does the same in ui/NightTiles.kt; web/tint-cases.json is checked by both.
export const CAR = { ground: [13, 24, 64], minor: [70, 95, 170], major: [158, 181, 245], water: [12, 66, 122], park: [16, 50, 66], text: [190, 203, 240] }
export const GREY = { ground: [26, 31, 35], minor: [84, 93, 101], major: [172, 180, 187], water: [27, 64, 84], park: [30, 53, 41], text: [198, 205, 211] }
const part = x => x < 0 ? 0 : x > 1 ? 1 : x, mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]
export function tint(r, g, b, p) {
  const top = Math.max(r, g, b), shop = g > 200 && g - b < 12 && r - g > 15       // pink shopping areas would pass for a main road
  const road = shop ? 0 : 4 * (r - 242) + 1.5 * (r - b - 9) + Math.max(0, r - g - 20)
  let c = mix(p.ground, p.park, part((g - r - 5) / 25) * (g > b ? 1 : 0)); c = mix(c, p.water, part((b - r - 15) / 30) * (g > r ? 1 : 0))
  c = mix(c, p.minor, part(road / 40)); c = mix(c, p.major, part((road - 45) / 90))
  return mix(c, p.text, part((150 - top) / 90)).map(Math.round)
}
/** Changes the picture's points in place. Few colours come back again and again, so each is worked out once. */
export function tintAll(d, p) {
  const known = new Map(); let was = -1, c
  for (let i = 0; i < d.length; i += 4) { const k = d[i] << 16 | d[i + 1] << 8 | d[i + 2]; if (k !== was) { was = k; c = known.get(k); if (!c) known.set(k, c = tint(d[i], d[i + 1], d[i + 2], p)) } d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2] }
}
/** Drawn at twice the size first: the colours then change in finer steps and the edges of the roads look smooth. */
export const tintedTiles = p => {
  const Tiles = L.GridLayer.extend({ createTile(at, done) {
    const c = document.createElement('canvas'), i = new Image(); c.width = c.height = 512; i.crossOrigin = 'anonymous'
    i.onload = () => { if (!c.width) return; const x = c.getContext('2d', { willReadFrequently: true }); try { x.drawImage(i, 0, 0, 512, 512); const q = x.getImageData(0, 0, 512, 512); tintAll(q.data, p); x.putImageData(q, 0, 0); done(null, c) } catch (e) { x.clearRect(0, 0, 512, 512); done(e, c) } }
    i.onerror = () => done(new Error('tile'), c); i.src = `https://tile.openstreetmap.org/${at.z}/${at.x}/${at.y}.png`; return c
  } })
  // iPhones give pages little memory for canvases and take their time to free it, so a tile that is gone is emptied at once
  return new Tiles({ maxZoom: 19, minZoom: 2, noWrap: true, keepBuffer: 1, updateWhenIdle: false }).on('tileunload', e => { const c = e.tile; setTimeout(() => { c.width = c.height = 0 }) })
}
