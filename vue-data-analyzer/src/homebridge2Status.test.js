import test from 'node:test';
import assert from 'node:assert/strict';
import { getHomebridge2Status } from './homebridge2Status.js';

test('getHomebridge2Status reads support from the homebridge engine', () => {
  assert.equal(getHomebridge2Status({ engines: { homebridge: '^1.9.0 || ^2.0.0' } }), 'Supported');
  assert.equal(getHomebridge2Status({ engines: { homebridge: '>=2.0.0-beta.0' } }), 'Supported');
  assert.equal(getHomebridge2Status({ engines: { homebridge: '>=1.0.0' } }), 'Not ready');
  assert.equal(getHomebridge2Status({ engines: {} }), 'Not ready');
  assert.equal(getHomebridge2Status({}), 'Not ready');
});

test('getHomebridge2Status marks a package that moved without Homebridge 2 support as moved', () => {
  const movedTo = '@homebridge-plugins/homebridge-camera-ffmpeg';
  assert.equal(getHomebridge2Status({ engines: { homebridge: '>=1.0.0' }, movedTo }), 'Moved');
  assert.equal(getHomebridge2Status({ engines: { homebridge: '^1.6.0 || ^2.0.0' }, movedTo }), 'Supported');
});
