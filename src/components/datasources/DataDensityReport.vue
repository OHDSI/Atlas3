<template>
  <div class="data-density-report">
    <AtlasRow>
      <AtlasCol cols="12">
        <ChartSection :title="t('dataSources.datadensityReport.totalRows').value">
          <MultiLineChart
            :data="data.totalRecords"
            :x-axis-label="t('dataSources.observationPeriodReport.date').value"
            :y-axis-label="t('dataSources.charts.records').value"
            :height="350"
          />
        </ChartSection>
      </AtlasCol>
    </AtlasRow>

    <AtlasRow>
      <AtlasCol cols="12">
        <ChartSection
          :title="t('dataSources.datadensityReport.recordsPerPerson').value"
        >
          <MultiLineChart
            :data="data.recordsPerPerson"
            :x-axis-label="t('dataSources.observationPeriodReport.date').value"
            :y-axis-label="t('dataSources.datadensityReport.recordsPerPerson').value"
            :height="350"
          />
        </ChartSection>
      </AtlasCol>
    </AtlasRow>

    <AtlasRow v-if="data.conceptsPerPerson && data.conceptsPerPerson.length > 0">
      <AtlasCol cols="12">
        <ChartSection
          :title="t('dataSources.datadensityReport.conceptsPerPerson').value"
        >
          <BoxPlotChart
            :data="data.conceptsPerPerson"
            :y-axis-label="t('dataSources.charts.distinctConcepts').value"
            :height="350"
            data-testid="concepts-per-person-chart"
          />
        </ChartSection>
      </AtlasCol>
    </AtlasRow>
  </div>
</template>

<script setup lang="ts">
import { AtlasCol, AtlasRow } from '@/components/ui'
import { useI18n } from '@/composables/useI18n'
import type { DataDensityReport as DataDensityReportData } from '@/models/datasource.types'
import ChartSection from '@/components/datasources/shared/ChartSection.vue'
import MultiLineChart from '@/components/datasources/charts/MultiLineChart.vue'
import BoxPlotChart from '@/components/ui/charts/AtlasBoxPlotChart.vue'

const { t } = useI18n()

defineProps<{
  data: DataDensityReportData
}>()
</script>

<style scoped>
.data-density-report {
  width: 100%;
}
</style>
