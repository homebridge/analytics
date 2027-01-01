<template>
  <div class="container">
    <header class="page-header">
      <div class="page-title">
        <p class="eyebrow">Plugin analytics</p>
        <h1>Homebridge Plugins</h1>
        <p class="page-subtitle">Explore compatibility, adoption, and project activity across the ecosystem.</p>
      </div>
      <div class="result-count" aria-live="polite">
        <strong>{{ filteredPlugins.length.toLocaleString() }}</strong>
        <span>of {{ plugins.length.toLocaleString() }} plugins</span>
        <span v-if="activeFilters.length > 0" class="active-filters">{{ activeFilters.length === 1 ? 'Filter' : 'Filters' }}: <b>{{ activeFilters.join(' · ') }}</b></span>
      </div>
    </header>
    <div :class="['filters', { 'filters-open': filtersOpen }]">
      <div class="filter-heading">
        <div>
          <h2>Filters<span v-if="activeFilters.length > 0" class="filter-count">{{ activeFilters.length }} on</span></h2>
          <p>Combine fields to narrow the results.</p>
        </div>
        <div class="filter-buttons">
          <button type="button" :disabled="activeFilters.length === 0" @click="resetFilters">Clear all</button>
          <button type="button" class="filter-toggle" :aria-expanded="filtersOpen" aria-controls="filter-fields" @click="filtersOpen = !filtersOpen">{{ filtersOpen ? 'Hide' : 'Show' }}</button>
        </div>
      </div>
      <div id="filter-fields" class="filter-fields">
        <label v-for="(label, key) in TEXT_LABELS" :key="key" :class="['filter-field', { 'active-filter': filters[key] }]">
          <span>{{ label }}:</span>
          <input v-model="filters[key]" placeholder="Contains…" />
        </label>
        <ComparisonFilter id="downloads" v-model="filters.downloads" v-model:comparison="downloadsComparison" label="npm Downloads / Week" type="number" placeholder="Number" :options="NUMBER_COMPARISONS" />
        <ComparisonFilter id="githubStars" v-model="filters.githubStars" v-model:comparison="githubStarsComparison" label="GitHub Stars" type="number" placeholder="Number" :options="NUMBER_COMPARISONS" />
        <ComparisonFilter id="created" v-model="filters.created" v-model:comparison="createdComparison" label="Created" type="date" :options="DATE_COMPARISONS" />
        <ComparisonFilter id="lastUpdated" v-model="filters.lastUpdated" v-model:comparison="lastUpdatedComparison" label="Last Updated" type="date" :options="DATE_COMPARISONS" />
        <OptionFilter v-for="(filter, key) in OPTION_FILTERS" :id="key" :key="key" v-model="filters[key]" v-bind="optionFilterProps(key)" />
      </div>
    </div>

    <div class="summary">
      <p><strong>{{ filteredPlugins.length.toLocaleString() }}</strong> matching plugins</p>
      <div class="table-help">
        <span class="quality-legend" :title="`The linked GitHub repository does not seem to have this plugin. ${narrow ? 'Open &quot;More&quot; of a plugin' : 'Point at the sign in the list'} to read more.`"><b>&#9888;</b> Stars may be for another project</span>
        <span class="program-note"><a href="https://github.com/homebridge/plugins/wiki/Certified-by-Homebridge" target="_blank" rel="noopener noreferrer">Certified by Homebridge</a> status is updated once a day</span>
        <span v-if="!narrow">Click a column heading to sort</span>
      </div>
    </div>
    <template v-if="narrow">
      <div class="sort-bar">
        <label for="sort-by">Sort by</label>
        <span class="comparison-select">
          <select id="sort-by" :value="sortKey || ''" @change="chooseSort($event.target.value)">
            <option value="">Default order</option>
            <option v-for="column in columns" :key="column.key" :value="column.key">{{ column.label }}</option>
          </select>
        </span>
        <button v-if="orderLabel" type="button" :aria-label="`Order: ${orderLabel}`" @click="sortTable(sortKey)">{{ orderLabel }} <span aria-hidden="true">{{ sortOrder === 'asc' ? '&uarr;' : '&darr;' }}</span></button>
      </div>
      <BlockList v-if="sortedPlugins.length > 0" :plugins="sortedPlugins" :ui-actions="uiActions" />
      <p v-else class="empty-state">{{ emptyMessage }}</p>
    </template>
    <div v-else class="table-container">
      <table>
        <thead>
          <tr>
            <th v-for="column in columns" :key="column.key" :class="getHeaderClass(column.key)" :aria-sort="getAriaSort(column.key)" :title="column.title || column.label" tabindex="0" @click="sortTable(column.key)" @keydown.enter.prevent="sortTable(column.key)" @keydown.space.prevent="sortTable(column.key)">{{ column.label }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="plugin in sortedPlugins" :key="plugin.name">
            <td class="plugin-name">
              <div class="plugin-title">
                <img
                  class="plugin-icon"
                  :src="getPluginIcon(plugin) || defaultIcon"
                  alt=""
                  width="32"
                  height="32"
                  loading="lazy"
                  decoding="async"
                  @error.once="showDefaultIcon"
                />
                <div>
                  <a :href="'https://www.npmjs.com/package/' + plugin.name" target="_blank" rel="noopener noreferrer">{{ plugin.name }}</a>
                  <span v-if="plugin.movedTo" class="moved-note">Moved to <a :href="'https://www.npmjs.com/package/' + plugin.movedTo" target="_blank" rel="noopener noreferrer">{{ plugin.movedTo }}</a></span>
                </div>
                <div v-if="uiActions.length > 0" class="ui-actions">
                  <button v-for="item in uiActions" :key="item.action" type="button" :title="`${item.label} ${plugin.name}`" :aria-label="`${item.label} ${plugin.name}`" @click="askUi(item.action, plugin)">
                    <svg viewBox="0 0 512 512" width="20" height="20" fill="currentColor" aria-hidden="true"><path :d="item.path" /></svg>
                  </button>
                </div>
              </div>
            </td>
            <td class="description-cell">{{ plugin.description }}</td>
            <td><span class="version-tag">{{ plugin.version }}</span></td>
            <td>{{ plugin.owner }}</td>
            <td class="numeric-cell">{{ formatNumber(getWeeklyNpmDownloads(plugin)) }}</td>
            <td class="numeric-cell">
              <a v-if="plugin.githubRepo" :href="plugin.githubRepo" target="_blank" rel="noopener noreferrer">
                {{ Number.isInteger(plugin.githubStars) ? formatNumber(plugin.githubStars) : 'N/A' }}
              </a>
              <span v-else>N/A</span>
              <span
                v-if="getStarWarning(plugin)"
                class="data-warning"
                role="img"
                :title="getStarWarning(plugin)"
                :aria-label="getStarWarning(plugin)"
              >&#9888;</span>
            </td>
            <td>{{ new Date(plugin.created).toLocaleDateString() }}</td>
            <td>{{ new Date(plugin.lastUpdated).toLocaleDateString() }}</td>
            <td><span :class="['status-badge', getHomebridge2Status(plugin) === 'Supported' ? 'status-positive' : 'status-neutral']">{{ getHomebridge2Status(plugin) }}</span></td>
            <td><span :class="['status-badge', plugin.verified ? 'status-positive' : 'status-neutral']">{{ plugin.verified ? 'Verified' : 'Not verified' }}</span></td>
            <td><span :class="['status-badge', 'certification', `certification-${getCertification(plugin)}`, { 'status-neutral': !plugin.inProgram }]" :title="CERTIFICATION[getCertification(plugin)].title">{{ CERTIFICATION[getCertification(plugin)].label }}</span></td>
            <td><span class="transport-badge">{{ getPluginTransport(plugin) }}</span></td>
          </tr>
          <tr v-if="sortedPlugins.length === 0">
            <td colspan="12" class="empty-state">{{ emptyMessage }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

<script>
import {
  compareStarDataQuality,
  defaultViewState,
  describeActiveFilters,
  getStarWarning,
  getWeeklyNpmDownloads,
  hasAllOptions,
  matchesNumericFilter,
  matchesOptionFilter,
  OPTION_FILTERS,
  TEXT_LABELS,
  viewStateFromQuery,
  viewStateToQuery,
} from '../pluginFilters.js';
import { getHomebridge2Status } from '../homebridge2Status.js';
import { getPluginIcon } from '../pluginIcon.js';
import { getPluginTransport } from '../pluginTransports.js';
import { askUi, canAskUi } from '../uiActions.js';
import { CERTIFICATION, getCertification } from '../certification.js';
import { formatNumber } from '../format.js';
import { NARROW_SCREEN } from '../narrowScreen.js';
import { COLUMNS, describeOrder, sortFromChoice } from '../sortChoices.js';
import defaultIcon from '../assets/hb-icon.png';
import BlockList from './BlockList.vue';
import ComparisonFilter from './ComparisonFilter.vue';
import OptionFilter from './OptionFilter.vue';

// Only inside the Homebridge UI, with the same icons as there (Font Awesome Free, https://fontawesome.com, CC BY 4.0)
const UI_ACTIONS = [
  { action: 'info', label: 'Information about', path: 'M256 512a256 256 0 1 0 0-512 256 256 0 1 0 0 512zM224 160a32 32 0 1 1 64 0 32 32 0 1 1 -64 0zm-8 64l48 0c13.3 0 24 10.7 24 24l0 88 8 0c13.3 0 24 10.7 24 24s-10.7 24-24 24l-80 0c-13.3 0-24-10.7-24-24s10.7-24 24-24l24 0 0-64-24 0c-13.3 0-24-10.7-24-24s10.7-24 24-24z' },
  { action: 'install', label: 'Install', path: 'M256 464a208 208 0 1 1 0-416 208 208 0 1 1 0 416zM256 0a256 256 0 1 0 0 512 256 256 0 1 0 0-512zM244.7 387.3c6.2 6.2 16.4 6.2 22.6 0l104-104c4.6-4.6 5.9-11.5 3.5-17.4S366.5 256 360 256l-72 0 0-104c0-13.3-10.7-24-24-24l-16 0c-13.3 0-24 10.7-24 24l0 104-72 0c-6.5 0-12.3 3.9-14.8 9.9s-1.1 12.9 3.5 17.4l104 104z' },
];

const NUMBER_COMPARISONS = [
  { value: 'equal', label: '=' },
  { value: 'greater', label: '>' },
  { value: 'less', label: '<' },
];
const DATE_COMPARISONS = [
  { value: 'after', label: 'After' },
  { value: 'before', label: 'Before' },
];

export default {
  components: { BlockList, ComparisonFilter, OptionFilter },
  props: {
    plugins: {
      type: Array,
      default: () => []
    }
  },
  data() {
    return {
      // Filters and sorting start from the query string so links can share a filtered view
      ...viewStateFromQuery(window.location.search),
      // Blocks and not the table. The filters and the sorting are the same for both
      narrow: window.matchMedia(NARROW_SCREEN).matches,
      // Only for a narrow screen: a wide screen always shows the filters
      filtersOpen: false,
      uiActions: canAskUi() ? UI_ACTIONS : [],
      CERTIFICATION,
      DATE_COMPARISONS,
      NUMBER_COMPARISONS,
      OPTION_FILTERS,
      TEXT_LABELS,
      defaultIcon,
      columns: COLUMNS
    };
  },
  computed: {
    orderLabel() {
      return describeOrder(this.sortKey, this.sortOrder);
    },
    viewQuery() {
      return viewStateToQuery(this);
    },
    activeFilters() {
      return describeActiveFilters(this);
    },
    filteredPlugins() {
      return this.plugins.filter(plugin => {
        const downloadsCondition = matchesNumericFilter(
          getWeeklyNpmDownloads(plugin),
          this.filters.downloads,
          this.downloadsComparison
        );

        const githubStarsCondition = matchesNumericFilter(
          plugin.githubStars,
          this.filters.githubStars,
          this.githubStarsComparison
        );

        const createdValid = this.filters.created && this.filters.created !== "";
        const createdCondition = createdValid ?
          (this.createdComparison === 'after' ? new Date(plugin.created) > new Date(this.filters.created) :
          this.createdComparison === 'before' ? new Date(plugin.created) < new Date(this.filters.created) : true) : true;

        const lastUpdatedValid = this.filters.lastUpdated && this.filters.lastUpdated !== "";
        const lastUpdatedCondition = lastUpdatedValid ?
          (this.lastUpdatedComparison === 'after' ? new Date(plugin.lastUpdated) > new Date(this.filters.lastUpdated) :
          this.lastUpdatedComparison === 'before' ? new Date(plugin.lastUpdated) < new Date(this.filters.lastUpdated) : true) : true;

        const optionsCondition = Object.keys(OPTION_FILTERS)
          .every(key => matchesOptionFilter(plugin, key, this.filters[key]));

        return (
          (this.filters.name === "" || (plugin.name && plugin.name.toLowerCase().includes(this.filters.name.toLowerCase()))) &&
          (this.filters.description === "" || (plugin.description && plugin.description.toLowerCase().includes(this.filters.description.toLowerCase()))) &&
          (this.filters.version === "" || (plugin.version && plugin.version.toLowerCase().includes(this.filters.version.toLowerCase()))) &&
          (this.filters.owner === "" || (plugin.owner && plugin.owner.toLowerCase().includes(this.filters.owner.toLowerCase()))) &&
          downloadsCondition &&
          githubStarsCondition &&
          createdCondition &&
          lastUpdatedCondition &&
          optionsCondition
        );
      });
    },
    emptyMessage() {
      const unchecked = Object.keys(OPTION_FILTERS).filter(key => this.filters[key].length === 0);
      if (unchecked.length > 0) {
        const labels = unchecked.map(key => `"${OPTION_FILTERS[key].label}"`).join(', ');
        return `Nothing is checked in: ${labels}. Check at least one option there to see plugins.`;
      }

      const usesProgram = ['inProgram', 'certified'].some(key => !hasAllOptions(key, this.filters[key]));
      return usesProgram && this.plugins.every(plugin => getCertification(plugin) === 'unknown')
        ? 'The data for the "In the Program" and "Certified" filters is not here yet. It arrives with the next daily update.'
        : 'No plugins match these filters. Try clearing one or more fields.';
    },
    sortedPlugins() {
      let sorted = [...this.filteredPlugins];

      if (this.sortKey) {
        sorted.sort((a, b) => {
          if (this.sortKey === 'githubStars') {
            const qualityComparison = compareStarDataQuality(a, b);
            if (qualityComparison !== 0) return qualityComparison;
          }

          const aValue = this.getSortValue(a);
          const bValue = this.getSortValue(b);

          if (aValue === bValue) return 0;

          if (this.sortOrder === 'asc') {
            return aValue > bValue ? 1 : -1;
          } else {
            return aValue < bValue ? 1 : -1;
          }
        });
      }

      return sorted;
    }
  },
  watch: {
    viewQuery(query) {
      const { pathname, hash, search } = window.location;
      // Keep the small version for the Homebridge UI when the page loads again
      const current = new URLSearchParams(search);
      // What the Homebridge UI sends stays in the address
      const parts = [...['insideUi', 'theme', 'color', 'actions'].filter(key => current.has(key)).map(key => `${key}=${encodeURIComponent(current.get(key))}`), query].filter(Boolean);
      window.history.replaceState(window.history.state, '', `${pathname}${parts.length > 0 ? `?${parts.join('&')}` : ''}${hash}`);
    }
  },
  mounted() {
    this.narrowScreen = window.matchMedia(NARROW_SCREEN);
    this.narrowScreen.addEventListener('change', this.followScreen);
  },
  beforeUnmount() {
    this.narrowScreen.removeEventListener('change', this.followScreen);
  },
  methods: {
    askUi,
    followScreen(event) {
      this.narrow = event.matches;
    },
    chooseSort(key) {
      Object.assign(this, sortFromChoice(key));
    },
    resetFilters() {
      Object.assign(this, defaultViewState());
    },
    optionFilterProps(key) {
      const { label, hint, options } = OPTION_FILTERS[key];
      return { label, hint, options };
    },
    getSortValue(plugin) {
      switch (this.sortKey) {
        case 'downloads':
          return getWeeklyNpmDownloads(plugin);
        case 'githubStars':
          return Number.isInteger(plugin.githubStars) ? plugin.githubStars : -1;
        case 'created':
          return new Date(plugin.created);
        case 'lastUpdated':
          return new Date(plugin.lastUpdated);
        case 'homebridge2Compatibility':
          return this.getHomebridge2Status(plugin);
        case 'verified':
          return plugin.verified;
        case 'certified':
          return CERTIFICATION[getCertification(plugin)].order;
        case 'transport':
          return this.getPluginTransport(plugin);
        default:
          return plugin[this.sortKey] || "";
      }
    },
    showDefaultIcon(event) {
      event.target.src = defaultIcon;
    },
    getHomebridge2Status,
    getPluginIcon,
    getPluginTransport,
    getCertification,
    getStarWarning,
    getWeeklyNpmDownloads,
    formatNumber,
    sortTable(key) {
      if (this.sortKey === key) {
        this.sortOrder = this.sortOrder === 'asc' ? 'desc' : 'asc';
      } else {
        this.sortKey = key;
        this.sortOrder = 'asc';
      }
    },
    getHeaderClass(key) {
      return {
        'sorted-asc': this.sortKey === key && this.sortOrder === 'asc',
        'sorted-desc': this.sortKey === key && this.sortOrder === 'desc',
      };
    },
    getAriaSort(key) {
      if (this.sortKey !== key) return 'none';
      return this.sortOrder === 'asc' ? 'ascending' : 'descending';
    }
  }
};
</script>
