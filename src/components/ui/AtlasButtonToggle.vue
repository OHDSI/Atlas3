<template>
  <v-btn-toggle
    class="atlas-toggle"
    :class="chrome && 'atlas-toggle--' + chrome"
    v-bind="$attrs"
  >
    <template
      v-for="(_, name) in slots"
      #[name]="slotProps"
    >
      <slot
        :name="name"
        v-bind="slotProps ?? {}"
      />
    </template>
  </v-btn-toggle>
</template>

<script setup lang="ts">
import { useSlots, type Slots } from 'vue'

defineProps<{ chrome?: 'pill' | 'tonal' | 'subtle' }>()
defineOptions({ inheritAttrs: false })
const slots: Slots = useSlots()
</script>

<style>
/* Segmented buttons — v-btn-toggle children should NOT carry the global
 * rounded-lg default (which makes them look like separate floating
 * buttons). The toggle wrapper sets the outer radius; the children
 * are flat internally and inherit corner rounding on their outer
 * sides. !important is required because Vuetify's .rounded-lg atomic
 * utility uses !important itself. */
.atlas-toggle {
  border-radius: 8px;
  overflow: hidden;
}
.atlas-toggle > .v-btn {
  border-radius: 0 !important;
}
.atlas-toggle > .v-btn:first-child {
  border-top-left-radius: 8px !important;
  border-bottom-left-radius: 8px !important;
}
.atlas-toggle > .v-btn:last-child {
  border-top-right-radius: 8px !important;
  border-bottom-right-radius: 8px !important;
}

.atlas-toggle--subtle .v-btn {
  border-color: rgba(var(--v-theme-on-surface), 0.12);
}

.atlas-toggle--pill {
  border-radius: 999px;
  overflow: hidden;
}

.atlas-toggle--pill > .v-btn {
  min-width: 0;
  border-radius: 0 !important;
  min-height: 28px;
  padding-inline: 10px;
  font-size: 12px;
  font-weight: 500;
  letter-spacing: 0;
  text-transform: none;
}

.atlas-toggle--pill > .v-btn:first-child {
  border-top-left-radius: 999px !important;
  border-bottom-left-radius: 999px !important;
}

.atlas-toggle--pill > .v-btn:last-child {
  border-top-right-radius: 999px !important;
  border-bottom-right-radius: 999px !important;
}
.atlas-toggle--tonal {
  border-radius: 999px;
  background: rgb(var(--v-theme-surface-variant));
  padding: 2px;
  height: 30px;
  overflow: hidden;
}

.atlas-toggle.atlas-toggle--tonal > .v-btn {
  border-radius: 999px !important;
  border: 0 !important;
  min-width: 0;
  padding: 0 12px;
  height: 26px !important;
  background: transparent !important;
  color: rgb(var(--v-theme-on-surface-variant));
  font-weight: 500;
  letter-spacing: 0.02em;
}

.atlas-toggle--tonal .v-btn:hover:not(.v-btn--active) {
  color: rgb(var(--v-theme-on-surface));
}

.atlas-toggle.atlas-toggle--tonal > .v-btn--active {
  background: rgb(var(--v-theme-surface)) !important;
  color: rgb(var(--v-theme-primary)) !important;
  box-shadow: 0 1px 3px rgba(15, 23, 42, 0.1);
}
</style>
