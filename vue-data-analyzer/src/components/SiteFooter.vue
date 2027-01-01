<template>
  <footer>
    <ul>
      <li v-for="link in [...SITES, ...COMMUNITY]" :key="link.href"><a :href="link.href">{{ link.label }}</a></li>
    </ul>
  </footer>
</template>

<script>
import { COMMUNITY, SITES } from '../links.js';

export default {
  data() {
    return { COMMUNITY, SITES };
  },
};
</script>

<style scoped>
footer { border-top: 1px solid var(--border); padding: 1.5rem 1.25rem 2rem; }
ul { display: flex; flex-wrap: wrap; justify-content: center; gap: .5rem 1.5rem; margin: 0; padding: 0; list-style: none; }
a { color: var(--muted); }
a:hover { color: var(--accent); }
</style>
