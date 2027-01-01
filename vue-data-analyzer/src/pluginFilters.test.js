import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  compareStarDataQuality,
  getListedPlugins,
  getStarWarning,
  getWeeklyNpmDownloads,
  matchesNumericFilter,
  matchesOptionFilter,
  OPTION_FILTERS,
  TEXT_LABELS,
  defaultViewState,
  describeActiveFilters,
  viewStateFromQuery,
  viewStateToQuery,
} from './pluginFilters.js';

test('matchesNumericFilter supports equal, greater, and less comparisons', () => {
  assert.equal(matchesNumericFilter(10, 10, 'equal'), true);
  assert.equal(matchesNumericFilter(11, 10, 'greater'), true);
  assert.equal(matchesNumericFilter(9, 10, 'less'), true);
  assert.equal(matchesNumericFilter(10, '', 'equal'), true);
  assert.equal(matchesNumericFilter(null, 10, 'equal'), false);
});

test('getWeeklyNpmDownloads prefers the uncombined npm metric', () => {
  assert.equal(getWeeklyNpmDownloads({ downloads: 12162, npmDownloads: 95, githubDownloads: 12067 }), 95);
  assert.equal(getWeeklyNpmDownloads({ downloads: 42 }), 42);
});

test('the transport filter shows the plugins of every checked option', () => {
  const hap = { keywords: ['supports-hap'] };
  const matter = { keywords: ['supports-matter'] };
  const both = { keywords: ['supports-hap', 'supports-matter'] };
  const shown = checked => [hap, matter, both].filter(plugin => matchesOptionFilter(plugin, 'transport', checked));

  assert.deepEqual(shown(['HAP']), [hap]);
  assert.deepEqual(shown(['Matter']), [matter]);
  assert.deepEqual(shown(['HAP + Matter']), [both]);
  assert.deepEqual(shown(['Matter', 'HAP + Matter']), [matter, both]);
  assert.deepEqual(shown(['HAP', 'Matter', 'HAP + Matter']), [hap, matter, both]);
  assert.deepEqual(shown([]), []);
});

test('missing data matches no single option, but does show when all options are checked', () => {
  for (const key of ['inProgram', 'certified', 'verified']) {
    assert.equal(matchesOptionFilter({ [key]: true }, key, ['true']), true);
    assert.equal(matchesOptionFilter({ [key]: true }, key, ['false']), false);
    assert.equal(matchesOptionFilter({ [key]: false }, key, ['false']), true);
    assert.equal(matchesOptionFilter({}, key, ['true']), false);
    assert.equal(matchesOptionFilter({}, key, ['false']), false);
    assert.equal(matchesOptionFilter({}, key, ['true', 'false']), true);
  }
});

test('the co-maintained filter shows the plugins of the Homebridge Plugins organization, without old names', () => {
  const govee = { name: '@homebridge-plugins/homebridge-govee' };
  const oldName = { name: '@homebridge-plugins/homebridge-lutron-caseta-leap', movedTo: '@homebridge-plugins/homebridge-lutron' };
  const others = [
    { name: 'homebridge-govee', movedTo: '@homebridge-plugins/homebridge-govee' },
    { name: '@homebridge-plugins-other/homebridge-x' },
    { name: 'homebridge-plugins-x' },
    { name: '@someone/homebridge-plugins' },
  ];
  const shown = checked => [govee, oldName, ...others].filter(plugin => matchesOptionFilter(plugin, 'coMaintained', checked));

  assert.deepEqual(shown(['true']), [govee]);
  assert.deepEqual(shown(['false']), [oldName, ...others]);
  assert.deepEqual(shown(['true', 'false']), [govee, oldName, ...others]);
});

test('the co-maintained filter can be linked, and old links without it still show everything', () => {
  const state = viewStateFromQuery('?coMaintained=true');
  assert.deepEqual(state.filters.coMaintained, ['true']);
  assert.equal(viewStateToQuery(state), 'coMaintained=true');

  const old = viewStateFromQuery('?name=%40homebridge-plugins%2F');
  assert.deepEqual(old.filters.coMaintained, ['true', 'false']);
  assert.equal(old.filters.name, '@homebridge-plugins/');
  assert.equal(viewStateToQuery(old), 'name=%40homebridge-plugins%2F');
});

