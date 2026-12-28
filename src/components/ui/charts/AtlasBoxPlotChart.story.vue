<script setup lang="ts">
import Chart from './AtlasBoxPlotChart.vue'
const data = [{ category: 'Age', min: 0, p10: 5, p25: 20, median: 40, p75: 60, p90: 80, max: 95 }]
const byGender = [
  { category: 'FEMALE', min: 0, p10: 8, p25: 24, median: 45, p75: 63, p90: 81, max: 98 },
  { category: 'MALE', min: 0, p10: 6, p25: 21, median: 41, p75: 59, p90: 78, max: 96 },
]
</script>

<template>
  <Story
    title="Charts/AtlasBoxPlotChart"
    group="charts"
  >
    <Variant title="default">
      <Chart :data="data" />
    </Variant>
    <Variant title="by gender">
      <Chart
        :data="byGender"
        color-by-category
      />
    </Variant>
  </Story>
</template>
