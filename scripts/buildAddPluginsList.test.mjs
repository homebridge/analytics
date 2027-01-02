import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { buildAddPluginsList, fetchUiList } from './buildAddPluginsList.mjs';

const plugin = (name, more = {}) => ({
  name,
  description: 'Control your lamps',
  keywords: ['homebridge-plugin', 'Example Lamp'],
  version: '1.2.3',
  maintainers: ['someone', 'other'],
  created: '2020-01-02T03:04:05.000Z',
  latestRelease: '2026-05-06T07:08:09.000Z',
  deprecated: false,
  npmDownloads: 100,
  homebridge2ready: 'Not ready',
  ...more,
});

const build = (plugins, uiList = {}) => JSON.parse(JSON.stringify(buildAddPluginsList(plugins, uiList)));

test('a plugin has only the fields with a value', () => {
  assert.deepEqual(build([plugin('homebridge-example-lamp')]), [{
    name: 'homebridge-example-lamp',
    displayName: 'Homebridge Example Lamp',
    description: 'Control your lamps',
    keywords: 'example lamp',
    types: ['lights'],
    version: '1.2.3',
    author: 'someone',
    week: 100,
    released: '2026-05-06',
    created: '2020-01-02',
    hap: true,
  }]);
});

test('only a plugin that lets an assistant control Homebridge is a voice assistant', () => {
  const list = build([
    plugin('homebridge-alexa', { description: 'Control your Homebridge devices with Amazon Alexa.' }),
    plugin('homebridge-gsh', { description: 'Google Smart Home' }),
    plugin('homebridge-alexa-smarthome', { description: 'Control devices connected to Alexa' }),
    plugin('@scope/homebridge-google-home-sync', { description: 'Import Google Home devices' }),
    plugin('homebridge-example', { description: 'Also works with Alexa and Google Home', keywords: ['alexa'] }),
    plugin('homebridge-google-nest', { description: 'Nest' }),
  ]);
  assert.deepEqual(list.map(({ types }) => types?.filter(type => ['voice', 'assistant_devices'].includes(type)) ?? []), [
    ['voice'], ['voice'], ['assistant_devices'], ['assistant_devices'], [], [],
  ]);
});

test('the plugin list of the UI gives the nice name, the author, the icon, the shield and the numbers', () => {
  const [result] = build([plugin('@scope/homebridge-example', { githubStars: 3, homebridge2ready: 'Supported' })], {
    '@scope/homebridge-example': { n: 'Example', a: 'author', i: 'example-icon', open: [], stars: 50, downloads: 9000, bundleWeek: 20 },
  });
  assert.deepEqual(
    [result.displayName, result.author, result.icon, result.check, result.stars, result.total, result.week, result.homebridge2],
    ['Example', 'author', 'example-icon', 'certified', 50, 9000, 120, true],
  );
});

test('a plugin with something open is awaiting, and a serious point is marked', () => {
  const list = build([plugin('homebridge-a'), plugin('homebridge-b'), plugin('homebridge-c')], {
    'homebridge-a': { open: ['has-readme'] },
    'homebridge-b': { open: ['not-archived'] },
  });
  assert.deepEqual(list.map(({ check, serious }) => [check, serious]), [['awaiting', undefined], ['awaiting', true], [undefined, undefined]]);
});

test('it leaves out what the search of the UI leaves out', () => {
  const list = build([
    plugin('homebridge-config-ui-x'),
    plugin('homebridge-hidden'),
    plugin('@hidden/homebridge-a'),
    plugin('homebridge-deprecated', { deprecated: 'Use another one' }),
    { name: 'homebridge-failed', error: 'Error fetching package data' },
    plugin('homebridge-old', { movedTo: '@homebridge-plugins/homebridge-new' }),
    plugin('@homebridge-plugins/homebridge-new'),
  ], { 'homebridge-hidden': { h: 1 }, '@hidden/': { h: 1 } });
  assert.deepEqual(list.map(({ name, oldNames }) => [name, oldNames]), [['@homebridge-plugins/homebridge-new', ['homebridge-old']]]);
});

test('HAP and Matter follow the keywords, and a plugin without them has HAP', () => {
  const list = build([
    plugin('homebridge-a', { keywords: ['supports-matter'] }),
    plugin('homebridge-b', { keywords: ['supports-matter', 'supports-hap'] }),
    plugin('homebridge-c', { keywords: undefined }),
  ]);
  assert.deepEqual(list.map(({ hap, matter }) => [!!hap, !!matter]), [[false, true], [true, true], [true, false]]);
});

test('stars that may be for another project are left out, and so is an unknown number', () => {
  const list = build([
    plugin('homebridge-a', { githubStars: 900, repoPackage: null }),
    plugin('homebridge-b', { githubStars: null }),
    plugin('homebridge-c', { githubStars: 0 }),
  ]);
  assert.deepEqual(list.map(({ stars }) => stars), [undefined, undefined, 0]);
});

test('a broken plugin list of the UI is not used', async () => {
  const answer = (body, ok = true) => async () => ({ ok, status: ok ? 200 : 500, statusText: 'text', json: async () => body });
  await assert.rejects(fetchUiList(answer({}, false)), /500/);
  await assert.rejects(fetchUiList(answer({ 'homebridge-a': { a: 'someone' } })), /no usable entries/);
  assert.ok(await fetchUiList(answer({ 'homebridge-a': { open: [] } })));
});

test('both workflows put the list online', () => {
  for (const [file, text] of [
    ['analytics.yml', /cp homebridge_plugins\.json add_plugins\.json docs\//],
    ['publish-vue.yml', /cp add_plugins\.json "\$\{RUNNER_TEMP\}\/vue-dist\/"/],
  ]) {
    assert.match(readFileSync(new URL(`../.github/workflows/${file}`, import.meta.url), 'utf8'), text);
  }
});
