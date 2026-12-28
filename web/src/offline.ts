// Saving map areas for use with no signal. Tiles go into the browser's Cache Storage; the service worker
// (public/sw.js) serves them from there whenever the network is gone.
import { hillTiles } from './terrain.ts';
import { BASE_MAPS, tilesFor, type BaseMapId } from './maps.ts';

export const TILE_CACHE = 'traillink-tiles-v1';
export const MAX_TILES_PER_AREA = 4000;

/** Same rule as sw.js: MVUM image URLs differ only in floating-point digits of the bbox, so round them for the cache key. */
export function cacheKey(url: string): string {
  if (!url.includes('EDW_MVUM')) return url;
  return url.replace(/bbox=([^&]+)/, (_m, b: string) => 'bbox=' + decodeURIComponent(b).split(',').map(v => Math.round(Number(v))).join(','));
}

export interface SavedArea { id: string; name: string; base: BaseMapId; bounds: { w: number; s: number; e: number; n: number }; minZ: number; maxZ: number; tiles: number; savedAt: number; /** Only a strip along a route, not the whole box. */ along?: boolean; /** The hills for the 3D map and climb charts came along. */ hills?: boolean }

const AREAS_KEY = 'traillink.areas';
export function savedAreas(): SavedArea[] {
  try { return JSON.parse(localStorage.getItem(AREAS_KEY) ?? '[]'); } catch { return []; }
}
function storeAreas(a: SavedArea[]) { try { localStorage.setItem(AREAS_KEY, JSON.stringify(a)); } catch { /* storage full or blocked */ } }

export type Box = SavedArea['bounds'];
/** Every map piece touching any of the boxes, once. */
function tilesForAll(base: BaseMapId, boxes: Box[], minZ: number, maxZ: number, withMvum: boolean, withLand: boolean) {
  return boxes.length === 1 ? tilesFor(base, boxes[0], minZ, maxZ, withMvum, withLand) : [...new Set(boxes.flatMap(b => tilesFor(base, b, minZ, maxZ, withMvum, withLand)))];
}
export const boxAround = (boxes: Box[]): Box => ({ w: Math.min(...boxes.map(b => b.w)), s: Math.min(...boxes.map(b => b.s)), e: Math.max(...boxes.map(b => b.e)), n: Math.max(...boxes.map(b => b.n)) });
/** Is this box already saved in good detail on this base map? */
export function isSaved(base: BaseMapId, b: Box): boolean {
  return savedAreas().some(a => a.base === base && !a.along && a.maxZ >= 14 && a.bounds.w <= b.w + 1e-4 && a.bounds.s <= b.s + 1e-4 && a.bounds.e >= b.e - 1e-4 && a.bounds.n >= b.n - 1e-4);
}
/** Pick the deepest zoom that keeps the download under the tile limit. */
export function planDownload(base: BaseMapId, boxes: Box[], fromZ: number, withMvum: boolean, withLand = false) {
  const minZ = Math.max(8, Math.min(fromZ, 14));
  let maxZ = Math.min(BASE_MAPS[base].maxzoom, 16);
  let urls = tilesForAll(base, boxes, minZ, maxZ, withMvum, withLand);
  while (urls.length > MAX_TILES_PER_AREA && maxZ > minZ) urls = tilesForAll(base, boxes, minZ, --maxZ, withMvum, withLand);
  return { minZ, maxZ, urls: [...urls, ...hillTiles(boxes)] }; // the hills always come along (Jason, 2026-12-28)
}

export async function downloadArea(
  name: string, base: BaseMapId, boxes: Box[], fromZ: number, withMvum: boolean,
  onProgress: (done: number, total: number, failed: number) => void, signal: AbortSignal, withLand = false,
): Promise<SavedArea> {
  const { minZ, maxZ, urls } = planDownload(base, boxes, fromZ, withMvum, withLand);
  const { failed, hills } = await fetchAll(urls, onProgress, signal);
  const area: SavedArea = { id: String(Date.now()), name, base, bounds: boxAround(boxes), ...(boxes.length > 1 ? { along: true } : {}), minZ, maxZ, tiles: urls.length - failed, savedAt: Date.now(), hills };
  storeAreas([area, ...savedAreas()]);
  return area;
}
/** Add the hills to an area saved before they came along. */
export async function addHills(id: string, onProgress: (done: number, total: number, failed: number) => void, signal: AbortSignal): Promise<boolean> {
  const a = savedAreas().find(x => x.id === id); if (!a) return false;
  const { hills } = await fetchAll(hillTiles([a.bounds]), onProgress, signal);
  if (hills) storeAreas(savedAreas().map(x => x.id === id ? { ...x, hills: true } : x));
  return hills;
}
async function fetchAll(urls: string[], onProgress: (done: number, total: number, failed: number) => void, signal: AbortSignal) {
  const cache = await caches.open(TILE_CACHE);
  let done = 0, failed = 0, hills = true;
  const queue = [...urls];
  const miss = (url: string) => { failed++; if (url.includes('mapterhorn')) hills = false; };
  // A few downloads at a time: polite to the map servers and gentle on phone data.
  const worker = async () => {
    while (queue.length && !signal.aborted) {
      const url = queue.shift()!;
      const key = cacheKey(url);
      try {
        if (!(await cache.match(key))) {
          const res = await fetch(url, { mode: 'cors', signal });
          // Our own trail and road tiles only exist where there's something in them: a missing one is fine.
          if (res.ok) await cache.put(key, res); else if (!(res.status === 404 && url.includes('/trails/'))) miss(url);
        }
      } catch { miss(url); }
      onProgress(++done, urls.length, failed);
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  if (signal.aborted) throw new DOMException('Cancelled', 'AbortError');
  return { failed, hills };
}

export function forgetArea(id: string) { storeAreas(savedAreas().filter(a => a.id !== id)); }

export async function clearAllTiles() { await caches.delete(TILE_CACHE); storeAreas([]); }

export async function storageSummary(): Promise<string> {
  try {
    const est = await navigator.storage?.estimate?.();
    if (!est?.usage) return '';
    const mb = (n: number) => `${Math.round(n / 1e6)} MB`;
    return est.quota ? `${mb(est.usage)} used of about ${mb(est.quota)} available` : `${mb(est.usage)} used`;
  } catch { return ''; }
}

/** Ask the browser not to clear saved maps when space runs low. Not every browser honours it. */
export async function askToKeepStorage() {
  try { return (await navigator.storage?.persist?.()) ?? false; } catch { return false; }
}
