/* Unit tests for the form rules. Zero dependencies: node:test and node:assert.
   Run: node --test tests/validate.test.mjs

   The clock is injected, so "that date has already passed" means the same thing
   on every machine and on every date the suite is run. A test that read the real
   today would pass in December and fail in January. */
import { createRequire } from 'node:module';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
const Validate = require('../validate.js');

const TODAY = new Date(2027, 0, 15);          // Friday
const now = { today: TODAY };

const errs = (r, f) => r.errors.filter(e => e.field === f);
const warns = (r, f) => r.warnings.filter(w => w.field === f);

function good(o) {
  return Object.assign({
    fullName: 'Ada Lovelace', email: 'ada@example.com', phone: '', callback: false,
    moveDate: '2027-02-03', propertyType: 'flat', stairs: '2', lift: false,
    boxes: '40', packing: false, packingItems: '', insurance: 'basic',
    notes: 'Third floor, no lift, park on the side street.'
  }, o || {});
}
const bad = (o, f, label) =>
  assert.equal(errs(Validate.check(good(o), now), f).length, 1, 'expected an error on ' + f + ' for ' + label);
const ok = (o, f, label) =>
  assert.deepEqual(errs(Validate.check(good(o), now), f), [], 'unexpected error on ' + f + ' for ' + label);

test('a complete, sensible request produces no errors and no advisories', () => {
  const r = Validate.check(good(), now);
  assert.deepEqual(r.errors, [], JSON.stringify(r.errors));
  assert.deepEqual(r.warnings, [], JSON.stringify(r.warnings));
});

test('an empty submission names every field a customer has to fill', () => {
  const r = Validate.check({}, now);
  assert.deepEqual(r.errors.map(e => e.field).sort(),
    ['boxes', 'email', 'fullName', 'insurance', 'moveDate', 'propertyType']);
});

test('a blank or nonsense body does not throw', () => {
  for (const input of [null, undefined, 'a string', 42, []]) {
    assert.doesNotThrow(() => Validate.check(input, now), String(input));
  }
});

test('whitespace, digits-only and emoji-only are not names', () => {
  // '5 alive' is here because '12345' alone does not exercise the first-character
  // class: its second character already fails the rest of the pattern, so a
  // mutation that only widens the first class survives a suite without it.
  for (const name of ['     ', '12345', '5 alive', '\u{1F648} \u{1F648}', '---']) bad({ fullName: name }, 'fullName', name);
});

test("apostrophes, hyphens, accents and non-Latin scripts are accepted", () => {
  for (const name of ["O'Brien", 'María Núñez', 'Smith-Jones', 'Yūko Tanaka']) ok({ fullName: name }, 'fullName', name);
});

test('values are normalised and the normalised form is what is returned', () => {
  const r = Validate.check(good({ fullName: '  ada    lovelace  ', email: ' A.Reader@Example.COM ', phone: ' +44 (0)7700 900123 ' }), now);
  assert.equal(r.values.fullName, 'ada lovelace');
  assert.equal(r.values.email, 'a.reader@example.com');
  assert.equal(r.values.phone, '+4407700900123');
  assert.deepEqual(errs(r, 'email'), []);
});

test('malformed addresses are refused', () => {
  for (const email of ['a@b', 'a.example.com', 'a@@b.com', 'a b@c.com', 'a@b.c', 'a@.com']) bad({ email }, 'email', email);
});

test('a phone with letters is refused; formatting is not', () => {
  bad({ phone: '07700 900abc' }, 'phone', 'letters');
  ok({ phone: ' +44 (0)7700 900123 ' }, 'phone', 'formatted');
});

test('a phone is optional unless a call was asked for, and then required', () => {
  ok({}, 'phone', 'no callback requested');
  bad({ callback: true }, 'phone', 'callback with no number');
  ok({ callback: true, phone: '07700 900123' }, 'phone', 'callback with a number');
});

test('a number that is not a length phone numbers come in is refused', () => {
  bad({ phone: '12345' }, 'phone', 'too short');
  bad({ phone: '1'.repeat(19) }, 'phone', 'too long');
  // '12345' above is refused by the character whitelist (five symbols, seven needed)
  // before the digit-count rule is ever reached, so it cannot be the only short case.
  // These two pass the whitelist and are caught by the count alone.
  bad({ phone: '-------' }, 'phone', 'punctuation only');
  bad({ phone: '(0) 000' }, 'phone', 'four digits, formatted');
});

test('a date that does not exist is refused even though it looks like one', () => {
  for (const moveDate of ['2027-02-30', '2027-13-01', '2027-00-10', '15/01/2027', '']) bad({ moveDate }, 'moveDate', moveDate);
});

test('yesterday is refused; today is accepted but flagged as short notice', () => {
  bad({ moveDate: '2027-01-14' }, 'moveDate', 'yesterday');
  const r = Validate.check(good({ moveDate: '2027-01-15' }), now);
  assert.deepEqual(errs(r, 'moveDate'), []);
  assert.equal(warns(r, 'moveDate').length, 1);
});

