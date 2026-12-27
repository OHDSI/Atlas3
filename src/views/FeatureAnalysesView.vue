<template>
  <AnalysisListLayout
    :error="error ?? null"
    testid="feature-analyses"
    @clear-error="store.clearError()"
  >
    <template #actions>
      <!-- The same bar and the same facets the design editor's picker offers,
           so the two lists of the same entity filter the same way (#264). -->
      <AtlasFacetFilterBar
        :facet-options="facetOptions"
        :selected="selectedFacets"
        :active-filter-count="activeFilterCount"
        :facets="facets"
        :result-filter="textFilter"
        class="feature-analyses-view__search"
        text-field-test-id="feature-analyses-search"
        @update:facet="(payload: { key: string; values: string[] }) => setFacet(payload.key, payload.values)"
        @update:result-filter="setTextFilter"
        @clear="clearFilters"
      />
    </template>

    <template #primary-action>
      <AtlasMenu
        location="bottom end"
        :close-on-content-click="true"
        offset="8"
      >
        <template #activator="{ props: menuProps }">
          <AtlasButton
            icon="mdi-plus"
            append-icon="mdi-menu-down"
            :aria-label="t('cc.tabs.featureAnalyses.createLabel').value"
            data-testid="feature-analyses-create"
            :disabled="!canCreate"
            v-bind="menuProps"
          >
            {{ t('home.newEntityNames.featureAnalysis') }}
          </AtlasButton>
        </template>
        <AtlasCard
          padding="none"
          class="feature-analyses-create-menu"
        >
          <AtlasList>
            <AtlasListItem
              data-testid="feature-analyses-create-prevalence"
              :title="t('featureAnalyses.create.prevalence').value"
              @click="handleCreate('CRITERIA_SET', 'PREVALENCE')"
            />
            <AtlasListItem
              data-testid="feature-analyses-create-distribution"
              :title="t('featureAnalyses.create.distribution').value"
              @click="handleCreate('CRITERIA_SET', 'DISTRIBUTION')"
            />
            <AtlasListItem
              data-testid="feature-analyses-create-custom"
              :title="t('featureAnalyses.create.custom').value"
              @click="handleCreate('CUSTOM_FE')"
            />
          </AtlasList>
        </AtlasCard>
      </AtlasMenu>
    </template>

    <AnalysisDataTable
      v-model:sort-by="sortBy"
      :headers="headers"
      :items="paginatedFeatureAnalyses"
      :loading="loading"
      :items-per-page="itemsPerPage"
      :empty-text="t('featureAnalyses.list.empty').value"
      testid="feature-analyses-table"
      :can-open-item="item => !isPreset(item)"
      :can-copy-item="item => !isPreset(item) && canCopy && !copying && !!item.id"
      :can-delete-item="item => !isPreset(item) && entityAccess.canDelete(item.id)"
      @open="handleOpen"
      @copy="handleCopy"
      @delete="handleDeleteClick"
    >
      <template #[`item.type`]="{ item }">
        <AtlasChip
          size="sm"
          variant="tonal"
          :color="typeChipColor(item.type)"
        >
          {{ item.type }}
        </AtlasChip>
      </template>
      <template #[`item.domain`]="{ item }">
        {{ item.domain ?? '—' }}
      </template>
      <template #[`item.statType`]="{ item }">
        {{ item.statType ?? '—' }}
      </template>
    </AnalysisDataTable>

    <template
      v-if="!loading && totalItems > itemsPerPage"
      #pagination
    >
      <AtlasButton
        variant="ghost"
        :disabled="!canGoPrevious"
        @click="previousPage"
      >
        {{ t('datatable.language.paginate.previous') }}
      </AtlasButton>
      <span class="feature-analyses-view__range">{{ rangeDisplay }}</span>
      <AtlasButton
        variant="ghost"
        :disabled="!canGoNext"
        @click="nextPage"
      >
        {{ t('configuration.userImport.wizard.buttons.next') }}
      </AtlasButton>
    </template>
  </AnalysisListLayout>

  <AtlasDialog
    v-model="showDeleteDialog"
    eyebrow="CONFIRM"
    :title="t('common.delete').value"
    max-width="500"
    @close="showDeleteDialog = false"
  >
    <span v-if="selectedFA">{{ deleteMessage }}</span>
    <p
      v-if="usageState === 'checking'"
      class="mt-3 mb-0"
      data-testid="feature-analyses-delete-usage-checking"
    >
      {{ t('featureAnalyses.list.deleteUsageChecking') }}
    </p>
    <AtlasAlert
      v-else-if="usage.length > 0"
      severity="warning"
      density="compact"
      class="mt-3"
      data-testid="feature-analyses-delete-usage"
    >
      {{ t('featureAnalyses.list.deleteInUse', { count: usage.length }) }}
      <ul class="mt-1 mb-0">
        <li
          v-for="characterization in usage"
          :key="characterization.id"
        >
          {{ characterization.name }}
        </li>
      </ul>
    </AtlasAlert>
    <AtlasAlert
      v-else-if="usageState === 'failed'"
      severity="info"
      density="compact"
      class="mt-3"
      data-testid="feature-analyses-delete-usage-unknown"
    >
      {{ t('featureAnalyses.list.deleteUsageUnknown') }}
    </AtlasAlert>
    <template #actions>
      <AtlasButton
        variant="ghost"
        @click="showDeleteDialog = false"
      >
        {{ t('common.cancel') }}
      </AtlasButton>
      <AtlasButton
        variant="danger"
        :loading="deleting"
        :disabled="usageState === 'checking'"
        @click="confirmDelete"
      >
        {{ t('common.delete') }}
      </AtlasButton>
    </template>
  </AtlasDialog>
</template>

<script setup lang="ts">
import {
  AtlasAlert,
  AtlasButton,
  AtlasCard,
  AtlasChip,
  AtlasDialog,
  AtlasFacetFilterBar,
  AtlasList,
  AtlasListItem,
  AtlasMenu,
} from '@/components/ui'
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'

import { useI18n } from '@/composables/useI18n'
import { useSingleFlight } from '@/composables/useSingleFlight'
import { useFeatureAnalyses } from '@/composables/useFeatureAnalyses'
import { useFeatureAnalysesStore } from '@/stores/feature-analyses'
import { usePermissions } from '@/composables/usePermissions'
import { useEntityAccessFor } from '@/composables/useEntityAccess'
import { logger } from '@/utils/logger'
import type { FeatureAnalysisListItem, FeatureAnalysisType } from '@/models/feature-analysis.types'
import AnalysisListLayout from '@/components/analysis/AnalysisListLayout.vue'
import AnalysisDataTable from '@/components/analysis/AnalysisDataTable.vue'
import { useConceptFacets } from '@/composables/useConceptFacets'
import {
  featureAnalysisFacets,
  featureAnalysisSearchText,
} from '@/composables/useFeatureAnalysisFacets'
import { useAuthStore } from '@/stores/auth'
import {
  listCharacterizationsUsingFeatureAnalysis,
  type CharacterizationReference,
} from '@/services/characterization.service'

type SortItem = { key: string; order: 'asc' | 'desc' }

const router = useRouter()
const { t } = useI18n()
const store = useFeatureAnalysesStore()
const { hasPermission } = usePermissions()
const canCreate = computed(() => hasPermission('create:feature-analysis'))
const canCopy = computed(() => hasPermission('create:feature-analysis'))
const entityAccess = useEntityAccessFor('feAnalysis')

const {
  featureAnalyses,
  loading,
  error,
  page,
  itemsPerPage,
  canGoPrevious,
  canGoNext,
  nextPage,
  previousPage,
  refresh,
} = useFeatureAnalyses()

const authStore = useAuthStore()

// Captured rather than read per render: the Created and Updated facets bucket
// by recency, and a list stays open long enough that a row would otherwise
// drift from one bucket to the next under the user. Re-taken on refresh.
const facetNow = ref(Date.now())

const facets = computed(() =>
  featureAnalysisFacets({ currentUserLogin: authStore.user?.login, now: facetNow.value })
)

const {
  selected: selectedFacets,
  textFilter,
  facetOptions,
  filteredConcepts: filteredAnalyses,
  activeFilterCount,
  setFacet,
  setTextFilter,
  clearFilters,
} = useConceptFacets(featureAnalyses, facets, featureAnalysisSearchText)

// Pagination follows the facets. useFeatureAnalyses paginates the store's own
// text filter, which the bar above has replaced, so counting that instead
// would offer pages the filters have already emptied.
const totalItems = computed<number>(() => filteredAnalyses.value.length)
const sortBy = ref<SortItem[]>([{ key: 'modifiedDate', order: 'desc' }])

function sortValue(item: FeatureAnalysisListItem, key: string): string | number {
  const value = item[key as keyof FeatureAnalysisListItem]
  if (key === 'createdBy' && value && typeof value === 'object') {
    const user = value as { name?: string; login?: string; id?: number }
    return (user.name ?? user.login ?? user.id ?? '').toString().toLowerCase()
  }
  if (typeof value === 'string') return value.toLowerCase()
  return typeof value === 'number' ? value : ''
}

const sortedFeatureAnalyses = computed(() => {
  const activeSort = sortBy.value[0]
  if (!activeSort) return filteredAnalyses.value

  const direction = activeSort.order === 'asc' ? 1 : -1
  return [...filteredAnalyses.value].sort((left, right) => {
    const leftValue = sortValue(left, activeSort.key)
    const rightValue = sortValue(right, activeSort.key)
    if (leftValue === rightValue) return 0
    return leftValue > rightValue ? direction : -direction
  })
})

const paginatedFeatureAnalyses = computed<FeatureAnalysisListItem[]>(() => {
  const start = (page.value - 1) * itemsPerPage.value
  return sortedFeatureAnalyses.value.slice(start, start + itemsPerPage.value)
})

// Mirrors usePagination's own range string, over the filtered total rather
// than the store's, so the count under the table matches the rows above it.
const rangeDisplay = computed<string>(() => {
  if (totalItems.value === 0) return '0-0 of 0'
  const start = (page.value - 1) * itemsPerPage.value + 1
  const end = Math.min(page.value * itemsPerPage.value, totalItems.value)
  return `${start}-${end} of ${totalItems.value}`
})

const headers = computed(() => [
  { title: t('columns.id').value, key: 'id' },
  { title: t('columns.name').value, key: 'name' },
  { title: t('columns.type').value, key: 'type' },
  { title: t('columns.domain').value, key: 'domain' },
  { title: t('cc.fa.statType').value, key: 'statType' },
  { title: t('columns.createdBy').value, key: 'createdBy' },
  { title: t('columns.created').value, key: 'createdDate' },
  { title: t('columns.updated').value, key: 'modifiedDate' },
  { title: t('columns.actions').value, key: 'actions', sortable: false },
])

const showDeleteDialog = ref(false)
const selectedFA = ref<FeatureAnalysisListItem | null>(null)
const deleting = ref(false)
const usage = ref<CharacterizationReference[]>([])
const usageState = ref<'checking' | 'checked' | 'failed'>('checked')
let usageRequest = 0

const deleteMessage = computed(() => {
  if (!selectedFA.value) return ''
  return t(
    'featureAnalyses.list.deleteConfirm',
    `Delete feature analysis '${selectedFA.value.name}'?`,
    { name: selectedFA.value.name }
  ).value
})

function handleCreate(type: 'CRITERIA_SET' | 'CUSTOM_FE', statType?: 'PREVALENCE' | 'DISTRIBUTION') {
  router.push({
    path: '/feature-analyses/new',
    query: statType ? { type, statType } : { type },
  })
}

/**
 * Built-in PRESET feature analyses are shipped with WebAPI and are shared by
 * every characterization, so they are read-only: they cannot be opened in the
 * editor, copied or deleted. See OHDSI/Atlas3#265.
 */
function isPreset(item: FeatureAnalysisListItem): boolean {
  return item.type === 'PRESET'
}

function handleOpen(item: FeatureAnalysisListItem) {
  if (isPreset(item)) return
  router.push(`/feature-analyses/${item.id}`)
}

const { run: handleCopy, pending: copying } = useSingleFlight(async (item: FeatureAnalysisListItem) => {
  if (isPreset(item)) return
  const copied = await store.copy(item.id)
  if (copied?.id) {
    await router.push(`/feature-analyses/${copied.id}`)
  }
})

async function handleDeleteClick(item: FeatureAnalysisListItem) {
  if (isPreset(item)) return
  selectedFA.value = item
  usage.value = []
  usageState.value = 'checking'
  showDeleteDialog.value = true

  const request = ++usageRequest
  const result = await listCharacterizationsUsingFeatureAnalysis(item.id)
  if (request !== usageRequest) return
  if (result.success) {
    usage.value = result.data
    usageState.value = 'checked'
  } else {
    logger.warn('FeatureAnalysesView', 'Failed to check which characterizations use the feature analysis', result.error)
    usageState.value = 'failed'
  }
}

async function confirmDelete() {
  if (!selectedFA.value) return
  deleting.value = true
  try {
    const success = await store.remove(selectedFA.value.id)
    if (success) {
      showDeleteDialog.value = false
      selectedFA.value = null
    }
  } catch (err) {
    logger.error('FeatureAnalysesView', 'Failed to delete feature analysis', err)
  } finally {
    deleting.value = false
  }
}

function typeChipColor(type: FeatureAnalysisType): string {
  switch (type) {
    case 'PRESET':
      return 'primary'
    case 'CRITERIA_SET':
      return 'info'
    case 'CUSTOM_FE':
      return 'warning'
    default:
      return 'default'
  }
}

function reload() {
  facetNow.value = Date.now()
  refresh()
}

onMounted(() => {
  reload()
})
</script>

<style scoped>
.feature-analyses-create-menu {
  background-color: rgb(var(--v-theme-surface));
  border-radius: var(--atlas-radius-lg);
  box-shadow: var(--atlas-elevation-ambient), var(--atlas-elevation-diffuse);
  overflow: hidden;
}

.feature-analyses-view__search {
  /* Sits in AnalysisListLayout's #actions slot; the layout's own
     AtlasSpacer pushes the #primary-action button to the right of this
     row instead of wrapping it below (#264). */
  flex: 1 1 auto;
  min-width: 0;
  max-width: 640px;
}

.feature-analyses-view__range {
  font-size: 0.875rem;
  color: rgba(var(--v-theme-on-surface), 0.6);
  padding: 0 12px;
}

</style>
