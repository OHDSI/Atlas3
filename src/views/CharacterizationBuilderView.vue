<!--
  Characterization Builder

  Tabbed editor: Design / Concept Sets / Versions. The Design tab wires up
  the linked-cohort picker, linked-feature-analysis picker, and a strata
  editor with JSON criteria input — the criteria builder integration
  lands in a follow-up. The Run button is rendered but disabled; cohort
  characterization execution arrives in Phase 4.
-->
<template>
  <AnalysisBuilderShell
    :eyebrow="t('cc.title').value"
    :title="titleText"
    :error="storeError"
    :authorship="store.currentCharacterization"
    :show-back="false"
    testid="char-builder"
    @back="handleBack"
    @clear-error="store.clearError()"
  >
    <template #title>
      <input
        :value="draft.name"
        :placeholder="t('cc.viewEdit.namePlaceholder').value"
        :aria-label="t('columns.name').value"
        class="char-builder__title-input"
        data-testid="char-builder-name"
        @input="(e: Event) => onDraftChange({ ...draft, name: (e.target as HTMLInputElement).value })"
      >
    </template>
    <template #subtitle>
      <input
        :value="draft.description ?? ''"
        :placeholder="t('cc.viewEdit.descriptionPlaceholder').value"
        :aria-label="t('columns.description').value"
        class="char-builder__subtitle-input"
        data-testid="char-builder-description"
        @input="(e: Event) => onDraftChange({ ...draft, description: (e.target as HTMLInputElement).value })"
      >
    </template>
    <template #actions>
      <AtlasActionToolbar>
        <template #status>
          <AtlasTooltip
            :text="t('cc.fa.tabs.conceptSets').value"
            location="bottom"
          >
            <template #activator="{ props: tipProps }">
              <AtlasIconButton
                v-bind="{ ...tipProps, ariaLabel: t('cc.fa.tabs.conceptSets').value }"
                icon="mdi-shape"
                variant="text"
                size="sm"
                data-testid="char-builder-conceptsets-icon"
                @click="showConceptSetsDialog = true"
              />
            </template>
          </AtlasTooltip>
          <AtlasTooltip
            :text="t('cc.viewEdit.tabs.messages').value"
            location="bottom"
          >
            <template #activator="{ props: tipProps }">
              <AtlasBadge
                v-bind="tipProps"
                :color="validationBadge?.color || 'default'"
                :content="validationBadge?.count ?? 0"
                :model-value="!!validationBadge"
                offset-x="6"
                offset-y="6"
              >
                <AtlasIconButton
                  icon="mdi-message-text"
                  v-bind="{ ariaLabel: t('cc.viewEdit.tabs.messages').value }"
                  variant="text"
                  size="sm"
                  data-testid="char-builder-validation-icon"
                  @click="showValidationDialog = true"
                />
              </AtlasBadge>
            </template>
          </AtlasTooltip>
          <AtlasTooltip
            :text="t('cc.viewEdit.tabs.versions').value"
            location="bottom"
          >
            <template #activator="{ props: tipProps }">
              <AtlasIconButton
                v-bind="{ ...tipProps, ariaLabel: t('cc.viewEdit.tabs.versions').value }"
                icon="mdi-history"
                variant="text"
                size="sm"
                :disabled="!isEditing"
                data-testid="char-builder-versions-icon"
                @click="showVersionsDialog = true"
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
                :content="characterizationTagCount || 0"
                :model-value="characterizationTagCount > 0"
                color="primary"
                offset-x="6"
                offset-y="6"
                data-testid="char-builder-tags-badge"
              >
                <AtlasIconButton
                  v-bind="{ ariaLabel: t('common.tags').value }"
                  icon="mdi-tag-outline"
                  variant="text"
                  size="sm"
                  :disabled="!draftId || isPreviewing"
                  data-testid="char-builder-tags-icon"
                  @click="showTagsDialog = true"
                />
              </AtlasBadge>
            </template>
          </AtlasTooltip>
          <AtlasTooltip
            v-if="isEditing && draftId"
            :text="t('components.access.configureAccess').value"
            location="bottom"
          >
            <template #activator="{ props: tooltipProps }">
              <EntityAccessLockButton
                v-bind="{ ...tooltipProps, ariaLabel: t('components.access.configureAccess').value }"
                size="sm"
                data-testid="char-builder-access-icon"
                @click="showAccessDialog = true"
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
                data-testid="char-builder-tools-menu"
              />
            </template>
            <AtlasList
              density="compact"
              min-width="220"
            >
              <AtlasListItem
                data-testid="char-builder-import-icon"
                prepend-icon="mdi-upload"
                :title="t('common.importDesign').value"
                :disabled="importing"
                @click="handleImportClick"
              />
              <AtlasListItem
                data-testid="char-builder-export-icon"
                prepend-icon="mdi-download"
                :title="t('common.exportDesign').value"
                :disabled="!isEditing || !canExport || exporting || isPreviewing"
                @click="handleExport"
              />
            </AtlasList>
          </AtlasMenu>
        </template>
        <template #actions>
          <AtlasButton
            variant="ghost"
            size="sm"
            data-testid="char-builder-close"
            @click="handleBack"
          >
            <AtlasIcon class="d-md-none">
              mdi-close
            </AtlasIcon>
            <span class="d-none d-md-inline">{{ t('common.close').value }}</span>
          </AtlasButton>
          <AtlasTooltip
            v-if="isPreviewing"
            :text="t('common.backToCurrent').value"
            location="bottom"
          >
            <template #activator="{ props: tipProps }">
              <AtlasIconButton
                v-bind="{ ...tipProps, ariaLabel: t('common.backToCurrent').value }"
                icon="mdi-undo"
                variant="text"
                size="sm"
                data-testid="char-builder-back-to-current"
                @click="backToCurrentVersion"
              />
            </template>
          </AtlasTooltip>
          <input
            ref="importFileInput"
            type="file"
            accept="application/json,.json"
            :aria-label="t('views.characterizationBuilder.importInputAria').value"
            style="display: none"
            data-testid="char-builder-import-input"
            @change="handleImportFileChange"
          >
          <UnsavedChangesIndicator
            v-if="store.isDirty && !isPreviewing"
            data-testid="cc-builder-unsaved-indicator"
          />
          <DisabledReasonTooltip :reason="saveDisabledReason">
            <AtlasButton
              variant="primary"
              :disabled="!canSave || (!isPreviewing && !store.isDirty)"
              :loading="saving"
              data-testid="char-builder-save"
              @click="handleSave"
            >
              {{ isPreviewing ? t('common.saveAsCurrentVersion') : t('common.save') }}
            </AtlasButton>
          </DisabledReasonTooltip>
        </template>
      </AtlasActionToolbar>
    </template>

    <template
      v-if="isPreviewing"
      #banner
    >
      {{ t('versions.previewingVersion', { version: store.previewVersion?.version ?? '' }).value }}
    </template>

    <CharacterizationWorkbench
      :model-value="draft"
      :characterization-id="draftId"
      :available-cohorts="availableCohorts"
      :available-feature-analyses="availableFeatureAnalyses"
      :create-disabled-reason="createFeatureAnalysisDisabledReason"
      data-testid="char-builder-workbench"
      @update:model-value="onDraftChange"
      @create-feature-analysis="onCreateFeatureAnalysis"
      @edit-feature-analysis="onEditFeatureAnalysis"
      @explore="onExplore"
      @snackbar="(msg, sev) => showSnackbar(msg, sev)"
      @show-validation="showValidationDialog = true"
    />

    <ExplorePrevalenceDialog
      v-model="exploreOpen"
      :stat="exploreStat"
    />

    <AtlasDialog
      v-model="showValidationDialog"
      :eyebrow="t('cc.title').value"
      :title="t('cc.viewEdit.tabs.messages').value"
      :close-label="t('common.close').value"
      max-width="720"
      @close="showValidationDialog = false"
    >
      <CharacterizationMessagesTab :characterization="draft" />
    </AtlasDialog>

    <ConceptSetsListDialog
      v-model="showConceptSetsDialog"
      :concept-sets="characterizationConceptSets"
      :used-concept-sets="usedConceptSets"
      @delete="handleDeleteConceptSet"
      @view="handleViewConceptSet"
    >
      <template #actions>
        <AtlasButton
          variant="secondary"
          icon="mdi-plus"
          data-testid="char-builder-conceptset-create"
          @click="createConceptSet()"
        >
          {{ t('components.conceptSetBuilder.newConceptSet').value }}
        </AtlasButton>
      </template>
    </ConceptSetsListDialog>

    <AtlasDialog
      v-model="showDeleteConceptSetDialog"
      eyebrow="CONCEPT SET"
      :title="t('components.conceptSetDelete.title').value"
      max-width="480"
      @close="cancelDeleteConceptSet"
    >
      {{ deleteConceptSetWarning }}
      <template #actions>
        <AtlasButton
          variant="ghost"
          @click="cancelDeleteConceptSet"
        >
          {{ t('common.cancel').value }}
        </AtlasButton>
        <AtlasButton
          variant="danger"
          data-testid="char-builder-delete-concept-set-confirm"
          @click="confirmDeleteConceptSet"
        >
          {{ t('common.delete').value }}
        </AtlasButton>
      </template>
    </AtlasDialog>

    <AtlasDialog
      v-model="showVersionsDialog"
      :eyebrow="t('cc.title').value"
      :title="t('cc.viewEdit.tabs.versions').value"
      :close-label="t('common.close').value"
      max-width="1000"
      @close="showVersionsDialog = false"
    >
      <VersionsTabContent
        v-if="showVersionsDialog && versionsConfig"
        :config="versionsConfig"
        data-testid="char-builder-versions-tab"
      />
    </AtlasDialog>

    <AtlasDialog
      v-model="showSavePreviewConfirm"
      :eyebrow="t('common.confirm').value"
      :title="t('common.saveAsCurrentVersion').value"
      max-width="440"
      @close="showSavePreviewConfirm = false"
    >
      {{ t('common.savePreviewWarning').value }}
      <template #actions>
        <AtlasButton
          variant="ghost"
          @click="showSavePreviewConfirm = false"
        >
          {{ t('common.cancel').value }}
        </AtlasButton>
        <AtlasButton
          :loading="saving"
          data-testid="char-builder-save-preview-confirm"
          @click="confirmSavePreviewAsCurrent"
        >
          {{ t('common.save').value }}
        </AtlasButton>
      </template>
    </AtlasDialog>

    <ConceptSetEditor
      v-if="conceptSetsStore.editorOpen && !featureAnalysisPanelOpen"
      :model-value="conceptSetsStore.editorOpen"
      :concept-set="conceptSetsStore.currentSet"
      embedded
      @update:model-value="
        value => {
          if (!value) {
            conceptSetsStore.closeEditor()
          }
        }
      "
      @apply="handleConceptSetApplied"
    />

    <EntityAccessDialog
      v-model="showAccessDialog"
      entity-type="COHORT_CHARACTERIZATION"
      :entity-id="draftId"
      :title="t('components.access.configureAccess').value"
      :subtitle="draft.name || undefined"
      @close="showAccessDialog = false"
    />

    <TagSelectionDialog
      v-if="draftId"
      v-model="showTagsDialog"
      :selected-tags="characterizationTags"
      :on-apply="handleTagsApply"
    />

    <!-- Unsaved-changes confirmation dialog (same pattern as CohortBuilder.vue) -->
    <AtlasDialog
      v-model="showUnsavedDialog"
      eyebrow="ANALYSIS"
      :title="t('common.unsavedChanges').value"
      max-width="440"
      @close="cancelLeaveUnsaved"
    >
      {{
        t('common.unsavedWarning').value
      }}
      <template #actions>
        <AtlasButton
          variant="ghost"
          @click="cancelLeaveUnsaved"
        >
          {{ t('common.cancel').value }}
        </AtlasButton>
        <AtlasButton
          variant="danger"
          data-testid="char-builder-discard-changes"
          @click="confirmLeaveUnsaved"
        >
          {{ t('common.discard').value }}
        </AtlasButton>
      </template>
    </AtlasDialog>

    <FeatureAnalysisEditorPanel
      ref="featureAnalysisPanel"
      :target="featureAnalysisPanelTarget"
      @saved="onFeatureAnalysisSaved"
      @closed="featureAnalysisPanelTarget = null"
    />

    <AtlasSnackbar
      v-model="snackbar.show"
      :severity="snackbar.severity"
      :text="snackbar.message"
      :timeout="snackbar.timeout"
      data-testid="char-builder-snackbar"
    />
  </AnalysisBuilderShell>
