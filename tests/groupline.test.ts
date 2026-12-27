// Pretend group rides for the group line: false "falling behind" warnings and missed ones are both failures.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BehindWatch, Breadcrumbs, type LL, type Seen } from '../web/src/groupline.ts';

const MI = 1609.344, T0 = 1_700_000_000_000;
type XY = [number, number];
/** A winding trail, a point every 5 m. */
const winding: XY[] = [];
{ let x = 0, y = 0; for (let s = 0; s <= 20000; s += 5) { const h = 0.6 * Math.sin(s / 170) + 0.9 * Math.sin(s / 900); x += 5 * Math.sin(h); y += 5 * Math.cos(h); winding.push([x, y]); } }
const onTrail = (s: number): XY => winding[Math.max(0, Math.min(winding.length - 1, Math.round(s / 5)))];
const outAndBack = (turn: number) => (s: number) => onTrail(s > turn ? 2 * turn - s : s);
const loop = (len: number) => (s: number): XY => { const a = (s / len) * 2 * Math.PI, r = len / 2 / Math.PI; return [r * Math.sin(a) * 1.2, r - r * Math.cos(a)]; };

interface Ride { secs: number; where: (s: number) => XY; me: string; riders: Record<string, (t: number) => number>; path?: Record<string, (s: number) => XY>; lost?: (id: string, t: number) => boolean; wild?: (id: string, t: number) => boolean }
interface Tick { t: number; behind: string[]; gap: number; order: string[] }
/** Rides it: my own position every second, the others every 15 s, 5 m of GPS noise; looks at the line every 5 s. */
function ride(r: Ride): Tick[] {
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5;
  const ll = ([x, y]: XY): LL => ({ lat: 38.5 + (y + rnd() * 10) / 111195, lon: -109.5 + (x + rnd() * 10) / (111195 * Math.cos(38.5 * Math.PI / 180)) });
  const crumbs = new Breadcrumbs('test'), watch = new BehindWatch(), now: Record<string, Seen> = {}, out: Tick[] = [];
  let k = 0;
  for (const id of Object.keys(r.riders)) crumbs.add(id, now[id] = { ...ll((r.path?.[id] ?? r.where)(Math.max(0, r.riders[id](0)))), t: T0 });
  for (let t = 1; t <= r.secs; t++) {
    k = 0;
    for (const [id, f] of Object.entries(r.riders)) {
      const every = id === r.me ? 1 : 15; k += 4;
      if ((t + k) % every || r.lost?.(id, t)) continue;
      const p = { ...ll((r.path?.[id] ?? r.where)(Math.max(0, f(t)))), t: T0 + t * 1000 };
      if (r.wild?.(id, t)) p.lat -= 0.02;
      if (crumbs.add(id, p)) now[id] = p;
    }
    if (t % 5) continue;
    const p = crumbs.places(now) ?? [], w = watch.check(p, T0 + t * 1000);
    out.push({ t, behind: w.behind.map(x => x.riderId), gap: w.gap, order: p.map(x => x.riderId) });
  }
  return out;
}
const warned = (ticks: Tick[]) => ticks.filter(t => t.behind.length);
const share = (ticks: Tick[], ok: (t: Tick) => boolean) => ticks.filter(ok).length / Math.max(1, ticks.length);

test('out and back together: no warning, whoever looks', () => {
  for (const me of ['kim', 'mid', 'dean']) {
    const t = ride({ secs: 2700, where: outAndBack(3 * MI), me, riders: { mid: t => t * 6, kim: t => t * 6 + 120, dean: t => t * 6 - 120 } });
    assert.equal(warned(t).length, 0, `${me}: ${JSON.stringify(warned(t)[0])}`);
    assert.ok(share(t.filter(x => x.t > 120), x => x.order.length === 3) > 0.98, `${me}: riders missing`);
    // Right order nearly always, also on the way back (they mix right at the turn, and once parked back at the start).
    assert.ok(share(t.filter(x => x.t > 120 && x.t < 1590 && Math.abs(x.t - 805) > 30), x => x.order.join() === 'dean,mid,kim') > 0.99, `${me}: order ${share(t, x => x.order.join() === 'dean,mid,kim')}`);
  }
});

test('a real straggler is caught, one way and on the way back', () => {
  for (const me of ['kim', 'mid', 'dean']) {
    const t = ride({ secs: 1500, where: onTrail, me, riders: { mid: t => t * 6, kim: t => t * 6 + 100, dean: t => t * 4.6 } });
    const first = warned(t)[0]; assert.ok(first, `${me}: never warned`);
    assert.deepEqual(first.behind, ['dean']);
    assert.ok(first.t > 560 && first.t < 720, `${me}: warned at ${first.t}`); // half a mile behind at 575 s
    assert.ok(share(t.filter(x => x.t > 720), x => x.behind.join() === 'dean') > 0.99, `${me}: warning flickers`);
    // Everyone rides back; Dean breaks down 1 mile into the return.
    const stop = 4 * MI, b = ride({ secs: 2400, where: outAndBack(3 * MI), me, riders: { mid: t => t * 6, kim: t => t * 6 + 100, dean: t => Math.min(stop, t * 6 - 100) } });
    const w = warned(b)[0]; assert.ok(w && w.behind.join() === 'dean', `${me}: breakdown on the way back missed`);
    assert.ok(w.t > 1200 && w.t < 1330, `${me}: breakdown warned at ${w.t}`);
  }
});

