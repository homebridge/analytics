import assert from 'node:assert/strict';
import test from 'node:test';

import { addRepoPackages, buildCollectionSummary } from './extractAndStorePluginData.mjs';

const OLD = '2020-01-01';
const today = () => new Date().toISOString().slice(0, 10);

function plugin(name, repo, fields = {}) {
  return { name, repository: { url: `git+https://github.com/${repo}.git` }, githubRepo: `https://github.com/${repo}`, githubStars: 10, maintainers: ['somebody'], ...fields };
}

// `files` has the package.json files by path, such as "owner/repo/packages/name". A missing one is a 404
function reader(files, requested = []) {
  return async (repo, directory) => {
    const path = [repo.owner, repo.repo, directory].filter(Boolean).join('/');
    requested.push(path);
    const file = files[path];
    if (file instanceof Error) throw file;
    return file ?? null;
  };
}

async function check(plugins, files, previous = [], options = {}) {
  await addRepoPackages(plugins, new Map(previous.map(item => [item.name, item])), { fetchPackageJson: reader(files), ...options });
  return plugins[0];
}

const nest = plugin('homebridge-nest', 'chrisjshull/homebridge-nest', { maintainers: ['chrisjshull'], githubStars: 774 });
const nestFiles = { 'chrisjshull/homebridge-nest': { name: 'homebridge-nest' } };

test('a copy that links to the original gets the name of the original, also when the names look the same', async () => {
  const copy = plugin('@ethan021/homebridge-nest', 'chrisjshull/homebridge-nest', { maintainers: ['ethan021'] });
  const original = { ...nest };
  await check([copy, original], nestFiles);
  assert.equal(copy.repoPackage, 'homebridge-nest');
  assert.equal(copy.repoCheckedAt, today());
  assert.equal('repoPackage' in original, false);
  assert.equal(original.repoCheckedAt, today());
});

test('a plugin in a repository with another name has no warning', async () => {
  const result = await check([plugin('homebridge-hue', 'someone/hue-project')], { 'someone/hue-project': { name: 'Homebridge-Hue' } });
  assert.equal('repoPackage' in result, false);
  assert.equal(result.repoCheckedAt, today());
});

test('a plugin is found in the folders of a repository with several packages', async () => {
  const cases = [
    [{ url: 'https://github.com/dgreif/ring', directory: './apps/hb/' }, 'apps/hb', {}],
    ['https://github.com/dgreif/ring', 'packages/homebridge-ring', {}],
    ['https://github.com/dgreif/ring', 'plugins/homebridge-ring', {}],
    ['https://github.com/dgreif/ring', 'libs/homebridge-ring', { workspaces: ['libs/*'] }],
    ['https://github.com/dgreif/ring', 'the-plugin', { workspaces: { packages: ['the-plugin'] } }],
  ];
  for (const [repository, directory, root] of cases) {
    const result = await check([plugin('homebridge-ring', 'dgreif/ring', { repository })], {
      'dgreif/ring': { name: 'ring', ...root },
      [`dgreif/ring/${directory}`]: { name: 'homebridge-ring' },
    });
    assert.equal('repoPackage' in result, false, directory);
    assert.equal(result.repoCheckedAt, today());
  }
});

test('a moved plugin has no warning when the repository has its new name', async () => {
  const movedTo = '@homebridge-plugins/homebridge-camera-ffmpeg';
  const files = { 'Sunoo/homebridge-camera-ffmpeg': { name: movedTo } };
  const moved = plugin('homebridge-camera-ffmpeg', 'Sunoo/homebridge-camera-ffmpeg', { movedTo });
  const copy = plugin('homebridge-camera-ffmpeg-2way', 'Sunoo/homebridge-camera-ffmpeg', { maintainers: ['other'] });
  await check([moved, copy, plugin(movedTo, 'homebridge-plugins/homebridge-camera-ffmpeg', { maintainers: ['bwp91'] })], files);
  assert.equal('repoPackage' in moved, false);
  assert.equal(copy.repoPackage, movedTo);
});

