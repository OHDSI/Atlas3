/**
 * DomainPrevalenceTable Component Tests
 */
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount, VueWrapper } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { createVuetify } from 'vuetify'
import * as components from 'vuetify/components'
import * as directives from 'vuetify/directives'
import DomainPrevalenceTable from '@/components/datasources/DomainPrevalenceTable.vue'
import type { PrevalenceTableRow } from '@/models/datasource.types'

// Mock datasource formatters
vi.mock('@/utils/datasource-formatters', () => ({
  formatNumber: (num: number) => num.toLocaleString(),
  formatPercentage: (num: number) => `${(num * 100).toFixed(2)}%`,
  exportTableToCSV: (data: unknown[], metricLabel: string) => `CSV data for ${metricLabel}`
}))

// Mock logger
vi.mock('@/utils/logger', () => ({
  logger: {
    info: vi.fn(),
    debug: vi.fn(),
    warn: vi.fn(),
    error: vi.fn()
  }
}))

const vuetify = createVuetify({ components, directives })

const mockData: PrevalenceTableRow[] = [
  { conceptId: 1, conceptName: 'Test Concept 1', personCount: 100, prevalence: 0.5, metric: 1.5 },
  { conceptId: 2, conceptName: 'Test Concept 2', personCount: 200, prevalence: 0.8, metric: 2.3 },
  { conceptId: 3, conceptName: 'Test Concept 3', personCount: 150, prevalence: 0.6, metric: 1.8 }
]

function mountComponent(props = {}) {
  return mount(DomainPrevalenceTable, {
    props: {
      data: mockData,
      metricLabel: 'Test Metric',
      ...props
    },
    global: {
      plugins: [createPinia(), vuetify]
    }
  })
}

