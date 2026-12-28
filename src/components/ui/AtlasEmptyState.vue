<template>
  <div
    class="atlas-empty"
    :class="{ 'atlas-empty--inline': inline }"
  >
    <span
      v-if="$slots.icon"
      aria-hidden="true"
    ><slot name="icon" /></span>
    <div>
      <h3>{{ title }}</h3>
      <p v-if="hint">
        {{ hint }}
      </p>
      <slot />
    </div>
    <slot name="actions" />
  </div>
</template>

<script setup lang="ts">
defineProps<{ title: string; hint?: string; inline?: boolean }>()
</script>

<style scoped>
.atlas-empty {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  padding: 32px;
  text-align: center;
  background: rgb(var(--v-theme-surface));
  border: 1px dashed rgba(var(--v-theme-on-surface), .24);
  border-radius: 8px;
  color: rgb(var(--v-theme-on-surface));
  overflow-wrap: anywhere;
}
h3 { margin: 0; font-size: 16px; font-weight: 500; }
p { margin: 6px 0 0; max-width: 48ch; font-size: 13px; opacity: .8; }
.atlas-empty--inline {
  flex-flow: row wrap;
  justify-content: space-between;
  text-align: start;
  padding: 16px;
}
.atlas-empty--inline > div { flex: 1 1 16rem; }
</style>
