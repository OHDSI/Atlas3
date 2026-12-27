<template>
  <AnalysisListLayout
    :error="error ?? null"
    testid="characterizations"
    @clear-error="store.clearError()"
  >
    <template #actions>
      <ConceptSetFilters
        :filters="store.filters"
        :available-authors="store.availableAuthors"
        :available-tags="store.availableTags"
        :active-filter-count="store.activeFilterCount"
        :search-placeholder="t('datatable.language.searchPlaceholder').value"
        search-test-id="characterizations-search"
        @update:filters="store.setFilters"
        @clear="store.clearFilters"
      />
    </template>

    <template #primary-action>
      <AtlasButton
        icon="mdi-plus"
        :aria-label="t('cc.newCharacterization').value"
        data-testid="characterizations-create"
        :disabled="!canCreate"
        @click="handleCreate"
      >
        {{ t('home.newEntityNames.characterization') }}
      </AtlasButton>
      <EntityImportButton
        :label="t('common.import').value"
        testid="characterizations-import"
        :disabled="!canCreate"
        :import-design="importDesign"
        @imported="onImported"
        @failed="(message: string) => notify.danger(message)"
      />
    </template>

    <AnalysisDataTable
      v-model:sort-by="sortBy"
      :headers="headers"
      :items="paginatedCharacterizations"
      :loading="loading"
      :items-per-page="itemsPerPage"
      :empty-text="t('cc.list.empty').value"
      testid="characterizations-table"
      :can-copy-item="item => canCopy && !copying && !!item.id"
      :can-delete-item="item => entityAccess.canDelete(item.id)"
      :selected-tags="store.filters.selectedTags"
      @open="handleOpen"
      @copy="handleCopy"
      @delete="handleDeleteClick"
      @tag-click="store.toggleTagFilterSelection"
    />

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
      <span class="characterizations-view__range">{{ rangeDisplay }}</span>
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
    <span v-if="selectedCC">{{ deleteMessage }}</span>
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
        @click="confirmDelete"
      >
        {{ t('common.delete') }}
      </AtlasButton>
    </template>
  </AtlasDialog>
</template>

<script setup lang="ts">
import { AtlasButton, AtlasDialog } from '@/components/ui'
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'

import { useI18n } from '@/composables/useI18n'
import { useSingleFlight } from '@/composables/useSingleFlight'
import { useCharacterizations } from '@/composables/useCharacterizations'
import { useCharacterizationStore } from '@/stores/characterization'
import { usePermissions } from '@/composables/usePermissions'
import { useEntityAccessFor } from '@/composables/useEntityAccess'
import { logger } from '@/utils/logger'
import type { CharacterizationListItem } from '@/models/characterization.types'
import AnalysisListLayout from '@/components/analysis/AnalysisListLayout.vue'
import AnalysisDataTable from '@/components/analysis/AnalysisDataTable.vue'
import ConceptSetFilters from '@/components/concepts/ConceptSetFilters.vue'
import EntityImportButton from '@/components/shared/EntityImportButton.vue'
import { importCharacterization } from '@/services/characterization.service'
import { useNotifications } from '@/stores/notifications'

type SortItem = { key: string; order: 'asc' | 'desc' }

const router = useRouter()
const { t } = useI18n()
const store = useCharacterizationStore()
const { hasPermission } = usePermissions()
const canCreate = computed(() => hasPermission('create:cohort-characterization'))
// Copy creates a new characterization, so it requires the same create perm.
const canCopy = computed(() => hasPermission('create:cohort-characterization'))
const entityAccess = useEntityAccessFor('cohortCharacterization')
const notify = useNotifications()

const {
  loading,
  error,
  filteredCharacterizations,
  totalItems,
  page,
  itemsPerPage,
  canGoPrevious,
  canGoNext,
  rangeDisplay,
  nextPage,
  previousPage,
  refresh,
} = useCharacterizations()

const sortBy = ref<SortItem[]>([{ key: 'modifiedDate', order: 'desc' }])

function sortValue(item: CharacterizationListItem, key: string): string | number {
  const value = item[key as keyof CharacterizationListItem]
  if (key === 'createdBy' && value && typeof value === 'object') {
    const user = value as { name?: string; login?: string; id?: number }
    return (user.name ?? user.login ?? user.id ?? '').toString().toLowerCase()
  }
  if (typeof value === 'string') return value.toLowerCase()
  return typeof value === 'number' ? value : ''
}

const sortedCharacterizations = computed(() => {
  const activeSort = sortBy.value[0]
  if (!activeSort) return filteredCharacterizations.value

  const direction = activeSort.order === 'asc' ? 1 : -1
  return [...filteredCharacterizations.value].sort((left, right) => {
    const leftValue = sortValue(left, activeSort.key)
    const rightValue = sortValue(right, activeSort.key)
    if (leftValue === rightValue) return 0
    return leftValue > rightValue ? direction : -direction
  })
})

const paginatedCharacterizations = computed(() => {
  const start = (page.value - 1) * itemsPerPage.value
  return sortedCharacterizations.value.slice(start, start + itemsPerPage.value)
})

const headers = computed(() => [
  { title: t('columns.id').value, key: 'id' },
  { title: t('columns.name').value, key: 'name' },
  { title: t('columns.description').value, key: 'description' },
  { title: t('common.tags').value, key: 'tags', sortable: false },
  { title: t('columns.createdBy').value, key: 'createdBy' },
  { title: t('columns.created').value, key: 'createdDate' },
  { title: t('columns.updated').value, key: 'modifiedDate' },
  { title: t('columns.actions').value, key: 'actions', sortable: false },
])

const showDeleteDialog = ref(false)
const selectedCC = ref<CharacterizationListItem | null>(null)
const deleting = ref(false)

const deleteMessage = computed(() => {
  if (!selectedCC.value) return ''
  return t(
    'cc.viewEdit.deleteConfirmation',
    `Delete characterization '${selectedCC.value.name}'?`,
    { name: selectedCC.value.name }
  ).value
})

function handleCreate() {
  router.push('/characterizations/new')
}

function handleOpen(item: CharacterizationListItem) {
  router.push(`/characterizations/${item.id}`)
}

const { run: handleCopy, pending: copying } = useSingleFlight(async (item: CharacterizationListItem) => {
  const copied = await store.copy(item.id)
  if (copied?.id) {
    await router.push(`/characterizations/${copied.id}`)
  }
})

function handleDeleteClick(item: CharacterizationListItem) {
  selectedCC.value = item
  showDeleteDialog.value = true
}

async function confirmDelete() {
  if (!selectedCC.value) return
  deleting.value = true
  try {
    const success = await store.remove(selectedCC.value.id)
    if (success) {
      showDeleteDialog.value = false
      selectedCC.value = null
    }
  } catch (err) {
    logger.error('CharacterizationsView', 'Failed to delete characterization', err)
  } finally {
    deleting.value = false
  }
}

async function importDesign(design: unknown): Promise<{ id?: number }> {
  const result = await importCharacterization(design)
  if (!result.success) throw result.error
  return { id: result.data.id }
}

function onImported(entity: { id?: number | string }) {
  if (entity.id != null) router.push(`/characterizations/${entity.id}`)
}

onMounted(() => {
  refresh()
})

defineExpose({ importDesign, onImported })
</script>

<style scoped>
.characterizations-view__search {
  max-width: 360px;
  flex: 1 1 280px;
}

.characterizations-view__range {
  font-size: 0.875rem;
  color: rgba(var(--v-theme-on-surface), 0.6);
  padding: 0 12px;
}

</style>
