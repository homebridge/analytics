<template>
  <li class="add-card">
    <div class="add-card-side">
      <img :src="icon" alt="" loading="lazy" decoding="async" @error.once="$event.target.src = defaultIcon" />
      <span class="add-transports">
        <span :class="['hap', { on: plugin.hap }]" title="HAP (Apple Home)"><span v-if="plugin.hap" class="visually-hidden">HAP (Apple Home)</span></span>
        <span :class="['matter', { on: plugin.matter }]" title="Matter"><span v-if="plugin.matter" class="visually-hidden">Matter</span></span>
      </span>
    </div>
    <div class="add-card-body">
      <h3><button type="button" :title="plugin.description" @click="askUi('info', plugin)">{{ plugin.displayName }}</button></h3>
      <p>
        <span :class="['add-shield', shield]" :title="t(`shield_${shield}`)"><Icon name="shield" /><Icon :name="SHIELD_SIGNS[shield]" /><span class="visually-hidden">{{ t(`shield_${shield}`) }}</span></span>
        <span class="add-name">{{ plugin.name }}</span>
      </p>
      <p>
        <Icon name="heart" class="add-heart" /><span class="cut">@{{ plugin.author }}</span>
        <span v-if="plugin.stars !== undefined" :class="['add-stars', { strong: sort === 'stars' }]" :title="t('stars_count', { count: exact(plugin.stars) })"><Icon name="star" />{{ short(plugin.stars) }}</span>
      </p>
      <p>
        <Icon name="download" />
        <span class="cut"><span :class="{ strong: sort === 'week' }">{{ t('week_count', { count: short(plugin.week) }) }}</span><span v-if="plugin.total !== undefined" :class="{ strong: sort === 'total' }"> · {{ t('total_count', { count: short(plugin.total) }) }}</span></span>
      </p>
      <p>
        <Icon name="version" />
        <span class="cut">v{{ plugin.version }} <span :class="{ strong: sort === 'updated' }">({{ age }})</span></span>
      </p>
    </div>
    <span v-if="installed && !installed.update" class="add-installed"><Icon name="installed" /><span>{{ t('installed') }}</span></span>
    <button v-else type="button" class="add-install" :title="t(action)" :aria-label="`${t(action)} ${plugin.displayName}`" @click="askUi('install', plugin)"><Icon :name="action" /></button>
  </li>
</template>

<script>
import defaultIcon from '../assets/hb-icon.png';
import { getInstalled } from '../findPlugins.js';
import { describeAge, shortNumber } from '../format.js';
import { getPluginIcon } from '../pluginIcon.js';
import { askUi } from '../uiActions.js';
import { t, ui } from '../uiConnection.js';
import Icon from './Icon.vue';

const SHIELD_SIGNS = { certified: 'check', awaiting: 'dots', unknown: 'question' };

// The same card as a search result in the Homebridge UI (plugin-card.component.html)
export default {
  components: { Icon },
  props: {
    plugin: { type: Object, required: true },
    // What the list is sorted by stands out on the card
    sort: { type: String, default: 'best' },
  },
  data() {
    return { defaultIcon, SHIELD_SIGNS };
  },
  computed: {
    icon() {
      return getPluginIcon({ icon: this.plugin.icon && `icons/${this.plugin.icon}.png` }) || defaultIcon;
    },
    shield() {
      return this.plugin.check ?? 'unknown';
    },
    installed() {
      return getInstalled(this.plugin, ui.installed);
    },
    action() {
      return this.installed ? 'update' : 'install';
    },
    age() {
      return describeAge(this.plugin.released, ui.language);
    },
  },
  methods: {
    askUi,
    t,
    short(count) {
      return shortNumber(count, ui.language);
    },
    exact(count) {
      return count.toLocaleString(ui.language);
    },
  },
};
</script>
