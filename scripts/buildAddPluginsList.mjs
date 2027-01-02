// Makes add_plugins.json: the small list for the "Add Plugins" page of the Homebridge UI, see AddPlugins.vue.
// homebridge_plugins.json is too large for that page, and it also has plugins that the search of the UI leaves out.

import fs from 'fs';
import { pathToFileURL } from 'url';

const UI_LIST_URL = 'https://raw.githubusercontent.com/homebridge/plugins/latest/assets/plugins-v3.min.json';

// The same points as SERIOUS_POINTS in homebridge-config-ui-x: a plugin with one of these comes last in a search
const SERIOUS_POINTS = new Set([
  'on-hold', 'not-deprecated', 'not-archived', 'recent-version', 'no-critical-vulnerabilities', 'no-high-vulnerabilities',
]);

// Keywords that say nothing about the devices of a plugin
const COMMON_KEYWORDS = new Set([
  'homebridge', 'homebridge-plugin', 'homekit', 'plugin', 'siri', 'hoobs', 'hoobs-plugin', 'supports-hap', 'supports-matter',
  'smart-home', 'smarthome', 'smart home', 'home', 'iot', 'hap', 'apple', 'apple-home',
]);

// The types of devices on the page, and the words that put a plugin there
const TYPES = {
  cameras: /\b(cameras?|doorbells?|cctv|nvr|rtsp|ffmpeg)\b/,
  lights: /\b(lights?|lighting|lamps?|bulbs?|lightbulbs?|leds?|dimmers?|hue|wled)\b/,
  climate: /\b(thermostats?|heating|heaters?|hvac|climate|air[ -]?con(ditioner|ditioning)?|ac|radiators?|boilers?|fans?|humidifiers?|purifiers?)\b/,
  security: /\b(alarms?|locks?|security|smart[ -]?locks?)\b/,
  doors: /\b(garage|garagedoor|gates?|doors?|blinds?|shades?|shutters?|curtains?|somfy)\b/,
  media: /\b(tvs?|television|speakers?|sonos|receiver|avr|amplifier|hdmi|media|roku|denon|bravia|webos)\b/,
  cleaning: /\b(vacuums?|robot[ -]?vacuums?|roomba|roborock|deebot|mower|dishwasher|washing|washer|dryer|laundry)\b/,
  sensors: /\b(sensors?|temperature|humidity|motion|air[ -]?quality|co2|weather|leak)\b/,
  energy: /\b(energy|solar|inverter|battery|power|plugs?|outlets?|sockets?|ev|charger)\b/,
  garden: /\b(irrigation|sprinklers?|garden|pool|spa|watering)\b/,
};

// The plugins that let a voice assistant control Homebridge. Their names and descriptions look the same as those of plugins
// that work the other way, so this is a list: add a new one here
const VOICE_PLUGINS = new Set([
  'homebridge-alexa', 'homebridge-gsh', 'homebridge-gsh-kazari', 'homebridge-touchwand-google', 'homebridge-local-alexa-relay',
  'homebridge-g-on-alice',
]);

// The other plugins for Alexa and Google Home, which mostly bring their devices to HomeKit. Only the name counts, as many
// plugins for other devices also mention an assistant in their keywords or description
const ASSISTANT_DEVICES = /\b(alexa|google home|google assistant|google to homebridge|voicehub)\b/;

function getTypes(name, text) {
  const types = Object.keys(TYPES).filter(type => TYPES[type].test(text));
  if (VOICE_PLUGINS.has(name)) types.push('voice');
  else if (ASSISTANT_DEVICES.test(name.split('/').at(-1).replaceAll('-', ' '))) types.push('assistant_devices');
  return types;
}

function getKeywords(keywords) {
  const list = Array.isArray(keywords) ? keywords : typeof keywords === 'string' ? keywords.split(/[\s,]+/) : [];
  return [...new Set(list.filter(keyword => typeof keyword === 'string').map(keyword => keyword.trim().toLowerCase()).filter(Boolean))];
}