</template>

<script setup lang="ts">
import { computed, onMounted, provide, reactive, ref, toRef, watch } from 'vue'
import { onBeforeRouteLeave, useRouter } from 'vue-router'

import { useI18n } from '@/composables/useI18n'
import { useBeforeUnloadWarning } from '@/composables/useUnsavedChangesGuard'
import { useCharacterizationStore } from '@/stores/characterization'
import { useConceptSetsStore } from '@/stores/concept-sets'
import { usePermissions } from '@/composables/usePermissions'
import { useEntityAccess } from '@/composables/useEntityAccess'
import { getCohorts } from '@/services/cohort-definition.service'
import { listFeatureAnalyses } from '@/services/feature-analysis.service'
import { assignCharacterizationTag, exportCharacterization, importCharacterization, unassignCharacterizationTag } from '@/services/characterization.service'
import { logger } from '@/utils/logger'
import { assignedTags, syncAssetTags } from '@/utils/asset-tags'
import CharacterizationWorkbench from '@/components/characterization/CharacterizationWorkbench.vue'
import FeatureAnalysisEditorPanel from '@/components/characterization/FeatureAnalysisEditorPanel.vue'
import CharacterizationMessagesTab from '@/components/characterization/CharacterizationMessagesTab.vue'
import { EntityAccessDialog, EntityAccessLockButton } from '@/components/access'
import ConceptSetsListDialog from '@/components/cohort/ConceptSetsListDialog.vue'
import ConceptSetEditor from '@/components/concepts/ConceptSetEditor.vue'
import { CONCEPT_SET_EDITOR_SUPPRESSED } from '@/components/characterization/concept-set-editor-suppression'
import TagSelectionDialog from '@/components/tags/TagSelectionDialog.vue'
import VersionsTabContent from '@/components/versions/VersionsTabContent.vue'
import type { VersionsConfig } from '@/components/versions/types'
import { entityAuthor } from '@/utils/user-display'
import { AtlasButton, AtlasBadge, AtlasDialog, AtlasIcon, AtlasIconButton, AtlasList, AtlasListItem, AtlasMenu, AtlasSnackbar, AtlasTooltip } from '@/components/ui'
import type { AtlasSnackbarSeverity } from '@/components/ui'
import ExplorePrevalenceDialog from '@/components/characterization-results/ExplorePrevalenceDialog.vue'
import AnalysisBuilderShell from '@/components/analysis/AnalysisBuilderShell.vue'
import DisabledReasonTooltip from '@/components/shared/DisabledReasonTooltip.vue'
import UnsavedChangesIndicator from '@/components/shared/UnsavedChangesIndicator.vue'
import { resolveSaveDisabledReason } from '@/utils/save-disabled-reason'
import type { FeatureAnalysisCreateKind } from '@/utils/feature-analysis-create-kind'
import { designFlags, toLinkedFeatureAnalysis } from '@/utils/linked-feature-analysis'
import AtlasActionToolbar from '@/components/ui/AtlasActionToolbar.vue'
import { validateCharacterization, countByLevel } from '@/utils/characterization-validators'
import type { CharacterizationDefinition, PrevalenceStat } from '@/models/characterization.types'
import type { CohortDefinitionSummary, Tag } from '@/models/webapi.types'
import type { FeatureAnalysis, FeatureAnalysisListItem } from '@/models/feature-analysis.types'
import type { ConceptSetReference } from '@/models/cohort.types'
import type { ConceptSet as CirceConceptSet, ConceptSetItem as CirceConceptSetItem, CriteriaGroup as CirceCriteriaGroup } from '@/models/circe-types'
import type { ConceptSetItem as AtlasConceptSetItem } from '@/models/concept-set.types'
import { convertAtlasItemToCirce, convertCirceItemToAtlas, nextConceptSetId } from '@/components/cohort-editor/atlas-concept-set'
import { countCriteriaGroupConceptSetReferences, findUsedCriteriaGroupConceptSetIds, unassignCriteriaGroupConceptSetId } from '@/components/cohort-editor/criteria-concept-set-usage'

