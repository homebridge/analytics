import test from 'node:test';
import assert from 'node:assert/strict';
import { BRANDS, findPlugins, getBrands, getInstalled, getShelves, getUnknownName, prepareList, SORTS, TYPES } from './findPlugins.js';
import { ICONS } from './icons.js';

const day = days => new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
const plugin = (name, more = {}) => ({ name, displayName: name.split('/').at(-1).replaceAll('-', ' '), week: 10, released: day(10), created: day(1000), ...more });
const names = (list, search) => findPlugins(prepareList(list), search).map(found => found.name);

test('a search looks at the name, the keywords and the description, from the start of a word', () => {
  const list = [
    plugin('homebridge-one', { description: 'For your camera' }),
    plugin('homebridge-two', { keywords: 'camera,other' }),
    plugin('homebridge-camera-three'),
    plugin('homebridge-four', { description: 'Something else' }),
  ];
  assert.deepEqual(names(list, { query: 'cam' }).sort(), ['homebridge-camera-three', 'homebridge-one', 'homebridge-two']);
  assert.deepEqual(names([plugin('homebridge-a', { description: 'monitoring' })], { query: 'ring' }), []);
  assert.deepEqual(names(list, { query: '  CAMERA three ' }), ['homebridge-camera-three']);
});

test('the best results come first, as in a search of the UI', () => {
  const list = [
    plugin('homebridge-popular', { description: 'govee', week: 9000, check: 'certified' }),
    plugin('homebridge-govee-serious', { check: 'awaiting', serious: true, week: 800 }),
    plugin('homebridge-govee-old', { released: day(900), week: 700 }),
    plugin('homebridge-govee-plain', { week: 5 }),
    plugin('homebridge-govee-more', { week: 50 }),
    plugin('homebridge-govee-awaiting', { check: 'awaiting' }),
    plugin('homebridge-govee-certified', { check: 'certified', week: 1 }),
  ];
  assert.deepEqual(names(list, { query: 'govee' }), [
    'homebridge-govee-certified', 'homebridge-govee-awaiting', 'homebridge-govee-more', 'homebridge-govee-plain',
    'homebridge-govee-old', 'homebridge-govee-serious', 'homebridge-popular',
  ]);
});

test('the full name comes first, and the old name of a plugin that moved finds the new one', () => {
  const list = [
    plugin('homebridge-ring-filter', { check: 'certified', keywords: 'ring' }),
    plugin('homebridge-ring'),
    plugin('@homebridge-plugins/homebridge-new', { oldNames: ['homebridge-old'] }),
  ];
  assert.equal(names(list, { query: 'homebridge-ring' })[0], 'homebridge-ring');
  assert.deepEqual(names(list, { query: 'homebridge-old' }), ['@homebridge-plugins/homebridge-new']);
  assert.deepEqual(names(list, { query: '@homebridge-plugins' }), ['@homebridge-plugins/homebridge-new']);
});

test('the type and all filters have to match', () => {
  const list = [
    plugin('@homebridge-plugins/homebridge-a', { types: ['lights'], check: 'certified', hap: true, matter: true, homebridge2: true }),
    plugin('homebridge-b', { types: ['lights', 'energy'], check: 'awaiting', hap: true, released: day(500) }),
    plugin('homebridge-c', { matter: true }),
  ];
  assert.deepEqual(names(list, { type: 'energy' }), ['homebridge-b']);
  for (const filter of ['certified', 'co_maintained', 'homebridge_2']) {
    assert.deepEqual(names(list, { filters: [filter] }), ['@homebridge-plugins/homebridge-a'], filter);
  }
  assert.deepEqual(names(list, { filters: ['recent'] }), ['@homebridge-plugins/homebridge-a', 'homebridge-c']);
  assert.deepEqual(names(list, { filters: ['hap', 'matter'] }), ['@homebridge-plugins/homebridge-a']);
  assert.deepEqual(names(list, { filters: ['not_installed'], installed: { 'homebridge-c': { name: 'homebridge-c' } } }), ['@homebridge-plugins/homebridge-a', 'homebridge-b']);
});

test('each way to sort starts with the highest, and an unknown number comes last', () => {
  const list = [
    plugin('homebridge-a', { week: 1, total: 0, stars: 5, released: day(3) }),
    plugin('homebridge-b', { week: 3, released: day(1) }),
    plugin('homebridge-c', { week: 2, total: 9, stars: 0, released: day(2) }),
  ];
  const order = sort => names(list, { sort }).map(name => name.at(-1)).join('');
  assert.deepEqual(Object.keys(SORTS), ['best', 'week', 'total', 'stars', 'updated']);
  assert.deepEqual([order('best'), order('week'), order('total'), order('stars'), order('updated')], ['bca', 'bca', 'cab', 'acb', 'bca']);
});

