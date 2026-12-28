import { afterEach, describe, it, expect } from 'vitest'
import { shallowMount } from '@vue/test-utils'
import { init, setPlatformAPI, type EChartsOption } from 'echarts'
import type { Component } from 'vue'
import {
  boxPlotChartOptions,
  dashboardAgeBarOptions,
  dashboardCumulativeLineOptions,
  dashboardObservationMonthLineOptions,
  defaultBarChartOptions,
  defaultLineChartOptions,
  multiLineChartOptions,
  setChartPalette,
} from '@/ui/chart-config'
import AtlasBarChart from '@/components/ui/charts/AtlasBarChart.vue'
import AtlasBoxPlotChart from '@/components/ui/charts/AtlasBoxPlotChart.vue'
import MultiLineChart from '@/components/datasources/charts/MultiLineChart.vue'

const labels = { xAxisLabel: 'Years', yAxisLabel: 'People' }
const line = { categories: ['1'], xValues: [1], monthCodes: [202001], series: [{ name: 's', data: [1] }] }
const bar = { categories: ['2020'], values: [1] }
const box = { category: 'M', min: 0, p10: 1, p25: 2, median: 3, p75: 4, p90: 5, max: 6 }

// jsdom has no canvas to measure text with.
setPlatformAPI({ measureText: text => ({ width: text.length * 7 }) })

/** Renders the chart and returns where each text was actually drawn. */
function drawnTexts(options: EChartsOption, width: number, height: number) {
  const chart = init(null, undefined, { renderer: 'svg', ssr: true, width, height })
  chart.setOption({ ...options, animation: false })
  const texts = chart.getZr().storage.getDisplayList(true).flatMap(element => {
    const text = (element.parent as { style?: { text?: string } } | null)?.style?.text
    if (!text) return []
    const rect = element.getBoundingRect().clone()
    rect.applyTransform(element.getComputedTransform())
    return [{ text, rect }]
  })
  chart.dispose()
  return texts
}

/** Draws each option set over the previous one, as vue-echarts does without `notMerge`. */
function drawnSvg(...updates: EChartsOption[]) {
  const chart = init(null, undefined, { renderer: 'svg', ssr: true, width: 600, height: 400 })
  for (const options of updates) chart.setOption({ ...options, animation: false })
  const svg = chart.renderToSVGString()
  chart.dispose()
  // Generated ids differ between charts.
  return svg.replace(/zr\d+-[\w-]+/g, 'id')
}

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
    ['bar', defaultBarChartOptions({ categories: ['1', '2'], values: [3, 5], ...labels })],
    ['bar with wide tick labels', defaultBarChartOptions({ categories: ['1'], values: [900_000], ...labels })],
    ['multi-line', multiLineChartOptions({ ...line, xAxisType: 'time', ...labels })],
    ['histogram', dashboardAgeBarOptions({ intervalSize: 1, offset: 0, bins: [{ intervalIndex: 0, countValue: 900_000 }] })],
    ['cumulative', dashboardCumulativeLineOptions({ ...line, ...labels })],
    ['observation month', dashboardObservationMonthLineOptions({ ...line, ...labels })],
    ['box plot', boxPlotChartOptions([box])],
  ])('%s: draws the axis titles inside the canvas and clear of other text', (_name, options) => {
    expect(options.yAxis).toMatchObject({ nameLocation: 'middle', nameRotate: 90 })
    const names = [options.xAxis, options.yAxis].flatMap(axis => (axis as { name?: string }).name ?? [])
    for (const [width, height] of [[420, 300], [900, 400]] as const) {
      const texts = drawnTexts(options, width, height)
      const titles = texts.filter(({ text }) => names.includes(text))
      expect(titles.map(({ text }) => text).sort()).toEqual([...names].sort())
      for (const title of titles) {
        const { x, y } = title.rect
        expect(Math.min(x, y), title.text).toBeGreaterThanOrEqual(0)
        expect(x + title.rect.width, title.text).toBeLessThanOrEqual(width)
        expect(y + title.rect.height, title.text).toBeLessThanOrEqual(height)
        const overlapping = texts.filter(other => other !== title && other.rect.intersect(title.rect))
        expect(overlapping.map(({ text }) => text), title.text).toEqual([])
      }
    }
  })

  const percent = { ...line, yAxisFormat: 'percent' as const }
  const counts = { ...line, series: [{ name: 's', data: [5] }] }
  it.each([
    ['bar', defaultBarChartOptions({ ...bar, ...labels }), defaultBarChartOptions(bar)],
    ['line', defaultLineChartOptions({ ...line, ...labels }, 'Title'), defaultLineChartOptions(line)],
    ['multi-line', multiLineChartOptions({ ...line, ...labels }), multiLineChartOptions(line)],
    ['multi-line in percent', multiLineChartOptions(percent), multiLineChartOptions(counts)],
    ['box plot', boxPlotChartOptions([box], 'Title', 'Days'), boxPlotChartOptions([box])],
  ])('%s: looks the same after an update as when drawn fresh', (_name, titled, untitled) => {
    expect(drawnSvg(titled, untitled)).toBe(drawnSvg(untitled))
    expect(drawnSvg(untitled, titled)).toBe(drawnSvg(titled))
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

describe('line chart area tint', () => {
  afterEach(() => setChartPalette({}))

  it.each(['#369', '#369f', '#336699', '#336699ff'])('fades out a %s palette colour', hex => {
    setChartPalette({ chartColors: [hex] })
    for (const options of [defaultLineChartOptions(line), dashboardCumulativeLineOptions(line)]) {
      const stops = drawnSvg(options).match(/<stop[^>]*>/g) ?? []
      expect(stops).toHaveLength(2)
      for (const stop of stops) expect(stop).toContain('stop-color="rgb(51,102,153)"')
      const opacities = stops.map(stop => Number(/stop-opacity="([\d.]+)"/.exec(stop)?.[1]))
      expect(opacities[0]).toBeGreaterThan(opacities[1]!)
      expect(opacities[0]).toBeLessThan(1)
      expect(opacities[1]).toBeGreaterThan(0)
    }
  })
})
