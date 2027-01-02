import { reactive } from 'vue';

// The page and the Homebridge UI around it talk with messages:
// - `homebridge-plugins-ready`: the page is there, so the UI does not have to open its own search
// - `homebridge-ui`: the answer of the UI, and again when something was installed
// - `homebridge-plugins-failed`: the page has no list, so the UI opens its own search
// What the UI tells stays in the browser.
export const ui = reactive({ language: undefined, installed: {}, texts: {} });

export function isAddPluginsView(win = window) {
  return win.document.documentElement.hasAttribute('data-inside-ui') && new URLSearchParams(win.location.search).get('view') === 'addPlugins';
}

// The UI has all texts in its language files. These are only for a text that an older UI does not know
const ENGLISH = {
  title: 'Add Plugins',
  search: 'Search for a device, a brand or a plugin',
  clear: 'Clear',
  clear_all: 'Clear all',
  show_all: 'Show all',
  filters: 'Filters',
  quality: 'Quality',
  works_with: 'Works With',
  other: 'Other',
  certified: 'Certified',
  co_maintained: 'Co-maintained',
  recent: 'Updated in the Last Year',
  hap: 'HomeKit',
  matter: 'Matter',
  homebridge_2: 'Homebridge 2',
  not_installed: 'Not Installed',
  sort: 'Sort',
  best: 'Best match',
  week: 'Downloads in the last week',
  total: 'Downloads in total',
  stars: 'GitHub stars',
  updated: 'Recently updated',
  brands: 'Which brand do you have?',
  types: 'What would you like to add?',
  cameras: 'Cameras',
  lights: 'Lights',
  climate: 'Climate',
  security: 'Locks and Alarms',
  doors: 'Doors and Blinds',
  media: 'TV and Audio',
  cleaning: 'Cleaning',
  sensors: 'Sensors',
  energy: 'Energy',
  garden: 'Garden',
  voice: 'Voice Assistants',
  assistant_devices: 'Alexa and Google Devices',
  popular: 'Popular and Certified',
  new: 'New and Certified',
  found: 'Plugins found: {{ count }}',
  none: 'No plugins found.',
  none_filters: 'No plugins match these filters.',
  unknown_name: 'This plugin is not in the list. If it is new, it can already be on npm.',
  look_up: 'Look up {{ name }}',
  week_count: '{{ count }} last week',
  total_count: '{{ count }} total',
  installed: 'Installed',
  install: 'Install',
  update: 'Update',
  shield_certified: 'Certified by Homebridge',
  shield_awaiting: 'Awaiting Certification',
  shield_unknown: 'Not Checked',
  stars_count: '{{ count }} stars on GitHub.',
};

export function t(key, values = {}) {
  return (ui.texts[key] ?? ENGLISH[key]).replace(/\{\{ ?(\w+) ?\}\}/g, (match, name) => values[name] ?? match);
}

export function readUiMessage(data) {
  if (data?.type !== 'homebridge-ui') return false;
  if (typeof data.language === 'string') ui.language = data.language;
  if (data.texts && typeof data.texts === 'object') {
    ui.texts = Object.fromEntries(Object.entries(data.texts).filter(([, text]) => typeof text === 'string'));
  }
  if (Array.isArray(data.installed)) ui.installed = Object.fromEntries(data.installed.map(plugin => [plugin.name, plugin]));
  return true;
}

// Calls `onAnswer` for each answer of the UI, and gives a function that stops listening
export function connectToUi(onAnswer, win = window) {
  const listener = (event) => {
    if (event.source === win.parent && readUiMessage(event.data)) onAnswer();
  };
  win.addEventListener('message', listener);
  return () => win.removeEventListener('message', listener);
}

// The address of the UI is different for each person, so this goes to any parent. It only says how the page is doing
export function tellUi(type, win = window) {
  if (win.parent !== win) win.parent.postMessage({ type }, '*');
}
