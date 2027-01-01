<template>
  <SiteHeader v-if="!insideUi" />
  <main>
    <div v-if="loading" class="app-state" role="status" aria-live="polite">
      <span class="loading-spinner" aria-hidden="true"></span>
      <strong>Loading plugin analytics…</strong>
      <span>Fetching the latest Homebridge plugin data.</span>
    </div>
    <div v-else-if="error" class="app-state app-error" role="alert">
      <strong>Plugin data could not be loaded</strong>
      <span>{{ error }}</span>
      <button type="button" @click="fetchPlugins">Try again</button>
    </div>
    <DataTable v-else :plugins="plugins" />
  </main>
  <SiteFooter v-if="!insideUi" />
</template>

<script>
import DataTable from './components/DataTable.vue';
import SiteFooter from './components/SiteFooter.vue';
import SiteHeader from './components/SiteHeader.vue';
import { getListedPlugins } from './pluginFilters.js';

export default {
  components: { DataTable, SiteFooter, SiteHeader },
  data() {
    return {
      // index.html sets this. Then there is no top bar, title and footer
      insideUi: document.documentElement.hasAttribute('data-inside-ui'),
      plugins: [],
      loading: true,
      error: '',
      themeMessageHandler: null
    };
  },
  mounted() {
    this.configureTheme();
    this.fetchPlugins();
  },
  beforeUnmount() {
    if (this.themeMessageHandler) window.removeEventListener('message', this.themeMessageHandler);
  },
  methods: {
    async fetchPlugins() {
      this.loading = true;
      this.error = '';
      try {
        const response = await fetch('https://developers.homebridge.io/analytics/homebridge_plugins.json', { cache: 'no-cache' });
        if (!response.ok) {
          throw new Error(`The analytics service returned ${response.status}.`);
        }
        this.plugins = getListedPlugins(await response.json(), this.insideUi);
      } catch (error) {
        console.error('There was a problem with the fetch operation:', error);
this.error = 'Check your connection and try again later.';
      } finally {
        this.loading = false;
      }
    },
    applyTheme(theme) {
      if (theme === 'light' || theme === 'dark') {
        document.documentElement.dataset.theme = theme;
      }
    },
    configureTheme() {
      const requestedTheme = new URLSearchParams(window.location.search).get('theme');
      this.applyTheme(requestedTheme);

      this.themeMessageHandler = (event) => {
        if (event.data?.type === 'homebridge-theme') this.applyTheme(event.data.theme);
      };
      window.addEventListener('message', this.themeMessageHandler);
    }
  }
};
</script>