test('someone with the old name of a plugin has this plugin too', () => {
  const old = { name: 'homebridge-old', version: '1.0.0' };
  assert.equal(getInstalled(plugin('homebridge-new', { oldNames: ['homebridge-old'] }), { 'homebridge-old': old }), old);
  assert.equal(getInstalled(plugin('homebridge-new'), { 'homebridge-old': old }), undefined);
});

test('the start page has popular and new certified plugins, and leaves out an empty part', () => {
  const list = [
    ...Array.from({ length: 8 }, (_, index) => plugin(`homebridge-${index}`, { check: 'certified', total: index })),
    plugin('homebridge-new', { check: 'certified', created: day(20) }),
    plugin('homebridge-unchecked', { total: 1000, created: day(5) }),
  ];
  const shelves = getShelves(list);
  assert.deepEqual(shelves.map(({ key }) => key), ['popular', 'new']);
  assert.deepEqual(shelves[0].plugins.map(({ name }) => name.at(-1)).join(''), '765432');
  assert.deepEqual(shelves[1].plugins.map(({ name }) => name), ['homebridge-new']);
  assert.deepEqual(getShelves([plugin('homebridge-unchecked')]), []);
});

test('only the full name of a plugin that is not in the list can be looked up', () => {
  const list = [plugin('homebridge-here', { oldNames: ['homebridge-before'] })];
  assert.equal(getUnknownName(list, ' Homebridge-Brand-New '), 'homebridge-brand-new');
  assert.equal(getUnknownName(list, '@me/homebridge-brand-new'), '@me/homebridge-brand-new');
  for (const query of ['homebridge-here', 'homebridge-before', 'new lamp', 'homebridge-', 'homebridge-a/../b', '@me/other']) {
    assert.equal(getUnknownName(list, query), null, query);
  }
});

test('each type has an icon, and the brands are all different', () => {
  for (const type of TYPES) assert.ok(ICONS[type], type);
  assert.equal(new Set(BRANDS.map(brand => brand.name)).size, BRANDS.length);
});

test('the start page has the 12 brands with the most downloads, the highest first', () => {
  const list = [
    plugin('homebridge-wemo', { check: 'certified', week: 30 }),
    plugin('homebridge-shelly-energy', { check: 'certified', week: 20 }),
    plugin('@me/homebridge-shelly-matter', { check: 'awaiting', week: 20 }),
    plugin('homebridge-tahoma', { check: 'awaiting', week: 35 }),
    plugin('homebridge-other', { check: 'awaiting', displayName: 'Rainbird Garden', week: 25 }),
  ];
  const brands = getBrands(list);
  assert.equal(brands.length, 12);
  assert.deepEqual(brands.slice(0, 4).map(({ name, week }) => [name, week]), [['Shelly', 40], ['Somfy', 35], ['Wemo', 30], ['Rain Bird', 25]]);
});

test('a click on a brand finds the plugin that brought it there', () => {
  for (const { name, words = [name.toLowerCase()] } of BRANDS) {
    const own = plugin(`homebridge-${words[0]}`, { check: 'awaiting', week: 1000 });
    const brand = getBrands([own]).at(0);
    assert.equal(brand.name, name);
    assert.deepEqual(names([own, plugin('homebridge-home-rain-connect')], { query: brand.query }), [own.name], name);
  }
});

test('a plugin without a check, or with a brand only in its description, does not count for a brand', () => {
  const week = plugins => getBrands(plugins).find(brand => brand.name === 'Ring')?.week ?? 0;
  const ring = plugin('homebridge-ring', { check: 'awaiting', week: 7 });
  assert.equal(week([ring]), 7);
  assert.equal(week([
    ring,
    plugin('homebridge-ring-new', { week: 17000 }),
    plugin('homebridge-lamp', { check: 'certified', description: 'Like ring', keywords: 'ring', week: 500 }),
    plugin('homebridge-monitoring', { check: 'certified', week: 500 }),
  ]), 7);
});

test('6,000 plugins are searched well within the time of a key press', () => {
  const list = Array.from({ length: 6000 }, (_, index) => plugin(`homebridge-example-${index}`, { description: 'Some words about a lamp and a camera for your home', keywords: 'lamp,camera,light' }));
  const prepared = prepareList(list);
  const start = performance.now();
  assert.equal(findPlugins(prepared, { query: 'came' }).length, 6000);
  assert.ok(performance.now() - start < 250);
});