const props = defineProps<{
  id?: string
  version?: string
}>()

const router = useRouter()
const { t, tv } = useI18n()
const store = useCharacterizationStore()
const conceptSetsStore = useConceptSetsStore()
const featureAnalysisPanelTarget = ref<{ featureAnalysisId: number } | { createKind: FeatureAnalysisCreateKind } | null>(null)
const featureAnalysisPanelOpen = computed(() => featureAnalysisPanelTarget.value !== null)
const featureAnalysisPanel = ref<{ isDirty: () => boolean } | null>(null)
provide(CONCEPT_SET_EDITOR_SUPPRESSED, featureAnalysisPanelOpen)

// ---------------------------------------------------------------------------
// Local state
// ---------------------------------------------------------------------------

function makeEmptyDraft(): CharacterizationDefinition {
  return {
    name: '',
    description: '',
    cohorts: [],
    featureAnalyses: [],
    stratas: [],
  }
}

const draft = ref<CharacterizationDefinition>(makeEmptyDraft())
const saving = ref<boolean>(false)
const showConceptSetsDialog = ref<boolean>(false)
const showVersionsDialog = ref<boolean>(false)
const showSavePreviewConfirm = ref<boolean>(false)
const showAccessDialog = ref<boolean>(false)
const showTagsDialog = ref<boolean>(false)
const showValidationDialog = ref<boolean>(false)
const showUnsavedDialog = ref<boolean>(false)
const importing = ref<boolean>(false)
const exporting = ref<boolean>(false)
const importFileInput = ref<HTMLInputElement | null>(null)

