import { getHomebridge2Status } from './homebridge2Status.js';
import { getPluginTransport } from './pluginTransports.js';

export function matchesNumericFilter(value, filterValue, comparison) {
  if (filterValue === '' || filterValue === undefined || filterValue === null) return true;
  if (!Number.isFinite(value) || !Number.isFinite(filterValue)) return false;

  if (comparison === 'greater') return value > filterValue;
  if (comparison === 'less') return value < filterValue;
  return value === filterValue;
}

export function getWeeklyNpmDownloads(plugin) {
  return Number.isInteger(plugin?.npmDownloads) ? plugin.npmDownloads : plugin?.downloads;
}

// The text of the warning for stars that are not for this plugin, or null. The data script looks for the plugin in its
// linked repository: `repoPackage` is the plugin found there instead, or null if it is not clear whose repository it is.
export function getStarWarning(plugin) {
  if (!Number.isInteger(plugin?.githubStars) || plugin.repoPackage === undefined) return null;

  return plugin.repoPackage
    ? `These stars belong to ${plugin.repoPackage}, not to this plugin.`
    : 'We could not find this plugin in the linked repository. These stars may belong to another project.';
}

export function compareStarDataQuality(a, b) {
  return Number(getStarWarning(a) !== null) - Number(getStarWarning(b) !== null);
}

// The author and the Homebridge team maintain these plugins together. The name shows it, as only the team can add a plugin
// to this npm organization. An old name of a plugin that moved does not count: the new name has its own row.
export function isCoMaintained(plugin) {
  return plugin.name.startsWith('@homebridge-plugins/') && !plugin.movedTo;
}

// The Homebridge UI leaves itself out of its own lists too. The normal page keeps it, as its numbers are useful there.
export function getListedPlugins(plugins, insideUi) {
  return insideUi ? plugins.filter(plugin => plugin.name !== 'homebridge-config-ui-x') : plugins;
}

// The filters with a list of checkboxes. `getValue` gives the option that a plugin belongs to,
// and `hint` is a short text above the options
export const OPTION_FILTERS = {
  starDataQuality: {
    label: 'Star Data Quality',
    options: [
      { value: 'potential-mismatch', label: 'Stars May Be for Another Project' },
      { value: 'no-mismatch', label: 'No Problem Found' },
    ],
    getValue: plugin => (getStarWarning(plugin) ? 'potential-mismatch' : 'no-mismatch'),
  },
  homebridge2Compatibility: {
    label: 'Homebridge 2.0 Ready',
    options: [
      { value: 'Supported', label: 'Supported' },
      { value: 'Not ready', label: 'Not Ready' },
      { value: 'Moved', label: 'Moved to a New Package' },
    ],
    getValue: getHomebridge2Status,
  },
  inProgram: {
    label: 'In the Program',
    options: [
      { value: 'true', label: 'In the Program' },
      { value: 'false', label: 'Not in the Program' },
    ],
    getValue: plugin => String(plugin.inProgram),
  },
  certified: {
    label: 'Certified',
    options: [
      { value: 'true', label: 'Certified' },
      { value: 'false', label: 'Not Certified' },
    ],
    getValue: plugin => String(plugin.certified),
  },
  verified: {
    label: 'Verified',
    options: [
      { value: 'true', label: 'Verified' },
      { value: 'false', label: 'Not Verified' },
    ],
    getValue: plugin => String(plugin.verified),
  },
  coMaintained: {
    label: 'Co-maintained',
    hint: 'Maintained together by the author and the Homebridge team.',
    options: [
      { value: 'true', label: 'Co-maintained' },
      { value: 'false', label: 'Not Co-maintained' },
    ],
    getValue: plugin => String(isCoMaintained(plugin)),
  },
  transport: {
    label: 'Transport',
    options: [
      { value: 'HAP', label: 'HAP' },
      { value: 'Matter', label: 'Matter' },
      { value: 'HAP + Matter', label: 'HAP + Matter' },
    ],
    getValue: getPluginTransport,
  },
};

const NO_OPTIONS = 'none';

function allOptions(key) {
  return OPTION_FILTERS[key].options.map(option => option.value);
}

export function hasAllOptions(key, checked) {
  return checked.length === OPTION_FILTERS[key].options.length;
}

// With all options checked every plugin matches, also one without data for this filter
export function matchesOptionFilter(plugin, key, checked) {
  return hasAllOptions(key, checked) || checked.includes(OPTION_FILTERS[key].getValue(plugin));
}