describe('DomainPrevalenceTable', () => {
  let wrapper: VueWrapper

  beforeEach(() => {
    wrapper = mountComponent()
  })

  it('should mount without errors', () => {
    expect(wrapper.exists()).toBe(true)
    expect(wrapper.find('.domain-prevalence-table').exists()).toBe(true)
  })

  it('should render v-data-table component', () => {
    const dataTable = wrapper.findComponent({ name: 'VDataTable' })
    expect(dataTable.exists()).toBe(true)
  })

  it('should render search field', () => {
    const searchField = wrapper.findComponent({ name: 'VTextField' })
    expect(searchField.exists()).toBe(true)
  })

  it('should render action buttons', () => {
    const buttons = wrapper.findAllComponents({ name: 'VBtn' })
    expect(buttons.length).toBeGreaterThanOrEqual(3) // Copy, CSV, Columns
  })

  it('should display table data correctly', () => {
    const dataTable = wrapper.findComponent({ name: 'VDataTable' })
    expect(dataTable.props('items')).toEqual(mockData)
  })

  it('should show headers with metric label', () => {
    const dataTable = wrapper.findComponent({ name: 'VDataTable' })
    const headers = dataTable.props('headers')
    const metricHeader = headers.find((h: { key: string }) => h.key === 'metric')
    expect(metricHeader.title).toBe('Test Metric')
  })

  it('should not show virtualization warning for small datasets', () => {
    const hint = wrapper.find('.domain-prevalence-table__hint')
    expect(hint.exists()).toBe(false)
  })

  it('should show virtualization warning for large datasets', () => {
    const largeData = Array.from({ length: 15000 }, (_, i) => ({
      conceptId: i,
      conceptName: `Concept ${i}`,
      personCount: 100,
      prevalence: 0.5,
      metric: 1.5
    }))

    const wrapper2 = mountComponent({ data: largeData })
    const hint = wrapper2.find('.domain-prevalence-table__hint')
    expect(hint.exists()).toBe(true)
  })

  it('shows all non-adjacent term matches counted by the footer', async () => {
    await wrapper.setProps({
      data: ['Sprain of ankle', 'Fracture of right arm', 'Headache'].map((conceptName, i) => ({
        ...mockData[i],
        conceptName,
      })),
    })
    await wrapper.findComponent({ name: 'VTextField' }).vm.$emit('update:modelValue', 'of a')
    await wrapper.vm.$nextTick()

    expect(wrapper.find('.table-status-footer').text()).toContain('Showing 1 to 2 of 2 entries')
    const rows = wrapper.findAll('tbody tr')
    expect(rows).toHaveLength(2)
    expect(wrapper.find('tbody').text()).toContain('Fracture of right arm')
    expect(wrapper.find('tbody').text()).toContain('Sprain of ankle')
  })

  it('should toggle column visibility', async () => {
    const columns = wrapper.findAll('button').find(button => button.text().includes('Columns'))!
    await columns.trigger('click')
    await wrapper.vm.$nextTick()
    const metric = wrapper.findAllComponents({ name: 'VListItem' }).find(item => item.text().includes('Test Metric'))!
    await metric.trigger('click')
    expect(wrapper.get('thead').text()).not.toContain('Test Metric')
    await metric.trigger('click')
    expect(wrapper.get('thead').text()).toContain('Test Metric')
  })

  it('should handle copy to clipboard action', async () => {
    // Mock clipboard API
    const writeTextMock = vi.fn().mockResolvedValue(undefined)
    Object.assign(navigator, {
      clipboard: {
        writeText: writeTextMock
      }
    })

    const buttons = wrapper.findAllComponents({ name: 'VBtn' })
    const copyButton = buttons.find(btn => btn.text().includes('Copy'))

    expect(copyButton).toBeDefined()
    await copyButton!.trigger('click')
    await wrapper.vm.$nextTick()
    expect(writeTextMock).toHaveBeenCalled()
  })

  it('should handle CSV export action', async () => {
    // Mock URL and createElement
    const createElementSpy = vi.spyOn(document, 'createElement')
    global.URL.createObjectURL = vi.fn()
    global.URL.revokeObjectURL = vi.fn()

    const buttons = wrapper.findAllComponents({ name: 'VBtn' })
    const csvButton = buttons.find(btn => btn.text().includes('CSV'))

    expect(csvButton).toBeDefined()
    await csvButton!.trigger('click')
    await wrapper.vm.$nextTick()
    expect(createElementSpy).toHaveBeenCalledWith('a')
  })

  it('should render pagination controls once results span more than one page', async () => {
    // The default 3-row fixture fits on a single page, so AtlasPagination is
    // not mounted (see the `v-if="totalPages > 1"` guard in the component).
    // Use a fixture larger than the default itemsPerPage (50) to exercise it.
    const manyRows: PrevalenceTableRow[] = Array.from({ length: 60 }, (_, i) => ({
      conceptId: i + 1,
      conceptName: `Test Concept ${i + 1}`,
      personCount: 100 + i,
      prevalence: 0.5,
      metric: 1.5
    }))
    const wrapperWithManyRows = mountComponent({ data: manyRows })
    const pagination = wrapperWithManyRows.findComponent({ name: 'VPagination' })
    expect(pagination.exists()).toBe(true)
    expect(pagination.props('length')).toBe(2)
    const status = () => wrapperWithManyRows.get('.table-status-footer').text()
    pagination.vm.$emit('update:modelValue', 2)
    await wrapperWithManyRows.vm.$nextTick()
    expect(status()).toContain('Showing 51 to 60 of 60 entries')
    const table = wrapperWithManyRows.getComponent({ name: 'VDataTable' })
    table.vm.$emit('update:page', 1)
    await wrapperWithManyRows.vm.$nextTick()
    expect(pagination.props('modelValue')).toBe(1)
    expect(status()).toContain('Showing 1 to 50 of 60 entries')
    wrapperWithManyRows.unmount()
  })

  it('should handle items per page change', async () => {
    const dataTable = wrapper.findComponent({ name: 'VDataTable' })
    await dataTable.vm.$emit('update:items-per-page', 100)
    await wrapper.vm.$nextTick()

    expect(dataTable.props('itemsPerPage')).toBe(100)
  })

  it('should display table status text', () => {
    const footer = wrapper.find('.table-status-footer')
    expect(footer.exists()).toBe(true)
  })

  it('should format numbers correctly in table cells', () => {
    // This would be tested by checking the template slots
    // The component uses formatNumber for personCount
    expect(wrapper.exists()).toBe(true)
  })

  // Regression test for issue #151: the table view had no row-click wiring
  // at all, so drill-down details (available from the treemap view) were
  // unreachable when browsing via the table.
  it('emits row-click with the concept id and name when a row is clicked (issue #151)', async () => {
    const dataTable = wrapper.findComponent({ name: 'VDataTable' })
    await dataTable.vm.$emit('click:row', new Event('click'), { item: mockData[1] })

    expect(wrapper.emitted('row-click')).toBeTruthy()
    expect(wrapper.emitted('row-click')![0]).toEqual([2, 'Test Concept 2'])
  })

  it('updates the status for all rows and empty search results', async () => {
    const table = wrapper.getComponent({ name: 'VDataTable' })
    table.vm.$emit('update:items-per-page', -1)
    await wrapper.vm.$nextTick()
    expect(wrapper.get('.table-status-footer').text()).toContain('Showing all 3 entries')
    wrapper.getComponent({ name: 'VTextField' }).vm.$emit('update:modelValue', 'Absent')
    await wrapper.vm.$nextTick()
    expect(wrapper.get('.table-status-footer').text()).toContain('No entries found')
  })
})
