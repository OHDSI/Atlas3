<script setup lang="ts">
import Chart from './AtlasTrellisChart.vue'
const data = { categories: ['2018', '2019', '2020'], series: [{ name: 'M', category: 'M', data: [{ x: 2018, y: 3 }, { x: 2019, y: 5 }, { x: 2020, y: 4 }] }] }

// Achilles prevalence by gender, age decile and year. FEMALE arrives first in
// some panels and MALE in others; each gender keeps one colour throughout.
const years = [2016, 2017, 2018, 2019, 2020]
const deciles = ['0-9', '10-19', '20-29', '30-39', '40-49']
const byGender = {
  categories: deciles,
  series: deciles.flatMap((decile, d) => {
    const female = { name: 'FEMALE', category: decile, data: years.map((x, i) => ({ x, y: 2 + d * 1.5 + i * 0.4 })) }
    const male = { name: 'MALE', category: decile, data: years.map((x, i) => ({ x, y: 1 + d * 1.2 + i * 0.3 })) }
    return d % 2 === 0 ? [female, male] : [male, female]
  }),
}
</script>

<template>
  <Story
    title="Charts/AtlasTrellisChart"
    group="charts"
  >
    <Variant title="default">
      <Chart :data="data" />
    </Variant>
    <Variant title="by gender">
      <Chart :data="byGender" />
    </Variant>
  </Story>
</template>
