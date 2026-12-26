import { describe, expect, it, vi } from 'vitest'
import { mount, type VueWrapper } from '@vue/test-utils'
import { createPinia } from 'pinia'
import AtlasTreemapChart from '@/components/ui/charts/AtlasTreemapChart.vue'
import AtlasPieChart from '@/components/ui/charts/AtlasPieChart.vue'
import AtlasBarChart from '@/components/ui/charts/AtlasBarChart.vue'

function chartOptions() {
  const setOption = vi.fn()
  const global = {
    plugins: [createPinia()],
    components: {
      VChart: {
        name: 'VChart',
        props: ['option'],
        emits: ['click'],
        template: '<div />',
        methods: { setOption },
      },
    },
    stubs: {
      AtlasSkeleton: true,
      ChartExport: { name: 'ChartExport', template: '<div />' },
    },
  }
  return { global, setOption }
}

async function checkExportAndLoading(wrapper: VueWrapper) {
  const controls = wrapper.getComponent({ name: 'ChartExport' })
  const error = new Error('Image unavailable')
  controls.vm.$emit('export-success', 'png', 'report.png')
  controls.vm.$emit('export-error', 'svg', error)
  expect(wrapper.emitted('export-success')).toEqual([['png', 'report.png']])
  expect(wrapper.emitted('export-error')).toEqual([['svg', error]])
  await wrapper.setProps({ loading: true })
  expect(wrapper.findComponent({ name: 'ChartExport' }).exists()).toBe(false)
  expect(wrapper.findComponent({ name: 'VChart' }).exists()).toBe(false)
}

describe('Report chart updates', () => {
  it('replaces bar data after a filter change', async () => {
    const { global, setOption } = chartOptions()
    const wrapper = mount(AtlasBarChart, { global, props: { data: { categories: [], values: [] } } })
    await wrapper.setProps({ data: { categories: ['Visit'], values: [14] } })
    expect(setOption).toHaveBeenCalledWith(wrapper.getComponent({ name: 'VChart' }).props('option'), true)
    expect(setOption.mock.calls[0]?.[0].series[0].data).toEqual([14])
    await checkExportAndLoading(wrapper)
    wrapper.unmount()
  })

  it('replaces pie slices and skips chart updates while loading', async () => {
    const { global, setOption } = chartOptions()
    const wrapper = mount(AtlasPieChart, { global, props: { data: [] } })
    await wrapper.setProps({ data: [{ name: 'Outpatient', value: 25 }] })
    expect(setOption.mock.calls[0]?.[0].series[0].data).toMatchObject([{ name: 'Outpatient', value: 25 }])
    await checkExportAndLoading(wrapper)
    await wrapper.setProps({ data: [] })
    expect(setOption).toHaveBeenCalledOnce()
    wrapper.unmount()
  })

  it('reserves parent clicks for zoom and emits drilldown only for concept leaves', async () => {
    const { global, setOption } = chartOptions()
    const wrapper = mount(AtlasTreemapChart, { global, props: { data: [], enableZoom: false } })
    const leaf = { conceptId: 8, name: 'Example', conceptPath: 'Root||Example', value: 3 }
    const root = { conceptId: 7, name: 'Root', value: 3, children: [leaf] }
    await wrapper.setProps({ data: [root] })
    expect(setOption.mock.calls[0]?.[0].series[0].roam).toBe(false)
    const chart = wrapper.getComponent({ name: 'VChart' })
    chart.vm.$emit('click', {})
    chart.vm.$emit('click', { data: root })
    chart.vm.$emit('click', { data: { name: 'Other', value: 2 } })
    expect(wrapper.emitted('node-click')).toBeUndefined()
    chart.vm.$emit('click', { data: leaf })
    chart.vm.$emit('click', { data: { conceptId: 0, children: [] } })
    expect(wrapper.emitted('node-click')).toEqual([[8, 'Example', 'Root||Example'], [0, '', '']])
    await checkExportAndLoading(wrapper)
    wrapper.unmount()
  })
})
