<template>
  <div class="cohort-filters">
    <!-- Quiet, modern filter bar:
         - search input always visible (most-used)
         - "Filters" button opens a wide menu with the rest
         - active filter values render as removable chips on the bar -->
    <div class="cohort-filters__bar">
      <AtlasTextField
        v-model="localFilters.searchQuery"
        :placeholder="searchLabel"
        prepend-icon="mdi-magnify"
        clearable
        variant="outlined"
        hide-details
        class="cohort-filters__search"
      />

      <AtlasMenu
        v-model="filtersMenuOpen"
        :close-on-content-click="false"
        location="bottom end"
        offset="8"
      >
        <template #activator="{ props: activatorProps }">
          <AtlasButton
            v-bind="activatorProps"
            variant="secondary"
            icon="mdi-filter-variant"
            class="cohort-filters__menu-btn"
          >
            {{ filtersLabel }}
            <AtlasChip
              v-if="activeFilterCount > 0"
              size="sm"
              variant="flat"
              tone="primary"
              class="cohort-filters__menu-count"
            >
              {{ activeFilterCount }}
            </AtlasChip>
          </AtlasButton>
        </template>

        <AtlasCard
          padding="none"
          class="cohort-filters__menu-card"
        >
          <div class="cohort-filters__menu-header">
            <span class="text-eyebrow">{{ filtersLabel }}</span>
            <AtlasSpacer />
            <AtlasButton
              :disabled="activeFilterCount === 0"
              variant="ghost"
              size="sm"
              @click="handleClearAll"
            >
              {{ clearAllLabel }}
            </AtlasButton>
          </div>

          <div class="cohort-filters__menu-body">
            <AtlasAutocomplete
              v-model="localFilters.selectedTags"
              :items="availableTags"
              :label="tagsLabel"
              prepend-inner-icon="mdi-tag-multiple-outline"
              chips
              closable-chips
              multiple
              clearable
              variant="outlined"
              hide-details
            />

            <AtlasAutocomplete
              v-model="localFilters.author"
              :items="availableAuthors"
              :label="authorLabel"
              prepend-inner-icon="mdi-account-outline"
              clearable
              variant="outlined"
              hide-details
            />

            <div class="cohort-filters__menu-section-label">
              {{ createdLabel }}
            </div>
            <div class="cohort-filters__date-range">
              <AtlasDatePicker
                v-model="localFilters.createdDateRange.from"
                :locale="locale"
                :label="fromLabel"
                :title="createdFromLabel"
              />

              <AtlasDatePicker
                v-model="localFilters.createdDateRange.to"
                :locale="locale"
                :label="toLabel"
                :title="createdToLabel"
              />
            </div>

            <div class="cohort-filters__menu-section-label">
              {{ modifiedLabel }}
            </div>
            <div class="cohort-filters__date-range">
              <AtlasDatePicker
                v-model="localFilters.modifiedDateRange.from"
                :locale="locale"
                :label="fromLabel"
                :title="modifiedFromLabel"
              />

              <AtlasDatePicker
                v-model="localFilters.modifiedDateRange.to"
                :locale="locale"
                :label="toLabel"
                :title="modifiedToLabel"
              />
            </div>
          </div>
        </AtlasCard>
      </AtlasMenu>

      <div
        v-if="$slots.actions"
        class="cohort-filters__actions"
      >
        <slot name="actions" />
      </div>
    </div>

    <!-- Active filter chips (shown below the bar so they don't crowd it). -->
    <div
      v-if="hasNonSearchFilters"
      class="cohort-filters__active"
    >
      <AtlasChip
        v-for="tag in localFilters.selectedTags"
        :key="`tag-${tag}`"
        size="sm"
        closable
        @close="removeTag(tag)"
      >
        {{ tagsLabel }}: {{ tag }}
      </AtlasChip>
      <AtlasChip
        v-if="localFilters.author"
        size="sm"
        closable
        @close="localFilters.author = ''"
      >
        {{ authorLabel }}: {{ localFilters.author }}
      </AtlasChip>
      <AtlasChip
        v-if="localFilters.createdDateRange.from"
        size="sm"
        closable
        @close="localFilters.createdDateRange.from = undefined"
      >
        {{ createdFromLabel }}: {{ formatDateForDisplay(localFilters.createdDateRange.from) }}
      </AtlasChip>
      <AtlasChip
        v-if="localFilters.createdDateRange.to"
        size="sm"
        closable
        @close="localFilters.createdDateRange.to = undefined"
      >
        {{ createdToLabel }}: {{ formatDateForDisplay(localFilters.createdDateRange.to) }}
      </AtlasChip>
      <AtlasChip
        v-if="localFilters.modifiedDateRange.from"
        size="sm"
        closable
        @close="localFilters.modifiedDateRange.from = undefined"
      >
        {{ modifiedFromLabel }}: {{ formatDateForDisplay(localFilters.modifiedDateRange.from) }}
      </AtlasChip>
      <AtlasChip
        v-if="localFilters.modifiedDateRange.to"
        size="sm"
        closable
        @close="localFilters.modifiedDateRange.to = undefined"
      >
        {{ modifiedToLabel }}: {{ formatDateForDisplay(localFilters.modifiedDateRange.to) }}
      </AtlasChip>
      <AtlasButton
        v-if="activeFilterCount > 0"
        variant="ghost"
        size="sm"
        icon="mdi-close"
        @click="handleClearAll"
      >
        {{ clearAllLabel }}
      </AtlasButton>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, nextTick } from 'vue'
