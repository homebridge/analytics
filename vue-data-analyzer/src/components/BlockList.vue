<template>
  <ul class="plugin-blocks">
    <PluginBlock v-for="(plugin, index) in plugins.slice(0, limit)" :key="plugin.name" :plugin="plugin" :ui-actions="uiActions" :aria-posinset="index + 1" :aria-setsize="plugins.length" />
  </ul>
  <div ref="end" class="blocks-end"></div>
</template>

<script>
import { BLOCKS_PER_STEP, nextBlockLimit } from '../narrowScreen.js';
import PluginBlock from './PluginBlock.vue';

// The page itself scrolls, so there is no second scroll area. More blocks are drawn before the last one comes into view
export default {
  components: { PluginBlock },
  props: {
    plugins: { type: Array, required: true },
    uiActions: { type: Array, default: () => [] },
  },
  data() {
    return { limit: BLOCKS_PER_STEP };
  },
  watch: {
    // Another filter or sorting starts again with a short list
    plugins() {
      this.limit = BLOCKS_PER_STEP;
      this.watchEnd();
    },
  },
  mounted() {
    // Without `root`, a browser ignores the margin inside the frame of the Homebridge UI
    this.observer = new IntersectionObserver(this.drawMore, { root: document, rootMargin: '1500px 0px' });
    this.watchEnd();
  },
  beforeUnmount() {
    this.observer.disconnect();
  },
  methods: {
    drawMore(entries) {
      if (!entries.at(-1).isIntersecting || this.limit >= this.plugins.length) return;
      this.limit = nextBlockLimit(this.limit, this.plugins.length);
      this.watchEnd();
    },
    // The observer only tells about a change, so ask again after each step: the end can still be near
    async watchEnd() {
      await this.$nextTick();
      if (!this.$refs.end) return;
      this.observer.unobserve(this.$refs.end);
      this.observer.observe(this.$refs.end);
    },
  },
};
</script>
