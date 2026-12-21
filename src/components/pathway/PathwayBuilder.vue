<template>
  <AnalysisBuilderShell
    :eyebrow="t('navigation.pathways').value"
    :title="title"
    :subtitle="subtitle"
    :authorship="store.currentPathway"
    :show-back="false"
    testid="pathway-builder"
    @back="handleBack"
  >
    <template #title>
      <textarea
        :value="currentPathway?.name ?? ''"
        :placeholder="t('home.newEntityNames.pathway').value"
        :aria-label="t('columns.name').value"
        :readonly="!currentPathway || !canEdit"
        rows="1"
        class="pathway-builder__title-input"
        data-testid="pathway-builder-name"
        @input="onTitleInput"
      />
    </template>
    <template
      v-if="currentPathway"
      #subtitle
    >
      <textarea
        :value="currentPathway.description ?? ''"
        :placeholder="t('cc.viewEdit.descriptionPlaceholder').value"
        :aria-label="t('columns.description').value"
        :readonly="!canEdit"
        rows="1"
        class="pathway-builder__subtitle-input"
        data-testid="pathway-builder-description"
        @input="onDescriptionInput"
      />
    </template>
    <template #actions>
      <AtlasActionToolbar>
        <template #status>
          <AtlasTooltip
            :text="t('cohortDefinitions.cohortDefinitionManager.tabs.versions').value"
            location="bottom"
          >
            <template #activator="{ props: tipProps }">
              <AtlasIconButton
                v-bind="{ ...tipProps, ariaLabel: t('cohortDefinitions.cohortDefinitionManager.tabs.versions').value }"
                icon="mdi-history"
                variant="text"
                size="sm"
                :disabled="!currentPathway?.id"
                data-testid="pathway-builder-versions"
                @click="showVersions = true"
              />
            </template>
          </AtlasTooltip>
          <AtlasTooltip
            :text="t('common.tags').value"
            location="bottom"
          >
            <template #activator="{ props: tipProps }">
              <AtlasBadge
                v-bind="tipProps"
                :content="pathwayTagCount || 0"
                :model-value="pathwayTagCount > 0"
                color="primary"
                offset-x="6"
                offset-y="6"
                data-testid="pathway-builder-tags-badge"
              >
                <AtlasIconButton
                  v-bind="{ ariaLabel: t('common.tags').value }"
                  icon="mdi-tag-outline"
                  variant="text"
                  size="sm"
                  :disabled="!currentPathway?.id || isPreviewMode"
                  data-testid="pathway-builder-tags"
                  @click="showTags = true"
                />
              </AtlasBadge>
            </template>
          </AtlasTooltip>
          <AtlasTooltip
            v-if="currentPathway?.id"
            :text="t('components.access.configureAccess').value"
            location="bottom"
          >
            <template #activator="{ props }">
              <EntityAccessLockButton
                v-bind="{ ...props, ariaLabel: t('components.access.configureAccess').value }"
                variant="text"
                size="sm"
                :disabled="!currentPathway?.id || isPreviewMode"
                data-testid="pathway-builder-access"
                @click="showAccess = true"
              />
            </template>
          </AtlasTooltip>
          <AtlasMenu>
            <template #activator="{ props: menuProps }">
              <AtlasIconButton
                v-bind="{ ...menuProps, ariaLabel: t('common.export').value }"
                icon="mdi-tools"
                variant="text"
                size="sm"
                :loading="importing || exporting"
                data-testid="pathway-builder-tools-menu"
              />
            </template>
            <AtlasList
              density="compact"
              min-width="220"
            >
              <AtlasListItem
                data-testid="pathway-builder-import"
                prepend-icon="mdi-upload"
                :title="t('common.importDesign').value"
                :disabled="importing"
                @click="handleImportClick"
              />
              <AtlasListItem
                data-testid="pathway-builder-export"
                prepend-icon="mdi-download"
                :title="t('common.exportDesign').value"
                :disabled="!currentPathway?.id || exporting"
                @click="handleExport"
              />
            </AtlasList>
          </AtlasMenu>
        </template>
        <template #actions>
          <AtlasButton
            variant="ghost"
            size="sm"
            data-testid="pathway-builder-close"
            @click="handleBack"
          >
            <AtlasIcon class="d-md-none">
              mdi-close
            </AtlasIcon>
            <span class="d-none d-md-inline">{{ t('common.close').value }}</span>
          </AtlasButton>
          <AtlasTooltip
            v-if="previewVersion"
            :text="t('common.backToCurrent').value"
            location="bottom"
          >
            <template #activator="{ props: tipProps }">
              <AtlasIconButton
                v-bind="{ ...tipProps, ariaLabel: t('common.backToCurrent').value }"
                icon="mdi-undo"
                variant="text"
                size="sm"
                data-testid="pathway-builder-back-to-current"
                @click="store.clearPreviewVersion()"
              />
            </template>
          </AtlasTooltip>
          <input
            ref="importFileInput"
            type="file"
            accept="application/json,.json"
            :aria-label="t('components.pathwayBuilder.importPathwayDesign').value"
            style="display: none"
            data-testid="pathway-builder-import-input"
            @change="handleImportFileChange"
          >
          <UnsavedChangesIndicator
            v-if="isDirty && !isPreviewMode"
            data-testid="pathway-unsaved-indicator"
          />
          <DisabledReasonTooltip :reason="saveDisabledReason">
            <AtlasButton
              variant="primary"
              :disabled="!canSave"
              data-testid="pathway-builder-save"
              @click="onSave"
            >
              {{ t('common.save') }}
            </AtlasButton>
          </DisabledReasonTooltip>
        </template>
      </AtlasActionToolbar>
    </template>

    <template
      v-if="previewVersion"
      #banner
    >
      {{ t('pathways.editor.previewBanner') }}
    </template>

    <div
      v-if="!currentPathway"
      class="pathway-builder__empty"
    >
      {{ t('pathways.editor.noPathwayLoaded').value }}
    </div>

    <PathwayWorkbench
      v-else
      :pathway-id="currentPathway?.id ?? null"
      :selected-execution-id="selectedExecutionId"
      @execution:select="id => (selectedExecutionId = id)"
    />

    <AtlasDialog
      v-model="showVersions"
      :eyebrow="t('cohortDefinitions.cohortDefinitionManager.tabs.versions').value"
      :title="t('components.pathwayBuilder.versionHistory').value"
      max-width="900"
      @close="showVersions = false"
    >
      <VersionsTabContent
        v-if="versionsConfig"
        :config="versionsConfig"
      />
    </AtlasDialog>

    <AtlasDialog
      v-model="showLeaveDialog"
      :eyebrow="t('navigation.pathways').value"
      :title="t('common.unsavedChanges').value"
      max-width="440"
      @close="cancelLeave"
    >
      {{ t('common.unsavedWarning').value }}
      <template #actions>
        <AtlasButton
          variant="ghost"
          @click="cancelLeave"
        >
          {{ t('common.cancel').value }}
        </AtlasButton>
        <AtlasButton
          variant="danger"
          data-testid="pathway-builder-discard-changes"
          @click="confirmLeave"
        >
          {{ t('common.discard').value }}
        </AtlasButton>
      </template>
    </AtlasDialog>

    <TagSelectionDialog
      v-if="currentPathway?.id"
      v-model="showTags"
      :selected-tags="pathwayTags"
      :on-apply="handleTagsApply"
    />

    <EntityAccessDialog
      v-if="currentPathway?.id"
      v-model="showAccess"
      entity-type="PATHWAY_ANALYSIS"
      :entity-id="currentPathway.id"
      :title="t('components.access.configureAccess').value"
      :subtitle="currentPathway.name || undefined"
      @close="showAccess = false"
    />

    <AtlasSnackbar
      :model-value="!!feedback"
      :severity="feedbackSeverity"
      :text="feedback?.message ?? ''"
      :timeout="3000"
      @update:model-value="onSnackbarUpdate"
    />
  </AnalysisBuilderShell>