import { formatPickerDate } from '@/components/ui/formatPickerDate'
import { useI18n } from '@/composables/useI18n'
import type { FilterState } from '@/composables/useCohorts'
import { AtlasButton, AtlasAutocomplete, AtlasCard, AtlasChip, AtlasDatePicker, AtlasMenu, AtlasSpacer, AtlasTextField } from '@/components/ui'

interface Props {
  filters: FilterState
  availableTags: string[]
  availableAuthors: string[]
  activeFilterCount: number
}

interface Emits {
  (e: 'update:filters', filters: FilterState): void
  (e: 'clear'): void
}

const props = defineProps<Props>()
const emit = defineEmits<Emits>()
const { t, locale } = useI18n()

const filtersLabel = t('common.filters')
const searchLabel = t('cohortDefinitions.searchPlaceholder')
const tagsLabel = t('common.tags')
const authorLabel = t('columns.author')
const createdLabel = t('columns.created')
const modifiedLabel = t('columns.modified')
const fromLabel = t('common.from')
const toLabel = t('common.to')
const createdFromLabel = t('common.createdFrom')
const createdToLabel = t('common.createdTo')
const modifiedFromLabel = t('common.modifiedFrom')
const modifiedToLabel = t('common.modifiedTo')
const clearAllLabel = t('search.clearAllSelections')

const filtersMenuOpen = ref(false)
// Nested edits must not trigger the prop watcher and suppress update:filters.
function copyFilters(filters: FilterState): FilterState {
  return {
    ...filters,
    selectedTags: [...filters.selectedTags],
    createdDateRange: { ...filters.createdDateRange },
    modifiedDateRange: { ...filters.modifiedDateRange },
  }
}

const localFilters = ref(copyFilters(props.filters))

// Search is shown directly in the bar — only render the active-chip
// row for the rest, so the search query doesn't appear twice.
const hasNonSearchFilters = computed(
  () =>
    localFilters.value.selectedTags.length > 0 ||
    !!localFilters.value.author ||
    !!localFilters.value.createdDateRange.from ||
    !!localFilters.value.createdDateRange.to ||
    !!localFilters.value.modifiedDateRange.from ||
    !!localFilters.value.modifiedDateRange.to
)

let isInternalUpdate = false

watch(
  () => props.filters,
  async newFilters => {
    isInternalUpdate = true
    localFilters.value = copyFilters(newFilters)
    await nextTick()
    isInternalUpdate = false
  },
  { deep: true }
)

watch(
  localFilters,
  newFilters => {
    if (isInternalUpdate) return
    // clearing the author field sets it to null; the stores expect a string
    emit('update:filters', { ...newFilters, author: newFilters.author ?? '' })
  },
  { deep: true }
)

function formatDateForDisplay(date: Date | undefined) {
  return formatPickerDate(date, locale.value)
}

function handleClearAll() {
  emit('clear')
}

function removeTag(tag: string) {
  const index = localFilters.value.selectedTags.indexOf(tag)
  if (index > -1) {
    localFilters.value.selectedTags.splice(index, 1)
  }
}
</script>

<style scoped>
.cohort-filters {
  width: 100%;
}

.cohort-filters__bar {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}

.cohort-filters__search {
  flex: 1 1 320px;
  max-width: 480px;
}

.cohort-filters__menu-btn {
  flex-shrink: 0;
}

.cohort-filters__actions {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-inline-start: auto;
}

.cohort-filters__menu-count {
  margin-inline-start: 8px;
  height: 18px !important;
  font-size: 11px !important;
}

.cohort-filters__menu-card {
  width: 420px;
  max-width: 90vw;
}

.cohort-filters__menu-header {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 16px;
  border-bottom: 1px solid rgb(var(--v-theme-outline-variant, 224, 224, 224));
}

.cohort-filters__menu-body {
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.cohort-filters__menu-section-label {
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: rgb(var(--v-theme-on-surface-variant));
  margin: 4px 0 -4px;
}

.cohort-filters__date-range {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}

.cohort-filters__active {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 12px;
}

@media (max-width: 600px) {
  .cohort-filters__date-range {
    grid-template-columns: 1fr;
  }
  .cohort-filters__menu-card {
    width: 320px;
  }
}
</style>
