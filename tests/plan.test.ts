// Ride plans and the daylight warning.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { daylight, dayStage, movingPace } from '../web/src/daylight.ts';
import { climbLeft, corridor, planProfile, planProgress, planRoute, samplePoints, type Leg } from '../web/src/plan.ts';
import { distanceM } from '../src/core/geo.ts';

const at = (x: number, y: number): [number, number] => [-109.5 + x / (111195 * Math.cos(38.5 * Math.PI / 180)), 38.5 + y / 111195];
const line = (from: [number, number], to: [number, number], step = 25): [number, number][] => { const n = Math.round(Math.hypot(to[0] - from[0], to[1] - from[1]) / step); return Array.from({ length: n + 1 }, (_, i) => at(from[0] + (to[0] - from[0]) * i / n, from[1] + (to[1] - from[1]) * i / n)); };
const pos = (c: [number, number]) => ({ lon: c[0], lat: c[1] });
const MIN = 60e3, H = 60 * MIN;

test('daylight: turn-back time from distance, pace and sunset', () => {
  const set = 17 * H, d = daylight(set, 8000, 4); // 5 mi back at 9 mph: 33 min + 15%
  assert.ok(Math.abs(d.takes / MIN - 38.3) < 0.2);
  assert.equal(dayStage(d, set - 3 * H), 'fine');
  assert.equal(dayStage(d, d.turnBy - 40 * MIN), 'near');
  assert.equal(dayStage(d, d.turnBy - 10 * MIN), 'soon');
  assert.equal(dayStage(d, d.turnBy + 5 * MIN), 'soon');       // the 20-minute margin is being used up
  assert.equal(dayStage(d, set - 30 * MIN), 'late');
  assert.ok(daylight(set, 8000, 2).turnBy < d.turnBy);          // a slower group turns back sooner
  assert.ok(Number.isFinite(daylight(set, 8000, 0).turnBy));
});
test('pace counts riding, not lunch', () => {
  const p = []; let t = 0, y = 0;
  for (let i = 0; i < 60; i++) { p.push({ ...pos(at(0, y)), t }); t += 15e3; y += 75; }  // 5 m/s for 15 min
  t += H; for (let i = 0; i < 20; i++) { p.push({ ...pos(at(0, y)), t }); t += 15e3; y += 75; }
  assert.ok(Math.abs(movingPace(p, 0, distanceM)! - 5) < 0.1);
  assert.equal(movingPace(p.slice(0, 20), 0, distanceM), null);
});

const square: Leg[] = [{ c: line([0, 0], [0, 2000]) }, { c: line([0, 2000], [2000, 2000]) }, { c: line([2000, 2000], [2000, 0]) }, { c: line([2000, 0], [0, 0]) }];
test('following a loop: starts at the start, ends at the end', () => {
  const r = planRoute({ legs: square }); assert.ok(Math.abs(r.length - 8000) < 20);
  let i = 0; const s0 = planProgress(r, pos(at(3, 5)), i); assert.ok(s0.remaining > 7900, `at the start: ${s0.remaining}`);
  let last = s0.remaining;
  for (const c of r.coords) { const s = planProgress(r, c, i); i = s.index; assert.ok(s.off < 5); assert.ok(s.remaining <= last + 1); last = s.remaining; }
  assert.ok(last < 1);
});
test('following out and back: not finished at the trailhead, still right on the way back', () => {
  const out = line([0, 0], [0, 4000]), r = planRoute({ legs: [{ c: out }, { c: [...out].reverse() }] });
  let i = 0; for (const c of r.coords.slice(0, 200)) i = planProgress(r, c, i).index;   // 5 km in: 1 km into the way back
  assert.ok(Math.abs(planProgress(r, r.coords[200], i).remaining - 3000) < 60, String(planProgress(r, r.coords[200], i).remaining));
});
test('leaving the route points back to it; joining partway works; backwards works', () => {
  const r = planRoute({ legs: square }), i = 40, s = planProgress(r, pos(at(300, 1000)), i);
  assert.ok(s.off > 290 && s.off < 310 && distanceM(s.ahead, pos(at(0, 1000))) < 30);
  const j = planProgress(r, pos(at(2010, 1000)), 0); assert.ok(Math.abs(j.remaining - 3000) < 60, String(j.remaining));
  const legs: Leg[] = [{ c: line([0, 0], [0, 100]) }, { c: [at(0, 100), at(0, 400)], s: 1 }], b = planRoute({ legs }, true);
  assert.match(b.straight!.map(Number).join(''), /^01{4,5}0+$/); assert.ok(distanceM(b.coords[0], pos(at(0, 400))) < 1);
});
test('climb chart and climb left', () => {
  const legs: Leg[] = [{ c: line([0, 0], [0, 4000]) }], s = samplePoints(planRoute({ legs }));
  assert.ok(s.length >= 99 && s.length <= 402);
  const el = s.map(q => [Math.round(q.d), q.d < 2000 ? q.d / 10 : 200 - (q.d - 2000) / 20] as [number, number]), pr = planProfile({ legs, el })!;
  assert.ok(Math.abs(pr.climb - 200) < 12, String(pr.climb)); assert.ok(Math.abs(climbLeft(pr, 1000) - 100) < 12); assert.ok(climbLeft(pr, 2300) < 5);
  assert.ok(corridor(planRoute({ legs })).length >= 4);
});
test('after a GPS gap on the way back it stays on the way back; a wrong match corrects itself', () => {
  const out = line([0, 0], [0, 4000]), r = planRoute({ legs: [{ c: out }, { c: [...out].reverse() }] }), at1km = pos(at(0, 1000));
  const i = r.coords.findIndex((c, k) => k > 170 && distanceM(c, pos(at(0, 3500))) < 20);          // on the way back at 3.5 km
  assert.ok(Math.abs(planProgress(r, at1km, i, 180).remaining - 1000) < 60);                         // next fix 2.5 km later
  assert.ok(Math.abs(planProgress(r, at1km, i).remaining - 1000) < 60);                              // also without a heading
  let j = 40; for (let y = 1000; y > 0; y -= 20) j = planProgress(r, pos(at(0, y)), j, 180).index;  // thinks it's on the way out
  assert.ok(planProgress(r, pos(at(0, 10)), j, 180).remaining < 100 || planProgress(r, pos(at(0, 10)), j, 180).remaining > 7900);
  assert.ok(planProgress(r, at1km, 0, 0).remaining > 6900);                                          // joining outbound at 1 km
});
