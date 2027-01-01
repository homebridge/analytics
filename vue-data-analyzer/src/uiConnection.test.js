import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { connectToUi, isAddPluginsView, readUiMessage, t, tellUi, ui } from './uiConnection.js';
import { FILTERS, SORTS, TYPES } from './findPlugins.js';

function frame(search = '', insideUi = true) {
  const sent = [];
  const listeners = new Set();
  const win = {
    sent,
    listeners,
    parent: { postMessage: (...message) => sent.push(message) },
    location: { search },
    document: { documentElement: { hasAttribute: name => insideUi && name === 'data-inside-ui' } },
    addEventListener: (type, listener) => listeners.add(listener),
    removeEventListener: (type, listener) => listeners.delete(listener),
  };
  return win;
}

test('only a UI that asks for it gets the page, so older versions keep the table', () => {
  assert.equal(isAddPluginsView(frame('?insideUi=true&view=addPlugins')), true);
  assert.equal(isAddPluginsView(frame('?insideUi=true&actions=true')), false);
  assert.equal(isAddPluginsView(frame('?view=addPlugins', false)), false);
});

test('the UI gives its texts, and a text that it does not know is English', () => {
  assert.equal(t('filters'), 'Filters');
  assert.equal(readUiMessage({ type: 'homebridge-ui', language: 'de', texts: { filters: 'Filter', found: 'Gefunden: {{ count }}', bad: 3 } }), true);
  assert.equal(t('filters'), 'Filter');
  assert.equal(t('found', { count: '1.234' }), 'Gefunden: 1.234');
  assert.equal(t('certified'), 'Certified');
  assert.equal(ui.language, 'de');
  assert.equal('bad' in ui.texts, false);
  ui.texts = {};
});

test('the UI gives the installed plugins, also again after an install', () => {
  readUiMessage({ type: 'homebridge-ui', installed: [{ name: 'homebridge-a', version: '1.0.0', update: false }] });
  assert.deepEqual(Object.keys(ui.installed), ['homebridge-a']);
  readUiMessage({ type: 'homebridge-ui', installed: [{ name: 'homebridge-a' }, { name: 'homebridge-b' }] });
  assert.deepEqual(Object.keys(ui.installed), ['homebridge-a', 'homebridge-b']);
});

test('only the window around the page can give this, and only with the right message', () => {
  const win = frame();
  let answers = 0;
  const disconnect = connectToUi(() => answers++, win);
  const [listener] = win.listeners;
  listener({ source: {}, data: { type: 'homebridge-ui' } });
  listener({ source: win.parent, data: { type: 'other' } });
  listener({ source: win.parent, data: null });
  assert.equal(answers, 0);
  listener({ source: win.parent, data: { type: 'homebridge-ui' } });
  assert.equal(answers, 1);
  disconnect();
  assert.equal(win.listeners.size, 0);
});

test('the page tells the UI how it is doing, and nobody when there is no UI', () => {
  const win = frame();
  tellUi('homebridge-plugins-ready', win);
  assert.deepEqual(win.sent, [[{ type: 'homebridge-plugins-ready' }, '*']]);
  win.parent = win;
  win.postMessage = () => assert.fail('there is no UI');
  tellUi('homebridge-plugins-ready', win);
});

test('every text of the page exists', () => {
  const files = ['AddPlugins.vue', 'AddPluginCard.vue'].map(file => readFileSync(new URL(`./components/${file}`, import.meta.url), 'utf8')).join('\n');
  const keys = [...files.matchAll(/\bt\('(\w+)'/g), ...files.matchAll(/label: '(\w+)'/g)].map(match => match[1]);
  assert.ok(keys.length > 15);
  for (const key of [...keys, 'none_filters', ...TYPES, ...Object.keys(FILTERS), ...Object.keys(SORTS), 'popular', 'new', 'install', 'update', 'shield_certified', 'shield_awaiting', 'shield_unknown']) {
    assert.doesNotThrow(() => t(key), key);
  }
});

test('the page tells the UI when it is there and when it has no list', () => {
  const page = readFileSync(new URL('./components/AddPlugins.vue', import.meta.url), 'utf8');
  assert.ok(page.indexOf("tellUi('homebridge-plugins-ready')") < page.indexOf('await fetch('));
  assert.match(page, /catch \(error\) \{[^}]+tellUi\('homebridge-plugins-failed'\)/);
});
