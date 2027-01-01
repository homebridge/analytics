<template>
  <header class="site-header">
    <div class="bar">
      <button ref="menuButton" type="button" class="icon-button menu-button" aria-label="Menu" aria-controls="site-links" :aria-expanded="menuOpen" @click="menuOpen = !menuOpen">
        <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
          <path :d="menuOpen ? 'M5 5l14 14M19 5L5 19' : 'M3 6h18M3 12h18M3 18h18'" stroke="currentColor" stroke-width="3" stroke-linecap="round" />
        </svg>
      </button>

      <a class="brand" href="https://developers.homebridge.io/analytics/">
        <img :src="logo" width="36" height="36" alt="" />
        <span>Homebridge <span class="brand-light">Plugins</span></span>
      </a>

      <nav id="site-links" :class="['site-links', { open: menuOpen }]" aria-label="Homebridge sites">
        <a v-for="site in SITES" :key="site.href" :href="site.href" :aria-current="site.label === 'Plugins' ? 'true' : undefined">{{ site.label }}</a>
      </nav>

      <nav class="community-links" aria-label="Community">
        <a v-for="link in COMMUNITY" :key="link.href" class="icon-button" :href="link.href" :title="link.label" :aria-label="link.label">
          <svg :viewBox="link.viewBox" height="20" fill="currentColor" aria-hidden="true"><path :d="link.path" /></svg>
        </a>
      </nav>

      <button type="button" class="icon-button" :title="themeLabel" :aria-label="themeLabel" @click="toggleTheme">
        <svg v-if="theme === 'dark'" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
          <circle cx="12" cy="12" r="4.5" fill="currentColor" />
          <path d="M12 1.5v3M12 19.5v3M1.5 12h3M19.5 12h3M4.6 4.6l2.1 2.1M17.3 17.3l2.1 2.1M4.6 19.4l2.1-2.1M17.3 6.7l2.1-2.1" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
        </svg>
        <svg v-else viewBox="0 0 512 512" height="20" fill="currentColor" aria-hidden="true"><path :d="MOON_PATH" /></svg>
      </button>
    </div>
  </header>
</template>

<script>
import logo from '../assets/homebridge-logo.svg';
import { COMMUNITY, MOON_PATH, SITES } from '../links.js';

// The same key as in index.html and on the docs
const STORAGE_KEY = 'docs-theme';

export default {
  data() {
    return {
      COMMUNITY,
      MOON_PATH,
      SITES,
      logo,
      // Only for a small screen: on a wide one the links are always there
      menuOpen: false,
      theme: document.documentElement.dataset.theme,
    };
  },
  computed: {
    themeLabel() {
      return this.theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode';
    },
  },
  mounted() {
    this.darkMode = window.matchMedia('(prefers-color-scheme: dark)');
    this.darkMode.addEventListener('change', this.followComputer);
    document.addEventListener('keydown', this.closeOnEscape);
  },
  beforeUnmount() {
    this.darkMode.removeEventListener('change', this.followComputer);
    document.removeEventListener('keydown', this.closeOnEscape);
  },
  methods: {
    setTheme(theme) {
      this.theme = theme;
      document.documentElement.dataset.theme = theme;
    },
    toggleTheme() {
      this.setTheme(this.theme === 'dark' ? 'light' : 'dark');
      try {
        localStorage.setItem(STORAGE_KEY, this.theme);
      } catch {
        // No storage, such as in a strict private window: the choice is for this visit only
      }
    },
    followComputer({ matches }) {
      try {
        if (localStorage.getItem(STORAGE_KEY) !== null) return;
      } catch {
        // No storage, so there is no choice to keep
      }
      this.setTheme(matches ? 'dark' : 'light');
    },
    closeOnEscape(event) {
      if (event.key === 'Escape' && this.menuOpen) {
        this.menuOpen = false;
        this.$refs.menuButton.focus();
      }
    },
  },
};
</script>

<!-- The same top bar as on homebridge.io and developers.homebridge.io -->
<style scoped>
.site-header {
  position: sticky;
  top: 0;
  z-index: 20;
  border-bottom: 1px solid #3d1a63;
  color: #fff;
  background: linear-gradient(90deg, #150a34, #2d114c);
  font-size: 1rem;
  /* style.css makes letters thinner, and the other sites do not */
  -webkit-font-smoothing: auto;
}
.bar { display: flex; align-items: center; gap: .25rem; max-width: 100rem; height: 63px; margin: 0 auto; padding: 0 .75rem; }
a:hover { text-decoration: none; }
.site-header a:focus-visible, .site-header button:focus-visible { border-radius: 4px; outline: 3px solid #c084ff; outline-offset: 2px; }
.brand { display: flex; align-items: center; gap: .625rem; margin-right: auto; color: #fff; font-family: var(--font-heading); font-size: 1.375rem; font-weight: 700; white-space: nowrap; }
.brand-light { color: #cfc6e2; font-weight: 400; }
.icon-button { display: inline-grid; place-items: center; flex-shrink: 0; width: 44px; height: 44px; border: 0; border-radius: 8px; padding: 0; color: #cfc6e2; background: none; cursor: pointer; }
.site-links a { display: flex; align-items: center; height: 44px; border-radius: 8px; padding: 0 .875rem; color: #cfc6e2; font-weight: 600; }
.icon-button:hover, .site-links a:hover { color: #fff; background: rgb(255 255 255 / 10%); }
.site-links a[aria-current] { color: #fff; background: rgb(255 255 255 / 14%); }

@media (max-width: 767.98px) {
  .site-links { position: absolute; top: 100%; right: 0; left: 0; border-bottom: 1px solid #3d1a63; padding: .75rem; background: #150a34; box-shadow: var(--shadow); }
  .site-links:not(.open) { display: none; }
  .community-links { display: none; }
}
@media (max-width: 359.98px) {
  .bar { gap: 0; padding: 0 .25rem; }
  .brand { gap: .375rem; font-size: 1.125rem; }
}
@media (min-width: 768px) {
  .bar { padding: 0 1.25rem; }
  .menu-button { display: none; }
  .brand { margin-right: 1.5rem; }
  .site-links { display: flex; gap: .25rem; margin-right: auto; }
  .community-links { display: flex; }
}
</style>
