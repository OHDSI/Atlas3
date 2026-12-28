<template>
  <div class="concept-table">
    <AtlasDataTable
      v-model:sort-by="sortBy"
      :headers="headers"
      :items="concepts"
      :loading="loading"
      :items-per-page="itemsPerPage"
      :page="page"
      must-sort
      hide-default-footer
      :row-props="rowProps"
      class="elevation-1 concept-table__table"
    >
      <template
        v-if="selectable"
        #header.select
      >
        <div :data-testid="'concept-table-select-all'">
          <AtlasCheckbox
            standalone
            :model-value="allVisibleSelected"
            :indeterminate="someVisibleSelected && !allVisibleSelected"
            :aria-label="t('components.conceptTable.selectAllConcepts').value"
            density="compact"
            hide-details
            @update:model-value="onToggleSelectAll"
          />
        </div>
      </template>

      <template
        v-if="selectable"
        #item.select="{ item }"
      >
        <div :data-testid="`concept-table-row-checkbox-${item.conceptId}`">
          <AtlasCheckbox
            standalone
            :model-value="isSelected(item.conceptId)"
            :aria-label="tv('components.conceptTable.selectConcept', { name: item.conceptName })"
            density="compact"
            hide-details
            @update:model-value="(v: boolean | null) => onToggleRow(item.conceptId, v)"
          />
        </div>
      </template>

      <!-- Concept Type Badge -->
      <template #item.standardConcept="{ item }">
        <AtlasChip
          :color="getConceptTypeColor(item)"
          size="sm"
          label
          :title="getConceptTypeLabel(item)"
          :aria-label="getConceptTypeLabel(item)"
        >
          {{ getConceptTypeCode(item) }}
        </AtlasChip>
      </template>

      <!-- Validity Badge -->
      <template #item.invalidReason="{ item }">
        <AtlasChip
          :color="isInvalidConcept(item.invalidReason) ? 'error' : 'success'"
          size="sm"
          label
        >
          {{
            isInvalidConcept(item.invalidReason)
              ? t('commonErrors.invalid').value
              : t('commonErrors.valid').value
          }}
        </AtlasChip>
      </template>

      <template
        v-if="showRelationships"
        #item.relationships="{ item }"
      >
        <div
          class="concept-table__relationships"
          :data-testid="`concept-relationships-${item.conceptId}`"
        >
          <AtlasChip
            v-for="rel in uniqueRelationships(item)"
            :key="rel"
            size="sm"
            variant="tonal"
          >
            {{ rel }}
          </AtlasChip>
        </div>
      </template>

      <!-- Concept Name Link (opens the side-panel detail drawer) -->
      <template #item.conceptName="{ item }">
        <span class="concept-name">
          <a
            v-if="linkable && resolvedSourceKey"
            :href="conceptDetailHref(item)"
            :data-testid="`concept-name-link-${item.conceptId}`"
            class="concept-name-link"
            @click="onConceptNameClick($event, item)"
          >
            {{ item.conceptName }}
          </a>
          <template v-else>{{ item.conceptName }}</template>
          <AtlasChip
            v-if="conceptsInSet.has(item.conceptId)"
            color="success"
            size="sm"
            label
            prepend-icon="mdi-check"
            class="concept-name__in-set"
            :data-testid="`concept-in-set-${item.conceptId}`"
          >
            {{ t('components.conceptTable.inConceptSet').value }}
          </AtlasChip>
        </span>
      </template>

      <!-- Record Count Columns - Format with commas or dash if undefined, show spinner while loading -->
      <template #item.recordCount="{ item }">
        <div class="d-flex align-center justify-end">
          <AtlasProgressCircular
            v-if="loadingRecordCounts && item.recordCount === undefined"
            indeterminate
            size="16"
            width="2"
            color="primary"
          />
          <span
            v-else
            class="text-right"
          >{{ formatCount(item.recordCount) }}</span>
        </div>
      </template>

      <template #item.descendantRecordCount="{ item }">
        <div class="d-flex align-center justify-end">
          <AtlasProgressCircular
            v-if="loadingRecordCounts && item.descendantRecordCount === undefined"
            indeterminate
            size="16"
            width="2"
            color="primary"
          />
          <span
            v-else
            class="text-right"
          >{{ formatCount(item.descendantRecordCount) }}</span>
        </div>
      </template>

      <template #item.personCount="{ item }">
        <div class="d-flex align-center justify-end">
          <AtlasProgressCircular
            v-if="loadingRecordCounts && item.personCount === undefined"
            indeterminate
            size="16"
            width="2"
            color="primary"
          />
          <span
            v-else
            class="text-right"
          >{{ formatCount(item.personCount) }}</span>
        </div>
      </template>

      <template #item.descendantPersonCount="{ item }">
        <div class="d-flex align-center justify-end">
          <AtlasProgressCircular
            v-if="loadingRecordCounts && item.descendantPersonCount === undefined"
            indeterminate
            size="16"
            width="2"
            color="primary"
          />
          <span
            v-else
            class="text-right"
          >{{ formatCount(item.descendantPersonCount) }}</span>
        </div>
      </template>

      <!-- Actions Column - Add/Remove Button -->
      <template
        v-if="showAddButton"
        #item.actions="{ item }"
      >
        <div class="d-flex justify-center">
          <AtlasButton
            v-if="!conceptsInSet.has(item.conceptId)"
            variant="secondary"
            size="sm"
            icon="mdi-plus"
            @click="onAddConcept(item)"
          >
            {{ t('common.add').value }}
          </AtlasButton>
          <AtlasButton
            v-else
            variant="secondary"
            tone="danger"
            size="sm"
            icon="mdi-minus"
            @click="onRemoveConcept(item)"
          >
            {{ t('columns.remove').value }}
          </AtlasButton>
        </div>
      </template>

      <!-- No data message -->
      <template #no-data>
        <slot
          name="no-data"
          :loading="loading"
        >
          <div class="text-center py-8">
            <AtlasIcon
              size="64"
              color="grey-lighten-1"
            >
              mdi-database-search
            </AtlasIcon>
            <p class="text-body-1 mt-4 text-grey">
              {{ loading ? t('common.loadingWithDots').value : t('components.conceptTable.noRecords').value }}
            </p>
          </div>
        </slot>
      </template>

      <!-- Loading skeleton -->
      <template #loading>
        <AtlasSkeleton
          v-for="i in 5"
          :key="i"
          type="table-row"
          class="mx-2"
        />
      </template>
    </AtlasDataTable>

    <!-- Custom pagination -->
    <div class="d-flex align-center justify-space-between pa-4">
      <div class="text-body-2">
        {{ pageRangeText }}
      </div>

      <div class="d-flex align-center gap-2">
        <span class="text-body-2">{{ t('components.conceptTable.itemsPerPage').value }}</span>
        <AtlasSelect
          :model-value="itemsPerPage"
          :items="itemsPerPageOptions"
          variant="outlined"
          hide-details
          style="width: 80px"
          @update:model-value="(v) => onItemsPerPageChange(v as number)"
        />
      </div>

      <AtlasPagination
        :model-value="page"
        :length="totalPages"
        :total-visible="7"
        @update:model-value="onPageChange"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { AtlasCheckbox, AtlasButton, AtlasChip, AtlasDataTable, AtlasIcon, AtlasPagination, AtlasProgressCircular, AtlasSelect, AtlasSkeleton } from '@/components/ui'
