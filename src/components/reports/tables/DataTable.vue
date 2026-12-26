<!--
  DataTable Component - Vuetify data table wrapper with pagination, sorting, search, and export
-->
<template>
  <div class="data-table-container">
    <!-- Toolbar -->
    <v-card-text class="d-flex align-center justify-space-between px-0 pb-2">
      <!-- Search -->
      <AtlasTextField
        v-if="searchable"
        v-model="searchQuery"
        variant="outlined"
        :label="tv('common.search')"
        prepend-icon="mdi-magnify"
        hide-details
        clearable
        :style="{ maxWidth: '400px' }"
      />

      <AtlasSpacer v-if="searchable" />

      <!-- Actions -->
      <div class="d-flex gap-2">
        <!-- Column visibility toggle -->
        <AtlasMenu
          v-if="showColumnToggle"
          location="bottom end"
        >
          <template #activator="{ props: menuProps }">
            <AtlasButton
              v-bind="menuProps"
              variant="secondary"
              icon="mdi-view-column"
              size="sm"
            >
              {{ t('datatable.language.buttons.changeColumns') }}
            </AtlasButton>
          </template>
          <AtlasList>
            <AtlasListItem
              v-for="header in headers"
              :key="header.key"
              @click="toggleColumn(header.key)"
            >
              <template #prepend>
                <AtlasCheckbox
                  standalone
                  :model-value="!hiddenColumns.has(header.key)"
                  hide-details
                />
              </template>
              <v-list-item-title>
                {{ header.title }}
              </v-list-item-title>
            </AtlasListItem>
          </AtlasList>
        </AtlasMenu>

        <!-- TableExport component -->
        <TableExport
          v-if="showCopyButton || showExportButton"
          :data="exportData"
          :headers="visibleHeaders"
          :filename="exportFilename"
        />
      </div>
    </v-card-text>

    <!-- Data table -->
    <AtlasDataTable
      :headers="visibleHeaders as never"
      :items="filteredItems"
      :loading="loading"
      :items-per-page="itemsPerPage"
      :items-per-page-options="itemsPerPageOptions"
      :search="debouncedSearchQuery"
      :custom-filter="customFilter"
      class="elevation-0"
    >
      <!-- Loading slot -->
      <template #loading>
        <AtlasSkeleton type="table-row@10" />
      </template>

      <!-- No data slot -->
      <template #no-data>
        <AtlasAlert
          severity="info"
          class="ma-4"
        >
          {{ t('common.noData') }}
        </AtlasAlert>
      </template>

      <!-- Custom cell formatting -->
      <template
        v-for="header in visibleHeaders"
        :key="header.key"
        #[`item.${header.key}`]="{ item }"
      >
        <slot
          :name="`item.${header.key}`"
          :item="item"
          :value="item[header.key]"
        >
          {{ formatCell(item[header.key], header) }}
        </slot>
      </template>
    </AtlasDataTable>
  </div>
</template>

<script setup lang="ts">
import { AtlasCheckbox, AtlasAlert, AtlasButton, AtlasDataTable, AtlasList, AtlasListItem, AtlasMenu, AtlasSkeleton, AtlasSpacer, AtlasTextField } from '@/components/ui'
import { ref, computed, watch } from 'vue'
import { useI18n } from '@/composables/useI18n'
import type { TableHeader, TableRow } from '@/models/report.types'
import TableExport from './TableExport.vue'
import { matchesTerms } from '@/utils/list-filters'

/**
 * i18n
 */
const { t, tv } = useI18n()

/**
 * Props
 */
const props = withDefaults(
  defineProps<{
    headers: TableHeader[]
    items: TableRow[]
    loading?: boolean
    searchable?: boolean
    showColumnToggle?: boolean
    showCopyButton?: boolean
    showExportButton?: boolean
    exportFilename?: string
  }>(),
  {
    loading: false,
    searchable: true,
    showColumnToggle: true,
    showCopyButton: true,
    showExportButton: true,
    exportFilename: 'data-export',
  }
)

/**
 * State
 */
const searchQuery = ref('')
const debouncedSearchQuery = ref('')
const hiddenColumns = ref<Set<string>>(new Set())
const itemsPerPage = ref(25)

/**
 * Debounce search input (300ms delay)
 */
let searchDebounceTimer: ReturnType<typeof setTimeout> | null = null

watch(searchQuery, newValue => {
  if (searchDebounceTimer) {
    clearTimeout(searchDebounceTimer)
  }

  searchDebounceTimer = setTimeout(() => {
    debouncedSearchQuery.value = newValue
  }, 300)
})

/**
 * Items per page options
 */
const itemsPerPageOptions = [
  { value: 10, title: '10' },
  { value: 25, title: '25' },
  { value: 50, title: '50' },
  { value: 100, title: '100' },
  { value: -1, title: tv('datatable.language.all') },
]

/**
 * Visible headers (excluding hidden columns)
 */
const visibleHeaders = computed(() => {
  return props.headers.filter(h => !hiddenColumns.value.has(h.key))
})

/**
 * Filtered items using debounced search query
 */
const filteredItems = computed(() => {
  if (!debouncedSearchQuery.value) return props.items

  const query = debouncedSearchQuery.value
  return props.items.filter(item => {
    return matchesTerms(
      visibleHeaders.value.map(header => {
        const value = item[header.key]
        return value == null ? null : String(value)
      }),
      query
    )
  })
})

/**
 * Export data formatted for TableExport component
 */
const exportData = computed(() => {
  return filteredItems.value.map(item => {
    const row: Record<string, unknown> = {}
    visibleHeaders.value.forEach(header => {
      row[header.key] = item[header.key]
    })
    return row
  })
})

/**
 * Custom filter function for search
 */
function customFilter(_value: string, query: string, item?: { raw: TableRow }) {
  if (!query) return true

  return matchesTerms(
    visibleHeaders.value.map(header => {
      const cellValue = item?.raw?.[header.key]
      return cellValue == null ? null : String(cellValue)
    }),
    query
  )
}

/**
 * Toggle column visibility
 */
function toggleColumn(key: string) {
  if (hiddenColumns.value.has(key)) {
    hiddenColumns.value.delete(key)
  } else {
    hiddenColumns.value.add(key)
  }
  // Force reactivity
  hiddenColumns.value = new Set(hiddenColumns.value)
}

/**
 * Format cell value
 */
function formatCell(value: unknown, header: TableHeader) {
  if (value == null) return '-'

  // Format numbers with thousands separator (but not IDs)
  if (typeof value === 'number' && !header.key.toLowerCase().includes('id')) {
    if (header.key.includes('percent') || header.key.includes('prevalence')) {
      return `${value.toFixed(1)}%`
    }
    return value.toLocaleString()
  }

  return value
}
</script>

<style scoped>
.data-table-container {
  width: 100%;
}

.gap-2 {
  gap: 0.5rem;
}
</style>
