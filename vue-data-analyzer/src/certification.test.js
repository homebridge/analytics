import test from 'node:test';
import assert from 'node:assert/strict';
import { CERTIFICATION, getCertification } from './certification.js';

test('getCertification gives the three levels of the program', () => {
  assert.equal(getCertification({ inProgram: true, certified: true }), 'certified');
  assert.equal(getCertification({ inProgram: true, certified: false }), 'awaiting');
  assert.equal(getCertification({ inProgram: false, certified: false }), 'not-checked');
});

test('getCertification does not call a plugin "not checked" when the data is missing', () => {
  assert.equal(getCertification({ verified: true }), 'unknown');
  assert.equal(getCertification({ verified: false }), 'unknown');
  assert.equal(CERTIFICATION[getCertification({})].label, 'No data yet');
});