test('meeting a straggler on the way back: the gap closes, no wild numbers', () => {
  const t = ride({ secs: 1300, where: outAndBack(2 * MI), me: 'mid', riders: { mid: t => t * 6, kim: t => t * 6 + 80, dean: t => t * 3 } });
  assert.ok(warned(t).length, 'warned while far behind');
  const meet = t.filter(x => x.t > 700 && x.t < 730); // they pass each other around 715 s
  assert.ok(meet.every(x => !x.behind.length), JSON.stringify(meet.find(x => x.behind.length)));
  assert.ok(Math.max(...t.filter(x => x.t < 716).map(x => x.gap)) < 1.2 * MI); // 1 mile at the turn; after they pass, they really do ride apart
});

test('someone who turns around early shows up as a gap', () => {
  const t = ride({ secs: 900, where: onTrail, me: 'mid', riders: { mid: t => t * 6, kim: t => t * 6 + 80, dean: t => t < 300 ? t * 6 - 80 : 1720 - (t - 300) * 6 } });
  const w = warned(t)[0]; assert.ok(w && w.behind.join() === 'dean' && w.t < 480, JSON.stringify(w));
});

test('loops: closing the loop and a second lap stay quiet, a straggler on lap 2 is caught', () => {
  const len = 3 * MI;
  const ok = ride({ secs: 1800, where: loop(len), me: 'mid', riders: { mid: t => t * 6, kim: t => t * 6 + 100, dean: t => t * 6 - 100 } });
  assert.equal(warned(ok).length, 0, JSON.stringify(warned(ok)[0]));
  const late = ride({ secs: 1500, where: loop(len), me: 'mid', riders: { mid: t => t * 6, kim: t => t * 6 + 100, dean: t => Math.min(t * 6 - 100, len + 900) } });
  assert.ok(warned(late).some(x => x.behind.join() === 'dean'), 'straggler on lap 2 missed');
});

test('no signal: my phone or theirs, no false warning; a real gap is kept', () => {
  const together = { mid: (t: number) => t * 7, kim: (t: number) => t * 7 + 80, dean: (t: number) => t * 7 - 80 };
  const mine = ride({ secs: 1500, where: onTrail, me: 'mid', riders: together, lost: (id, t) => id !== 'mid' && t >= 600 && t < 1100 });
  assert.equal(warned(mine).length, 0, JSON.stringify(warned(mine)[0]));
  const his = ride({ secs: 1500, where: onTrail, me: 'mid', riders: together, lost: (id, t) => id === 'dean' && t >= 600 && t < 1100 });
  assert.equal(warned(his).length, 0, JSON.stringify(warned(his)[0]));
  const real = ride({ secs: 1100, where: onTrail, me: 'mid', riders: { ...together, dean: t => t * 5 }, lost: (id, t) => id === 'dean' && t >= 800 });
  assert.ok(share(real.filter(x => x.t > 900), x => x.behind.join() === 'dean') > 0.99, 'a real gap was forgotten');
});

test('riders far ahead stay on the line, and I am told when I am the one behind', () => {
  const t = ride({ secs: 1200, where: onTrail, me: 'mid', riders: { mid: t => t * 6, kim: t => t * 6 + 700 } });
  assert.ok(share(t.filter(x => x.t > 200), x => x.order.join() === 'mid,kim') > 0.95, `kim missing: ${share(t.filter(x => x.t > 200), x => x.order.join() === 'mid,kim')}`);
  const b = ride({ secs: 1500, where: onTrail, me: 'mid', riders: { mid: t => t * 4.5, kim: t => t * 6 } });
  assert.ok(share(b.filter(x => x.t > 750), x => x.behind.join() === 'mid') > 0.95, 'not told I am behind');
});

test('old saved crumbs without times still work, and it stays quick on a long ride', () => {
  const c = new Breadcrumbs('x'), old = (c as unknown as { paths: Record<string, LL[]> }).paths;
  const ll = ([x, y]: XY): LL => ({ lat: 38.5 + y / 111195, lon: -109.5 + x / (111195 * Math.cos(38.5 * Math.PI / 180)) });
  for (const id of ['a', 'b', 'c', 'd', 'e', 'f']) old[id] = Array.from({ length: 1200 }, (_, i) => ll(onTrail(i * 16)));
  const now = Object.fromEntries(['a', 'b', 'c', 'd', 'e', 'f'].map((id, i) => [id, { ...ll(onTrail(19000 - i * 60)), t: T0 }]));
  const t = performance.now(); let p = null; for (let i = 0; i < 5; i++) p = c.places(now); const ms = (performance.now() - t) / 5;
  assert.equal(p?.length, 6); assert.ok(p!.every(x => x.gap < 150));
  console.log(`  6 riders, 12 miles each: ${ms.toFixed(0)} ms per update`); assert.ok(ms < 400);
});

test('wild GPS readings do not scramble the line', () => {
  const t = ride({ secs: 1500, where: outAndBack(2 * MI), me: 'mid', riders: { mid: t => t * 6, kim: t => t * 6 + 100, dean: t => t * 6 - 100 }, wild: (id, t) => (id === 'dean' && t % 240 < 15) || (id === 'mid' && t % 300 < 3) });
  assert.equal(warned(t).length, 0, JSON.stringify(warned(t)[0]));
  assert.ok(share(t.filter(x => x.t > 120 && x.t < 1050 && Math.abs(x.t - 536) > 30), x => ['dean,mid,kim', 'mid,kim', 'dean,kim'].includes(x.order.join())) > 0.97, 'order');
});