// Unsaved-changes navigation guard state (mirrors CohortBuilder.vue) - see
// the onBeforeRouteLeave comment near the bottom of this file for why a
// plain confirmed-flag + re-push is needed instead of holding onto `next`.
let pendingNavigation: (() => void) | null = null
const isConfirmingNavigation = ref(false)

const availableCohorts = ref<CohortDefinitionSummary[]>([])
const availableFeatureAnalyses = ref<FeatureAnalysisListItem[]>([])

const snackbar = reactive<{
  show: boolean
  message: string
  severity: AtlasSnackbarSeverity
  timeout: number
}>({
  show: false,
  message: '',
  severity: 'success',
  timeout: 3000,
})

function showSnackbar(message: string, color: 'success' | 'error' | 'info' = 'success') {
  snackbar.message = message
  snackbar.severity = color === 'error' ? 'danger' : color
  snackbar.timeout = color === 'error' ? 5000 : 3000
  snackbar.show = true
}

const exploreOpen = ref<boolean>(false)
const exploreStat = ref<PrevalenceStat | null>(null)

function onExplore(row: PrevalenceStat): void {
  exploreStat.value = row
  exploreOpen.value = true
}

// ---------------------------------------------------------------------------
// Computed helpers
// ---------------------------------------------------------------------------

const isEditing = computed<boolean>(() => Boolean(props.id))
const isPreviewing = computed<boolean>(() => store.isPreviewMode)

const titleText = computed(() => {
  if (!isEditing.value) {
    return t('cc.newCharacterization').value
  }
  const name = draft.value.name?.trim()
  if (name && name.length > 0) return name
  return t('common.edit').value
})

const storeError = computed<string | null>(() => store.error)
const loading = computed<boolean>(() => store.loading)

const validationMessages = computed(() => validateCharacterization(draft.value))
const validationCounts = computed(() => countByLevel(validationMessages.value))
const hasValidationErrors = computed<boolean>(() => validationCounts.value.error > 0)

const validationBadge = computed<{ color: string; count: number } | null>(() => {
  const { error, warning } = validationCounts.value
  if (error > 0) return { color: 'error', count: error }
  if (warning > 0) return { color: 'warning', count: warning }
  return null
})