test('a plugin that is added to the list of moved plugins is checked again at once', async () => {
  const fields = { repoPackage: 'homebridge-new', repoCheckedAt: today() };
  const result = await check(
    [plugin('homebridge-old', 'a/homebridge-old', { movedTo: 'homebridge-new' })],
    { 'a/homebridge-old': { name: 'homebridge-new' } },
    [plugin('homebridge-old', 'a/homebridge-old', fields)],
  );
  assert.equal('repoPackage' in result, false);
});

test('another plugin by the same person gives no warning', async () => {
  const files = { 'plasticrake/homebridge-hs100': { name: 'homebridge-tplink-smarthome' } };
  const other = plugin('homebridge-tplink-smarthome', 'plasticrake/homebridge-tplink-smarthome', { maintainers: ['npmname'] });
  for (const old of [
    plugin('homebridge-hs100', 'plasticrake/homebridge-hs100', { maintainers: ['NpmName'] }),
    plugin('homebridge-hs100', 'plasticrake/homebridge-hs100', { maintainers: ['PlasticRake'] }),
    plugin('@plasticrake/hs100', 'plasticrake/homebridge-hs100'),
  ]) {
    const result = await check([old, other], files);
    assert.equal('repoPackage' in result, false);
    assert.equal(result.repoCheckedAt, today());
  }
});

test('no other package is named when it is not clear', async () => {
  const cases = {
    'no package.json': null,
    'a package.json that is not valid': {},
    'a name that is not a plugin in our list': { name: 'ring' },
    'a name with HTML': { name: '<img src=x onerror=alert(1)>' },
    'a name that is not text': { name: ['homebridge-nest'] },
    'a repository with several packages': { name: 'homebridge-nest', workspaces: ['packages/*'] },
  };
  for (const [title, root] of Object.entries(cases)) {
    const result = await check([plugin('homebridge-flo', 'homebridge/homebridge-examples'), { ...nest }], { 'homebridge/homebridge-examples': root });
    assert.equal(result.repoPackage, null, title);

    const sameName = await check([plugin('homebridge-flo', 'someone/Homebridge-Flo'), { ...nest }], { 'someone/Homebridge-Flo': root });
    assert.equal('repoPackage' in sameName, false, `${title}, with the name of the plugin`);
    assert.equal(sameName.repoCheckedAt, today());
  }
});

test('a failed request keeps the last result and never makes a warning', async () => {
  const files = { 'chrisjshull/homebridge-nest': new Error('timeout') };
  const copy = () => plugin('homebridge-nest-lock', 'chrisjshull/homebridge-nest');

  const first = await check([copy(), { ...nest }], files);
  assert.equal('repoPackage' in first, false);
  assert.equal('repoCheckedAt' in first, false);

  for (const repoPackage of ['homebridge-nest', null]) {
    const later = await check([copy(), { ...nest }], files, [{ ...copy(), repoPackage, repoCheckedAt: OLD }]);
    assert.equal(later.repoPackage, repoPackage);
    assert.equal(later.repoCheckedAt, OLD);
  }

  // Also when the first file can be read and a later one can not
  const partly = await check([plugin('homebridge-ring', 'dgreif/ring')], {
    'dgreif/ring': { name: 'ring' },
    'dgreif/ring/packages/homebridge-ring': new Error('timeout'),
  });
  assert.equal('repoPackage' in partly, false);
  assert.equal('repoCheckedAt' in partly, false);
});

test('a fresh result is kept without a request, and an old one or one of another repository is not', async () => {
  const requested = [];
  const options = { fetchPackageJson: reader(nestFiles, requested) };
  const copy = () => plugin('homebridge-nest-lock', 'chrisjshull/homebridge-nest');
  const before = { ...copy(), repoPackage: null, repoCheckedAt: today() };

  assert.equal((await check([copy()], {}, [before], options)).repoPackage, null);
  assert.deepEqual(requested, []);

  const originals = () => [copy(), { ...nest, repoCheckedAt: undefined }];
  assert.equal((await check(originals(), {}, [{ ...before, repoCheckedAt: OLD }], options)).repoPackage, 'homebridge-nest');
  assert.equal((await check(originals(), {}, [{ ...before, githubRepo: 'https://github.com/a/b' }], options)).repoPackage, 'homebridge-nest');
});

