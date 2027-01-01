import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('./style.css', import.meta.url), 'utf8');

function luminance(hex) {
  const [r, g, b] = [1, 3, 5]
    .map((start) => parseInt(hex.slice(start, start + 2), 16) / 255)
    .map((value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(first, second) {
  const [light, dark] = [luminance(first), luminance(second)].sort((a, b) => b - a);
  return (light + 0.05) / (dark + 0.05);
}

// The page has two dark blocks: one for the system setting and one for data-theme="dark"
for (const root of [':root:not([data-theme])', ':root[data-theme="dark"]']) {
  test(`the transport text is readable in dark mode with ${root}`, () => {
    const variables = css.slice(css.indexOf(`${root} {`)).split('}')[0];
    const readVariable = (name) => variables.match(new RegExp(`${name}: (#[0-9a-f]{6});`))[1];

    assert.ok(css.includes(`${root} .transport-badge { color: var(--accent); }`));
    assert.ok(contrast(readVariable('--accent'), readVariable('--accent-soft')) >= 4.5);
  });
}

test('the warning sign is readable in both dark blocks', () => {
  for (const root of [':root:not([data-theme])', ':root[data-theme="dark"]']) {
    assert.match(css.slice(css.indexOf(`${root} {`)).split('}')[0], /--warning: #fbbf24;/);
  }
});
