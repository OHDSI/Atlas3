<template>
  <!-- The list already owns its sorted page. Supply the total to the same
       footer AtlasDataTable uses without rendering another table. -->
  <VDataIterator
    :items-length="totalItems"
    :page="page"
    :items-per-page="itemsPerPage"
    @update:page="$emit('update:page', $event)"
    @update:items-per-page="$emit('update:itemsPerPage', $event)"
  >
    <template #footer>
      <VDataTableFooter :items-per-page-text="t('datatable.itemsPerPage').value" />
    </template>
  </VDataIterator>
</template>

<script setup lang="ts">
import { VDataIterator, VDataTableFooter } from 'vuetify/components'
import { useI18n } from '@/composables/useI18n'

defineProps<{ page: number; itemsPerPage: number; totalItems: number }>()
defineEmits<{
  'update:page': [page: number]
  'update:itemsPerPage': [size: number]
}>()

const { t } = useI18n()
</script>