test('a warning goes away when the plugin is found later', async () => {
  const fixed = plugin('homebridge-nest-lock', 'someone/homebridge-nest');
  const result = await check([fixed], { 'someone/homebridge-nest': { name: 'homebridge-nest-lock' } }, [{ ...fixed, repoPackage: 'homebridge-nest', repoCheckedAt: OLD }]);
  assert.equal('repoPackage' in result, false);
  assert.equal(result.repoCheckedAt, today());
});

test('a run checks a limited number of plugins: never checked first, then by stars, then the oldest', async () => {
  const names = ['old', 'older', 'few-stars', 'many-stars'];
  const plugins = () => names.map(name => plugin(name, `a/${name}`, { githubStars: name === 'many-stars' ? 500 : 5 }));
  const previous = [['old', '2020-02-01'], ['older', '2020-01-01']].map(([name, repoCheckedAt]) => ({ ...plugin(name, `a/${name}`), repoCheckedAt }));
  const files = Object.fromEntries(names.map(name => [`a/${name}`, { name }]));

  for (const [requestLimit, expected] of [[1, ['a/many-stars']], [3, ['a/many-stars', 'a/few-stars', 'a/older']]]) {
    const requested = [];
    await check(plugins(), {}, previous, { requestLimit, fetchPackageJson: reader(files, requested) });
    assert.deepEqual(requested, expected);
  }
});

test('plugins with the same repository read its file once, and one without stars is not checked', async () => {
  const requested = [];
  const plugins = [{ ...nest }, plugin('homebridge-nest-lock', 'ChrisJShull/homebridge-nest'), plugin('homebridge-gone', 'a/gone', { githubStars: null })];
  await check(plugins, {}, [], { fetchPackageJson: reader({ ...nestFiles, 'ChrisJShull/homebridge-nest': { name: 'homebridge-nest' } }, requested) });
  assert.equal(requested.filter(path => path.toLowerCase() === 'chrisjshull/homebridge-nest').length, 1);
  assert.equal(requested.some(path => path.startsWith('a/')), false);
  assert.equal('repoCheckedAt' in plugins[2], false);
});

test('the run stops asking when GitHub refuses more requests', async () => {
  const plugins = Array.from({ length: 50 }, (_, index) => plugin(`homebridge-${index}`, `a/homebridge-${index}`));
  let requests = 0;
  await check(plugins, {}, [], {
    fetchPackageJson: async () => {
      requests++;
      throw Object.assign(new Error('429 Too Many Requests'), { status: 429 });
    },
  });
  assert.ok(requests <= 5, `${requests} requests`);
  assert.ok(plugins.every(item => !('repoPackage' in item) && !('repoCheckedAt' in item)));
});

test('the package.json is read from the default branch, and only a 404 counts as missing', async t => {
  const urls = [];
  let answer;
  t.mock.method(globalThis, 'fetch', async url => {
    urls.push(url);
    return answer;
  });
  const run = async (status, body) => {
    answer = { ok: status === 200, status, statusText: '', text: async () => body };
    const item = plugin('homebridge-flo', 'homebridge/homebridge-examples');
    await addRepoPackages([item], new Map());
    return item;
  };

  assert.equal('repoPackage' in await run(200, '\uFEFF{"name":"homebridge-flo"}'), false);
  assert.deepEqual(urls, ['https://raw.githubusercontent.com/homebridge/homebridge-examples/HEAD/package.json']);
  assert.equal((await run(200, '{ not valid')).repoPackage, null);
  assert.equal((await run(404, '')).repoPackage, null);
  for (const status of [403, 429, 500]) assert.equal('repoCheckedAt' in await run(status, ''), false);
});

test('the run summary counts the checked plugins and the warnings', () => {
  const plugins = [
    { name: 'a', githubStars: 5, repoCheckedAt: '2026-12-31' },
    { name: 'b', githubStars: 5, repoCheckedAt: '2026-12-31', repoPackage: 'a' },
    { name: 'c', githubStars: 5, repoCheckedAt: '2026-12-31', repoPackage: null },
    { name: 'd', githubStars: 5 },
  ];
  const summary = buildCollectionSummary({ plugins });
  assert.match(summary, /\| Repository checked for the plugin \| 3 \|/);
  assert.match(summary, /\| With a warning about the stars \| 2 \|/);
});
