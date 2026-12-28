<template>
  <AtlasCard padding="md">
    <div class="section-header">
      <div class="section-header__title-row">
        <span class="text-eyebrow">{{ tv('components.profileEventsTable.eyebrow') }}</span>
        <span class="section-header__rule" />
        <h2 class="section-title">
          {{ tv('profiles.events') }}
        </h2>
      </div>
      <div class="section-header__actions">
        <TableExport
          :data="exportRows"
          :headers="exportHeaders"
          :filename="exportFilename"
          data-test="profile-events-export"
        />
        <AtlasTextField
          :model-value="store.textFilter"
          :label="tv('profiles.searchEvents')"
          hide-details
          clearable
          data-test="profile-search"
          style="min-width: 220px; max-width: 280px"
          @update:model-value="(v: string | number) => store.setTextFilter(String(v ?? ''))"
        />
      </div>
    </div>
    <div
      class="profile-events-table section-body"
      data-test="profile-events-table"
    >
      <AtlasDataTable
        v-model:sort-by="sortBy"
        :headers="headers"
        :items="store.filteredRecords"
        :items-per-page="25"
        data-test="profile-table"
      >
        <template #item.endDay="{ item }">
          {{ item.endDay ?? '—' }}
        </template>
      </AtlasDataTable>
    </div>
  </AtlasCard>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useProfileStore } from '@/stores/profile'
import { useI18n } from '@/composables/useI18n'
import { AtlasCard, AtlasDataTable, AtlasTextField } from '@/components/ui'
import TableExport from '@/components/reports/tables/TableExport.vue'
import type { PersonRecord } from '@/models/profile.types'

const store = useProfileStore()
const { tv } = useI18n()

const headers = [
  { title: tv('columns.conceptId'), key: 'conceptId' },
  { title: tv('columns.conceptName'), key: 'conceptName' },
  { title: tv('columns.domain'), key: 'domain' },
  { title: tv('columns.startDay'), key: 'startDay' },
  { title: tv('columns.endDay'), key: 'endDay' },
]

type SortItem = { key: string; order?: 'asc' | 'desc' }

// Events read as a history, so the table opens in start-day order. Clicking a
// header still re-sorts it.
const sortBy = ref<SortItem[]>([{ key: 'startDay', order: 'asc' }])

const exportHeaders = headers.map(h => ({ key: h.key, title: h.title }))

function compareValues(a: unknown, b: unknown): number {
  if (a == null && b == null) return 0
  if (a == null) return 1
  if (b == null) return -1
  if (typeof a === 'number' && typeof b === 'number') return a - b
  return String(a).localeCompare(String(b))
}

// Copy and CSV hold what the table shows: the filtered events, in its order.
const exportRows = computed(() => {
  const rows = [...store.filteredRecords] as PersonRecord[]
  const sort = sortBy.value[0]
  if (sort?.order) {
    const key = sort.key as keyof PersonRecord
    const direction = sort.order === 'desc' ? -1 : 1
    rows.sort((a, b) => direction * compareValues(a[key], b[key]))
  }
  return rows as unknown as Array<Record<string, unknown>>
})

const exportFilename = computed(() =>
  store.personId !== null
    ? `person-${store.sourceKey ?? 'source'}-${store.personId}-events`
    : 'person-events'
)
</script>

<style scoped>
.section-header {
  display: flex;
  align-items: center;
  gap: 16px;
  margin-bottom: 12px;
}
.section-header__title-row {
  display: flex;
  align-items: center;
  gap: 10px;
}
.section-header__rule {
  width: 28px;
  height: 2px;
  background-color: rgb(var(--v-theme-orange));
  border-radius: 2px;
}
.section-title {
  font-size: 16px;
  font-weight: 600;
  line-height: 1.2;
  margin: 0;
}
.section-header__actions {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 8px;
}
</style>
