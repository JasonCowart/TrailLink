import test from 'node:test';
import assert from 'node:assert/strict';
import { LOOKS, extrasFor, startLook } from '../web/src/looks.ts';

const box = (o: Record<string, string> = {}) => ({ o, getItem: (k: string) => o[k] ?? null, setItem: (k: string, v: string) => { o[k] = v; } });

test('a brand-new rider starts with Simple, with the extras off', () => {
  const b = box();
  assert.equal(startLook(b), 'simple');
  assert.equal(b.o['traillink.look'], '"simple"'); assert.equal(b.o['traillink.compass'], 'false'); assert.equal(b.o['traillink.radar'], 'false');
  assert.equal(b.o['traillink.welcome'], '"todo"'); // and sees the welcome
});
test('a phone that already used TrailLink keeps the original layout and its switches', () => {
  const b = box({ 'traillink.view': '{"z":14}', 'traillink.radar': 'false' });
  assert.equal(startLook(b), 'orig'); assert.equal(b.o['traillink.radar'], 'false'); assert.equal(b.o['traillink.compass'], undefined); assert.equal(b.o['traillink.welcome'], undefined);
});
test('the chosen look is kept, and a broken one is replaced', () => {
  assert.equal(startLook(box({ 'traillink.look': '"big"', 'traillink.view': '{}' })), 'big');
  assert.equal(startLook(box({ 'traillink.look': '"gone"', 'traillink.view': '{}' })), 'orig');
  assert.equal(startLook(box({ 'traillink.look': '{oops' })), 'simple');
});
test('Original is always one of the choices', () => { assert.ok(LOOKS.some(l => l.key === 'orig')); assert.deepEqual(extrasFor('orig'), extrasFor('full')); });