</template>

<script setup lang="ts">
import { EntityAccessDialog, EntityAccessLockButton } from '@/components/access'
import { AtlasButton, AtlasBadge, AtlasDialog, AtlasIcon, AtlasIconButton, AtlasList, AtlasListItem, AtlasMenu, AtlasSnackbar, AtlasTooltip } from '@/components/ui'
import type { AtlasSnackbarSeverity } from '@/components/ui'
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import { useRouter } from 'vue-router'
import { storeToRefs } from 'pinia'
import { usePathwayStore } from '@/stores/pathway'
import { useI18n } from '@/composables/useI18n'
import { useUnsavedChangesGuard } from '@/composables/useUnsavedChangesGuard'
import { usePathwayBuilder } from '@/composables/usePathwayBuilder'
import AnalysisBuilderShell from '@/components/analysis/AnalysisBuilderShell.vue'
import AtlasActionToolbar from '@/components/ui/AtlasActionToolbar.vue'
import PathwayWorkbench from './PathwayWorkbench.vue'
import VersionsTabContent from '@/components/versions/VersionsTabContent.vue'
import TagSelectionDialog from '@/components/tags/TagSelectionDialog.vue'
import { exportPathway, importPathway } from '@/services/pathway.service'
import { logger } from '@/utils/logger'
import { assignedTags } from '@/utils/asset-tags'
import type { VersionsConfig, VersionsTableItem } from '@/components/versions/types'
import DisabledReasonTooltip from '@/components/shared/DisabledReasonTooltip.vue'
import UnsavedChangesIndicator from '@/components/shared/UnsavedChangesIndicator.vue'
import { resolveSaveDisabledReason } from '@/utils/save-disabled-reason'
import type { Tag } from '@/models/webapi.types'