test('the filters that are on have a short text', () => {
  const texts = search => describeActiveFilters(viewStateFromQuery(search));

  assert.deepEqual(texts(''), []);
  assert.deepEqual(texts('?sort=downloads&order=desc'), []);
  assert.deepEqual(texts('?coMaintained=true'), ['Co-maintained']);
  assert.deepEqual(texts('?inProgram=true&certified=false'), ['In the Program', 'Not Certified']);
  assert.deepEqual(texts('?verified=none'), ['Verified: None']);
  assert.deepEqual(texts('?transport=Matter,HAP%20%2B%20Matter'), ['Transport: Matter, HAP + Matter']);
  assert.deepEqual(texts('?name=govee&downloads=100&downloadsComparison=greater&githubStars=0'), ['Name: govee', 'npm Downloads > 100', 'GitHub Stars = 0']);
  assert.deepEqual(texts('?lastUpdated=2026-01-01'), ['Last Updated after 2026-01-01']);
});

test('every filter has a text when it is on', () => {
  for (const [key, value] of Object.entries(defaultViewState().filters)) {
    const state = defaultViewState();
    state.filters[key] = Array.isArray(value) ? value.slice(0, 1) : '5';
    assert.equal(describeActiveFilters(state).length, 1, key);
  }
});

test('the page has a field for every filter', () => {
  const table = readFileSync(new URL('./components/DataTable.vue', import.meta.url), 'utf8');
  const fields = table.slice(table.indexOf('id="filter-fields"'), table.indexOf('<div class="summary">'));
  assert.ok(fields.includes('in TEXT_LABELS"'));
  assert.ok(fields.includes('in OPTION_FILTERS"'));
  for (const key of Object.keys(defaultViewState().filters)) {
    if (key in TEXT_LABELS || key in OPTION_FILTERS) continue;
    assert.ok(fields.includes(`v-model="filters.${key}" v-model:comparison="${key}Comparison"`), key);
  }
});

const nestRepo = { githubRepo: 'https://github.com/chrisjshull/homebridge-nest', githubStars: 774 };

test('the star warning names the plugin that the stars belong to', () => {
  assert.equal(
    getStarWarning({ name: '@ethan021/homebridge-nest', ...nestRepo, repoPackage: 'homebridge-nest' }),
    'These stars belong to homebridge-nest, not to this plugin.'
  );
});

test('the star warning names no other plugin when it is not clear', () => {
  assert.equal(
    getStarWarning({ name: 'homebridge-flo', githubRepo: 'https://github.com/homebridge/homebridge-examples', githubStars: 92, repoPackage: null }),
    'We could not find this plugin in the linked repository. These stars may belong to another project.'
  );
});

test('there is no star warning for a plugin that is in its repository, not checked yet, or without stars', () => {
  const ring = { name: 'homebridge-ring', githubRepo: 'https://github.com/dgreif/ring', githubStars: 1561 };
  assert.equal(getStarWarning({ ...ring, repoCheckedAt: '2026-12-31' }), null);
  assert.equal(getStarWarning(ring), null);
  assert.equal(getStarWarning({ name: 'homebridge-gone', githubRepo: 'https://github.com/a/b', githubStars: null, repoPackage: 'homebridge-b' }), null);
  assert.equal(getStarWarning({ name: 'homebridge-example' }), null);
});

test('the page shows the star warning as text only, and asks nobody for a review', () => {
  const table = readFileSync(new URL('./components/DataTable.vue', import.meta.url), 'utf8');
  assert.match(table, /v-if="getStarWarning\(plugin\)"[^>]*:title="getStarWarning\(plugin\)"/);
  assert.doesNotMatch(table, /v-html|requires review/);
});

test('the star data quality filter separates the plugins with a warning from the others', () => {
  const copy = { name: 'homebridge-nest-lock', ...nestRepo, repoPackage: 'homebridge-nest' };
  const unclear = { name: 'homebridge-flo', githubStars: 92, repoPackage: null };
  const other = { name: 'homebridge-example' };
  const shown = checked => [copy, unclear, other].filter(plugin => matchesOptionFilter(plugin, 'starDataQuality', checked));

  assert.deepEqual(shown(['potential-mismatch']), [copy, unclear]);
  assert.deepEqual(shown(['no-mismatch']), [other]);
  assert.deepEqual(shown(['potential-mismatch', 'no-mismatch']), [copy, unclear, other]);
});

