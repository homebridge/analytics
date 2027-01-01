<template>
  <div ref="root" :class="['filter-field', { 'active-filter': !allChecked }]" @focusout="closeOnFocusOut" @keydown.esc="closeWithKeyboard">
    <span :id="`${id}-label`">{{ label }}:</span>
    <button
      ref="button"
      type="button"
      class="option-button"
      :title="summary"
      :aria-expanded="open"
      :aria-controls="`${id}-list`"
      :aria-labelledby="`${id}-label ${id}-summary`"
      @click="open = !open"
    ><span :id="`${id}-summary`">{{ summary }}</span></button>
    <div v-show="open" :id="`${id}-list`" class="option-list" role="group" :aria-labelledby="`${id}-label`" :aria-describedby="hint ? `${id}-hint` : null">
      <p v-if="hint" :id="`${id}-hint`" class="option-hint">{{ hint }}</p>
      <label class="option-all">
        <input type="checkbox" :checked="allChecked" :indeterminate="!allChecked && modelValue.length > 0" @change="toggleAll($event.target.checked)" />
        All
      </label>
      <label v-for="option in options" :key="option.value">
        <input type="checkbox" :checked="modelValue.includes(option.value)" @change="toggle(option.value, $event.target.checked)" />
        {{ option.label }}
      </label>
    </div>
  </div>
</template>

<script>
export default {
  props: {
    id: { type: String, required: true },
    label: { type: String, required: true },
    hint: { type: String, default: '' },
    options: { type: Array, required: true },
    modelValue: { type: Array, required: true },
  },
  emits: ['update:modelValue'],
  data() {
    return { open: false };
  },
  computed: {
    allChecked() {
      return this.modelValue.length === this.options.length;
    },
    summary() {
      if (this.allChecked) return 'All';
      if (this.modelValue.length === 0) return 'None';
      return this.options.filter(option => this.modelValue.includes(option.value)).map(option => option.label).join(', ');
    },
  },
  mounted() {
    document.addEventListener('pointerdown', this.closeOnOutsideClick);
  },
  beforeUnmount() {
    document.removeEventListener('pointerdown', this.closeOnOutsideClick);
  },
  methods: {
    toggleAll(checked) {
      this.$emit('update:modelValue', checked ? this.options.map(option => option.value) : []);
    },
    // Keep the values in the order of the options, so the same choice always gives the same link
    toggle(value, checked) {
      this.$emit('update:modelValue', this.options
        .map(option => option.value)
        .filter(other => (other === value ? checked : this.modelValue.includes(other))));
    },
    closeOnOutsideClick(event) {
      if (!this.$refs.root.contains(event.target)) this.open = false;
    },
    // Safari gives no relatedTarget when a checkbox is clicked, so only close when focus went somewhere else
    closeOnFocusOut(event) {
      if (event.relatedTarget && !this.$refs.root.contains(event.relatedTarget)) this.open = false;
    },
    closeWithKeyboard() {
      if (!this.open) return;
      this.open = false;
      this.$refs.button.focus();
    },
  },
};
</script>
