<template>
  <component
    :is="multiline ? 'textarea' : 'input'"
    ref="field"
    :value="value"
    :rows="multiline ? 1 : undefined"
    :type="multiline ? undefined : 'text'"
    class="atlas-inline"
    :class="['atlas-inline--' + kind, { 'atlas-inline--solid': solid }]"
    @input="resize"
  />
</template>

<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'

const props = defineProps<{
  kind: 'title' | 'subtitle' | 'heading'
  multiline?: boolean
  solid?: boolean
  value?: string
}>()

const field = ref<HTMLInputElement | HTMLTextAreaElement>()
function resize() {
  if (!props.multiline || !field.value) return
  field.value.style.height = 'auto'
  field.value.style.height = field.value.scrollHeight + 'px'
}

onMounted(resize)
watch(() => props.value, resize, { flush: 'post' })
</script>

<style scoped>
.atlas-inline {
  width: 100%;
  max-width: 100%;
  box-sizing: border-box;
  background: transparent;
  border: none;
  border-bottom: 1px dashed transparent;
  padding: 0 0 2px;
  margin: 0;
  font-family: inherit;
}
textarea.atlas-inline {
  display: block;
  resize: none;
  overflow: hidden;
  overflow-wrap: anywhere;
}
.atlas-inline--title {
  font-size: 26px;
  font-weight: 300;
  line-height: 1.2;
  letter-spacing: 0.01em;
  color: rgb(var(--v-theme-primary));
}
.atlas-inline--subtitle {
  font-size: 13px;
  line-height: 1.5;
  color: rgb(var(--v-theme-on-surface-variant));
}
.atlas-inline::placeholder {
  color: rgba(var(--v-theme-on-surface), 0.32);
}
.atlas-inline:hover:not(:read-only) {
  border-bottom-color: rgba(var(--v-theme-on-surface), 0.16);
}
.atlas-inline:focus-visible {
  outline: 2px solid rgb(var(--v-theme-primary));
  outline-offset: 2px;
  border-bottom-color: rgb(var(--v-theme-orange));
}
.atlas-inline:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}
.atlas-inline--heading {
  font-size: 22px;
  font-weight: 500;
  line-height: 1.3;
  color: rgb(var(--v-theme-primary));
  padding: 2px 0 4px;
}
.atlas-inline--solid {
  border-bottom-style: solid;
  transition: border-color 120ms ease;
}
.atlas-inline--solid.atlas-inline--subtitle {
  padding: 2px 0;
}
.atlas-inline--solid::placeholder {
  color: rgb(var(--v-theme-on-surface-variant));
  opacity: 0.7;
  font-weight: 400;
}
.atlas-inline--solid:hover:not(:read-only) {
  border-bottom-color: var(--atlas-color-outline);
}
.atlas-inline--solid:focus-visible {
  border-bottom-color: rgb(var(--v-theme-primary));
}
.atlas-inline--solid:disabled {
  color: rgb(var(--v-theme-on-surface-variant));
  opacity: 1;
}
</style>
