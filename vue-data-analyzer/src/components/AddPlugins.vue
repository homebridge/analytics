<template>
  <main class="add-plugins">
    <h1 class="visually-hidden">{{ t('title') }}</h1>
    <form class="add-search" role="search" @submit.prevent="$refs.search.blur()">
      <Icon name="search" />
      <input ref="search" v-model="query" type="text" inputmode="search" enterkeyhint="search" autocomplete="off" autocapitalize="off" spellcheck="false" :placeholder="t('search')" :aria-label="t('search')" />
      <button v-if="query" type="button" class="add-clear" :aria-label="t('clear')" @click="clearQuery"><Icon name="clear" /></button>
      <button type="button" :class="['add-filter-button', { active: filtersOpen }]" :aria-label="t('filters')" :aria-expanded="filtersOpen" aria-controls="add-filters" @click="filtersOpen = !filtersOpen">
        <Icon name="filters" /><span>{{ t('filters') }}</span><b v-if="filters.length > 0">{{ filters.length }}</b>
      </button>
    </form>

    <div id="add-filters" :class="['add-fold', { open: filtersOpen }]" :inert="!filtersOpen">
      <div>
        <div class="add-filters">
          <fieldset v-for="group in FILTER_GROUPS" :key="group.label">
            <legend>{{ t(group.label) }}</legend>
            <button v-for="key in group.filters" :key="key" type="button" class="add-pill" :aria-pressed="filters.includes(key)" @click="toggleFilter(key)"><Icon v-if="filters.includes(key)" name="check" />{{ t(key) }}</button>
          </fieldset>
          <fieldset>
            <legend>{{ t('sort') }}</legend>
            <span class="add-select">
              <select v-model="sort" :aria-label="t('sort')"><option v-for="key in SORT_KEYS" :key="key" :value="key">{{ t(key) }}</option></select>
              <Icon name="chevron" />
            </span>
          </fieldset>
        </div>
      </div>
    </div>

    <p v-if="loading" class="add-state"><span class="loading-spinner"></span></p>
    <template v-else-if="isStart">
      <section>
        <h2>{{ t('brands') }}</h2>
        <div class="add-row add-brands">
          <button v-for="brand in brands" :key="brand.name" type="button" @click="show({ query: brand.query })"><img :src="getPluginIcon({ icon: `icons/${brand.icon}.png` })" alt="" />{{ brand.name }}</button>
        </div>
      </section>
      <section>
        <h2>{{ t('types') }}</h2>
        <div class="add-row">
          <button v-for="key in TYPES" :key="key" type="button" class="add-pill" @click="show({ type: key })"><Icon :name="key" />{{ t(key) }}</button>
        </div>
      </section>
      <section v-for="shelf in shelves" :key="shelf.key">
        <h2>{{ t(shelf.key) }} <button type="button" class="add-link" :aria-label="`${t('show_all')}: ${t(shelf.key)}`" @click="show({ filters: shelf.filters, sort: shelf.sort })">{{ t('show_all') }}</button></h2>
        <ul class="add-cards add-shelf"><AddPluginCard v-for="plugin in shelf.plugins" :key="plugin.name" :plugin="plugin" /></ul>
      </section>
    </template>
    <template v-else>
      <div class="add-summary">
        <p role="status">{{ t('found', { count: results.length.toLocaleString(language) }) }}</p>
        <button v-if="type" type="button" class="add-pill" aria-pressed="true" @click="type = null"><Icon :name="type" />{{ t(type) }}<Icon name="close" /></button>
        <!-- The open filters already show these -->
        <template v-if="!filtersOpen">
          <button v-for="key in filters" :key="key" type="button" class="add-pill" aria-pressed="true" @click="toggleFilter(key)">{{ t(key) }}<Icon name="close" /></button>
        </template>
        <button type="button" class="add-link" @click="show({})">{{ t('clear_all') }}</button>
      </div>
      <div v-if="results.length === 0" class="add-state"><strong>{{ t(type || filters.length > 0 ? 'none_filters' : 'none') }}</strong></div>
      <p v-if="unknownName" class="add-unknown">{{ t('unknown_name') }} <button type="button" class="add-link" @click="askUi('info', { name: unknownName })">{{ t('look_up', { name: unknownName }) }}</button></p>
      <ul class="add-cards"><AddPluginCard v-for="plugin in results.slice(0, limit)" :key="plugin.name" :plugin="plugin" :sort="sort" /></ul>
      <div ref="end"></div>
    </template>
  </main>
