<template>
  <svg class="icon" :viewBox="icon[0]" fill="currentColor" aria-hidden="true"><path :d="icon[1]" /></svg>
</template>

<script>
import { ICONS } from '../icons.js';

export default {
  props: {
    name: { type: String, required: true },
  },
  computed: {
    icon() {
      return ICONS[this.name];
    },
  },
};
</script>
