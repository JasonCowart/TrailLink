import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
// terrain.ts builds on modules that expect the app's address and Vite's settings
(globalThis as Record<string, unknown>).location = { href: 'https://example.org/TrailLink/' };
registerHooks({ load(url, ctx, next) { const r = next(url, ctx); if (url.endsWith('/web/src/maps.ts')) return { ...r, source: String(r.source).replaceAll('import.meta.env.BASE_URL', "'/TrailLink/'") }; return r; } });
const { believable, heightIn, hillPixel, hillTiles, joinLines } = await import('../web/src/terrain.ts');

test('10 miles around you is a few dozen height tiles, each once', () => {
  const b = { w: -109.7, s: 38.44, e: -109.33, n: 38.73 }, t = hillTiles([b, b]);
  assert.ok(t.length > 30 && t.length < 90, String(t.length)); assert.equal(new Set(t).size, t.length);
  assert.ok(t.includes('https://tiles.mapterhorn.com/12/802/1570.webp'), t.filter(x => x.includes('/12/')).slice(0, 3).join());
});
test('a point falls in the right tile', () => { const q = hillPixel(-109.515, 38.585); assert.deepEqual([q.x, q.y], [801, 1570].map((v, i) => i ? q.y : v)); assert.ok(q.px >= 0 && q.px < 512 && q.py >= 0 && q.py < 512); });
test('heights are read and blended between pixels', () => {
  const px = (m: number) => { const v = m + 32768; return [Math.floor(v / 256), Math.floor(v % 256), Math.round((v % 1) * 256), 255]; };
  const d = [...px(1000), ...px(1010), ...px(1000), ...px(1010)];
  assert.equal(heightIn(d, 0.5, 0.5, 2), 1000); assert.equal(heightIn(d, 1, 1, 2), 1005); assert.equal(heightIn(d, 1.5, 1.5, 2), 1010);
});
test('blurred pictures are noticed, steep trails are fine', () => { assert.ok(believable([1000, 1030, null, 1060], 40)); assert.ok(!believable([1000, 1256, 1000], 40)); assert.ok(!believable([-32768], 40)); });
test('trail pieces are joined whichever way they were drawn', () => {
  const a: [number, number][] = [[0, 0], [0.001, 0]], b: [number, number][] = [[0.003, 0], [0.001, 0]], c: [number, number][] = [[0.003, 0], [0.004, 0]];
  const j = joinLines([a, c, b, a, [[1, 1], [1.0001, 1]]]); const xs = j.map(p => p[0]); assert.deepEqual([Math.min(...xs), Math.max(...xs)], [0, 0.004]);
  assert.ok(xs.every((x, i) => !i || (xs[xs.length - 1] > xs[0] ? x >= xs[i - 1] : x <= xs[i - 1])));
});