const draftId = computed<number | null>(() => draft.value.id ?? null)
const characterizationTags = computed<Tag[]>(() => draft.value.tags ?? [])
const characterizationTagCount = computed(() => assignedTags(characterizationTags.value).length)

const characterizationConceptSets = computed<ConceptSetReference[]>(() =>
  (draft.value.strataConceptSets ?? []).map((set, index) => ({
    id: set.id ?? index,
    name: set.name ?? '',
    items: ((set.expression?.items ?? []) as CirceConceptSetItem[]).map(convertCirceItemToAtlas),
  }))
)

const usedConceptSets = computed<ConceptSetReference[]>(() => {
  const usedIds = findUsedCriteriaGroupConceptSetIds(
    (draft.value.stratas ?? []).map(stratum => stratum.criteria as CirceCriteriaGroup | undefined)
  )
  return characterizationConceptSets.value.filter(conceptSet => typeof conceptSet.id === 'number' && usedIds.has(conceptSet.id))
})

const conceptSetPendingDelete = ref<ConceptSetReference | null>(null)
const conceptSetPendingDeleteUsage = ref(0)
const showDeleteConceptSetDialog = ref<boolean>(false)

// Permission gating: new characterizations need create:cohort-characterization;
// existing ones need write access on the specific entity (ownership counts).
const { hasPermission } = usePermissions()
const { canWrite } = useEntityAccess('cohortCharacterization', draftId)

const hasSavePermission = computed<boolean>(() =>
  isEditing.value ? canWrite.value : hasPermission('create:cohort-characterization')
)

const canSave = computed<boolean>(() => {
  if (saving.value || loading.value) return false
  if (draft.value.name.trim().length === 0) return false
  return hasSavePermission.value
})

const saveDisabledReason = computed<string>(() =>
  resolveSaveDisabledReason({
    entity: tv('const.entityName.characterization'),
    isNew: !isEditing.value,
    hasName: draft.value.name.trim().length > 0,
    hasPermission: hasSavePermission.value,
    isSaving: saving.value || loading.value,
    translate: tv,
  })
)

const createFeatureAnalysisDisabledReason = computed<string | undefined>(() =>
  hasPermission('create:feature-analysis') ? undefined : t('cc.viewEdit.design.fa.noCreatePermission').value
)

const canEditVersions = computed<boolean>(() => !isPreviewing.value && hasSavePermission.value)

const versionsConfig = computed<VersionsConfig | null>(() => {
  const cc = store.currentCharacterization
  if (typeof cc?.id !== 'number') return null
  const date = cc.modifiedDate ?? cc.createdDate
  const current = {
    version: 0,
    assetId: cc.id,
    createdBy: entityAuthor(cc),
    createdDate: date != null ? new Date(date).toISOString() : '',
    comment: null,
    archived: false,
    displayVersion: tv('versions.current'),
    isCurrent: true,
    isPreviewing: false,
    formattedDate: '',
  }
  return {
    assetType: 'characterization',
    assetId: cc.id,
    currentVersion: () => current,
    previewVersion: toRef(store, 'previewVersion'),
    canEdit: canEditVersions,
    isDirty: toRef(store, 'isDirty'),
    clearPreview: () => store.clearPreviewVersion(),
  }
})

// ---------------------------------------------------------------------------
// Hydration
// ---------------------------------------------------------------------------

function hydrateFrom(cc: CharacterizationDefinition | null) {
  if (!cc) {
    draft.value = makeEmptyDraft()
  } else {
    draft.value = {
      ...cc,
      description: cc.description ?? '',
      cohorts: [...(cc.cohorts ?? [])],
      featureAnalyses: [...(cc.featureAnalyses ?? [])],
      stratas: [...(cc.stratas ?? [])],
      strataConceptSets: cc.strataConceptSets ? [...cc.strataConceptSets] : undefined,
      parameters: cc.parameters ? [...cc.parameters] : undefined,
      tags: cc.tags ? [...cc.tags] : undefined,
    }
  }
  store.markClean()
}

function onDraftChange(next: CharacterizationDefinition) {
  draft.value = next
  store.markDirty()
}

async function handleTagsApply(newTags: Tag[]): Promise<boolean> {
  const characterizationId = draftId.value
  if (!characterizationId) return false

  const result = await syncAssetTags(characterizationTags.value, newTags, {
    assign: tagId => assignCharacterizationTag(characterizationId, tagId),
    unassign: tagId => unassignCharacterizationTag(characterizationId, tagId),
  })

  draft.value.tags = result.tags
  if (!result.success) showSnackbar(t('cc.viewEdit.saveError').value, 'error')
  return result.success
}

function createConceptSet() {
  showConceptSetsDialog.value = false
  conceptSetsStore.openCreateEditor()
}

function handleViewConceptSet(set: ConceptSetReference) {
  showConceptSetsDialog.value = false
  conceptSetsStore.openEmbeddedEditor({
    id: set.id,
    name: set.name,
    items: (set.items ?? []) as AtlasConceptSetItem[],
  })
}

