import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const script = html.match(/<script>([\s\S]+?)<\/script>/)[1];

// Runs the small script of index.html, and gives the attributes that it puts on <html>
function run({ search = '', framed = false, stored = null, dark = false } = {}) {
  const attributes = {};
  const window = {};
  window.self = window;
  window.top = framed ? {} : window;
  runInNewContext(script, {
    window,
    URLSearchParams,
    location: { search },
    localStorage: { getItem: key => (key === 'docs-theme' ? stored : null) },
    matchMedia: () => ({ matches: dark }),
    document: {
      documentElement: { setAttribute: (name, value) => { attributes[name] = value; } },
      createElement: () => ({}),
      head: { appendChild() {} },
    },
  });
  return attributes;
}

test('insideUi=true gives the small version', () => {
  assert.deepEqual(run({ search: '?insideUi=true' }), { 'data-inside-ui': '' });
  assert.deepEqual(run({ search: '?insideUi=true&theme=dark&certified=true' }), { 'data-inside-ui': '' });
});

test('an older Homebridge UI gets the small version too, as it uses an iframe', () => {
  assert.deepEqual(run({ framed: true }), { 'data-inside-ui': '' });
});

test('the normal page has the top bar, and the theme of the person or of the computer', () => {
  assert.deepEqual(run(), { 'data-theme': 'light' });
  assert.deepEqual(run({ search: '?insideUi=false', dark: true }), { 'data-theme': 'dark' });
  assert.deepEqual(run({ stored: 'light', dark: true }), { 'data-theme': 'light' });
});
