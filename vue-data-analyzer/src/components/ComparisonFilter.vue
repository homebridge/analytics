<template>
  <div :class="['filter-field', { 'active-filter': modelValue !== '' }]" role="group" :aria-labelledby="`${id}-label`">
    <span :id="`${id}-label`">{{ label }}:</span>
    <div class="comparison-field">
      <span class="comparison-select">
        <select :value="comparison" :aria-label="`${label}: comparison`" @change="$emit('update:comparison', $event.target.value)">
          <option v-for="option in options" :key="option.value" :value="option.value">{{ option.label }}</option>
        </select>
      </span>
      <input
        :value="modelValue"
        :type="type"
        :min="type === 'number' ? 0 : null"
        :placeholder="placeholder"
        :aria-label="`${label}: value`"
        @input="$emit('update:modelValue', readValue($event.target.value))"
      />
    </div>
  </div>
</template>

<script>
export default {
  props: {
    id: { type: String, required: true },
    label: { type: String, required: true },
    type: { type: String, required: true },
    options: { type: Array, required: true },
    placeholder: { type: String, default: '' },
    modelValue: { type: [String, Number], required: true },
    comparison: { type: String, required: true },
  },
  emits: ['update:modelValue', 'update:comparison'],
  methods: {
    readValue(value) {
      return this.type === 'number' && value !== '' ? Number(value) : value;
    },
  },
};
</script>