function handleConceptSetApplied(set: { id?: number | string; name: string; items?: unknown[] }) {
  const conceptSetItems = (set.items ?? []) as Array<AtlasConceptSetItem | CirceConceptSetItem>
  const finalId = typeof set.id === 'number'
    ? set.id
    : nextConceptSetId((draft.value.strataConceptSets ?? []) as Array<Pick<CirceConceptSet, 'id'>>)

  const updatedSet: CirceConceptSet = {
    id: finalId,
    name: set.name,
    expression: { items: conceptSetItems.map(convertAtlasItemToCirce) },
  }

  const next = [...(draft.value.strataConceptSets ?? [])]
  const existingIndex = next.findIndex(existing => existing.id === finalId)
  if (existingIndex !== -1) next[existingIndex] = updatedSet
  else next.push(updatedSet)

  draft.value.strataConceptSets = next
  store.markDirty()
  conceptSetsStore.closeEditor()
  showConceptSetsDialog.value = true
}

function handleDeleteConceptSet(conceptSet: ConceptSetReference) {
  if (typeof conceptSet.id !== 'number') return

  const usage = countCriteriaGroupConceptSetReferences(
    (draft.value.stratas ?? []).map(stratum => stratum.criteria as CirceCriteriaGroup | undefined),
    conceptSet.id,
  )

  if (usage === 0) {
    deleteConceptSet(conceptSet)
    return
  }

  conceptSetPendingDelete.value = conceptSet
  conceptSetPendingDeleteUsage.value = usage
  showDeleteConceptSetDialog.value = true
}

function confirmDeleteConceptSet() {
  const conceptSet = conceptSetPendingDelete.value
  showDeleteConceptSetDialog.value = false
  conceptSetPendingDelete.value = null
  if (conceptSet) deleteConceptSet(conceptSet)
}

function cancelDeleteConceptSet() {
  showDeleteConceptSetDialog.value = false
  conceptSetPendingDelete.value = null
}

const deleteConceptSetWarning = computed(() => {
  const name = conceptSetPendingDelete.value?.name ?? ''
  const count = conceptSetPendingDeleteUsage.value
  const usage =
    count === 1
      ? t('components.conceptSetDelete.usageOne').value
      : t('components.conceptSetDelete.usageMany', { count }).value

  return t(
    'components.conceptSetDelete.warning',
    { name, usage },
  ).value
})

function deleteConceptSet(conceptSet: ConceptSetReference) {
  const conceptSetId = conceptSet.id
  if (typeof conceptSetId !== 'number') return

  const next = [...(draft.value.strataConceptSets ?? [])]
  const idx = next.findIndex(cs => cs.id === conceptSetId)
  if (idx !== -1) next.splice(idx, 1)
  draft.value.strataConceptSets = next

  unassignCriteriaGroupConceptSetId(
    (draft.value.stratas ?? []).map(stratum => stratum.criteria as CirceCriteriaGroup | undefined),
    conceptSetId,
  )

  store.markDirty()
}

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

async function handleSave(): Promise<number | null> {
  if (draft.value.name.trim().length === 0) {
    showSnackbar(t('components.nameValidation.empty').value, 'error')
    return null
  }

  if (hasValidationErrors.value) {
    showSnackbar(
      t('const.disabledReason.invalidDesign').value,
      'error'
    )
    showValidationDialog.value = true
    return null
  }

  if (isPreviewing.value) {
    showSavePreviewConfirm.value = true
    return null
  }

  saving.value = true
  try {
    if (isEditing.value) {
      const updated = await store.update(draft.value)
      if (updated) {
        showSnackbar(
          t('characterizations.editor.saveSuccess').value,
          'success'
        )
        store.markClean()
        hydrateFrom(updated)
        return updated.id ?? null
      }
      showSnackbar(t('cc.viewEdit.saveError').value, 'error')
    } else {
      const created = await store.create(draft.value)
      if (created?.id) {
        showSnackbar(
          t('characterizations.editor.saveSuccess').value,
          'success'
        )
        // Unlike the update branch, there was previously no hydrateFrom() call
        // here, so draft.value.id (and therefore draftId/isEditing) stayed
        // null after the very first save. Generate stayed disabled forever
        // because its gate checks characterizationId == null (#223).
        hydrateFrom(created)
        await router.push(`/characterizations/${created.id}`)
        return created.id
      }
      showSnackbar(t('cc.viewEdit.saveError').value, 'error')
    }
  } catch (err) {
    logger.error('CharacterizationBuilder', 'Save failed', err)
    showSnackbar(t('cc.viewEdit.saveError').value, 'error')
  } finally {
    saving.value = false
  }
  return null
}

async function confirmSavePreviewAsCurrent(): Promise<void> {
  saving.value = true
  try {
    if (!(await store.savePreviewAsCurrent(draft.value)) || !store.currentCharacterization?.id) {
      showSnackbar(t('versions.saveError').value, 'error')
      return
    }
    showSavePreviewConfirm.value = false
    hydrateFrom(store.currentCharacterization)
    showSnackbar(t('versions.saveSuccess').value, 'success')
    const id = String(store.currentCharacterization.id)
    loadedKey.value = loadKey(id, undefined)
    await router.push(`/characterizations/${id}`)
  } catch (err) {
    logger.error('CharacterizationBuilder', 'Save preview as current failed', err)
    showSnackbar(t('versions.saveError').value, 'error')
  } finally {
    saving.value = false
  }
}

