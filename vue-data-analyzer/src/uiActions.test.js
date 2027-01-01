import test from 'node:test';
import assert from 'node:assert/strict';
import { askUi, canAskUi } from './uiActions.js';

function page(search, framed) {
  const sent = [];
  const win = { location: { search } };
  win.parent = framed ? { postMessage: (...message) => sent.push(message) } : win;
  return { win, sent };
}

test('the buttons are only there when the Homebridge UI asks for them', () => {
  assert.equal(canAskUi(page('?insideUi=true&actions=true', true).win), true);
  assert.equal(canAskUi(page('?insideUi=true', true).win), false);
  assert.equal(canAskUi(page('', true).win), false);
});

test('the buttons are not there without a UI around the page, as nothing would answer', () => {
  assert.equal(canAskUi(page('?insideUi=true&actions=true', false).win), false);
});

test('the UI gets the action, the name and the new name of a plugin that moved', () => {
  const { win, sent } = page('?actions=true', true);
  askUi('install', { name: 'homebridge-old', movedTo: '@homebridge-plugins/homebridge-new', owner: 'someone' }, win);
  askUi('info', { name: 'homebridge-example' }, win);
  assert.deepEqual(sent, [
    [{ type: 'homebridge-plugin', action: 'install', name: 'homebridge-old', movedTo: '@homebridge-plugins/homebridge-new' }, '*'],
    [{ type: 'homebridge-plugin', action: 'info', name: 'homebridge-example', movedTo: null }, '*'],
  ]);
});