test('a Sunday is refused because the yard is shut, a Saturday is not', () => {
  bad({ moveDate: '2027-01-24' }, 'moveDate', 'Sunday');
  ok({ moveDate: '2027-01-23' }, 'moveDate', 'Saturday');
});

test('a date beyond the price hold is refused, one inside it is not', () => {
  bad({ moveDate: '2028-02-01' }, 'moveDate', 'over a year out');
  ok({ moveDate: '2027-12-01' }, 'moveDate', 'eleven months out');
});

test('an option the form was never given is refused rather than trusted', () => {
  bad({ propertyType: 'garage' }, 'propertyType', 'garage');
  bad({ insurance: 'gold' }, 'insurance', 'gold');
});

test('choosing no cover is valid, leaving the group blank is not', () => {
  ok({ insurance: 'none' }, 'insurance', 'declined cover');
  bad({ insurance: '' }, 'insurance', 'nothing chosen');
});

test('an untouched group and an unknown choice get different sentences', () => {
  // Everything else in this suite counts errors per field, and both of these cases
  // file exactly one error on `insurance`, so a build that tells a customer their
  // blank answer is "not on our list" passes every count-based assertion. The
  // sentence is the behaviour here: one means "you have to pick", the other means
  // "what you picked is not a thing".
  const blank = errs(Validate.check(good({ insurance: '' }), now), 'insurance');
  const unknown = errs(Validate.check(good({ insurance: 'gold' }), now), 'insurance');
  assert.equal(blank.length, 1);
  assert.equal(unknown.length, 1);
  assert.match(blank[0].message, /Choose a cover option/);
  assert.match(unknown[0].message, /not on our list/);
});

test('floors are required for a house or a flat, zero is accepted, an office is not asked', () => {
  bad({ stairs: '' }, 'stairs', 'blank on a flat');
  ok({ stairs: '0' }, 'stairs', 'ground floor');
  ok({ propertyType: 'office', stairs: '' }, 'stairs', 'office');
});

test('floors that are not a whole number in range are refused', () => {
  for (const stairs of ['abc', '2.5', '-1', '21', '1e2']) bad({ stairs }, 'stairs', stairs);
});

test('four floors with no lift is an advisory, not a rejection', () => {
  const r = Validate.check(good({ stairs: '4', lift: false }), now);
  assert.deepEqual(errs(r, 'stairs'), []);
  assert.equal(warns(r, 'stairs').length, 1);
  assert.deepEqual(warns(Validate.check(good({ stairs: '4', lift: true }), now), 'stairs'), []);
});

test('boxes must be a whole number from 1 to 200, and a big job is only flagged', () => {
  for (const boxes of ['0', '201', '12.5', 'many', '']) bad({ boxes }, 'boxes', boxes);
  const r = Validate.check(good({ boxes: '121' }), now);
  assert.deepEqual(errs(r, 'boxes'), []);
  assert.equal(warns(r, 'boxes').length, 1);
});

test('packing items are required only when packing was asked for', () => {
  bad({ packing: true }, 'packingItems', 'packing with no count');
  bad({ packing: true, packingItems: '0' }, 'packingItems', 'zero items');
  ok({ packing: true, packingItems: '30' }, 'packingItems', 'thirty items');
  ok({ packing: false }, 'packingItems', 'no packing');
});

test('a packing count typed and then unchecked is dropped, not carried', () => {
  const r = Validate.check(good({ packing: false, packingItems: '999999' }), now);
  assert.deepEqual(errs(r, 'packingItems'), []);
  assert.equal(r.values.packingItems, undefined);
});

test('notes are capped, and control characters are refused as a bad paste', () => {
  bad({ notes: 'x'.repeat(501) }, 'notes', '501 characters');
  ok({ notes: 'x'.repeat(500) }, 'notes', 'exactly 500');
  bad({ notes: 'van\u0007 we live here' }, 'notes', 'BEL in the text');
});

test('a field name that drifted out of the form is reported, not ignored', () => {
  const r = Validate.check(good({ emaill: 'nope@example.com' }), now);
  const unknown = r.errors.filter(e => e.field.indexOf('_unknown:') === 0);
  assert.equal(unknown.length, 1);
  assert.match(unknown[0].message, /drifted apart/);
});

test('checkboxes sent as the string a form encodes are read as true', () => {
  const r = Validate.check(good({ callback: 'true', lift: 'on', packing: 'true', packingItems: '12' }), now);
  assert.equal(r.values.callback, true);
  assert.equal(r.values.packing, true);
  assert.deepEqual(errs(r, 'packingItems'), []);
});

test('errors and advisories never share a field name', () => {
  const r = Validate.check(good({ moveDate: '2027-01-16', stairs: '5', boxes: '150' }), now);
  assert.deepEqual(r.errors, [], JSON.stringify(r.errors));
  assert.equal(warns(r, 'moveDate').length + warns(r, 'stairs').length + warns(r, 'boxes').length, 3);
});