function backToCurrentVersion() {
  if (props.id) router.push(`/characterizations/${props.id}`)
}

function onCreateFeatureAnalysis(kind: FeatureAnalysisCreateKind) {
  featureAnalysisPanelTarget.value = { createKind: kind }
}

function onEditFeatureAnalysis(id: number) {
  featureAnalysisPanelTarget.value = { featureAnalysisId: id }
}

async function onFeatureAnalysisSaved(fa: FeatureAnalysis, created: boolean): Promise<void> {
  featureAnalysisPanelTarget.value = null
  const keyAtSave = loadedKey.value
  await loadAvailableFeatureAnalyses()
  if (!created) {
    showSnackbar(t('cc.viewEdit.design.fa.updated', { name: fa.name }).value, 'success')
    return
  }
  if (loadedKey.value !== keyAtSave) return
  const linked = draft.value.featureAnalyses ?? []
  if (linked.some(existing => existing.id === fa.id)) return
  const match = availableFeatureAnalyses.value.find(candidate => candidate.id === fa.id)
  if (!match) {
    logger.warn('CharacterizationBuilder', 'Created feature analysis missing from refreshed list', fa.id)
    showSnackbar(t('cc.viewEdit.design.fa.addFailed').value, 'error')
    return
  }
  onDraftChange({
    ...draft.value,
    featureAnalyses: [...linked, toLinkedFeatureAnalysis(match, designFlags(linked))],
  })
  showSnackbar(t('cc.viewEdit.design.fa.added', { name: match.name }).value, 'success')
}

const canExport = computed<boolean>(() => Boolean(draft.value.id))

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

async function handleExport(): Promise<void> {
  if (!draft.value.id) return
  exporting.value = true
  const result = await exportCharacterization(draft.value.id)
  if (result.success) {
    const json = JSON.stringify(result.data, null, 2)
    const filename = `characterization-${slugifyName(draft.value.name)}-${draft.value.id}.json`
    triggerDownload(filename, json)
  } else {
    logger.error('CharacterizationBuilder', 'Export failed', result.error)
    showSnackbar(
      t('characterizations.editor.utilities.export.exportError').value,
      'error'
    )
  }
  exporting.value = false
}

function handleImportClick() {
  importFileInput.value?.click()
}

async function handleImportFileChange(event: Event) {
  const target = event.target as HTMLInputElement
  const file = target.files?.[0]
  // Reset so selecting the same file twice still triggers a change event.
  target.value = ''
  if (!file) return

  importing.value = true
  let parsed: unknown
  try {
    const text = await file.text()
    parsed = JSON.parse(text)
  } catch (err) {
    logger.error('CharacterizationBuilder', 'Import parse failed', err)
    showSnackbar(
      t('characterizations.editor.utilities.import.parseError')
        .value,
      'error'
    )
    importing.value = false
    return
  }

  const result = await importCharacterization(parsed)
  if (result.success) {
    store.markClean()
    showSnackbar(
      t('characterizations.editor.utilities.import.importSuccess').value,
      'success'
    )
    if (result.data.id != null) {
      await router.push(`/characterizations/${result.data.id}`)
    }
  } else {
    logger.error('CharacterizationBuilder', 'Import failed', result.error)
    showSnackbar(
      t('characterizations.editor.utilities.import.importError').value,
      'error'
    )
  }
  importing.value = false
}

function handleBack() {
  // onBeforeRouteLeave is the single gatekeeper for the unsaved-changes
  // prompt; confirming here too would show the dialog twice for one click.
  router.push('/characterizations')
}

// ---------------------------------------------------------------------------
// Lifecycle
// ---------------------------------------------------------------------------

async function loadAvailableCohorts() {
  try {
    const result = await getCohorts()
    if (result.success) {
      availableCohorts.value = result.data
    } else {
      logger.error('CharacterizationBuilder', 'Failed to load cohorts', result.error)
    }
  } catch (err) {
    logger.error('CharacterizationBuilder', 'Failed to load cohorts', err)
  }
}

async function loadAvailableFeatureAnalyses(): Promise<void> {
  const result = await listFeatureAnalyses()
  if (result.success) {
    availableFeatureAnalyses.value = result.data
  } else {
    logger.error('CharacterizationBuilder', 'Failed to load feature analyses', result.error)
  }
}

// Which id and version this editor has already loaded ('' means the blank
// "new" draft, null means "nothing loaded yet"). Guards the watcher and
// onMounted from both fetching on first mount, and doubles as a race token
// below.
const loadedKey = ref<string | null>(null)

function loadKey(rawId: string | undefined, rawVersion: string | undefined): string {
  return rawVersion ? `${rawId ?? ''}@${rawVersion}` : (rawId ?? '')
}

/**
 * Load (or reset) the editor for a given route id and optional version.
 * Shared by onMounted and the route-param watcher so both paths hydrate
 * identically.
 */
