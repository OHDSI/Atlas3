import { describe, it, expect } from 'vitest'
import { shallowMount } from '@vue/test-utils'
import type { Component } from 'vue'
import {
  boxPlotChartOptions,
  dashboardAgeBarOptions,
  dashboardCumulativeLineOptions,
  dashboardObservationMonthLineOptions,
  defaultBarChartOptions,
  multiLineChartOptions,
} from '@/ui/chart-config'
import AtlasBarChart from '@/components/ui/charts/AtlasBarChart.vue'
import AtlasBoxPlotChart from '@/components/ui/charts/AtlasBoxPlotChart.vue'
import MultiLineChart from '@/components/datasources/charts/MultiLineChart.vue'

const labels = { xAxisLabel: 'Years', yAxisLabel: 'People' }
const line = { categories: ['1'], xValues: [1], monthCodes: [202001], series: [{ name: 's', data: [1] }] }
const bar = { categories: ['2020'], values: [1] }
const box = { category: 'M', min: 0, p10: 1, p25: 2, median: 3, p75: 4, p90: 5, max: 6 }

function renderedTitles(component: Component, data: unknown) {
  const wrapper = shallowMount(component, {
    props: { data, ...labels },
    global: { stubs: { 'v-chart': { name: 'VChart', props: ['option'], template: '<div />' } } },
  })
  const { xAxis, yAxis } = wrapper.findComponent({ name: 'VChart' }).props('option')
  return [xAxis.name, yAxis.name]
}

describe('axis titles', () => {
  it.each([
    ['bar', defaultBarChartOptions({ ...bar, ...labels })],
    ['multi-line', multiLineChartOptions({ ...line, ...labels })],
    ['histogram', dashboardAgeBarOptions({ intervalSize: 1, offset: 0, bins: [{ intervalIndex: 0, countValue: 1 }] })],
    ['cumulative', dashboardCumulativeLineOptions({ ...line, ...labels })],
    ['observation month', dashboardObservationMonthLineOptions({ ...line, ...labels })],
    ['box plot', boxPlotChartOptions([box])],
  ])('%s: rotates the y title alongside its axis and keeps it inside the canvas', (_name, options) => {
    expect(options.yAxis).toMatchObject({ nameLocation: 'middle', nameRotate: 90 })
    expect(options.grid).toMatchObject({ outerBoundsMode: 'same' })
    // containLabel would take precedence and ignore the titles again.
    expect(options.grid).not.toHaveProperty('containLabel')
  })

  it('falls back to a generic title for box plots', () => {
    expect(boxPlotChartOptions([box]).yAxis).toMatchObject({ name: 'Value' })
  })

  it('AtlasBoxPlotChart shows the y title passed as a prop', () => {
    expect(renderedTitles(AtlasBoxPlotChart, [box])[1]).toBe('People')
  })

  it.each([
    ['AtlasBarChart', AtlasBarChart, bar],
    ['MultiLineChart', MultiLineChart, line],
  ])('%s shows the titles passed as props, but prefers those in the data', (_name, component, data) => {
    expect(renderedTitles(component, data)).toEqual(['Years', 'People'])
    expect(renderedTitles(component, { ...data, xAxisLabel: 'Days', yAxisLabel: 'Percent' })).toEqual(['Days', 'Percent'])
  })
})
