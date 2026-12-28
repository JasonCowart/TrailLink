import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanPhone, dialPhone, showPhone } from '../web/src/phone.ts';

test('US numbers are kept as ten digits, however they are typed', () => {
  for (const t of ['(512) 555-0100', '512.555.0100', '1 512 555 0100', '+1 512-555-0100', ' 5125550100 ']) assert.equal(cleanPhone(t), '5125550100', t);
  assert.equal(showPhone('5125550100'), '(512) 555-0100'); assert.equal(dialPhone('5125550100'), '+15125550100');
});
test('other countries need the +', () => { assert.equal(cleanPhone('+52 55 1234 5678'), '+525512345678'); assert.equal(dialPhone('+525512345678'), '+525512345678'); });
test('what cannot be a number is refused', () => { for (const t of ['', '555-0100', 'call me', '911', '0125550100', '51255501001234', '512-555-0100 ext 5']) assert.equal(cleanPhone(t), null, t); });
test('a link never carries anything but the number', () => assert.equal(dialPhone('512"><b>5550100;x'), '+15125550100'));
