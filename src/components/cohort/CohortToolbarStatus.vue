<template>
  <div class="cohort-toolbar-status">
    <!-- Description editing moved to the inline-edit subtitle in
         the page-shell hero header. This component now only hosts
         the icon-and-count chips for concept sets / validation /
         versions / tags. -->

    <!-- Concept Sets Icon — always shown so the toolbar shape stays
         stable across builders. Disabled (dim, no click) when there
         are no concept sets to navigate to. -->
    <AtlasTooltip
      :text="t('cohortDefinitions.cohortDefinitionManager.tabs.conceptSets').value"
      location="bottom"
    >
      <template #activator="{ props: tooltipProps }">
        <AtlasBadge
          v-bind="tooltipProps"
          :content="unusedConceptSetCount"
          :model-value="unusedConceptSetCount > 0"
          color="primary"
          class="cohort-toolbar-status__badge"
        >
          <AtlasIconButton
            :aria-label="t('cohortDefinitions.cohortDefinitionManager.tabs.conceptSets').value"
            icon="mdi-shape"
            variant="text"
            size="sm"
            :tone="totalConceptSets > 0 ? 'primary' : 'neutral'"
            data-testid="concept-sets-icon"
            @click="$emit('show-concept-sets')"
          />
        </AtlasBadge>
      </template>
    </AtlasTooltip>

    <!-- Versions Icon — always shown; disabled when entity isn't
         saved yet or the user is previewing a historical version. -->
    <AtlasTooltip
      :text="t('cohortDefinitions.cohortDefinitionManager.tabs.versions').value"
      location="bottom"
    >
      <template #activator="{ props: tooltipProps }">
        <AtlasBadge
          v-bind="tooltipProps"
          :content="versionCount"
          :model-value="!!cohortId && !isPreviewingVersion"
          color="primary"
          class="cohort-toolbar-status__badge"
        >
          <AtlasIconButton
            :aria-label="t('cohortDefinitions.cohortDefinitionManager.tabs.versions').value"
            icon="mdi-history"
            variant="text"
            size="sm"
            tone="primary"
            :disabled="!cohortId || isPreviewingVersion"
            data-testid="versions-icon"
            @click="cohortId && !isPreviewingVersion && $emit('show-versions')"
          />
        </AtlasBadge>
      </template>
    </AtlasTooltip>

    <!-- Tags Icon — always shown; disabled until the cohort is saved or in version-preview mode. -->
    <AtlasTooltip
      :text="t('configuration.buttons.tagManagement').value"
      location="bottom"
    >
      <template #activator="{ props: tooltipProps }">
        <AtlasBadge
          v-bind="tooltipProps"
          :content="tagCount || 0"
          :color="tagCount && tagCount > 0 ? 'primary' : 'grey'"
          class="cohort-toolbar-status__badge"
        >
          <AtlasIconButton
            :aria-label="t('configuration.buttons.tagManagement').value"
            icon="mdi-tag-multiple"
            variant="text"
            size="sm"
            tone="primary"
            :disabled="!cohortId || isPreviewingVersion"
            data-testid="tags-icon"
            @click="cohortId && !isPreviewingVersion && $emit('show-tags')"
          />
        </AtlasBadge>
      </template>
    </AtlasTooltip>

    <!-- AI agent history — only shown once an agent has worked on this
         cohort through WebAPI's MCP server, so it adds nothing to the
         toolbar of cohorts built by hand. -->
    <AtlasTooltip
      v-if="agentActivityCount && agentActivityCount > 0"
      :text="t('components.agentProvenance.title').value"
      location="bottom"
    >
      <template #activator="{ props: tooltipProps }">
        <AtlasBadge
          v-bind="tooltipProps"
          :content="agentActivityCount"
          color="primary"
          class="cohort-toolbar-status__badge"
        >
          <AtlasIcon
            color="primary"
            icon="mdi-robot-outline"
            size="small"
            data-testid="agent-provenance-icon"
            style="cursor: pointer"
            @click="$emit('show-agent-provenance')"
          />
        </AtlasBadge>
      </template>
    </AtlasTooltip>

    <AtlasTooltip
      :text="t('components.access.configureAccess').value"
      location="bottom"
    >
      <template #activator="{ props }">
        <AtlasIconButton
          v-bind="{ ...props, ariaLabel: t('components.access.configureAccess').value }"
          icon="mdi-lock"
          variant="text"
          size="sm"
          data-testid="access-icon"
          :disabled="!cohortId || isPreviewingVersion"
          @click="!isPreviewingVersion && cohortId && $emit('show-access')"
        />
      </template>
    </AtlasTooltip>

    <!-- Validation Notification Icon -->
    <AtlasTooltip
      :text="
        isValidating
          ? t('common.loadingWithDots').value
          : t('cc.viewEdit.tabs.messages').value
      "
      location="bottom"
    >
      <template #activator="{ props: tooltipProps }">
        <AtlasBadge
          v-bind="tooltipProps"
          :content="validationCount"
          :color="validationCount > 0 ? validationColor : 'success'"
          class="cohort-toolbar-status__badge"
        >
          <AtlasIcon
            v-if="isValidating"
            color="primary"
            icon="mdi-loading mdi-spin"
            size="small"
            data-testid="validation-icon-loading"
          />
          <AtlasIconButton
            v-else
            :aria-label="t('cc.viewEdit.tabs.messages').value"
            icon="mdi-message-text"
            variant="text"
            size="sm"
            tone="primary"
            data-testid="validation-icon"
            @click="$emit('show-validation')"
          />
        </AtlasBadge>
      </template>
    </AtlasTooltip>
  </div>
</template>

<script setup lang="ts">
import { AtlasBadge, AtlasIcon, AtlasTooltip } from '@/components/ui'
import { AtlasIconButton } from '@/components/ui'
import { useI18n } from '@/composables/useI18n'

interface Props {
  totalConceptSets: number
  unusedConceptSetCount: number
  validationCount: number
  validationColor: string
  isValidating: boolean
  versionCount?: number
  tagCount?: number
  cohortId?: string | number | null
  isPreviewingVersion?: boolean
  /** Number of AI-agent tool calls recorded for this cohort (MCP provenance). */
  agentActivityCount?: number
}

defineProps<Props>()

defineEmits<{
  (e: 'show-concept-sets'): void
  (e: 'show-validation'): void
  (e: 'show-versions'): void
  (e: 'show-tags'): void
  (e: 'show-access'): void
  (e: 'show-agent-provenance'): void
}>()

const { t } = useI18n()
</script>

<style scoped lang="scss">
.cohort-toolbar-status {
  display: flex;
  align-items: center;
  gap: 12px;

  &__description {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  &__label {
    font-size: 12px;
    font-weight: 500;
    color: rgba(var(--v-theme-on-surface), 0.7);
  }

  &__description-input {
    border: none;
    border-bottom: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
    background: transparent;
    padding: 4px 8px;
    font-size: 14px;
    min-width: 200px;

    &:focus-visible {
      outline: 2px solid rgb(var(--v-theme-primary));
      outline-offset: 2px;
      border-bottom-color: rgb(var(--v-theme-primary));
    }
  }
}

/* Vuetify's grey (#9e9e9e) with a white foreground is 2.68:1 — pre-existing
 * in both themes, but out of scope to fix in light. Dark-only override to
 * grey-darken-2 (#616161), which clears the 4.5:1 text floor at 6.19:1.
 * Scoped to this component's badges so the general bg-grey utility class is
 * unaffected elsewhere. */
.v-theme--dark .cohort-toolbar-status :deep(.v-badge__badge.bg-grey) {
  background-color: #616161 !important;
}
</style>
