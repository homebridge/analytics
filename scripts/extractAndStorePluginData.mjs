#! /usr/local/bin/node

import fs from 'fs';
import pLimit from 'p-limit';
import { pathToFileURL } from 'url';

// Constants for version checks
// const HOMEBRIDGE_VERSION_CHECK = "2.0.0";
// const NODE_VERSION_CHECK = "14.0.0"; // Adjust as needed

console.log('This only runs for a few minutes, so no time to grab some coffee...');

const configuredPluginLimit = Number(process.env.PLUGIN_LIMIT);
const PLUGIN_LIMIT = Number.isInteger(configuredPluginLimit) && configuredPluginLimit > 0
  ? configuredPluginLimit
  : Infinity;
const configuredMaxPluginPages = Number(process.env.MAX_PLUGIN_SEARCH_PAGES);
const MAX_PLUGIN_SEARCH_PAGES = Number.isInteger(configuredMaxPluginPages) && configuredMaxPluginPages > 0
  ? configuredMaxPluginPages
  : 100;

// Limit concurrent fetches to 10 at a time
const limit = pLimit(10);

const GITHUB_STAR_REFRESH_DAYS = Number(process.env.GITHUB_STAR_REFRESH_DAYS || 7);
const GITHUB_STAR_REQUEST_LIMIT = Number(process.env.GITHUB_STAR_REQUEST_LIMIT || 4000);
const GITHUB_STAR_CONCURRENCY = Number(process.env.GITHUB_STAR_CONCURRENCY || 5);
const githubLimit = pLimit(GITHUB_STAR_CONCURRENCY);
const REPO_CHECK_REFRESH_DAYS = Number(process.env.REPO_CHECK_REFRESH_DAYS || 7);
const REPO_CHECK_REQUEST_LIMIT = Number(process.env.REPO_CHECK_REQUEST_LIMIT || 1500);
const repoCheckLimit = pLimit(Number(process.env.REPO_CHECK_CONCURRENCY || 5));
const NPM_SCOPED_DOWNLOAD_REQUEST_LIMIT = Number(process.env.NPM_SCOPED_DOWNLOAD_REQUEST_LIMIT || 100);
const NPM_DOWNLOAD_REFRESH_DAYS = Number(process.env.NPM_DOWNLOAD_REFRESH_DAYS || 7);
const NPM_DOWNLOAD_REQUEST_DELAY_MS = Number(process.env.NPM_DOWNLOAD_REQUEST_DELAY_MS || 1000);

// The built-in fetch only reports "fetch failed", so add the reason to the message
async function fetch(url, options) {
  try {
    return await globalThis.fetch(url, options);
  } catch (error) {
    const reason = error.cause?.message || error.cause?.code || error.message;
    throw new Error(`request to ${url} failed, reason: ${reason}`, { cause: error });
  }
}

export function extractGithubRepo(repository) {
  const repositoryUrl = typeof repository === 'string' ? repository : repository?.url;
  if (!repositoryUrl || typeof repositoryUrl !== 'string') return null;

  let value = repositoryUrl.trim()
    .replace(/^git\+/, '')
    .replace(/^github:/, 'https://github.com/')
    .replace(/^git@github\.com:/, 'https://github.com/');

  if (/^[\w.-]+\/[\w.-]+(?:\.git)?$/.test(value)) {
    value = `https://github.com/${value}`;
  }

  try {
    const url = new URL(value);
    if (url.hostname.toLowerCase() !== 'github.com') return null;

    const [owner, rawRepo] = url.pathname.split('/').filter(Boolean);
    const repo = rawRepo?.replace(/\.git$/i, '');
    if (!owner || !repo || !/^[\w.-]+$/.test(owner) || !/^[\w.-]+$/.test(repo)) return null;

    return {
      owner,
      repo,
      key: `${owner}/${repo}`.toLowerCase(),
      url: `https://github.com/${owner}/${repo}`,
    };
  } catch {
    return null;
  }
}

export function resolveRepository(repository, homepage) {
  const repositoryRepo = extractGithubRepo(repository);
  const homepageRepo = extractGithubRepo(homepage);

  // Some packages created with an old npm template accidentally publish npm/cli
  // as their repository while still providing their real project as homepage.
  if (repositoryRepo?.key === 'npm/cli' && homepageRepo?.key !== 'npm/cli') {
    return homepageRepo?.url || repository;
  }

  return repositoryRepo ? repository : (homepageRepo?.url || repository || null);
}

function readPreviousPluginData() {
  try {
    const previousData = JSON.parse(fs.readFileSync('../homebridge_plugins.json', 'utf8'));
    return new Map(previousData.map(plugin => [plugin.name, plugin]));
  } catch (error) {
    console.warn(`Could not load existing GitHub star cache: ${error.message}`);
    return new Map();
  }
}

function readPreviousGithubDownloads() {
  try {
    return JSON.parse(fs.readFileSync('../githubDownload.json', 'utf8'));
  } catch (error) {
    console.warn(`Could not load existing GitHub download cache: ${error.message}`);
    return {};
  }
}

function isFresh(dateString) {
  return isTimestampFresh(dateString, GITHUB_STAR_REFRESH_DAYS);
}

function isTimestampFresh(dateString, maxAgeDays) {
  const timestamp = Date.parse(dateString);
  return Number.isFinite(timestamp) && Date.now() - timestamp < maxAgeDays * 24 * 60 * 60 * 1000;
}

