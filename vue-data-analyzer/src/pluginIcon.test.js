import test from 'node:test';
import assert from 'node:assert/strict';
import { getPluginIcon } from './pluginIcon.js';

test('getPluginIcon gives the address of the icon in homebridge/plugins', () => {
  assert.equal(
    getPluginIcon({ icon: 'icons/homebridge-example.png' }),
    'https://raw.githubusercontent.com/homebridge/plugins/latest/icons/homebridge-example.png',
  );
});

test('getPluginIcon gives nothing for a plugin without an icon', () => {
  assert.equal(getPluginIcon({ name: 'homebridge-example' }), null);
  assert.equal(getPluginIcon(undefined), null);
});