async function loadForId(rawId: string | undefined, rawVersion?: string): Promise<boolean> {
  if (rawId && rawVersion === 'current') {
    await router.replace(`/characterizations/${rawId}`)
    return false
  }

  const key = loadKey(rawId, rawVersion)
  if (loadedKey.value === key) return false
  loadedKey.value = key

  if (!rawId) {
    // :id -> new must not keep showing the previous design.
    store.clearCurrent()
    hydrateFrom(null)
    return true
  }

  const numericId = Number(rawId)
  if (Number.isNaN(numericId)) {
    router.push('/characterizations')
    return false
  }

  // Drop the previous entity up front so a slow fetch can never leave one
  // characterization's design rendered under another one's URL.
  store.clearCurrent()
  hydrateFrom(null)

  const versionNumber = rawVersion ? Number(rawVersion) : null
  if (versionNumber !== null && Number.isInteger(versionNumber)) {
    await store.loadVersionPreview(numericId, versionNumber)
  } else {
    await store.fetchOne(numericId)
  }
  // A newer navigation started while this fetch was in flight — it owns the
  // draft now, so discard this (stale) result.
  if (loadedKey.value !== key) return false
  hydrateFrom(store.currentCharacterization)
  return true
}

// /characterizations/new and /characterizations/:id are two route records
// pointing at this one component, and <router-view/> is unkeyed, so Vue reuses
// the instance and onMounted does NOT re-run when import / save / duplicate
// navigate from `new` to a real id (nor when the id changes from one
// characterization to another). Without this watcher the draft stayed empty
// while the URL claimed an id — the "stuck on an empty page after Import"
// bug (OHDSI/Atlas3 #271, #272).
watch([() => props.id, () => props.version], ([newId, newVersion]) => {
  void loadForId(newId, newVersion)
})

onMounted(async () => {
  // Load picker data once per editor mount.
  loadAvailableCohorts()
  loadAvailableFeatureAnalyses()

  await loadForId(props.id, props.version)
})

// The confirm step opens a styled AtlasDialog instead of the native
// window.confirm. We can't hold onto `next` and call it after the user
// confirms - `next(false)` permanently aborts the original navigation.
// Instead we remember the target route and re-push it via router.push once
// confirmLeaveUnsaved fires (same pattern as CohortBuilder.vue).
let navigationConfirmed = false
// A dirty panel editor guards this same route record and its single prompt
// covers the design too; prompting here as well would ask two or three times.
function panelOwnsLeavePrompt(): boolean {
  return featureAnalysisPanelOpen.value && (featureAnalysisPanel.value?.isDirty() ?? false)
}

useBeforeUnloadWarning(() => store.isDirty)

onBeforeRouteLeave((to, _from, next) => {
  if (!store.isDirty || navigationConfirmed || panelOwnsLeavePrompt()) {
    navigationConfirmed = false
    next()
    return
  }

  if (isConfirmingNavigation.value) {
    next(false)
    return
  }

  isConfirmingNavigation.value = true
  pendingNavigation = () => {
    navigationConfirmed = true
    isConfirmingNavigation.value = false
    router.push(to.fullPath)
  }
  showUnsavedDialog.value = true
  next(false)
})

function confirmLeaveUnsaved() {
  showUnsavedDialog.value = false
  const resume = pendingNavigation
  pendingNavigation = null
  if (resume) resume()
}

function cancelLeaveUnsaved() {
  showUnsavedDialog.value = false
  pendingNavigation = null
  isConfirmingNavigation.value = false
}
</script>

<style scoped>
.confirm-dialog__header {
  padding: 20px 24px 14px;
}

.confirm-dialog__title-block {
  flex: 1;
}

.confirm-dialog__eyebrow-row {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 6px;
}

.confirm-dialog__accent-rule {
  display: inline-block;
  width: 28px;
  height: 2px;
  background-color: rgb(var(--v-theme-orange));
  border-radius: 2px;
}

.confirm-dialog__title {
  font-size: 22px;
  font-weight: 500;
  line-height: 1.3;
  margin: 0;
  color: rgb(var(--v-theme-primary));
}

.char-builder__title-input {
  width: 100%;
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
}
.char-builder__title-input::placeholder {
  color: rgba(var(--v-theme-on-surface), 0.32);
  font-weight: 300;
}
.char-builder__title-input:hover {
  border-bottom-color: rgba(var(--v-theme-on-surface), 0.16);
}
.char-builder__title-input:focus-visible {
  outline: 2px solid rgb(var(--v-theme-primary));
  outline-offset: 2px;
  border-bottom-color: rgb(var(--v-theme-orange));
}

.char-builder__subtitle-input {
  width: 100%;
  font-size: 13px;
  line-height: 1.5;
  color: rgb(var(--v-theme-on-surface-variant));
  background: transparent;
  border: none;
  border-bottom: 1px dashed transparent;
  padding: 0 0 2px;
  margin: 0;
  font-family: inherit;
}
.char-builder__subtitle-input::placeholder {
  color: rgba(var(--v-theme-on-surface), 0.32);
}
.char-builder__subtitle-input:hover {
  border-bottom-color: rgba(var(--v-theme-on-surface), 0.12);
}
.char-builder__subtitle-input:focus-visible {
  outline: 2px solid rgb(var(--v-theme-primary));
  outline-offset: 2px;
  border-bottom-color: rgb(var(--v-theme-orange));
}
</style>
