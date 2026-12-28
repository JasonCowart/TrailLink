// The shape of the land: height tiles for the 3D map, for offline saves and for climb charts.
// Source: Mapterhorn (free, also to save offline; US heights from USGS 3DEP). Each pixel's color is a height ("terrarium").
import { TILE_CACHE, type Box } from './offline.ts';
import { lonLatToTile } from './maps.ts';

export const HILL_TILES = 'https://tiles.mapterhorn.com/{z}/{x}/{y}.webp';
/** Zoom 12 of these 512-pixel tiles is a height every 50 feet or so. The app uses the same detail online and offline. */
export const HILL_MAXZOOM = 12, HILL_MINZOOM = 8, HILL_SIZE = 512;
export const HILL_CREDIT = 'Heights: <a href="https://mapterhorn.com/attribution" target="_blank" rel="noopener">Mapterhorn</a>, USGS 3DEP';
const urlOf = (z: number, x: number, y: number) => HILL_TILES.replace('{z}', String(z)).replace('{x}', String(x)).replace('{y}', String(y));

/** Every height tile touching the boxes, once. About 50 for 10 miles around you (3 to 7 MB). */
export function hillTiles(boxes: Box[]): string[] {
  const out = new Set<string>();
  for (const b of boxes) for (let z = HILL_MINZOOM; z <= HILL_MAXZOOM; z++) {
    const [x0, y0] = lonLatToTile(b.w, b.n, z), [x1, y1] = lonLatToTile(b.e, b.s, z);
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) out.add(urlOf(z, x, y));
  }
  return [...out];
}
/** Are the hills here on this phone already (saved, or looked at before)? */
export async function hillsSaved(lon: number, lat: number): Promise<boolean> {
  try { const [x, y] = lonLatToTile(lon, lat, HILL_MAXZOOM); return !!await (await caches.open(TILE_CACHE)).match(urlOf(HILL_MAXZOOM, x, y)); } catch { return false; }
}

/** Where a point falls in its tile, in pixels. */
export function hillPixel(lon: number, lat: number, z = HILL_MAXZOOM): { x: number; y: number; px: number; py: number } {
  const n = 2 ** z, r = lat * Math.PI / 180, X = (lon + 180) / 360 * n, Y = (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * n;
  return { x: Math.floor(X), y: Math.floor(Y), px: (X - Math.floor(X)) * HILL_SIZE, py: (Y - Math.floor(Y)) * HILL_SIZE };
}
/** Meters from a tile's pixels, blended between the four nearest. */
export function heightIn(d: ArrayLike<number>, px: number, py: number, size = HILL_SIZE): number {
  const x = Math.max(0, Math.min(size - 1, px - 0.5)), y = Math.max(0, Math.min(size - 1, py - 0.5)), x0 = Math.floor(x), y0 = Math.floor(y), x1 = Math.min(size - 1, x0 + 1), y1 = Math.min(size - 1, y0 + 1);
  const at = (i: number, j: number) => { const k = (j * size + i) * 4; return d[k] * 256 + d[k + 1] + d[k + 2] / 256 - 32768; };
  const fx = x - x0, fy = y - y0;
  return (at(x0, y0) * (1 - fx) + at(x1, y0) * fx) * (1 - fy) + (at(x0, y1) * (1 - fx) + at(x1, y1) * fx) * fy;
}
const open = new Map<string, Promise<Uint8ClampedArray | null>>();
function pixels(x: number, y: number): Promise<Uint8ClampedArray | null> {
  const url = urlOf(HILL_MAXZOOM, x, y); let p = open.get(url);
  if (!p) {
    p = (async () => {
      const hit = await caches.open(TILE_CACHE).then(c => c.match(url)).catch(() => undefined), res = hit ?? await fetch(url, { signal: AbortSignal.timeout(20000) });
      if (!res.ok) return null;
      const img = await createImageBitmap(await res.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
      const c = document.createElement('canvas'); c.width = c.height = HILL_SIZE;
      const g = c.getContext('2d', { willReadFrequently: true })!; g.drawImage(img, 0, 0); return g.getImageData(0, 0, HILL_SIZE, HILL_SIZE).data;
    })().catch(() => null);
    open.set(url, p); void p.then(v => { if (!v) open.delete(url); });
    if (open.size > 24) open.delete(open.keys().next().value!); // about 1 MB each
  }
  return p;
}
/** Heights in meters for points along a trail; null where there's no tile (no signal and not saved). */
export async function heights(pts: { lat: number; lon: number }[]): Promise<(number | null)[]> {
  const out: (number | null)[] = [];
  for (const p of pts) { const q = hillPixel(p.lon, p.lat), d = await pixels(q.x, q.y); out.push(d ? heightIn(d, q.px, q.py) : null); }
  return out;
}
/** Some browsers blur what a page reads back from a picture, to stop tracking. In heights that shows as cliffs that can't be there. */
export const believable = (hs: (number | null)[], meters: number) => { let last: number | null = null; for (const h of hs) { if (h == null) continue; if (h < -500 || h > 9000 || (last != null && Math.abs(h - last) > Math.max(120, meters * 2.5))) return false; last = h; } return true; };

/** Pieces of a trail joined end to end; the longest run. Map tiles cut trails into pieces. */
export function joinLines(lines: [number, number][][], gap = 25): [number, number][] {
  const M = 111195, dist = (a: [number, number], b: [number, number]) => Math.hypot((a[1] - b[1]) * M, (a[0] - b[0]) * M * Math.cos(a[1] * Math.PI / 180));
  const len = (l: [number, number][]) => { let s = 0; for (let i = 1; i < l.length; i++) s += dist(l[i - 1], l[i]); return s; };
  const seen = new Set<string>(), ls = lines.filter(l => l.length > 1).filter(l => { const k = l.join(); return seen.has(k) ? false : !!seen.add(k); }).map(l => [...l]);
  for (let again = true; again;) {
    again = false;
    outer: for (let i = 0; i < ls.length; i++) for (let j = i + 1; j < ls.length; j++) {
      const a = ls[i], b = ls[j], A = a[a.length - 1], B = b[b.length - 1];
      const m = dist(A, b[0]) < gap ? [...a, ...b] : dist(A, B) < gap ? [...a, ...[...b].reverse()] : dist(a[0], B) < gap ? [...b, ...a] : dist(a[0], b[0]) < gap ? [...[...b].reverse(), ...a] : null;
      if (m) { ls[i] = m; ls.splice(j, 1); again = true; break outer; }
    }
  }
  return ls.sort((a, b) => len(b) - len(a))[0] ?? [];
}
