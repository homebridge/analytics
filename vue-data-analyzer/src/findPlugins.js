// The logic of the "Add Plugins" page. Its list is made by scripts/buildAddPluginsList.mjs

// In the order of the page. The list has the same names in `types`
export const TYPES = ['cameras', 'lights', 'climate', 'security', 'doors', 'media', 'cleaning', 'sensors', 'energy', 'garden', 'voice', 'assistant_devices'];

// The start page shows the brands with the most downloads, see getBrands. `icon` is one of
// homebridge/plugins. `words` is for a brand with another spelling in the names of its plugins. A click searches for the first
export const BRANDS = [
  { name: 'August', icon: 'homebridge-august' },
  { name: 'Bambu Lab', icon: 'homebridge-bambu-lab', words: ['bambu'] },
  { name: 'Broadlink', icon: 'homebridge-broadlink-hub' },
  { name: 'Dahua', icon: 'homebridge-dahua-vto' },
  { name: 'Daikin', icon: 'homebridge-daikin-local-platform' },
  { name: 'Denon', icon: 'homebridge-denon-soundmode' },
  { name: 'Dreo', icon: 'homebridge-dreo' },
  { name: 'Dyson', icon: 'homebridge-dyson-bp01' },
  { name: 'EcoFlow', icon: 'homebridge-ecoflow' },
  { name: 'Ecovacs', icon: 'homebridge-ecovacs' },
  { name: 'eufy', icon: 'homebridge-eufy' },
  { name: 'eWeLink', icon: 'homebridge-ewelink' },
  { name: 'FRITZ!', icon: 'homebridge-fritz-platform', words: ['fritz'] },
  { name: 'Govee', icon: 'homebridge-govee' },
  { name: 'Harmony', icon: 'homebridge-harmony-home-control' },
  { name: 'Hive', icon: 'homebridge-hive-thermostat' },
  { name: 'Home Connect', icon: 'homebridge-homeconnect', words: ['homeconnect'] },
  { name: 'Honeywell', icon: 'homebridge-honeywell-totalconnect' },
  { name: 'Hue', icon: 'homebridge-hue' },
  { name: 'Kasa', icon: 'homebridge-kasa-python' },
  { name: 'LG', icon: 'homebridge-lgtv-controls' },
  { name: 'Lutron', icon: 'homebridge-lutron' },
  { name: 'Meross', icon: 'homebridge-meross' },
  { name: 'Midea', icon: 'homebridge-midea-platform' },
  { name: 'Nest', icon: 'homebridge-nest' },
  { name: 'Panasonic', icon: 'homebridge-panasonic-ac-platform' },
  { name: 'Rain Bird', icon: 'homebridge-rainbird', words: ['rainbird'] },
  { name: 'Resideo', icon: 'homebridge-resideo' },
  { name: 'Ring', icon: 'homebridge-ring' },
  { name: 'Roborock', icon: 'homebridge-roborock-matter' },
  { name: 'Roomba', icon: 'homebridge-roomba' },
  { name: 'Samsung', icon: 'homebridge-samsung-local' },
  { name: 'Sensibo', icon: 'homebridge-sensibo-ac' },
  { name: 'Shark', icon: 'homebridge-sharkiq' },
  { name: 'Shelly', icon: 'homebridge-shelly-energy' },
  { name: 'SmartThings', icon: 'homebridge-smartthings-oauth' },
  { name: 'Somfy', icon: 'homebridge-tahoma', words: ['somfy', 'tahoma'] },
  { name: 'Sonos', icon: 'homebridge-zp' },
  { name: 'Sony', icon: 'homebridge-bravia-enhanced', words: ['sony', 'bravia'] },
  { name: 'SwitchBot', icon: 'homebridge-switchbot' },
  { name: 'tado°', icon: 'homebridge-tado', words: ['tado'] },
  { name: 'Tuya', icon: 'homebridge-tuya' },
  { name: 'UniFi', icon: 'homebridge-unifi-protect' },
  { name: 'Velux', icon: 'homebridge-velux' },
  { name: 'Wemo', icon: 'homebridge-wemo' },
  { name: 'Xiaomi', icon: 'homebridge-xiaomi-mi', words: ['xiaomi', 'miot'] },
  { name: 'Yamaha', icon: 'homebridge-yamaha-receiver' },
];
const BRANDS_SHOWN = 12;