test('compareStarDataQuality places plugins with a warning last', () => {
  const original = { name: 'homebridge-nest', ...nestRepo, githubStars: 10 };
  const copy = { name: '@ethan021/homebridge-nest', ...nestRepo, repoPackage: 'homebridge-nest' };
  assert.ok(compareStarDataQuality(original, copy) < 0);
  assert.ok(compareStarDataQuality(copy, original) > 0);
  assert.equal(compareStarDataQuality(original, original), 0);
});

test('viewStateFromQuery reads filters, comparisons and sorting', () => {
  const state = viewStateFromQuery('?verified=true&downloads=100&downloadsComparison=greater&sort=downloads&order=desc&unknown=1');
  assert.deepEqual(state.filters.verified, ['true']);
  assert.equal(state.filters.downloads, 100);
  assert.equal(state.downloadsComparison, 'greater');
  assert.equal(state.sortKey, 'downloads');
  assert.equal(state.sortOrder, 'desc');
  assert.equal(state.filters.name, '');
});

test('the program filters can be linked, and old links with verified=true still work', () => {
  const state = viewStateFromQuery('?inProgram=true&certified=false&sort=certified&order=desc');
  assert.deepEqual(state.filters.inProgram, ['true']);
  assert.deepEqual(state.filters.certified, ['false']);
  assert.equal(viewStateToQuery(state), 'inProgram=true&certified=false&sort=certified&order=desc');

  const old = viewStateFromQuery('?verified=true');
  assert.deepEqual(old.filters.verified, ['true']);
  assert.deepEqual(old.filters.inProgram, ['true', 'false']);
  assert.deepEqual(old.filters.certified, ['true', 'false']);
  assert.equal(viewStateToQuery(old), 'verified=true');
});

test('viewStateFromQuery ignores non-numeric values for numeric filters', () => {
  assert.equal(viewStateFromQuery('?githubStars=lots').filters.githubStars, '');
});

test('viewStateToQuery omits defaults and round-trips', () => {
  assert.equal(viewStateToQuery(defaultViewState()), '');

  const state = defaultViewState();
  state.filters.verified = ['true'];
  state.filters.githubStars = 50;
  state.githubStarsComparison = 'greater';
  state.sortKey = 'githubStars';
  state.sortOrder = 'desc';
  const query = viewStateToQuery(state);
  assert.equal(query, 'githubStars=50&verified=true&githubStarsComparison=greater&sort=githubStars&order=desc');
  assert.deepEqual(viewStateFromQuery(query), state);
});

test('every option filter starts with all options checked, and stays out of the link', () => {
  const state = viewStateFromQuery('');
  for (const [key, { options }] of Object.entries(OPTION_FILTERS)) {
    assert.deepEqual(state.filters[key], options.map(option => option.value));
  }
  assert.equal(viewStateToQuery(state), '');
});

test('a link keeps several checked options, and also none', () => {
  const state = defaultViewState();
  state.filters.transport = ['Matter', 'HAP + Matter'];
  state.filters.verified = [];
  const query = viewStateToQuery(state);
  assert.equal(query, 'verified=none&transport=Matter,HAP+%2B+Matter');
  assert.deepEqual(viewStateFromQuery(query), state);
});

test('every link with one option from before still works', () => {
  for (const [key, { options }] of Object.entries(OPTION_FILTERS)) {
    for (const { value } of options) {
      assert.deepEqual(viewStateFromQuery(`?${key}=${encodeURIComponent(value)}`).filters[key], [value]);
    }
  }
});

test('unknown options in a link are ignored', () => {
  assert.deepEqual(viewStateFromQuery('?transport=Zigbee,Matter').filters.transport, ['Matter']);
  assert.deepEqual(viewStateFromQuery('?transport=Zigbee').filters.transport, ['HAP', 'Matter', 'HAP + Matter']);
});

test('the Homebridge UI itself is not in the list inside the UI, but it is on the normal page', () => {
  const plugins = [{ name: 'homebridge-config-ui-x' }, { name: 'homebridge-config-ui-x-hoobs' }, { name: 'homebridge-example' }];
  assert.deepEqual(getListedPlugins(plugins, true).map(plugin => plugin.name), ['homebridge-config-ui-x-hoobs', 'homebridge-example']);
  assert.deepEqual(getListedPlugins(plugins, false), plugins);
});