async function fetchGithubStars(repo) {
  const response = await fetch(`https://api.github.com/repos/${repo.owner}/${repo.repo}`, {
    headers: {
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      ...(process.env.GITHUB_TOKEN && { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` }),
    },
  });

  if (response.status === 404) return { count: null, updatedAt: new Date().toISOString() };
  if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);

  const data = await response.json();
  return { count: data.stargazers_count, updatedAt: new Date().toISOString() };
}

export async function addGithubStars(plugins, previousPlugins = new Map(), options = {}) {
  const fetchStars = options.fetchStars || fetchGithubStars;
  const configuredRequestLimit = options.requestLimit ?? GITHUB_STAR_REQUEST_LIMIT;
  const requestLimit = options.fetchStars || process.env.GITHUB_TOKEN
    ? configuredRequestLimit
    : Math.min(configuredRequestLimit, 50);
  const repositories = new Map();

  for (const plugin of plugins) {
    const repo = extractGithubRepo(plugin.repository);
    if (!repo) continue;

    plugin.githubRepo = repo.url;
    const previous = previousPlugins.get(plugin.name);
    if (previous?.githubRepo?.toLowerCase() === repo.url.toLowerCase()) {
      plugin.githubStars = Number.isInteger(previous.githubStars) ? previous.githubStars : null;
      plugin.githubStarsUpdatedAt = previous.githubStarsUpdatedAt || null;
    } else {
      plugin.githubStars = null;
      plugin.githubStarsUpdatedAt = null;
    }

    if (!repositories.has(repo.key)) repositories.set(repo.key, { repo, plugins: [] });
    repositories.get(repo.key).plugins.push(plugin);
  }

  for (const { plugins: repoPlugins } of repositories.values()) {
    const cached = repoPlugins.find(plugin => isFresh(plugin.githubStarsUpdatedAt));
    if (cached) {
      for (const plugin of repoPlugins) {
        plugin.githubStars = cached.githubStars;
        plugin.githubStarsUpdatedAt = cached.githubStarsUpdatedAt;
      }
    }
  }

  const staleRepositories = [...repositories.values()].filter(({ plugins: repoPlugins }) =>
    !repoPlugins.some(plugin => isFresh(plugin.githubStarsUpdatedAt))
  );
  const refreshQueue = staleRepositories.slice(0, Math.max(0, requestLimit));

  console.log(`GitHub stars: ${repositories.size} repositories, refreshing ${refreshQueue.length} (${staleRepositories.length} stale or missing)`);
  await Promise.all(refreshQueue.map(({ repo, plugins: repoPlugins }) => githubLimit(async () => {
    try {
      const result = await fetchStars(repo);
      for (const plugin of repoPlugins) {
        plugin.githubStars = result.count;
        plugin.githubStarsUpdatedAt = result.updatedAt;
      }
    } catch (error) {
      console.error(`Error fetching GitHub stars for ${repo.key}: ${error.message}`);
    }
  })));

  return plugins;
}

// Fetch a package.json from the default branch of a repository. Gives null if there is no such file, and {} if it
// cannot be used. Every other problem throws, because a failed request says nothing about the repository.
async function fetchRepoPackageJson(repo, directory) {
  const path = [...directory.split('/').filter(Boolean), 'package.json'].map(encodeURIComponent).join('/');
  const response = await fetch(`https://raw.githubusercontent.com/${repo.owner}/${repo.repo}/HEAD/${path}`, {
    signal: AbortSignal.timeout(10000),
  });
  if (response.status === 404) return null;
  if (!response.ok) throw Object.assign(new Error(`${response.status} ${response.statusText}`), { status: response.status });

  const text = await response.text();
  try {
    const data = JSON.parse(text.replace(/^\uFEFF/, ''));
    return data && typeof data === 'object' ? data : {};
  } catch {
    return {};
  }
}

function lowerCase(value) {
  return typeof value === 'string' ? value.toLowerCase() : '';
}

function baseName(packageName) {
  return packageName.split('/').pop();
}

// The folders in which a repository with several packages can have this plugin
function getPackageDirectories(plugin, rootPackage) {
  const name = baseName(plugin.name);
  const workspaces = Array.isArray(rootPackage?.workspaces) ? rootPackage.workspaces : rootPackage?.workspaces?.packages;
  const directories = [
    plugin.repository?.directory,
    ...(Array.isArray(workspaces) ? workspaces : [])
      .filter(workspace => typeof workspace === 'string')
      .slice(0, 10)
      .map(workspace => workspace.replace(/\*+\/?$/, name)),
    `packages/${name}`,
    `plugins/${name}`,
    name,
  ];
  return [...new Set(directories
    .filter(directory => typeof directory === 'string' && !/[*!]|\.\./.test(directory))
    .map(directory => directory.replace(/^[./]+|\/+$/g, ''))
    .filter(Boolean))];
}

// Look for the plugin in its linked repository. Gives undefined if there is nothing to warn about, the name of another
// plugin if the repository belongs to that one, and null if the plugin was not found but the owner is not clear.
export async function findRepoPackage(plugin, repo, knownPlugins, getPackageJson) {
  const accepted = [plugin.name, plugin.movedTo].filter(Boolean).map(lowerCase);
  const rootPackage = await getPackageJson(repo, '');
  if (accepted.includes(lowerCase(rootPackage?.name))) return undefined;

  const found = [];
  for (const directory of getPackageDirectories(plugin, rootPackage)) {
    const data = await getPackageJson(repo, directory);
    if (accepted.includes(lowerCase(data?.name))) return undefined;
    if (data) found.push(data);
  }

  // The stars of a repository by the same person are for their own work, often under an older or newer name
  const maintainers = (plugin.maintainers || []).map(lowerCase);
  const scope = plugin.name.startsWith('@') ? plugin.name.slice(1).split('/')[0] : null;
  if ([...maintainers, lowerCase(scope)].includes(repo.owner.toLowerCase())) return undefined;

  // Only name a plugin from our own list, and never the main package of a repository with several packages
  const other = rootPackage?.workspaces ? undefined : [rootPackage, ...found]
    .map(data => knownPlugins.get(lowerCase(data?.name)))
    .find(Boolean);
  if (other) {
    return (other.maintainers || []).some(name => maintainers.includes(lowerCase(name))) ? undefined : other.name;
  }

  return repo.repo.toLowerCase() === baseName(plugin.name).toLowerCase() ? undefined : null;
}

// Find the plugins whose GitHub stars are for another project, and save the result as `repoPackage`, see findRepoPackage.
// A plugin without `repoCheckedAt` was not checked yet.
export async function addRepoPackages(plugins, previousPlugins = new Map(), options = {}) {
  const fetchPackageJson = options.fetchPackageJson || fetchRepoPackageJson;
  const requestLimit = options.requestLimit ?? REPO_CHECK_REQUEST_LIMIT;
  const knownPlugins = new Map(plugins.map(plugin => [plugin.name.toLowerCase(), plugin]));
  const queue = [];

  for (const plugin of plugins) {
    const repo = extractGithubRepo(plugin.repository);
    if (!repo || !Number.isInteger(plugin.githubStars)) continue;

    const previous = previousPlugins.get(plugin.name);
    const isSame = previous?.githubRepo?.toLowerCase() === repo.url.toLowerCase() && previous.movedTo === plugin.movedTo;
    if (isSame && previous.repoCheckedAt) {
      plugin.repoCheckedAt = previous.repoCheckedAt;
      if (previous.repoPackage !== undefined) plugin.repoPackage = previous.repoPackage;
    }
    if (!isTimestampFresh(plugin.repoCheckedAt, REPO_CHECK_REFRESH_DAYS)) queue.push({ plugin, repo });
  }

  // First the plugins that were never checked, those with the most stars at the top, and then the oldest results
  queue.sort((a, b) =>
    (Date.parse(a.plugin.repoCheckedAt) || 0) - (Date.parse(b.plugin.repoCheckedAt) || 0)
    || b.plugin.githubStars - a.plugin.githubStars
  );
  const selected = queue.slice(0, Math.max(0, requestLimit));
  console.log(`Repository packages: checking ${selected.length} plugins (${queue.length} stale or missing)`);

  // Plugins can share a repository, so read each file once
  const files = new Map();
  const getPackageJson = (repo, directory) => {
    const key = `${repo.key}/${directory}`;
    if (!files.has(key)) files.set(key, fetchPackageJson(repo, directory));
    return files.get(key);
  };

  let refused = false;
  await Promise.all(selected.map(({ plugin, repo }) => repoCheckLimit(async () => {
    if (refused) return;
    try {
      const repoPackage = await findRepoPackage(plugin, repo, knownPlugins, getPackageJson);
      if (repoPackage === undefined) delete plugin.repoPackage;
      else plugin.repoPackage = repoPackage;
      plugin.repoCheckedAt = new Date().toISOString().slice(0, 10);
    } catch (error) {
      console.error(`Error checking the package in ${repo.key} for ${plugin.name}: ${error.message}`);
      if ([403, 429].includes(error.status) && !refused) {
        refused = true;
        console.warn('GitHub refuses more requests; the other repositories are checked in the next run');
      }
    }
  })));

  return plugins;
}

// Fetch a URL, retrying throttled and transient server errors
async function fetchWithRetry(url, { fetchFn, sleepFn, maxRetries, label }) {
  let response;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    response = await fetchFn(url);
    if (response.ok || ![429, 500, 502, 503, 504].includes(response.status) || attempt === maxRetries) break;

    const retryAfterHeader = response.headers?.get?.('retry-after');
    const retryAfter = retryAfterHeader === null || retryAfterHeader === undefined ? NaN : Number(retryAfterHeader);
    const retryDelay = Number.isFinite(retryAfter) ? Math.max(1000, retryAfter * 1000) : 2000 * (2 ** attempt);
    console.warn(`${label} returned ${response.status}; retrying in ${retryDelay}ms`);
    await sleepFn(retryDelay);
  }
  return response;
}

// Fetch list of homebridge plugins with pagination
export async function getHomebridgePlugins(options = {}) {
  return (await searchHomebridgePlugins(options)).names;
}

// npm search never returns results beyond offset 5,000 (size 250), so it can only reach the first 5,250 matches.
// Requests past that point silently return the first page again, which the repeated-page check below detects.
export async function searchHomebridgePlugins(options = {}) {
  const resultsPerPage = options.resultsPerPage || 250;
  const pluginLimit = options.pluginLimit ?? PLUGIN_LIMIT;
  const fetchFn = options.fetchFn || fetch;
  const sleepFn = options.sleepFn || sleep;
  const requestDelayMs = options.requestDelayMs ?? 1000;
  const maxRetries = options.maxRetries ?? 2;
  const maxPages = options.maxPages ?? MAX_PLUGIN_SEARCH_PAGES;
  const query = options.query ?? 'keywords:homebridge-plugin';
  const pluginsByName = new Map();
  let reportedTotal = null;
  let page = 0;
  let keepFetching = true;

  try {
    while (keepFetching) {
      console.log(`Fetching page ${page + 1}...`);
      const url = `https://registry.npmjs.org/-/v1/search?text=${encodeURIComponent(query).replaceAll('%3A', ':')}&size=${resultsPerPage}&from=${page * resultsPerPage}`;
      const response = await fetchWithRetry(url, { fetchFn, sleepFn, maxRetries, label: 'npm plugin search' });
      if (response.ok) {
        const data = await response.json();
        const objects = Array.isArray(data.objects) ? data.objects : [];
        const total = Number(data.total);
        if (reportedTotal === null && Number.isFinite(total) && total >= 0) reportedTotal = total;

        const countBeforePage = pluginsByName.size;
        for (const item of objects) {
          const name = item?.package?.name;
          if (name && !pluginsByName.has(name)) pluginsByName.set(name, item);
        }
        const addedOnPage = pluginsByName.size - countBeforePage;
        const searchedResults = (page + 1) * resultsPerPage;
        const reachedReportedTotal = reportedTotal !== null && searchedResults >= reportedTotal;

        if (addedOnPage === 0 && reportedTotal !== null && pluginsByName.size < reportedTotal) {
          console.log(`npm search window ended after ${pluginsByName.size} unique plugins; reported total is ${reportedTotal}`);
        }

        if (objects.length < resultsPerPage || pluginsByName.size >= pluginLimit || reachedReportedTotal || addedOnPage === 0) {
          keepFetching = false;
        } else {
          page++;
          if (page >= maxPages) {
            throw new Error(`Stopped after ${maxPages} npm search pages without reaching the reported total`);
          }
        }
        if (requestDelayMs > 0) await sleepFn(requestDelayMs);
      } else {
        throw new Error(`Error fetching page ${page + 1}: ${response.status} ${response.statusText}`);
      }
    }

    const effectiveLimit = Math.min(pluginLimit, reportedTotal ?? Infinity);
    const plugins = [...pluginsByName.keys()].slice(0, effectiveLimit);
    console.log(`Fetched ${plugins.length} unique plugins${reportedTotal === null ? '' : ` (npm reported ${reportedTotal})`}`);
    // The search also gives the downloads of the last week, which is the number that the Homebridge UI shows
    const downloads = new Map(plugins
      .map(name => [name, pluginsByName.get(name).downloads?.weekly])
      .filter(([, weekly]) => Number.isInteger(weekly)));
    return { names: plugins, reportedTotal, downloads };

  } catch (error) {
    console.error('Error fetching plugin list from npm:', error);
    throw error;
  }
}

// Words that many plugins have. npm gives other plugins first for each of them, so together these searches find scoped
// plugins that are behind the first 5,250 results of the search without a word
const EXTRA_SEARCH_WORDS = [
  'light', 'lock', 'camera', 'thermostat', 'sensor', 'switch', 'tv', 'garage', 'fan', 'blind', 'tuya', 'shelly',
  'xiaomi', 'lg', 'samsung', 'roborock', 'platform', 'accessory', 'api', 'homekit', 'matter', 'http', 'mqtt', 'alarm',
];
const SCOPED_PLUGIN = /^@[^/]+\/homebridge-/;

// Find scoped plugins that the normal search cannot reach. A search that fails only means that we find fewer of them
export async function searchMoreScopedPlugins(knownNames, options = {}) {
  const known = new Set(knownNames);
  const names = [];
  const downloads = new Map();
  for (const word of options.words ?? EXTRA_SEARCH_WORDS) {
    try {
      const result = await searchHomebridgePlugins({ ...options.search, query: `keywords:homebridge-plugin ${word}`, pluginLimit: 750 });
      for (const name of result.names) {
        if (known.has(name) || !SCOPED_PLUGIN.test(name)) continue;
        known.add(name);
        names.push(name);
        if (result.downloads.has(name)) downloads.set(name, result.downloads.get(name));
      }
    } catch (error) {
      console.warn(`The extra search for "${word}" failed: ${error.message}`);
    }
  }
  console.log(`Plugin discovery: ${names.length} more scoped plugins from ${(options.words ?? EXTRA_SEARCH_WORDS).length} extra searches`);
  return { names, downloads };
}

// List every unscoped package named homebridge-* from the npm replication database.
// Homebridge only loads plugins named homebridge-* or @scope/homebridge-*, and this listing has no result cap.
export async function getHomebridgeNamedPackages(options = {}) {
  const pageSize = options.pageSize || 10000;
  const fetchFn = options.fetchFn || fetch;
  const sleepFn = options.sleepFn || sleep;
  const maxRetries = options.maxRetries ?? 2;
  const baseUrl = 'https://replicate.npmjs.com/registry/_all_docs';
  const endKey = JSON.stringify('homebridge-￰');
  const names = [];
  let startKey = JSON.stringify('homebridge-');
  let lastId = null;

  // The replication endpoint rejects skip and caps limit at 10,000
  while (true) {
    const url = `${baseUrl}?startkey=${encodeURIComponent(startKey)}&endkey=${encodeURIComponent(endKey)}&limit=${pageSize}`;
    const response = await fetchWithRetry(url, { fetchFn, sleepFn, maxRetries, label: 'npm package listing' });
    if (!response.ok) {
      throw new Error(`Error listing homebridge-* packages: ${response.status} ${response.statusText}`);
    }

    const data = await response.json();
    const rows = Array.isArray(data.rows) ? data.rows : [];
    for (const row of rows) {
      if (row?.id === lastId) continue;
      if (typeof row?.id === 'string' && row.id.startsWith('homebridge-')) names.push(row.id);
    }
    if (rows.length < pageSize) break;

    // Each page restarts at the previous page's last key, which is skipped above
    lastId = rows.at(-1).id;
    startKey = JSON.stringify(lastId);
  }

  console.log(`npm package listing: ${names.length} packages named homebridge-*`);
  return names;
}

// Combine npm search (which covers scoped packages) with the uncapped homebridge-* listing
export async function discoverHomebridgePlugins(options = {}) {
  const { names, reportedTotal, downloads } = await searchHomebridgePlugins(options.search);
  const more = await searchMoreScopedPlugins(names, { search: options.search, words: options.words });
  const searchNames = [...names, ...more.names];
  const searchSet = new Set(searchNames);
  const listedNames = await getHomebridgeNamedPackages(options.listing);
  // A scoped plugin of the previous run is checked again by name, as each run of the search can miss other ones
  const previousNames = (options.previousNames ?? []).filter(name => SCOPED_PLUGIN.test(name));
  const candidateNames = [...new Set([...listedNames, ...previousNames])].filter(name => !searchSet.has(name));
  console.log(`Plugin discovery: ${searchNames.length} from search, ${candidateNames.length} additional candidates to verify`);
  return { searchNames, candidateNames, reportedTotal, downloads: new Map([...downloads, ...more.downloads]) };
}

export function hasHomebridgePluginKeyword(keywords) {
  const list = Array.isArray(keywords) ? keywords : typeof keywords === 'string' ? keywords.split(/[\s,]+/) : [];
  return list.some(keyword => typeof keyword === 'string' && keyword.trim().toLowerCase() === 'homebridge-plugin');
}

// Search results already matched the keyword; other candidates must be verified or declare it in their latest version
export function selectHomebridgePlugins(packageDetails, searchNames) {
  const searchSet = new Set(searchNames);
  return packageDetails.filter(details =>
    searchSet.has(details.name) || (!details.error && (details.verified || hasHomebridgePluginKeyword(details.keywords)))
  );
}

// npm search misses some verified plugins, even by exact name, and scoped ones are not in the homebridge-* listing
export function addMissingVerifiedPlugins(searchNames, candidateNames, verifiedPlugins) {
  const known = new Set([...searchNames, ...candidateNames]);
  const missing = [...new Set(verifiedPlugins)].filter(name => typeof name === 'string' && !known.has(name));
  if (missing.length) console.log(`Plugin discovery: ${missing.length} verified plugins not found by search, fetching by name`);
  return [...candidateNames, ...missing];
}

export function assertDiscoveryComplete(pluginCount, reportedTotal, pluginLimit = PLUGIN_LIMIT) {
  if (pluginLimit !== Infinity || reportedTotal === null || reportedTotal === undefined) return;
  if (pluginCount < reportedTotal) {
    throw new Error(`Discovered ${pluginCount} plugins but npm reports ${reportedTotal}; refusing to publish incomplete data`);
  }
}

const PROGRAM_URL = 'https://raw.githubusercontent.com/homebridge/plugins/latest/certified-program.json';

// The same rule as scripts/certified-list.js in homebridge/plugins: an entry with an `open` list is in the program,
// and it is certified when nothing is open
export function readProgram(data) {
  const entries = data && typeof data === 'object' && !Array.isArray(data) ? Object.entries(data) : [];
  const program = new Map(entries.map(([name, entry]) => [name, {
    verified: entry?.verified === true,
    inProgram: Array.isArray(entry?.open),
    certified: Array.isArray(entry?.open) && entry.open.length === 0,
  }]));
  if (![...program.values()].some(status => status.inProgram)) throw new Error('certified-program.json has no usable entries');
  return program;
}

// Names in the program for which `test` is true
export function programNames(program, test) {
  return [...program.plugins].filter(([, status]) => test(status)).map(([name]) => name);
}

// A plugin without a known value gets no fields, so that the page can show "unknown" and not "no"
export function addProgramStatus(plugins, program) {
  for (const plugin of plugins) {
    const status = program.plugins.get(plugin.name) ?? (program.fetched ? { inProgram: false, certified: false } : {});
    if (typeof status.inProgram === 'boolean') plugin.inProgram = status.inProgram;
    if (typeof status.certified === 'boolean') plugin.certified = status.certified;
  }
}

// Fetch the "Certified by Homebridge" program. All verified plugins are in it too.
// If it cannot be read, the values from the previous run are kept, so that no plugin loses its status for a day.
export async function getCertifiedProgram(previousPlugins = new Map(), options = {}) {
  const fetchFn = options.fetchFn || fetch;
  try {
    console.log('Fetching the Certified by Homebridge program...');
    const response = await fetchFn(PROGRAM_URL);
    if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
    const plugins = readProgram(await response.json());
    console.log(`Fetched ${plugins.size} plugins in the program`);
    return { fetched: true, plugins };
  } catch (error) {
    console.error(`Error fetching the program: ${error.message}`);
    console.warn('Keeping the certified and verified values from the previous run');
    const plugins = new Map([...previousPlugins].map(([name, { verified, inProgram, certified }]) => [name, { verified, inProgram, certified }]));
    return { fetched: false, plugins };
  }
}

// Map each old package name to its current one, following plugins that moved more than once
export function resolveMovedPlugins(moves) {
  const targets = new Map(moves.filter(move => move?.from && move?.to).map(move => [move.from, move.to]));
  const resolved = new Map();
  for (const from of targets.keys()) {
    const seen = new Set([from]);
    let to = targets.get(from);
    while (targets.has(to) && !seen.has(to)) {
      seen.add(to);
      to = targets.get(to);
    }
    if (!seen.has(to)) resolved.set(from, to);
  }
  return resolved;
}

// Fetch the list of plugins that moved to a new package name
export async function getMovedPlugins(previousPlugins = new Map(), options = {}) {
  const fetchFn = options.fetchFn || fetch;
  const url = 'https://raw.githubusercontent.com/homebridge/plugins/latest/has-scope-plugins.json';
  try {
    const response = await fetchFn(url);
    if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
    const data = await response.json();
    if (!Array.isArray(data)) throw new Error('has-scope-plugins.json is not an array');
    const moved = resolveMovedPlugins(data);
    console.log(`Fetched ${moved.size} moved plugins`);
    return moved;
  } catch (error) {
    const cached = new Map([...previousPlugins.values()].filter(plugin => plugin.movedTo).map(plugin => [plugin.name, plugin.movedTo]));
    console.error(`Error fetching moved plugins: ${error.message}`);
    console.warn(`Using ${cached.size} cached moved plugins`);
    return cached;
  }
}

export function addMovedTo(plugins, movedPlugins) {
  for (const plugin of plugins) {
    const movedTo = movedPlugins.get(plugin.name);
    if (movedTo) plugin.movedTo = movedTo;
  }
}

// Fetch the icons of the plugins, as paths in homebridge/plugins such as "icons/homebridge-example.png"
export async function getPluginIcons(previousPlugins = new Map(), options = {}) {
  const fetchFn = options.fetchFn || fetch;
  const url = 'https://raw.githubusercontent.com/homebridge/plugins/latest/plugin-icons.json';
  try {
    const response = await fetchFn(url);
    if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
    const data = await response.json();
    const entries = data && typeof data === 'object' ? Object.entries(data) : [];
    const icons = new Map(entries.filter(([, icon]) => typeof icon === 'string' && icon.startsWith('icons/')));
    if (icons.size === 0) throw new Error('plugin-icons.json has no usable entries');
    console.log(`Fetched ${icons.size} plugin icons`);
    return icons;
  } catch (error) {
    const cached = new Map([...previousPlugins.values()].filter(plugin => plugin.icon).map(plugin => [plugin.name, plugin.icon]));
    console.error(`Error fetching plugin icons: ${error.message}`);
    console.warn(`Using ${cached.size} cached plugin icons`);
    return cached;
  }
}

export function addIcons(plugins, icons) {
  for (const plugin of plugins) {
    const icon = icons.get(plugin.name);
    if (icon) plugin.icon = icon;
  }
}

// Fetch download count from GitHub releases
const owner = 'homebridge';
const repo = 'plugins';
const apiUrl = `https://api.github.com/repos/${owner}/${repo}/releases`;

export async function getReleaseDownloads(previousDownloads = {}, options = {}) {
  const fetchFn = options.fetchFn || fetch;
  try {
    const response = await fetchFn(apiUrl, {
      headers: {
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        ...(process.env.GITHUB_TOKEN && { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` }),
      },
    });
    if (!response.ok) {
      throw new Error(`Error: ${response.status} ${response.statusText}`);
    }

    const releases = await response.json();
    let downloadsMap = {};

    releases.forEach(release => {
      release.assets.forEach(asset => {
        if (!asset.name.includes('sha256')) {
          const pluginName = asset.name.replace(/\.tar\.gz$/, ''); // Strip off the file extension to get plugin name
          downloadsMap[pluginName] = (downloadsMap[pluginName] || 0) + asset.download_count;
          // console.log(`Asset: ${pluginName}, Downloads: ${asset.download_count}`);
        }
      });
    });

    console.log(`Total downloads map: ${Object.keys(downloadsMap).length} plugins`);
    return downloadsMap;

  } catch (error) {
    console.error(`Error fetching release data: ${error.message}`);
    console.warn(`Using ${Object.keys(previousDownloads).length} cached GitHub release download counts`);
    return previousDownloads;
  }
}
export async function getNpmLastWeekDownloads(pluginNames, previousPlugins = new Map(), options = {}) {
  // https://github.com/npm/registry/blob/main/docs/download-counts.md#bulk-queries
  const BULK_LIMIT = 128;
  const fetchFn = options.fetchFn || fetch;
  const sleepFn = options.sleepFn || sleep;
  const requestDelayMs = options.requestDelayMs ?? NPM_DOWNLOAD_REQUEST_DELAY_MS;
  const scopedRequestLimit = options.scopedRequestLimit ?? NPM_SCOPED_DOWNLOAD_REQUEST_LIMIT;
  const maxRetries = options.maxRetries ?? 2;
  const now = options.now || new Date().toISOString();
  // npm has no bulk query for scoped packages, but the search already gave the number for most of them
  const searchDownloads = options.searchDownloads ?? new Map();
  const counts = {};
  const updatedAt = {};
  const starts = {};
  const ends = {};

  for (const pluginName of pluginNames) {
    const previous = previousPlugins.get(pluginName);
    counts[pluginName] = Number.isInteger(previous?.npmDownloads) ? previous.npmDownloads : 0;
    updatedAt[pluginName] = previous?.npmDownloadsUpdatedAt || null;
    starts[pluginName] = previous?.npmDownloadsStart || null;
    ends[pluginName] = previous?.npmDownloadsEnd || null;
    if (pluginName.startsWith('@') && searchDownloads.has(pluginName)) {
      counts[pluginName] = searchDownloads.get(pluginName);
      updatedAt[pluginName] = now;
      // The search does not say which days it counted
      starts[pluginName] = null;
      ends[pluginName] = null;
    }
  }

  const unscoped = pluginNames.filter(name => !name.startsWith('@'));
  const scoped = pluginNames.filter(name => name.startsWith('@'));
  const queries = [];
  for (let index = 0; index < unscoped.length; index += BULK_LIMIT) {
    queries.push(unscoped.slice(index, index + BULK_LIMIT));
  }

  const staleScoped = scoped.filter(name => !isTimestampFresh(updatedAt[name], NPM_DOWNLOAD_REFRESH_DAYS));
  for (const name of staleScoped.slice(0, Math.max(0, scopedRequestLimit))) queries.push([name]);

  let requestCount = 0;
  let refreshedCount = 0;
  let throttled = false;
  for (const names of queries) {
    const path = names.map(encodeURIComponent).join(',');
    const url = `https://api.npmjs.org/downloads/point/last-week/${path}`;
    try {
      let res;
      for (let attempt = 0; attempt <= maxRetries; attempt++) {
        res = await fetchFn(url);
        requestCount++;
        if (res.ok || ![429, 500, 502, 503, 504].includes(res.status) || attempt === maxRetries) break;

        const retryAfterHeader = res.headers?.get?.('retry-after');
        const retryAfter = retryAfterHeader === null || retryAfterHeader === undefined ? NaN : Number(retryAfterHeader);
        const retryDelay = Number.isFinite(retryAfter) ? Math.max(1000, retryAfter * 1000) : 2000 * (2 ** attempt);
        console.warn(`npm downloads request returned ${res.status}; retrying in ${retryDelay}ms`);
        await sleepFn(retryDelay);
      }

      if (res.ok) {
        const data = await res.json();
        if (names.length === 1) {
          if (Number.isInteger(data.downloads)) {
            counts[names[0]] = data.downloads;
            updatedAt[names[0]] = now;
            starts[names[0]] = data.start || null;
            ends[names[0]] = data.end || null;
            refreshedCount++;
          }
        } else {
          for (const name of names) {
            if (Number.isInteger(data[name]?.downloads)) {
              counts[name] = data[name].downloads;
              updatedAt[name] = now;
              starts[name] = data[name].start || null;
              ends[name] = data[name].end || null;
              refreshedCount++;
            }
          }
        }
      } else {
        console.error(`Error fetching npm last-week downloads for ${names.join(',')}: ${res.status} ${res.statusText}`);
        if (res.status === 429) {
          throttled = true;
          break;
        }
      }
    } catch (err) {
      console.error(`Error fetching npm last-week downloads for ${names.join(',')}: ${err.message}`);
    }
    if (requestDelayMs > 0) await sleepFn(requestDelayMs);
  }

  console.log(`npm downloads: ${requestCount} requests, ${refreshedCount}/${pluginNames.length} refreshed, ${staleScoped.length} scoped packages stale${throttled ? ', stopped after rate limiting' : ''}`);
  return { counts, updatedAt, starts, ends };
}

export function getDownloadMetrics(npmDownloads, githubDownloads) {
  return { downloads: npmDownloads, npmDownloads, githubDownloads };
}

function isHomebridge2Ready(plugin) {
  const hbEngines = plugin.engines?.homebridge?.split('||').map((x) => x.trim()) || [];
  return hbEngines.some((x) => (x.startsWith('^2') || x.startsWith('>=2'))) ? 'Supported' : 'Not ready';
}

// Fetch the full package metadata and download stats
async function fetchPackageDetails(packageName, verifiedPlugins, githubDownloads, npmDownloadData) {
  console.log(`Fetching package details data for ${packageName}...`);
  const url = `https://registry.npmjs.org/${packageName}`;

  try {
    const [response] = await Promise.all([
      fetch(url),
    ]);
    if (!response.ok) {
      throw new Error(`Error: ${response.status} ${response.statusText}`);
    }
    const data = await response.json();

    const latestVersion = data['dist-tags'].latest;
    const versionData = data.versions[latestVersion];

    const maintainers = data.maintainers.map(maintainer => maintainer.name);
    const description = versionData.description || 'No description provided';
    const keywords = versionData.keywords || [];
    const version = latestVersion;
    const engines = versionData.engines || {};
    const created = data.time.created;
    const lastUpdated = data.time.modified;
    const latestRelease = data.time[latestVersion];  // Capture latest release date
    const author = versionData.author ? versionData.author.name : 'Not supplied';
    const deprecated = versionData.deprecated || false;
    const displayName = versionData.displayName || packageName;
    const owner = (author === 'Not supplied') ? maintainers.join(', ') : author;
    const npmDownloads = npmDownloadData.counts[packageName] || 0;
    const npmDownloadsUpdatedAt = npmDownloadData.updatedAt[packageName] || null;
    const npmDownloadsStart = npmDownloadData.starts[packageName] || null;
    const npmDownloadsEnd = npmDownloadData.ends[packageName] || null;
    const homebridge2ready = isHomebridge2Ready(versionData);
    const repository = resolveRepository(
      versionData.repository || data.repository || null,
      versionData.homepage || data.homepage || null
    );

    // Check if the plugin is verified
    const verified = verifiedPlugins.includes(packageName);
    // console.log('githubDownloads:', packageName, version, githubDownloads[packageName + '-' + version]);
    // Add GitHub downloads (if present) to npm downloads
    const githubDownloadCount = githubDownloads[packageName + '-' + version] || 0;
    const downloadMetrics = getDownloadMetrics(npmDownloads, githubDownloadCount);
    await sleep(1000); // Sleep for 1 second to avoid rate limiting
    return {
      name: packageName,
      description,
      keywords,
      version,
      maintainers,
      engines,
      created,
      lastUpdated,
      latestRelease,  // Add latest release date
      author,
      deprecated,
      displayName,
      owner,
      downloads: downloadMetrics.downloads,
      verified,  // Include verified status
      npmDownloads,
      npmDownloadsUpdatedAt,
      npmDownloadsStart,
      npmDownloadsEnd,
      githubDownloads: downloadMetrics.githubDownloads,
      homebridge2ready,
      repository,
    };
  } catch (error) {
    console.error(`Error fetching data for ${packageName}: ${error.message}`);
    return { name: packageName, error: 'Error fetching package data' };
  }
}

function formatNameList(names, max = 20) {
  if (names.length === 0) return '';
  const shown = names.slice(0, max).map(name => `\`${name}\``).join(', ');
  return names.length > max ? `${shown}, … and ${names.length - max} more` : shown;
}

// Build a Markdown summary of a collection run for the GitHub Actions job page
export function buildCollectionSummary(run) {
  const {
    error = null,
    durationMs = null,
    reportedTotal = null,
    searchCount = null,
    candidateCount = null,
    plugins = null,
    previousNames = [],
    verifiedListSize = null,
    programFetched = null,
    startedAt = null,
    pluginLimit = null,
  } = run;
  const lines = [];
  const minutes = durationMs === null ? null : (durationMs / 60000).toFixed(1);

  lines.push(`## Homebridge analytics collection ${error ? 'failed ❌' : 'succeeded ✅'}`);
  lines.push('');
  if (error) {
    lines.push(`> ${error}`);
    lines.push('');
  }
  if (minutes !== null) lines.push(`Run time: ${minutes} minutes`, '');
  if (pluginLimit !== null) lines.push(`> Limited run (PLUGIN_LIMIT=${pluginLimit}): counts and changes are partial`, '');

  if (searchCount !== null) {
    const keptCandidates = plugins && candidateCount !== null ? Math.max(0, plugins.length - searchCount) : null;
    lines.push('### Discovery', '');
    lines.push('| Source | Count |', '| --- | ---: |');
    lines.push(`| npm reported total | ${reportedTotal ?? 'unknown'} |`);
    lines.push(`| npm search (first 5,250 and extra searches) | ${searchCount} |`);
    if (candidateCount !== null) lines.push(`| Extra packages from the \`homebridge-*\` listing, the previous run and the program | ${candidateCount} |`);
    if (keptCandidates !== null) {
      lines.push(`| Extra packages with \`homebridge-plugin\` keyword | ${keptCandidates} |`);
      lines.push(`| Extra packages dropped (no keyword or fetch error) | ${candidateCount - keptCandidates} |`);
    }
    if (plugins) lines.push(`| **Plugins collected** | **${plugins.length}** |`);
    lines.push('');
  }

  if (!plugins) return lines.join('\n');

  const fetchErrors = plugins.filter(plugin => plugin.error).map(plugin => plugin.name);
  const valid = plugins.filter(plugin => !plugin.error);
  const startedTime = startedAt ? Date.parse(startedAt) : NaN;
  const downloadsRefreshed = valid.filter(plugin => Date.parse(plugin.npmDownloadsUpdatedAt) >= startedTime).length;
  const weeklyDownloads = valid.reduce((sum, plugin) => sum + (plugin.npmDownloads || 0), 0);
  const currentNames = new Set(plugins.map(plugin => plugin.name));
  const previousSet = new Set(previousNames);
  const added = plugins.map(plugin => plugin.name).filter(name => !previousSet.has(name));
  const removed = previousNames.filter(name => !currentNames.has(name));

  lines.push('### Plugin data', '');
  lines.push('| Metric | Count |', '| --- | ---: |');
  lines.push(`| Package details fetched | ${valid.length} |`);
  lines.push(`| Package detail errors | ${fetchErrors.length} |`);
  lines.push(`| Verified plugins (verified list size) | ${valid.filter(plugin => plugin.verified).length} (${verifiedListSize ?? 'unknown'}) |`);
  lines.push(`| In the Certified by Homebridge program | ${valid.filter(plugin => plugin.inProgram).length} |`);
  lines.push(`| Certified | ${valid.filter(plugin => plugin.certified).length} |`);
  lines.push(`| Homebridge 2.0 ready | ${valid.filter(plugin => plugin.homebridge2ready === 'Supported').length} |`);
  lines.push(`| Deprecated | ${valid.filter(plugin => plugin.deprecated).length} |`);
  lines.push(`| npm weekly downloads refreshed this run | ${downloadsRefreshed} |`);
  lines.push(`| Total npm weekly downloads | ${weeklyDownloads.toLocaleString('en-US')} |`);
  lines.push(`| With GitHub star count | ${valid.filter(plugin => Number.isInteger(plugin.githubStars)).length} |`);
  lines.push(`| Repository checked for the plugin | ${valid.filter(plugin => plugin.repoCheckedAt).length} |`);
  lines.push(`| With a warning about the stars | ${valid.filter(plugin => plugin.repoPackage !== undefined).length} |`);
  lines.push('');

  lines.push('### Changes since previous run', '');
  lines.push(`- Added: ${added.length}${added.length ? ` — ${formatNameList(added)}` : ''}`);
  lines.push(`- Removed: ${removed.length}${removed.length ? ` — ${formatNameList(removed)}` : ''}`);
  lines.push('');

  const warnings = [];
  if (fetchErrors.length) warnings.push(`${fetchErrors.length} packages could not be fetched: ${formatNameList(fetchErrors)}`);
  if (programFetched === false) warnings.push('The Certified by Homebridge program could not be read; the certified and verified values of the previous run were kept');
  if (valid.length && downloadsRefreshed === 0) warnings.push('No npm weekly download counts were refreshed this run');
  if (warnings.length) {
    lines.push('### Warnings ⚠️', '');
    for (const warning of warnings) lines.push(`- ${warning}`);
    lines.push('');
  }

  return lines.join('\n');
}

function writeStepSummary(markdown) {
  const summaryFile = process.env.GITHUB_STEP_SUMMARY;
  if (!summaryFile) return;
  try {
    fs.appendFileSync(summaryFile, `${markdown}\n`);
  } catch (error) {
    console.error(`Could not write GitHub step summary: ${error.message}`);
  }
}

// Main function to extract and store plugin data
async function extractAndStoreData() {
  const startedAt = new Date().toISOString();
  const previousPlugins = readPreviousPluginData();
  const run = { startedAt, previousNames: [...previousPlugins.keys()], pluginLimit: PLUGIN_LIMIT === Infinity ? null : PLUGIN_LIMIT };
  try {
    await collectPluginData(previousPlugins, run);
  } catch (error) {
    run.error = error.message;
    throw error;
  } finally {
    run.durationMs = Date.now() - Date.parse(startedAt);
    writeStepSummary(buildCollectionSummary(run));
  }
}

async function collectPluginData(previousPlugins, run) {
  const discovery = await discoverHomebridgePlugins({ previousNames: run.previousNames });
  const { searchNames, reportedTotal } = discovery;
  const program = await getCertifiedProgram(previousPlugins);
  run.programFetched = program.fetched;
  const verifiedPlugins = programNames(program, status => status.verified);
  run.verifiedListSize = verifiedPlugins.length;
  const movedPlugins = await getMovedPlugins(previousPlugins);
  const icons = await getPluginIcons(previousPlugins);
  const candidateNames = addMissingVerifiedPlugins(searchNames, discovery.candidateNames, verifiedPlugins);
  const allNames = [...new Set([...searchNames, ...candidateNames, ...programNames(program, status => status.inProgram)])];
  Object.assign(run, { searchCount: searchNames.length, candidateCount: allNames.length - searchNames.length, reportedTotal });
  const packageNames = allNames.slice(0, PLUGIN_LIMIT);
  const githubDownloads = await getReleaseDownloads(readPreviousGithubDownloads());
  const npmDownloadData = await getNpmLastWeekDownloads(packageNames, previousPlugins, { searchDownloads: discovery.downloads });

  // Limit concurrent requests with pLimit
  const packageDetails = await Promise.all(
    packageNames.map(packageName =>
      limit(() => fetchPackageDetails(packageName, verifiedPlugins, githubDownloads, npmDownloadData))
    )
  );
  const pluginsWithDetails = selectHomebridgePlugins(packageDetails, searchNames);
  addProgramStatus(pluginsWithDetails, program);
  console.log(`Plugin discovery: kept ${pluginsWithDetails.length} of ${packageDetails.length} packages (npm reported ${reportedTotal})`);
  run.plugins = pluginsWithDetails;
  assertDiscoveryComplete(pluginsWithDetails.length, reportedTotal);
  addMovedTo(pluginsWithDetails, movedPlugins);
  addIcons(pluginsWithDetails, icons);

  const allPluginNames = pluginsWithDetails.map(plugin => plugin.name);
  fs.writeFileSync('../allPluginNames.json', JSON.stringify(allPluginNames, null, 2));
  fs.writeFileSync('../githubDownload.json', JSON.stringify(githubDownloads, null, 2));
  await addGithubStars(pluginsWithDetails, previousPlugins);
  await addRepoPackages(pluginsWithDetails, previousPlugins);

  // Write the collected data to a JSON file
  fs.writeFileSync('../homebridge_plugins.json', JSON.stringify(pluginsWithDetails, null, 2));
  console.log(`Data extraction complete. Saved details for ${pluginsWithDetails.length} plugins to homebridge_plugins.json`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  extractAndStoreData().catch(error => {
    console.error('Data extraction failed:', error.message);
    process.exitCode = 1;
  });
}

async function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}
