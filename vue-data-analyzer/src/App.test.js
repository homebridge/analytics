import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('the page asks for the newest plugin list and does not use an old copy of the browser', async () => {
  const app = await readFile(new URL('./App.vue', import.meta.url), 'utf8');
  assert.match(app, /fetch\('[^']+\/homebridge_plugins\.json', \{ cache: 'no-cache' \}\)/);
});

test('the page leaves out the Homebridge UI when it is shown inside the UI', async () => {
  const app = await readFile(new URL('./App.vue', import.meta.url), 'utf8');
  assert.match(app, /this\.plugins = getListedPlugins\(await response\.json\(\), this\.insideUi\);/);
});
