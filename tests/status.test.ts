// Rider status: who is at a fuel stop, having lunch or broken down.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ROLLING, RollingWatch, riderStatuses } from '../web/src/status.ts';
import type { ChatMessage } from '../web/src/messages.ts';

const T = Date.parse('2026-12-27T18:00:00Z'), MIN = 60e3;
let n = 0;
const msg = (riderId: string, body: string, min: number, kind: ChatMessage['kind'] = 'quick'): ChatMessage => ({ id: `m${n++}`, groupId: 'g', riderId, by: riderId, kind, body, sentAt: new Date(T + min * MIN).toISOString() });

test('newest status wins, and Rolling again clears it', () => {
  const t = [msg('a', 'Fuel stop', 0), msg('b', 'Lunch stop', 1), msg('a', 'Broke down', 5), msg('b', ROLLING, 6), msg('a', 'All good', 7)];
  const s = riderStatuses(t, T + 10 * MIN);
  assert.equal(s.get('a')?.kind, 'broke'); assert.equal(s.has('b'), false);
});
test('typed text is not a status', () => assert.equal(riderStatuses([msg('a', 'Fuel stop', 0, 'text')], T).size, 0));
test('a status that got through late does not undo a newer one', () => {
  assert.equal(riderStatuses([msg('a', ROLLING, 20), msg('a', 'Fuel stop', 0)], T + 21 * MIN).size, 0);
});
test('forgotten statuses run out', () => {
  assert.equal(riderStatuses([msg('a', 'Fuel stop', 0)], T + 119 * MIN).size, 1);
  assert.equal(riderStatuses([msg('a', 'Fuel stop', 0)], T + 121 * MIN).size, 0);
  assert.equal(riderStatuses([msg('a', 'Broke down', 0)], T + 600 * MIN).size, 1);
});
test('riding off clears fuel and lunch, only after a real stop', () => {
  const run = (body: string, plan: [number, number][]) => {
    const s = riderStatuses([msg('a', body, 0)], T).get('a'), w = new RollingWatch(); let t = T;
    for (const [speed, secs] of plan) for (let i = 0; i < secs; i++, t += 1000) if (w.check(s, speed, t)) return (t - T) / 1000;
    return null;
  };
  assert.equal(run('Fuel stop', [[8, 600]]), null);                       // still on the way there
  assert.equal(run('Fuel stop', [[8, 300], [0, 300], [8, 60]]), 630);     // stopped, then rode off
  assert.equal(run('Lunch stop', [[0, 600], [1.2, 120], [0, 60]]), null); // walking around
  assert.equal(run('Fuel stop', [[8, 60], [0, 20], [8, 300]]), null);     // a short pause at a gate
  assert.equal(run('Scenic stop', [[0, 300], [8, 60]]), 330);
  assert.equal(run('Broke down', [[0, 600], [8, 600]]), null);            // being towed
});