// Read a list such as "Matter,HAP + Matter". A value without any known option counts as no filter
function optionsFromQuery(key, value) {
  if (value === NO_OPTIONS) return [];
  const values = value.split(',');
  const checked = allOptions(key).filter(option => values.includes(option));
  return checked.length > 0 ? checked : allOptions(key);
}

export const TEXT_LABELS = { name: 'Name', description: 'Description', version: 'Version', owner: 'Owner' };
const COMPARISON_SIGNS = { equal: '=', greater: '>', less: '<' };

// The filters that are on, as short texts such as "Not Certified", "Transport: Matter" or "GitHub Stars > 50"
export function describeActiveFilters(state) {
  const { filters } = state;
  const texts = [];

  for (const [key, label] of Object.entries(TEXT_LABELS)) {
    if (filters[key]) texts.push(`${label}: ${filters[key]}`);
  }
  for (const [key, label] of [['downloads', 'npm Downloads'], ['githubStars', 'GitHub Stars']]) {
    if (filters[key] !== '') texts.push(`${label} ${COMPARISON_SIGNS[state[`${key}Comparison`]] || '='} ${filters[key]}`);
  }
  for (const [key, label] of [['created', 'Created'], ['lastUpdated', 'Last Updated']]) {
    if (filters[key]) texts.push(`${label} ${state[`${key}Comparison`]} ${filters[key]}`);
  }
  for (const [key, { label, options }] of Object.entries(OPTION_FILTERS)) {
    if (hasAllOptions(key, filters[key])) continue;
    const checked = options.filter(option => filters[key].includes(option.value)).map(option => option.label).join(', ') || 'None';
    // "Not Certified" is clear without "Certified:" before it
    texts.push(checked.toLowerCase().includes(label.toLowerCase()) ? checked : `${label}: ${checked}`);
  }

  return texts;
}

const NUMERIC_FILTERS = ['downloads', 'githubStars'];
const COMPARISONS = ['downloadsComparison', 'githubStarsComparison', 'createdComparison', 'lastUpdatedComparison'];

export function defaultViewState() {
  return {
    filters: {
      name: '',
      description: '',
      version: '',
      owner: '',
      downloads: '',
      githubStars: '',
      starDataQuality: allOptions('starDataQuality'),
      created: '',
      lastUpdated: '',
      homebridge2Compatibility: allOptions('homebridge2Compatibility'),
      inProgram: allOptions('inProgram'),
      certified: allOptions('certified'),
      verified: allOptions('verified'),
      coMaintained: allOptions('coMaintained'),
      transport: allOptions('transport'),
    },
    downloadsComparison: 'equal',
    githubStarsComparison: 'equal',
    createdComparison: 'after',
    lastUpdatedComparison: 'after',
    sortKey: null,
    sortOrder: 'asc',
  };
}

// Read filters and sorting from a query string such as ?verified=true&sort=downloads&order=desc
export function viewStateFromQuery(search) {
  const params = new URLSearchParams(search);
  const state = defaultViewState();

  for (const key of Object.keys(state.filters)) {
    const value = params.get(key);
    if (value === null || value === '') continue;
    if (key in OPTION_FILTERS) {
      state.filters[key] = optionsFromQuery(key, value);
    } else if (NUMERIC_FILTERS.includes(key)) {
      const number = Number(value);
      if (Number.isFinite(number)) state.filters[key] = number;
    } else {
      state.filters[key] = value;
    }
  }
  for (const key of COMPARISONS) {
    if (params.get(key)) state[key] = params.get(key);
  }
  if (params.get('sort')) state.sortKey = params.get('sort');
  if (params.get('order') === 'desc') state.sortOrder = 'desc';

  return state;
}

// Write only the values that differ from the defaults, so a cleared page has no query string
export function viewStateToQuery(state) {
  const defaults = defaultViewState();
  const params = new URLSearchParams();

  for (const [key, value] of Object.entries(state.filters)) {
    if (key in OPTION_FILTERS) {
      if (!hasAllOptions(key, value)) params.set(key, value.join(',') || NO_OPTIONS);
    } else if (value !== '' && value !== null && value !== undefined) params.set(key, value);
  }
  for (const key of COMPARISONS) {
    if (state[key] !== defaults[key]) params.set(key, state[key]);
  }
  if (state.sortKey) {
    params.set('sort', state.sortKey);
    if (state.sortOrder === 'desc') params.set('order', 'desc');
  }

  // A comma needs no encoding here, and links are easier to read with it
  return params.toString().replaceAll('%2C', ',');
}
