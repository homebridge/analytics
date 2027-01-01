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
  assert.deepEqual(run({ search: '?insideUi=true' }), { 'data-inside-ui': '', 'data-theme': 'light' });
  assert.deepEqual(run({ search: '?insideUi=true&theme=dark&certified=true' }), { 'data-inside-ui': '', 'data-theme': 'dark' });
});

test('an older Homebridge UI gets the small version too, as it uses an iframe', () => {
  assert.deepEqual(run({ framed: true }), { 'data-inside-ui': '', 'data-theme': 'light' });
  assert.deepEqual(run({ framed: true, dark: true }), { 'data-inside-ui': '', 'data-theme': 'dark' });
});

test('the small version follows the mode and the colour of the UI, and not the choice for the docs', () => {
  assert.deepEqual(
    run({ search: '?insideUi=true&theme=light&color=orange', stored: 'dark', dark: true }),
    { 'data-inside-ui': 'orange', 'data-theme': 'light' },
  );
});

test('the normal page has the top bar, and the theme of the person or of the computer', () => {
  assert.deepEqual(run(), { 'data-theme': 'light' });
  assert.deepEqual(run({ search: '?insideUi=false', dark: true }), { 'data-theme': 'dark' });
  assert.deepEqual(run({ stored: 'light', dark: true }), { 'data-theme': 'light' });
});

test('the small version fits in the frame of the UI on the smallest phones', () => {
  const css = readFileSync(new URL('./style.css', import.meta.url), 'utf8');
  assert.match(css, /\[data-inside-ui\] body \{ min-width: 0; \}/);
});