function daysAgo(days) {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

const YEAR_AGO = daysAgo(365);
const TWO_YEARS_AGO = daysAgo(730);
const NEW_SINCE = daysAgo(90);
const SHELF_SIZE = 6;

export const FILTERS = {
  certified: plugin => plugin.check === 'certified',
  co_maintained: plugin => plugin.name.startsWith('@homebridge-plugins/'),
  recent: plugin => plugin.released >= YEAR_AGO,
  hap: plugin => !!plugin.hap,
  matter: plugin => !!plugin.matter,
  homebridge_2: plugin => !!plugin.homebridge2,
  not_installed: (plugin, installed) => !getInstalled(plugin, installed),
};

const byWeek = (a, b) => b.week - a.week;

// A plugin without a number comes after one with 0
export const SORTS = {
  best: null,
  week: byWeek,
  total: (a, b) => (b.total ?? -1) - (a.total ?? -1),
  stars: (a, b) => (b.stars ?? -1) - (a.stars ?? -1),
  updated: (a, b) => (b.released ?? '').localeCompare(a.released ?? ''),
};

// What the UI told about this plugin. Someone with the old name of a plugin that moved has this one too, as the two clash
export function getInstalled(plugin, installed) {
  return [plugin.name, ...plugin.oldNames ?? []].map(name => installed[name]).find(Boolean);
}

function getWords(text) {
  return (text ?? '').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
}

// The same order as a search in the UI (orderSearchResults): without a serious problem, then certified, then awaiting, then
// the others, and then a release in the last two years
function getRank({ serious, check, released }) {
  return [serious ? 1 : 0, check === 'certified' ? 0 : check === 'awaiting' ? 1 : 2, released >= TWO_YEARS_AGO ? 0 : 1].join('');
}

// Done once, so that each key press stays fast with thousands of plugins
export function prepareList(list) {
  return list.map((plugin) => {
    const nameWords = plugin.name.split('/').at(-1).split('-').filter(word => word && word !== 'homebridge');
    return {
      plugin,
      nameWords,
      keywords: new Set((plugin.keywords ?? '').split(',')),
      words: [...new Set([...nameWords, ...getWords(plugin.displayName), ...getWords(plugin.keywords), ...getWords(plugin.description)])],
      rank: getRank(plugin),
    };
  });
}

// How well a plugin matches, with the best first, or null. The steps are those of a search in the UI (matchesPlugin)
function getMatch({ plugin, nameWords, keywords, words }, query, terms) {
  if (plugin.name === query || plugin.oldNames?.includes(query)) return 0;
  // A scope, such as "@homebridge-plugins"
  if (query.startsWith('@')) return plugin.name.startsWith(query) ? 1 : null;
  if (terms.length === 0) return 1;
  if (nameWords.length > 0 && nameWords.every(word => terms.includes(word))) return 1;
  if (keywords.has(query) || terms.every(term => keywords.has(term)) || terms.every(term => nameWords.includes(term))) return 1;
  // "cam" finds "camera", but "ring" does not find "monitoring"
  return terms.every(term => words.some(word => word.startsWith(term))) ? 2 : null;
}

export function findPlugins(prepared, { query = '', type = null, filters = [], sort = 'best', installed = {} }) {
  const text = query.trim().toLowerCase();
  const terms = getWords(text).filter(term => term !== 'homebridge');
  const found = [];
  for (const item of prepared) {
    if (type && !item.plugin.types?.includes(type)) continue;
    if (!filters.every(key => FILTERS[key](item.plugin, installed))) continue;
    const match = text ? getMatch(item, text, terms) : 1;
    if (match !== null) found.push({ match, ...item });
  }
  const order = SORTS[sort];
  return found
    .sort((a, b) => (order ? order(a.plugin, b.plugin) : a.match - b.match || a.rank.localeCompare(b.rank)) || byWeek(a.plugin, b.plugin))
    .map(({ plugin }) => plugin);
}

// The brands with the most downloads in the last week. Only the name of a plugin counts, and only a plugin in the certified
// program: otherwise many releases of an unknown plugin, or extra words in its description, could bring a brand here
export function getBrands(list) {
  const plugins = list.filter(plugin => plugin.check).map(({ name, displayName, week }) => ({
    week: week ?? 0,
    words: getWords(`${name.split('/').at(-1)} ${displayName ?? ''}`),
  }));
  return BRANDS
    .map((brand) => {
      const { name, words = [name.toLowerCase()] } = brand;
      const own = plugins.filter(plugin => plugin.words.some(word => words.some(start => word.startsWith(start))));
      return { ...brand, query: brand.words?.[0] ?? name, week: own.reduce((sum, plugin) => sum + plugin.week, 0) };
    })
    .sort(byWeek)
    .slice(0, BRANDS_SHOWN);
}

// The cards of the start page. `filters` and `sort` are what "Show all" sets
export function getShelves(list) {
  const certified = list.filter(FILTERS.certified);
  return [
    // A few releases in one week already give many downloads, so the total says more about what people use
    { key: 'popular', filters: ['certified'], sort: 'total', plugins: [...certified].sort(SORTS.total).slice(0, SHELF_SIZE) },
    { key: 'new', filters: ['certified'], sort: 'updated', plugins: certified.filter(plugin => plugin.created >= NEW_SINCE).sort(byWeek).slice(0, SHELF_SIZE) },
  ].filter(shelf => shelf.plugins.length > 0);
}

// The full name of a plugin that is not in the list, as the list is only made once a day. The UI can look it up on npm
export function getUnknownName(list, query) {
  const name = query.trim().toLowerCase();
  const isName = /^(@[a-z0-9~-][a-z0-9._~-]*\/)?homebridge-[a-z0-9._~-]+$/.test(name);
  return isName && !list.some(plugin => plugin.name === name || plugin.oldNames?.includes(name)) ? name : null;
}
