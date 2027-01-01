import test from 'node:test';
import assert from 'node:assert/strict';
import { describeAge, shortNumber } from './format.js';

test('a number is short from 10,000 on, in the language of the UI', () => {
  assert.deepEqual([shortNumber(0, 'en'), shortNumber(9999, 'en'), shortNumber(12241, 'en'), shortNumber(264724, 'en')], ['0', '9,999', '12.2K', '265K']);
  assert.equal(shortNumber(9999, 'de'), '9.999');
});

test('the age is rounded down, and in months up to two years', () => {
  const age = date => describeAge(date, 'en', new Date('2027-01-15T12:00:00Z'));
  assert.deepEqual(
    ['2027-01-15', '2027-01-14', '2026-12-16', '2026-12-15', '2025-08-16', '2025-02-15', '2025-01-15', '2020-02-01'].map(age),
    ['1 day ago', '1 day ago', '30 days ago', '1 month ago', '16 months ago', '23 months ago', '2 years ago', '6 years ago'],
  );
  assert.equal(describeAge('2027-01-12', 'de', new Date('2027-01-15T12:00:00Z')), 'vor 3 Tagen');
});
