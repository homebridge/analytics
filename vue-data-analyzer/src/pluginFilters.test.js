import test from 'node:test';
import assert from 'node:assert/strict';
import {
  hasPotentialGithubMismatch,
  compareStarDataQuality,
  getWeeklyNpmDownloads,
  matchesNumericFilter,
  matchesOptionFilter,
  OPTION_FILTERS,
  defaultViewState,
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

test('hasPotentialGithubMismatch requires the npm and GitHub names to match', () => {
  assert.equal(hasPotentialGithubMismatch({
    name: 'homebridge-rocket-smart-home-ui',
    githubRepo: 'https://github.com/oznu/homebridge-config-ui-x',
    githubStars: 2793,
  }), true);
  assert.equal(hasPotentialGithubMismatch({
    name: 'homebridge-vesync-client',
    githubRepo: 'https://github.com/npm/cli',
    githubStars: 10082,
  }), true);
  assert.equal(hasPotentialGithubMismatch({
    name: 'homebridge-ring',
    githubRepo: 'https://github.com/dgreif/ring',
    githubStars: 1519,
  }), true);
});

test('hasPotentialGithubMismatch allows exact names, including scoped npm packages', () => {
  assert.equal(hasPotentialGithubMismatch({
    name: 'homebridge-camera-ffmpeg',
    githubRepo: 'https://github.com/Sunoo/homebridge-camera-ffmpeg',
    githubStars: 1116,
  }), false);
  assert.equal(hasPotentialGithubMismatch({
    name: '@homebridge-plugins/homebridge-camera-ffmpeg',
    githubRepo: 'https://github.com/homebridge-plugins/homebridge-camera-ffmpeg',
    githubStars: 1116,
  }), false);
  assert.equal(hasPotentialGithubMismatch({ name: 'homebridge-example' }), false);
});

test('the star data quality filter separates potential mismatches from the other plugins', () => {
  const mismatch = { name: 'homebridge-example', githubRepo: 'https://github.com/unrelated/project', githubStars: 100 };
  const other = { name: 'homebridge-example' };
  const shown = checked => [mismatch, other].filter(plugin => matchesOptionFilter(plugin, 'starDataQuality', checked));

  assert.deepEqual(shown(['potential-mismatch']), [mismatch]);
  assert.deepEqual(shown(['no-mismatch']), [other]);
  assert.deepEqual(shown(['potential-mismatch', 'no-mismatch']), [mismatch, other]);
});

test('compareStarDataQuality places mismatches after matching repositories', () => {
  const matching = { name: 'homebridge-example', githubRepo: 'https://github.com/user/homebridge-example', githubStars: 10 };
  const mismatch = { name: 'homebridge-copy', githubRepo: 'https://github.com/user/homebridge-example', githubStars: 1000 };
  assert.ok(compareStarDataQuality(matching, mismatch) < 0);
  assert.ok(compareStarDataQuality(mismatch, matching) > 0);
  assert.equal(compareStarDataQuality(matching, matching), 0);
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
