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

test('the Add Plugins page comes in place of the table, and does not load the large list of the table', async () => {
  const app = await readFile(new URL('./App.vue', import.meta.url), 'utf8');
  assert.match(app, /<AddPlugins v-if="addPlugins" \/>/);
  assert.match(app, /<main v-if="!addPlugins">/);
  assert.match(app, /addPlugins: isAddPluginsView\(\),/);
  assert.match(app, /if \(!this\.addPlugins\) this\.fetchPlugins\(\);/);
});

test('nothing on the Add Plugins page sticks out of the frame, so a phone cannot move it sideways', async () => {
  const css = await readFile(new URL('./add-plugins.css', import.meta.url), 'utf8');
  assert.doesNotMatch(css, /margin(-\w+)?:[^;]*\s-\d/);
});