// The same as fixDisplayName in homebridge-config-ui-x, so that a plugin has one name everywhere in the UI
function getDisplayName(name) {
  return name.split('/').at(-1).replaceAll('-', ' ').replace(/\w\S*/g, word => word[0].toUpperCase() + word.slice(1).toLowerCase());
}

// Fields without a value are left out, as most plugins do not have all of them
export function buildAddPluginsList(plugins, uiList) {
  const hiddenScopes = Object.keys(uiList).filter(key => key.endsWith('/') && uiList[key].h);
  const isHidden = name => !!uiList[name]?.h || hiddenScopes.some(scope => name.startsWith(scope));
  const oldNames = new Map();
  for (const { name, movedTo } of plugins) {
    if (movedTo) oldNames.set(movedTo, [...oldNames.get(movedTo) ?? [], name]);
  }

  return plugins
    .filter(plugin => !plugin.error && !plugin.deprecated && !plugin.movedTo && plugin.name !== 'homebridge-config-ui-x' && !isHidden(plugin.name))
    .map((plugin) => {
      const extra = uiList[plugin.name] ?? {};
      const keywords = getKeywords(plugin.keywords);
      const useful = keywords.filter(keyword => !COMMON_KEYWORDS.has(keyword) && keyword !== plugin.name);
      const description = typeof plugin.description === 'string' && plugin.description !== 'No description provided' ? plugin.description : '';
      const text = [plugin.name.split('/').at(-1).replaceAll('-', ' '), ...useful, description.toLowerCase()].join(' ; ');
      const supportsMatter = keywords.includes('supports-matter');
      const types = getTypes(plugin.name, text);
      // Stars that may be for another project are left out, see findRepoPackage
      const stars = extra.stars ?? (plugin.repoPackage === undefined ? plugin.githubStars : undefined);
      return {
        name: plugin.name,
        displayName: extra.n ?? getDisplayName(plugin.name),
        oldNames: oldNames.get(plugin.name),
        description: description.slice(0, 160) || undefined,
        keywords: useful.slice(0, 25).join(',') || undefined,
        types: types.length ? types : undefined,
        version: plugin.version,
        author: extra.a ?? plugin.maintainers?.[0],
        // Some plugins are also downloaded as a bundle. The UI adds those downloads too
        week: (plugin.npmDownloads ?? 0) + (extra.bundleWeek ?? 0),
        total: extra.downloads,
        stars: stars ?? undefined,
        released: plugin.latestRelease?.slice(0, 10),
        created: plugin.created?.slice(0, 10),
        icon: extra.i,
        check: Array.isArray(extra.open) ? (extra.open.length ? 'awaiting' : 'certified') : undefined,
        serious: extra.open?.some(point => SERIOUS_POINTS.has(point)) || undefined,
        // A plugin with neither keyword is older than this rule, and can only use HAP
        hap: keywords.includes('supports-hap') || !supportsMatter || undefined,
        matter: supportsMatter || undefined,
        homebridge2: plugin.homebridge2ready === 'Supported' || undefined,
      };
    });
}

export async function fetchUiList(fetchFn = fetch) {
  const response = await fetchFn(UI_LIST_URL);
  if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
  const list = await response.json();
  // Without this list, hidden plugins would show and no plugin would be certified
  if (!list || typeof list !== 'object' || !Object.values(list).some(entry => Array.isArray(entry?.open))) {
    throw new Error('the plugin list of the UI has no usable entries');
  }
  return list;
}

async function main() {
  const plugins = JSON.parse(fs.readFileSync('../homebridge_plugins.json', 'utf8'));
  const list = buildAddPluginsList(plugins, await fetchUiList());
  fs.writeFileSync('../add_plugins.json', JSON.stringify(list));
  console.log(`Saved ${list.length} plugins to add_plugins.json`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  // The file of the day before stays, and the other data of this run is still published
  main().catch(error => console.warn(`::warning::Keeping the old add_plugins.json: ${error.message}`));
}
