import test from 'node:test';
import assert from 'node:assert/strict';
import { COLUMNS, describeOrder, sortFromChoice } from './sortChoices.js';

test('"Sort by" starts with the most useful direction', () => {
  assert.deepEqual(sortFromChoice('downloads'), { sortKey: 'downloads', sortOrder: 'desc' });
  assert.deepEqual(sortFromChoice('lastUpdated'), { sortKey: 'lastUpdated', sortOrder: 'desc' });
  assert.deepEqual(sortFromChoice('name'), { sortKey: 'name', sortOrder: 'asc' });
});

test('"Default order" takes the sorting away', () => {
  assert.deepEqual(sortFromChoice(''), { sortKey: null, sortOrder: 'asc' });
});

test('each choice has words for both directions', () => {
  for (const { key } of COLUMNS) {
    assert.ok(describeOrder(key, 'asc'), key);
    assert.ok(describeOrder(key, 'desc'), key);
    assert.notEqual(describeOrder(key, 'asc'), describeOrder(key, 'desc'));
  }
});

test('there are no words for a direction without a sorting, or with an unknown one from a link', () => {
  assert.equal(describeOrder(null, 'asc'), '');
  assert.equal(describeOrder('something', 'desc'), '');
});
