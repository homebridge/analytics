<template>
  <li class="plugin-block">
    <div class="block-title">
      <img
        class="plugin-icon"
        :src="getPluginIcon(plugin) || defaultIcon"
        alt=""
        width="44"
        height="44"
        loading="lazy"
        decoding="async"
        @error.once="$event.target.src = defaultIcon"
      />
      <h2><a :href="npmLink(plugin.name)" target="_blank" rel="noopener noreferrer">{{ plugin.name }}</a></h2>
      <span v-if="plugin.inProgram" :class="['block-shield', `certification-${certification}`]" role="img" :aria-label="CERTIFICATION[certification].label" :title="CERTIFICATION[certification].title"></span>
    </div>
    <p v-if="plugin.movedTo" class="moved-note">Moved to <a :href="npmLink(plugin.movedTo)" target="_blank" rel="noopener noreferrer">{{ plugin.movedTo }}</a></p>
    <p v-if="plugin.description" class="block-description">{{ plugin.description }}</p>
    <ul class="block-facts">
      <li><span aria-hidden="true">&darr;</span> {{ formatNumber(getWeeklyNpmDownloads(plugin)) }} <span class="visually-hidden">npm downloads</span> / week</li>
      <li>
        <span aria-hidden="true">&#9733;</span> {{ stars }} <span class="visually-hidden">GitHub stars</span>
        <span v-if="starWarning" class="data-warning" role="img" aria-label="These stars may be for another project">&#9888;</span>
      </li>
      <li>Updated {{ new Date(plugin.lastUpdated).toLocaleDateString() }}</li>
    </ul>
    <div class="block-buttons">
      <button type="button" class="more-button" :aria-expanded="open" :aria-controls="open ? `more-${plugin.name}` : null" :aria-label="`${open ? 'Less' : 'More'} about ${plugin.name}`" @click="open = !open">{{ open ? 'Less' : 'More' }}</button>
      <div v-if="uiActions.length > 0" class="ui-actions">
        <button v-for="item in uiActions" :key="item.action" type="button" :title="`${item.label} ${plugin.name}`" :aria-label="`${item.label} ${plugin.name}`" @click="askUi(item.action, plugin)">
          <svg viewBox="0 0 512 512" width="22" height="22" fill="currentColor" aria-hidden="true"><path :d="item.path" /></svg>
        </button>
      </div>
    </div>
    <div v-if="open" :id="`more-${plugin.name}`" class="block-more">
      <p v-if="starWarning" class="star-warning"><span class="data-warning" aria-hidden="true">&#9888;</span> {{ starWarning }}</p>
      <dl>
        <div><dt>Version</dt><dd><span class="version-tag">{{ plugin.version }}</span></dd></div>
        <div><dt>Owner</dt><dd>{{ plugin.owner }}</dd></div>
        <div><dt>Created</dt><dd>{{ new Date(plugin.created).toLocaleDateString() }}</dd></div>
        <div><dt>Homebridge 2.0 Ready</dt><dd><span :class="['status-badge', homebridge2Status === 'Supported' ? 'status-positive' : 'status-neutral']">{{ homebridge2Status }}</span></dd></div>
        <div><dt>Verified</dt><dd><span :class="['status-badge', plugin.verified ? 'status-positive' : 'status-neutral']">{{ plugin.verified ? 'Verified' : 'Not verified' }}</span></dd></div>
        <div><dt>Certified</dt><dd><span :class="['status-badge', 'certification', `certification-${certification}`, { 'status-neutral': !plugin.inProgram }]">{{ CERTIFICATION[certification].label }}</span></dd></div>
        <div><dt>Transport</dt><dd><span class="transport-badge">{{ getPluginTransport(plugin) }}</span></dd></div>
      </dl>
      <div class="block-links">
        <a :href="npmLink(plugin.name)" target="_blank" rel="noopener noreferrer">Open on npm</a>
        <a v-if="plugin.githubRepo" :href="plugin.githubRepo" target="_blank" rel="noopener noreferrer">Open on GitHub</a>
      </div>
    </div>
  </li>
</template>

<script>
import { CERTIFICATION, getCertification } from '../certification.js';
import { formatNumber } from '../format.js';
import { getHomebridge2Status } from '../homebridge2Status.js';
import { getStarWarning, getWeeklyNpmDownloads } from '../pluginFilters.js';
import { getPluginIcon } from '../pluginIcon.js';
import { getPluginTransport } from '../pluginTransports.js';
import { askUi } from '../uiActions.js';
import defaultIcon from '../assets/hb-icon.png';

// One plugin on a narrow screen, with everything that a row of the table has
export default {
  props: {
    plugin: { type: Object, required: true },
    uiActions: { type: Array, default: () => [] },
  },
  data() {
    return { open: false, CERTIFICATION, defaultIcon };
  },
  computed: {
    certification() {
      return getCertification(this.plugin);
    },
    homebridge2Status() {
      return getHomebridge2Status(this.plugin);
    },
    starWarning() {
      return getStarWarning(this.plugin);
    },
    stars() {
      return Number.isInteger(this.plugin.githubStars) ? formatNumber(this.plugin.githubStars) : 'N/A';
    },
  },
  methods: {
    askUi,
    formatNumber,
    getPluginIcon,
    getPluginTransport,
    getWeeklyNpmDownloads,
    npmLink(name) {
      return `https://www.npmjs.com/package/${name}`;
    },
  },
};
</script>