const store = usePathwayStore()
const router = useRouter()
const { currentPathway, previewVersion, isDirty, isPreviewMode, canSave } = storeToRefs(store)
const { save, feedback } = usePathwayBuilder()

// The save button does not gate on write access
// at all, unlike every sibling editor. Reporting a permission reason it does
// not actually enforce would be a lie; the gap is raised in OHDSI/Atlas3#300.
const saveDisabledReason = computed<string>(() =>
  resolveSaveDisabledReason({
    entity: tv('const.entityName.pathway'),
    isNew: !currentPathway.value?.id,
    hasName: true,
    hasPermission: true,
    isPreviewing: isPreviewMode.value,
    hasValidationErrors: store.hasErrors,
    translate: tv,
  })
)
const { t, tv } = useI18n()

const feedbackSeverity = computed<AtlasSnackbarSeverity>(() =>
  feedback.value?.color === 'error' ? 'danger' : (feedback.value?.color ?? 'info')
)

const showVersions = ref(false)
const showTags = ref(false)
const showAccess = ref(false)
const selectedExecutionId = ref<number | null>(null)
const importing = ref(false)
const exporting = ref(false)
const importFileInput = ref<HTMLInputElement | null>(null)

const canEdit = computed(() => !isPreviewMode.value)
const isDirtyRef = computed(() => isDirty.value)

// A version preview is read-only, so there is nothing to lose when leaving it.
const {
  showDialog: showLeaveDialog,
  confirmLeave,
  cancelLeave,
} = useUnsavedChangesGuard(() => isDirty.value && !isPreviewMode.value)

const pathwayTags = computed(() => currentPathway.value?.tags ?? [])
const pathwayTagCount = computed(() => assignedTags(pathwayTags.value).length)

const title = computed(() => {
  const p = currentPathway.value
  if (!p) return t('navigation.pathways').value
  return p.name?.trim() || t('home.newEntityNames.pathway').value
})

const subtitle = computed(() => {
  const p = currentPathway.value
  if (!p) return undefined
  return p.id
    ? `#${p.id}${p.description ? ` · ${p.description}` : ''}`
    : t('home.newEntityNames.pathway').value
})

function handleBack() {
  router.push('/analysis/pathways')
}

async function handleTagsApply(newTags: Tag[]): Promise<boolean> {
  return store.syncTags(newTags)
}

async function onSave() {
  await save()
}

function slugifyName(name: string): string {
  return (
    name
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'design'
  )
}