import { computed, ref, getCurrentInstance } from 'vue'
import { useI18n } from '@/composables/useI18n'
import { useWebAPIStore } from '@/stores/webapi'
import { conceptVocabularyKey } from '@/utils/concept-vocabulary'
import type { Concept } from '@/models/concept-set.types'
import { isInvalidConcept } from '@/utils/api-mappers'
import { withoutDisabledPersonCounts } from '@/utils/person-counts'

const { t, tv } = useI18n()
const webapiStore = useWebAPIStore()
const instance = getCurrentInstance()

// ============================================================================
// Local State
// ============================================================================

const sortBy = ref([{ key: 'descendantRecordCount', order: 'desc' as const }])

// ============================================================================
// Props & Emits
// ============================================================================

interface Props {
  concepts: Concept[]
  loading?: boolean
  loadingRecordCounts?: boolean
  totalItems: number
  page?: number
  itemsPerPage?: number
  showAddButton?: boolean
  conceptsInSet?: Set<number> // Track which concepts are already in set
  selectable?: boolean // Render leading checkbox column for bulk selection
  selected?: number[] // v-model:selected — list of selected conceptIds
  linkable?: boolean
  sourceKey?: string
  visibleColumnKeys?: string[]
  showRelationships?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  loading: false,
  loadingRecordCounts: false,
  page: 1,
  itemsPerPage: 60,
  showAddButton: false,
  conceptsInSet: () => new Set(),
  selectable: false,
  selected: () => [],
  linkable: true,
  sourceKey: undefined,
  visibleColumnKeys: undefined,
  showRelationships: false,
})

// Resolve a usable source key for detail-view links: explicit prop wins,
// otherwise fall back to the WebAPI store's vocabulary source, then the
// configured default. Without this fallback the row link silently
// disappears when a parent forgets to pass `:source-key`.
const resolvedSourceKey = computed(
  () => props.sourceKey || conceptVocabularyKey(webapiStore),
)

