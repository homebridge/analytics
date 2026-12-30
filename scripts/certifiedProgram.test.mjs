import assert from 'node:assert/strict';
import test from 'node:test';

import { addProgramStatus, getCertifiedProgram, programNames, readProgram } from './extractAndStorePluginData.mjs';

const DATA = {
  'homebridge-certified': { applied: '2026-12-29', certified: '2026-12-29', open: [] },
  'homebridge-verified': { applied: '2022-10-22', verified: true, open: ['code-review'] },
  // Was certified before, but something is open again
  'homebridge-reopened': { applied: '2026-12-29', certified: '2026-12-29', open: ['not-a-beta'] },
};
const ok = data => async () => ({ ok: true, json: async () => data });
const failed = async () => ({ ok: false, status: 503, statusText: 'Service Unavailable' });
const previous = () => new Map([
  ['homebridge-certified', { name: 'homebridge-certified', verified: false, inProgram: true, certified: true }],
  ['homebridge-verified', { name: 'homebridge-verified', verified: true, inProgram: true, certified: false }],
  ['homebridge-other', { name: 'homebridge-other', verified: false, inProgram: false, certified: false }],
]);

test('readProgram counts a plugin as certified only when nothing is open', () => {
  assert.deepEqual(Object.fromEntries(readProgram(DATA)), {
    'homebridge-certified': { verified: false, inProgram: true, certified: true },
    'homebridge-verified': { verified: true, inProgram: true, certified: false },
    'homebridge-reopened': { verified: false, inProgram: true, certified: false },
  });
});

test('readProgram refuses data that would remove the status of every plugin', () => {
  for (const data of [null, [], {}, { 'homebridge-a': { verified: true } }]) {
    assert.throws(() => readProgram(data), /no usable entries/);
  }
});

test('addProgramStatus sets both fields on every plugin', async () => {
  const program = await getCertifiedProgram(previous(), { fetchFn: ok(DATA) });
  const plugins = [{ name: 'homebridge-certified' }, { name: 'homebridge-verified' }, { name: 'homebridge-new' }];
  addProgramStatus(plugins, program);

  assert.deepEqual(plugins, [
    { name: 'homebridge-certified', inProgram: true, certified: true },
    { name: 'homebridge-verified', inProgram: true, certified: false },
    { name: 'homebridge-new', inProgram: false, certified: false },
  ]);
  assert.deepEqual(programNames(program, status => status.verified), ['homebridge-verified']);
});

test('the values of the previous run are kept when the program cannot be read', async () => {
  for (const fetchFn of [failed, ok({}), async () => { throw new Error('network down'); }]) {
    const program = await getCertifiedProgram(previous(), { fetchFn });
    const plugins = [{ name: 'homebridge-certified' }, { name: 'homebridge-verified' }, { name: 'homebridge-new' }];
    addProgramStatus(plugins, program);

    assert.equal(program.fetched, false);
    assert.deepEqual(plugins, [
      { name: 'homebridge-certified', inProgram: true, certified: true },
      { name: 'homebridge-verified', inProgram: true, certified: false },
      { name: 'homebridge-new' },
    ]);
    assert.deepEqual(programNames(program, status => status.verified), ['homebridge-verified']);
  }
});

test('no plugin is marked as not certified when there is no earlier program data either', async () => {
  const program = await getCertifiedProgram(new Map([['homebridge-a', { name: 'homebridge-a', verified: true }]]), { fetchFn: failed });
  const plugins = [{ name: 'homebridge-a' }];
  addProgramStatus(plugins, program);

  assert.deepEqual(plugins, [{ name: 'homebridge-a' }]);
  assert.deepEqual(programNames(program, status => status.verified), ['homebridge-a']);
});