function triggerDownload(filename: string, payload: string): void {
  if (typeof document === 'undefined' || typeof URL === 'undefined') return
  const blob = new Blob([payload], { type: 'application/json;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.style.display = 'none'
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

async function handleExport() {
  const id = currentPathway.value?.id
  if (!id) return
  exporting.value = true
  try {
    const design = await exportPathway(id)
    triggerDownload(
      `pathway-${slugifyName(currentPathway.value?.name ?? '')}-${id}.json`,
      JSON.stringify(design, null, 2)
    )
  } catch (err) {
    logger.error('PathwayBuilder', 'Export failed', err)
    feedback.value = {
      message: t('commonErrors.exportFailed').value,
      color: 'error',
    }
  } finally {
    exporting.value = false
  }
}

function handleImportClick() {
  importFileInput.value?.click()
}

async function handleImportFileChange(event: Event) {
  const target = event.target as HTMLInputElement
  const file = target.files?.[0]
  target.value = ''
  if (!file) return

  importing.value = true
  let parsed: unknown
  try {
    parsed = JSON.parse(await file.text())
  } catch (err) {
    logger.error('PathwayBuilder', 'Import parse failed', err)
    feedback.value = {
      message: t('characterizations.editor.utilities.import.parseError').value,
      color: 'error',
    }
    importing.value = false
    return
  }

  try {
    const created = await importPathway(parsed)
    feedback.value = {
      message: t('characterizations.editor.utilities.import.importSuccess')
        .value,
      color: 'success',
    }
    if (created.id != null) {
      await router.push(`/pathways/${created.id}`)
    }
  } catch (err) {
    logger.error('PathwayBuilder', 'Import failed', err)
    feedback.value = {
      message: t('characterizations.editor.utilities.import.importError').value,
      color: 'error',
    }
  } finally {
    importing.value = false
  }
}

function onSnackbarUpdate(open: boolean) {
  if (!open) feedback.value = null
}

const versionsConfig = computed<VersionsConfig | null>(() => {
  const p = currentPathway.value
  if (!p?.id) return null

  const current: VersionsTableItem = {
    version: 0,
    assetId: p.id,
    createdBy: { id: 0, name: (p.createdBy as { name?: string } | undefined)?.name ?? '' },
    createdDate:
      typeof p.createdDate === 'string'
        ? p.createdDate
        : typeof p.createdDate === 'number'
          ? new Date(p.createdDate).toISOString()
          : '',
    comment: null,
    archived: false,
    displayVersion: 'Current',
    isCurrent: true,
    isPreviewing: false,
    formattedDate: '',
  }

  return {
    assetType: 'pathway-analysis',
    assetId: p.id,
    currentVersion: () => current,
    previewVersion,
    canEdit,
    isDirty: isDirtyRef,
    clearPreview: () => store.clearPreviewVersion(),
  }
})

onMounted(() => {
  store.startAutoSave()
})

onBeforeUnmount(() => {
  store.stopAutoSave()
})

function resizeTextArea(target: HTMLTextAreaElement) {
  target.style.height = 'auto'
  target.style.height = `${target.scrollHeight}px`
}

function onTitleInput(event: Event) {
  const target = event.target as HTMLTextAreaElement
  resizeTextArea(target)
  store.updateMeta({ name: target.value })
}

function onDescriptionInput(event: Event) {
  const target = event.target as HTMLTextAreaElement
  resizeTextArea(target)
  store.updateMeta({ description: target.value })
}
</script>

<style scoped>
.pathway-builder__empty {
  padding: 48px;
  text-align: center;
  color: rgba(var(--v-theme-on-surface), 0.6);
}

.pathway-builder__title-input {
  width: 100%;
  max-width: 100%;
  box-sizing: border-box;
  display: block;
  font-size: 26px;
  font-weight: 300;
  line-height: 1.2;
  letter-spacing: 0.01em;
  color: rgb(var(--v-theme-primary));
  background: transparent;
  border: none;
  border-bottom: 1px dashed transparent;
  padding: 0 0 2px;
  margin: 0;
  font-family: inherit;
  resize: none;
  overflow: hidden;
  overflow-wrap: anywhere;
}
.pathway-builder__title-input::placeholder {
  color: rgba(var(--v-theme-on-surface), 0.32);
  font-weight: 300;
}
.pathway-builder__title-input:hover:not(:read-only) {
  border-bottom-color: rgba(var(--v-theme-on-surface), 0.16);
}
.pathway-builder__title-input:focus-visible {
  outline: 2px solid rgb(var(--v-theme-primary));
  outline-offset: 2px;
  border-bottom-color: rgb(var(--v-theme-orange));
}

.pathway-builder__subtitle-input {
  width: 100%;
  max-width: 100%;
  box-sizing: border-box;
  display: block;
  font-size: 13px;
  line-height: 1.5;
  color: rgb(var(--v-theme-on-surface-variant));
  background: transparent;
  border: none;
  border-bottom: 1px dashed transparent;
  padding: 0 0 2px;
  margin: 0;
  font-family: inherit;
  resize: none;
  overflow: hidden;
  overflow-wrap: anywhere;
}
.pathway-builder__subtitle-input::placeholder {
  color: rgba(var(--v-theme-on-surface), 0.32);
}
.pathway-builder__subtitle-input:hover:not(:read-only) {
  border-bottom-color: rgba(var(--v-theme-on-surface), 0.12);
}
.pathway-builder__subtitle-input:focus-visible {
  outline: 2px solid rgb(var(--v-theme-primary));
  outline-offset: 2px;
  border-bottom-color: rgb(var(--v-theme-orange));
}
</style>
