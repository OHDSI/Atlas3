<template>
  <AtlasTooltip
    :text="label"
    location="bottom"
  >
    <template #activator="{ props: tipProps }">
      <!-- Sits before an editor's Save button while there are unsaved changes.
           Orange is the app's warning colour, so it stands apart from the navy
           toolbar icons; the label makes it more than a colour cue, both for
           screen readers (announced as a status when it appears) and as an
           app-styled tooltip on hover. -->
      <span
        v-bind="{ ...tipProps, ...$attrs }"
        class="unsaved-changes-indicator"
        role="status"
        :aria-label="label"
      />
    </template>
  </AtlasTooltip>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { AtlasTooltip } from '@/components/ui'
import { useI18n } from '@/composables/useI18n'

defineOptions({ inheritAttrs: false })

const { t } = useI18n()
const label = computed(() => t('common.unsavedChanges').value)
</script>

<style scoped>
.unsaved-changes-indicator {
  display: inline-block;
  flex-shrink: 0;
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: rgb(var(--v-theme-warning));
  box-shadow: 0 0 0 2px color-mix(in srgb, rgb(var(--v-theme-warning)) 25%, transparent);
  cursor: default;
}
</style>