const emit = defineEmits<{
  'update:page': [page: number]
  'update:itemsPerPage': [itemsPerPage: number]
  'update:sortBy': [sortBy: string]
  'update:sortDesc': [sortDesc: boolean]
  'update:selected': [conceptIds: number[]]
  'add-concept': [concept: Concept]
  'remove-concept': [concept: Concept]
  'view-concept': [payload: { conceptId: number; sourceKey: string }]
}>()

// If a parent is listening for `view-concept`, emit and let them handle it
// (e.g., concept set editor renders the detail inline). Otherwise the row's
// real href is allowed to navigate to the canonical concept-detail route.
// Declared emits are consumed before reaching $attrs, so we have to inspect
// the raw vnode props.
function hasViewConceptListener(): boolean {
  const vprops = (instance?.vnode.props ?? {}) as Record<string, unknown>
  return typeof vprops.onViewConcept === 'function'
}

function emitViewConcept(concept: Concept) {
  if (!resolvedSourceKey.value) return
  emit('view-concept', { conceptId: concept.conceptId, sourceKey: resolvedSourceKey.value })
}

// Real deep-link href to the concept detail route (matches the
// `/concept/:sourceKey/:conceptId` route in router/routes.ts) so that
// right-click "open in new tab" / "copy link" / ctrl-click work as expected
// instead of landing on `#` (the app's front page). A plain left-click still
// intercepts navigation and opens the fast in-app detail drawer/panel.
function conceptDetailHref(concept: Concept): string {
  if (!resolvedSourceKey.value) return '#'
  return `#/concept/${encodeURIComponent(resolvedSourceKey.value)}/${concept.conceptId}`
}

function onConceptNameClick(event: MouseEvent, concept: Concept) {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
    return
  }
  if (!hasViewConceptListener()) {
    return
  }
  event.preventDefault()
  emitViewConcept(concept)
}

// ============================================================================
// Table Configuration
// ============================================================================

// Add actions column if showAddButton is true
const headers = computed(() => {
  const baseHeaders = [
    { title: t('columns.conceptId').value, key: 'conceptId', sortable: true, width: '100px' },
    {
      title: t('columns.conceptCode').value,
      key: 'conceptCode',
      sortable: true,
      width: '120px',
    },
    { title: t('columns.conceptName').value, key: 'conceptName', sortable: true },
    {
      title: t('columns.vocabulary').value,
      key: 'vocabularyId',
      sortable: true,
      width: '120px',
    },
    {
      title: t('columns.type').value,
      key: 'standardConcept',
      sortable: true,
      width: '72px',
      align: 'center' as const,
    },
    { title: t('columns.domain').value, key: 'domainId', sortable: true, width: '120px' },
    {
      title: t('columns.class').value,
      key: 'conceptClassId',
      sortable: true,
      width: '150px',
    },
    {
      title: t('columns.validity').value,
      key: 'invalidReason',
      sortable: true,
      width: '100px',
    },
    {
      title: t('columns.rcTooltip').value,
      key: 'recordCount',
      sortable: true,
      width: '100px',
      align: 'end' as const,
    },
    {
      title: t('columns.drcTooltip').value,
      key: 'descendantRecordCount',
      sortable: true,
      width: '100px',
      align: 'end' as const,
    },
    {
      title: t('columns.pcTooltip').value,
      key: 'personCount',
      sortable: true,
      width: '100px',
      align: 'end' as const,
    },
    {
      title: t('columns.dpcTooltip').value,
      key: 'descendantPersonCount',
      sortable: true,
      width: '100px',
      align: 'end' as const,
    },
  ]

  if (props.showRelationships) {
    const nameIndex = baseHeaders.findIndex(h => h.key === 'conceptName')
    baseHeaders.splice(nameIndex + 1, 0, {
      title: t('cs.conceptSet.recommend.relationship').value,
      key: 'relationships',
      sortable: false,
      width: '200px',
    })
  }

  const requiredColumnKeys = new Set(['conceptId', 'conceptName', 'relationships'])
  const availableHeaders = withoutDisabledPersonCounts(baseHeaders)
  let result = props.visibleColumnKeys === undefined
    ? availableHeaders
    : availableHeaders.filter(header =>
      requiredColumnKeys.has(header.key) || props.visibleColumnKeys!.includes(header.key)
    )

  if (props.showAddButton) {
    result = [{ title: '', key: 'actions', sortable: false, width: '100px' }, ...result]
  }

  if (props.selectable) {
    result = [{ title: '', key: 'select', sortable: false, width: '48px' }, ...result]
  }

  return result
})

function uniqueRelationships(concept: Concept): string[] {
  return [...new Set(concept.relationships ?? [])].sort()
}

// ============================================================================
// Computed
// ============================================================================

