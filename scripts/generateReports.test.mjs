import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('./generateReports.mjs', import.meta.url));

function plugin(name, values) {
  return {
    name,
    description: 'One | two',
    owner: 'owner',
    latestRelease: new Date().toISOString(),
    npmDownloads: 100,
    engines: { homebridge: '^1.8.0' },
    verified: false,
    inProgram: false,
    certified: false,
    ...values,
  };
}

// The script reads and writes in the folder above the current one, so run it in a temporary folder
function generateReports(t, plugins) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'analytics-reports-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.mkdirSync(path.join(root, 'scripts'));
  fs.writeFileSync(path.join(root, 'homebridge_plugins.json'), JSON.stringify(plugins));
  execFileSync(process.execPath, [script], { cwd: path.join(root, 'scripts') });
  return (name) => fs.readFileSync(path.join(root, `plugin_summary_${name}_report.md`), 'utf8');
}

const plugins = [
  plugin('homebridge-outside'),
  plugin('homebridge-new', { inProgram: true }),
  plugin('homebridge-old', { inProgram: true, verified: true }),
  plugin('homebridge-certified', { inProgram: true, verified: true, certified: true }),
  plugin('homebridge-ready', { inProgram: true, certified: true, engines: { homebridge: '^2.0.0' } }),
];

test('the not ready reports list plugins in the program and show if they are certified', (t) => {
  const read = generateReports(t, plugins);

  for (const name of ['downloads', 'release']) {
    const report = read(name);
    const rows = report.split('\n').filter((line) => line.startsWith('| homebridge-'));
    assert.deepEqual(rows.map((row) => row.split(' | ').map((cell) => cell.replace(/^\| | \|$/g, ''))).map((cells) => [cells[0], cells[4]]), [
      ['homebridge-certified', 'true'],
      ['homebridge-new', 'false'],
      ['homebridge-old', 'false'],
    ]);
    assert.match(report, /\| Certified \| Homebridge 2 Status \|/);
    assert.match(report, /Total Plugins Homebridge 2 Ready:\*\* 1</);
    assert.match(report, /Total Plugins Not Homebridge 2 Ready:\*\* 3/);
  }
});

test('the program report lists every plugin in the program', (t) => {
  const report = generateReports(t, plugins)('program');

  assert.match(report, /Total Plugins in the Program:\*\* 4</);
  assert.match(report, /\*\*Certified:\*\* 2</);
  assert.match(report, /\*\*Homebridge 2 Ready:\*\* 1/);
  assert.match(report, /\[homebridge-new\]\(https:\/\/www\.npmjs\.com\/package\/homebridge-new\) \| One \\\| two \| owner \| .* \| 100 \| false \| Not ready \|/);
  assert.doesNotMatch(report, /homebridge-outside/);
});

test('the verified report still lists only verified plugins', (t) => {
  const report = generateReports(t, plugins)('verified');

  assert.match(report, /Total Verified Plugins:\*\* 2</);
  assert.doesNotMatch(report, /homebridge-new/);
});
