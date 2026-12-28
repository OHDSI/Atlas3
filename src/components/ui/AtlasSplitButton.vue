<template>
  <AtlasButtonGroup
    :aria-label="label"
    role="group"
  >
    <AtlasButton
      :loading="loading"
      :disabled="disabled"
      @click="$emit('click', $event)"
    >
      {{ label }}
    </AtlasButton>
    <AtlasMenu :disabled="disabled || loading">
      <template #activator="{ props }">
        <AtlasIconButton
          v-bind="props"
          icon="mdi-chevron-down"
          variant="flat"
          :aria-label="menuLabel"
          :disabled="disabled || loading"
        />
      </template>
      <slot />
    </AtlasMenu>
  </AtlasButtonGroup>
</template>
<script setup lang="ts">
import AtlasButtonGroup from './AtlasButtonGroup.vue'
import AtlasButton from './AtlasButton.vue'
import AtlasMenu from './AtlasMenu.vue'
import AtlasIconButton from './AtlasIconButton.vue'
defineProps<{ label: string; menuLabel: string; disabled?: boolean; loading?: boolean }>()
defineEmits<{ click: [event: MouseEvent] }>()
</script>