const totalPages = computed(() => {
  return Math.ceil(props.totalItems / props.itemsPerPage)
})

// The itemsPerPage prop can arrive set to a value outside the standard
// menu (e.g. the concept-search store defaults to 25, not one of
// 60/120/240): without folding it in, the select showed "25" as selected
// text while its own <option> list never contained 25, so reopening the
// menu could never re-select the value already in effect.
const itemsPerPageOptions = computed(() => {
  const options = new Set([60, 120, 240, props.itemsPerPage])
  return [...options].sort((a, b) => a - b)
})

const selectedSet = computed(() => new Set(props.selected))

const visibleIds = computed(() => props.concepts.map(c => c.conceptId))

const allVisibleSelected = computed(() => {
  if (visibleIds.value.length === 0) return false
  return visibleIds.value.every(id => selectedSet.value.has(id))
})

const someVisibleSelected = computed(() => {
  return visibleIds.value.some(id => selectedSet.value.has(id))
})

function rowProps({ item }: { item: Concept }): { class: Record<string, boolean> } {
  return {
    class: {
      'concept-table__row--in-set': props.conceptsInSet.has(item.conceptId),
      'concept-table__row--selected': selectedSet.value.has(item.conceptId),
    },
  }
}

function isSelected(conceptId: number): boolean {
  return selectedSet.value.has(conceptId)
}

function onToggleRow(conceptId: number, value: boolean | null): void {
  const next = new Set(selectedSet.value)
  if (value) {
    next.add(conceptId)
  } else {
    next.delete(conceptId)
  }
  emit('update:selected', Array.from(next))
}

function onToggleSelectAll(value: boolean | null): void {
  const next = new Set(selectedSet.value)
  if (value) {
    for (const id of visibleIds.value) next.add(id)
  } else {
    for (const id of visibleIds.value) next.delete(id)
  }
  emit('update:selected', Array.from(next))
}

const pageRangeText = computed(() => {
  if (props.totalItems === 0) return '0-0 of 0'
  const start = (props.page - 1) * props.itemsPerPage + 1
  const end = Math.min(props.page * props.itemsPerPage, props.totalItems)
  return `${start}-${end} of ${props.totalItems}`
})

// ============================================================================
// Methods
// ============================================================================

function getConceptTypeColor(concept: Concept): string {
  if (concept.standardConcept === 'S') return 'primary'
  if (concept.standardConcept === 'C') return 'info'
  return 'default'
}

function getConceptTypeLabel(concept: Concept): string {
  if (concept.standardConcept === 'S') return t('search.standard').value
  if (concept.standardConcept === 'C') return t('search.classification').value
  return t('search.nonStandard').value
}

function getConceptTypeCode(concept: Concept): string {
  if (concept.standardConcept === 'S') return 'S'
  if (concept.standardConcept === 'C') return 'C'
  return 'NS'
}

function onPageChange(newPage: number) {
  emit('update:page', newPage)
}

function onItemsPerPageChange(newItemsPerPage: number) {
  emit('update:itemsPerPage', newItemsPerPage)
  // Reset to first page when changing items per page
  emit('update:page', 1)
}

function onAddConcept(concept: Concept) {
  emit('add-concept', concept)
}

function onRemoveConcept(concept: Concept) {
  emit('remove-concept', concept)
}

function formatCount(count: number | undefined): string {
  if (count === undefined || count === null) {
    return '-'
  }
  return count.toLocaleString()
}
</script>

<style scoped>
.concept-table {
  width: 100%;
}

.gap-2 {
  gap: 8px;
}

.concept-table__table :deep(tbody > tr > td) {
  transition: background-color 80ms ease-out;
}

/* Hover is a gradient layer so it stacks on top of the in-set/selected tint
   instead of replacing it; all three states stay distinguishable at once. */
.concept-table__table :deep(tbody > tr:hover > td) {
  background-image: linear-gradient(
    rgba(var(--v-theme-on-surface), 0.07),
    rgba(var(--v-theme-on-surface), 0.07)
  );
}

.concept-table__table :deep(tbody > tr.concept-table__row--in-set > td) {
  background-color: rgba(var(--v-theme-success), 0.1);
}

.concept-table__table :deep(tbody > tr.concept-table__row--in-set > td:first-child) {
  box-shadow: inset 3px 0 0 rgb(var(--v-theme-success));
}

.concept-table__table :deep(tbody > tr.concept-table__row--selected > td) {
  background-color: rgba(var(--v-theme-primary), 0.1);
}

.concept-table__relationships {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  padding: 4px 0;
}

.concept-name {
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.concept-name-link {
  color: rgb(var(--v-theme-primary));
  text-decoration: none;
}
.concept-name-link:hover {
  text-decoration: underline;
}
</style>