</template>

<script>
import { markRaw } from 'vue';
import { findPlugins, getBrands, getShelves, getUnknownName, prepareList, SORTS, TYPES } from '../findPlugins.js';
import { nextBlockLimit, BLOCKS_PER_STEP } from '../narrowScreen.js';
import { getPluginIcon } from '../pluginIcon.js';
import { askUi } from '../uiActions.js';
import { connectToUi, t, tellUi, ui } from '../uiConnection.js';
import AddPluginCard from './AddPluginCard.vue';
import Icon from './Icon.vue';

const FILTER_GROUPS = [
  { label: 'quality', filters: ['certified', 'co_maintained', 'recent'] },
  { label: 'works_with', filters: ['hap', 'matter', 'homebridge_2'] },
  { label: 'other', filters: ['not_installed'] },
];
const SORT_KEYS = Object.keys(SORTS);

// The page that the Homebridge UI shows to find and install plugins. A UI that knows it asks for it with view=addPlugins
export default {
  components: { AddPluginCard, Icon },
  data() {
    return {
      FILTER_GROUPS,
      SORT_KEYS,
      TYPES,
      query: '',
      type: null,
      filters: [],
      sort: 'best',
      filtersOpen: false,
      loading: true,
      // Thousands of plugins do not change, so Vue does not have to watch them
      list: markRaw([]),
      prepared: markRaw([]),
      brands: markRaw([]),
      shelves: markRaw([]),
      limit: BLOCKS_PER_STEP,
    };
  },
  computed: {
    language() {
      return ui.language;
    },
    isStart() {
      return !this.query.trim() && !this.type && this.filters.length === 0 && this.sort === 'best';
    },
    results() {
      return this.loading || this.isStart ? [] : findPlugins(this.prepared, {
        query: this.query,
        type: this.type,
        filters: this.filters,
        sort: this.sort,
        installed: ui.installed,
      });
    },
    unknownName() {
      return getUnknownName(this.list, this.query);
    },
  },
  watch: {
    // Another search starts again with a short list. An install also gives a new list, but then the user stays where they are
    results(results, before) {
      if (results.length !== before.length || results.some((plugin, index) => plugin !== before[index])) {
        this.limit = BLOCKS_PER_STEP;
      }
      this.watchEnd();
    },
    limit: 'watchEnd',
  },
  async mounted() {
    this.observer = new IntersectionObserver(this.drawMore, { root: document, rootMargin: '1500px 0px' });
    this.disconnect = connectToUi(this.focusSearch);
    tellUi('homebridge-plugins-ready');
    try {
      const response = await fetch(`${import.meta.env.BASE_URL}add_plugins.json`, { cache: 'no-cache' });
      if (!response.ok) throw new Error(`${response.status}`);
      const list = await response.json();
      this.brands = markRaw(getBrands(list));
      this.shelves = markRaw(getShelves(list));
      this.prepared = markRaw(prepareList(list));
      this.list = markRaw(list);
      this.loading = false;
    } catch (error) {
      console.error('The list of plugins could not be loaded:', error);
      tellUi('homebridge-plugins-failed');
    }
  },
  beforeUnmount() {
    this.observer.disconnect();
    this.disconnect();
  },
  methods: {
    askUi,
    getPluginIcon,
    t,
    // Only once, and not on a touch screen, where the keyboard would cover half of the page
    focusSearch() {
      if (!this.focused && window.matchMedia('(hover: hover)').matches) this.$refs.search.focus({ preventScroll: true });
      this.focused = true;
    },
    clearQuery() {
      this.query = '';
      this.$refs.search.focus();
    },
    show({ query = '', type = null, filters = [], sort = 'best' }) {
      Object.assign(this, { query, type, filters: [...filters], sort });
      window.scrollTo(0, 0);
    },
    toggleFilter(key) {
      this.filters = this.filters.includes(key) ? this.filters.filter(other => other !== key) : [...this.filters, key];
    },
    drawMore(entries) {
      if (entries.at(-1).isIntersecting && this.limit < this.results.length) this.limit = nextBlockLimit(this.limit, this.results.length);
    },
    // The observer only tells about a change, so ask again after each step: the end can still be near
    async watchEnd() {
      await this.$nextTick();
      this.observer.disconnect();
      if (this.$refs.end) this.observer.observe(this.$refs.end);
    },
  },
};
</script>
