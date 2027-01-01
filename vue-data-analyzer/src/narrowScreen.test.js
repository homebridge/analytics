import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BLOCKS_PER_STEP, NARROW_SCREEN, nextBlockLimit } from './narrowScreen.js';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');

test('the blocks and their styles start at the same width', () => {
  assert.ok(read('./style.css').includes(`@media ${NARROW_SCREEN} {`));
});

test('the list grows in steps and stops at the last plugin', () => {
  assert.equal(nextBlockLimit(BLOCKS_PER_STEP, 6343), BLOCKS_PER_STEP * 2);
  assert.equal(nextBlockLimit(6320, 6343), 6343);
  assert.equal(nextBlockLimit(BLOCKS_PER_STEP, 3), BLOCKS_PER_STEP);
});

test('a block has all the facts of a row in the table', () => {
  const block = read('./components/PluginBlock.vue');
  for (const text of ['Version', 'Owner', 'Created', 'Homebridge 2.0 Ready', 'Verified', 'Certified', 'Transport']) {
    assert.ok(block.includes(`<dt>${text}</dt>`), text);
  }
  for (const text of ['plugin.description', 'plugin.movedTo', 'plugin.lastUpdated', 'getWeeklyNpmDownloads(plugin)', 'starWarning', 'plugin.githubRepo', 'askUi(item.action, plugin)']) {
    assert.ok(block.includes(text), text);
  }
});
