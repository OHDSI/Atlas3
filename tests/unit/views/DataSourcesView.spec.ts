/**
 * DataSourcesView Component Tests
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, VueWrapper, flushPromises } from '@vue/test-utils'
import { createVuetify } from 'vuetify'
import * as components from 'vuetify/components'
import * as directives from 'vuetify/directives'
import { computed } from 'vue'
import { setActivePinia, createPinia } from 'pinia'
import DataSourcesView from '@/views/DataSourcesView.vue'
import { useDataSourcesStore } from '@/stores/datasources'
import { usePluginMounts } from '@/composables/usePluginMounts'
import { createMockDataSource } from '@/../tests/helpers/mock-factories'
import type { DashboardReport } from '@/models/datasource.types'
import { tr } from '../../helpers/i18n-mock'

// Mock vue-router
const mockPush = vi.fn()
const mockRoute = { params: {} }

vi.mock('vue-router', () => ({
  useRouter: () => ({
    push: mockPush,
  }),
  useRoute: () => mockRoute,
}))

// Mock useI18n composable
vi.mock('@/composables/useI18n', async () => {
  const { mockUseI18n } = await import('../../helpers/i18n-mock')
  return mockUseI18n
})

// Mock logger
vi.mock('@/utils/logger', () => ({
  logger: {
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  },
}))

// Mock datasource service
const mockListDataSources = vi.fn()
const mockGetDashboardReport = vi.fn()
const mockGetDataDensityReport = vi.fn()
const mockGetPersonReport = vi.fn()
const mockGetObservationPeriodReport = vi.fn()
const mockGetDeathReport = vi.fn()
const mockGetClinicalDomainReport = vi.fn()

vi.mock('@/services/datasource.service', () => ({
  listDataSources: () => mockListDataSources(),
  getDashboardReport: (sourceKey: string) => mockGetDashboardReport(sourceKey),
  getDataDensityReport: (sourceKey: string) => mockGetDataDensityReport(sourceKey),
  getPersonReport: (sourceKey: string) => mockGetPersonReport(sourceKey),
  getObservationPeriodReport: (sourceKey: string) => mockGetObservationPeriodReport(sourceKey),
  getDeathReport: (sourceKey: string) => mockGetDeathReport(sourceKey),
  getClinicalDomainReport: (sourceKey: string, reportType: string) =>
    mockGetClinicalDomainReport(sourceKey, reportType),
}))

// Mock child components
vi.mock('@/components/datasources/DataSourceSelector.vue', () => ({
  default: {
    name: 'DataSourceSelector',
    template: '<div class="data-source-selector-mock"></div>',
    props: ['modelValue', 'dataSources', 'loading'],
    emits: ['update:modelValue'],
  },
}))

vi.mock('@/components/datasources/DataSourceSidebar.vue', () => ({
  default: {
    name: 'DataSourceSidebar',
    template: '<nav class="datasource-sidebar-mock"></nav>',
    props: ['modelValue', 'disabled'],
    emits: ['update:modelValue'],
  },
}))

vi.mock('@/components/datasources/DashboardReport.vue', () => ({
  default: {
    name: 'DashboardReport',
    template: '<div class="dashboard-report-mock" data-testid="dashboard-report"></div>',
    props: ['data'],
  },
}))

vi.mock('@/components/datasources/DataDensityReport.vue', () => ({
  default: {
    name: 'DataDensityReport',
    template: '<div class="data-density-report-mock" data-testid="datadensity-report"></div>',
    props: ['data'],
  },
}))

vi.mock('@/components/datasources/PersonReport.vue', () => ({
  default: {
    name: 'PersonReport',
    template: '<div class="person-report-mock" data-testid="person-report"></div>',
    props: ['data'],
  },
}))

vi.mock('@/components/datasources/ObservationPeriodReport.vue', () => ({
  default: {
    name: 'ObservationPeriodReport',
    template: '<div class="observation-period-report-mock" data-testid="observation-period-report"></div>',
    props: ['data'],
  },
}))

vi.mock('@/components/datasources/DeathReport.vue', () => ({
  default: {
    name: 'DeathReport',
    template: '<div class="death-report-mock" data-testid="death-report"></div>',
    props: ['data'],
  },
}))

vi.mock('@/components/datasources/ClinicalDomainReport.vue', () => ({
  default: {
    name: 'ClinicalDomainReport',
    template: '<div class="clinical-domain-report-mock" data-testid="clinical-domain-report"></div>',
    props: ['data', 'reportType'],
  },
}))

vi.mock('@/plugins/components/PluginParcelOutlet.vue', () => ({
  default: {
    name: 'PluginParcelOutlet',
    props: ['pluginId', 'itemId', 'surface', 'sourceKey'],
    template: '<div data-testid="datasource-plugin-outlet" />',
  },
}))

vi.mock('@/composables/usePluginMounts', () => ({
  usePluginMounts: vi.fn(() => ({ items: computed(() => []) })),
}))

const vuetify = createVuetify({ components, directives })

function mountComponent(props = {}, options = {}) {
  return mount(DataSourcesView, {
    props,
    global: {
      plugins: [vuetify],
    },
    ...options,
  })
}

describe('DataSourcesView', () => {
  let wrapper: VueWrapper
  let store: ReturnType<typeof useDataSourcesStore>

  beforeEach(() => {
    setActivePinia(createPinia())
    store = useDataSourcesStore()
    vi.clearAllMocks()
    // vi.clearAllMocks() clears call history but not a prior mockReturnValue(),
    // so restore the no-plugin-items default explicitly for test order-independence.
    vi.mocked(usePluginMounts).mockReturnValue({ items: computed(() => []) })
    mockRoute.params = {}
    mockListDataSources.mockResolvedValue([])
    mockGetDashboardReport.mockReset()
    mockGetDataDensityReport.mockReset()
    mockGetPersonReport.mockReset()
    mockGetObservationPeriodReport.mockReset()
    mockGetDeathReport.mockReset()
    mockGetClinicalDomainReport.mockReset()
  })

  afterEach(() => {
    if (wrapper) {
      wrapper.unmount()
    }
  })

  describe('Component Rendering', () => {
    it('should render the page wrapper', () => {
      wrapper = mountComponent()
      expect(wrapper.find('.page-wrapper').exists()).toBe(true)
    })

    it('should render the page card', () => {
      wrapper = mountComponent()
      expect(wrapper.find('.page-card').exists()).toBe(true)
    })

    it('should render the datasources view container', () => {
      wrapper = mountComponent()
      expect(wrapper.find('.datasources-view').exists()).toBe(true)
    })

    it('should render page header with title via PageShell', () => {
      wrapper = mountComponent()
      const heading = wrapper.find('.page-header__title')
      expect(heading.exists()).toBe(true)
      expect(heading.text()).toContain(tr('dataSources.headingTitle'))
    })

    it('should render DataSourceSelector component', () => {
      wrapper = mountComponent()
      expect(wrapper.findComponent({ name: 'DataSourceSelector' }).exists()).toBe(true)
    })

    it('should render DataSourceSidebar component', () => {
      wrapper = mountComponent()
      expect(wrapper.findComponent({ name: 'DataSourceSidebar' }).exists()).toBe(true)
    })
  })

  describe('Initialization', () => {
    it('should fetch data sources on mount', async () => {
      wrapper = mountComponent()
      await flushPromises()
      expect(mockListDataSources).toHaveBeenCalled()
    })

    it('should display loading state while fetching sources', async () => {
      let resolvePromise: (value: any) => void
      mockListDataSources.mockReturnValue(new Promise(resolve => { resolvePromise = resolve }))

      wrapper = mountComponent()
      await wrapper.vm.$nextTick()

      expect(store.loading.sources).toBe(true)

      resolvePromise!([])
      await flushPromises()

      expect(store.loading.sources).toBe(false)
    })
  })

  it('offers person lookup only for a selected CDM source', async () => {
    const source = createMockDataSource({ sourceId: 1, sourceKey: 'CDM_A' })
    const resultsOnly = createMockDataSource({
      sourceId: 2, sourceKey: 'RESULTS', daimons: source.daimons.filter(d => d.daimonType === 'Results'),
    })
    mockListDataSources.mockResolvedValue([source, resultsOnly])
    wrapper = mountComponent()
    await flushPromises()
    const lookup = () => wrapper.find('[data-testid="find-person"]')
    store.selectedSourceId = 1
    await wrapper.vm.$nextTick()
    expect(lookup().attributes('aria-label')).toBe(tr('profiles.findAPerson'))
    store.selectedSourceId = 2
    await wrapper.vm.$nextTick()
    expect(lookup().exists()).toBe(false)
    store.selectedSourceId = null
    await wrapper.vm.$nextTick()
    expect(lookup().exists()).toBe(false)
  })

  describe('Header Display', () => {
    it('should show source name and report type in subtitle when both selected', async () => {
      const mockSource = createMockDataSource({ sourceId: 1, sourceName: 'Test Database', sourceKey: 'TEST' })
      mockListDataSources.mockResolvedValue([mockSource])

      wrapper = mountComponent()
      await flushPromises()

      store.selectedSourceId = 1
      store.selectedReportType = 'dashboard'
      await wrapper.vm.$nextTick()

      const subtitle = wrapper.find('.page-header__subtitle')
      expect(subtitle.exists()).toBe(true)
      expect(subtitle.text()).toContain('Test Database')
      expect(subtitle.text()).toContain('Dashboard')
    })

    it('should fall back to a generic subtitle when nothing is selected', async () => {
      wrapper = mountComponent()
      await flushPromises()

      const subtitle = wrapper.find('.page-header__subtitle')
      expect(subtitle.exists()).toBe(true)
      expect(subtitle.text()).toContain(tr('dataSources.pageSubtitle'))
    })
  })

  describe('Selector Props', () => {
    it('should pass correct props to DataSourceSelector', async () => {
      const mockSources = [createMockDataSource()]
      mockListDataSources.mockResolvedValue(mockSources)

      wrapper = mountComponent()
      await flushPromises()

      const selector = wrapper.findComponent({ name: 'DataSourceSelector' })
      expect(selector.props('dataSources')).toEqual(mockSources)
    })

    it('should disable DataSourceSidebar when no source is selected', () => {
      wrapper = mountComponent()

      const selector = wrapper.findComponent({ name: 'DataSourceSidebar' })
      expect(selector.props('disabled')).toBe(true)
    })

    it('should enable DataSourceSidebar when source is selected', async () => {
      wrapper = mountComponent()

      store.selectedSourceId = 1
      await wrapper.vm.$nextTick()

      const selector = wrapper.findComponent({ name: 'DataSourceSidebar' })
      expect(selector.props('disabled')).toBe(false)
    })
  })

  describe('Error States', () => {
    it('should show source error alert when sources fail to load', async () => {
      mockListDataSources.mockRejectedValue(new Error('Failed to load'))

      wrapper = mountComponent()
      await flushPromises()

      expect(store.error.sources).toBeTruthy()
      const alerts = wrapper.findAll('[data-testid="atlas-feedback"]')
      expect(alerts.length).toBeGreaterThan(0)
    })

    it('should show retry button in source error alert', async () => {
      mockListDataSources.mockRejectedValue(new Error('Failed to load'))

      wrapper = mountComponent()
      await flushPromises()

      const retryButtons = wrapper.findAll('button')
      const hasRetryButton = retryButtons.some(btn => btn.text().includes(tr('common.retry')))
      expect(hasRetryButton).toBe(true)
    })
  })

  describe('Loading States', () => {
    it('should show skeleton loader when report is loading', async () => {
      // sourceId must be pinned non-zero: createMockDataSource randomises it,
      // and the store's `if (selectedSourceId.value)` guards treat 0 as "no
      // source selected", so a random 0 silently skips the report fetch.
      const mockSource = createMockDataSource({ sourceKey: 'TEST', sourceId: 1 })
      mockListDataSources.mockResolvedValue([mockSource])

      let resolveReport: (value: any) => void
      mockGetDashboardReport.mockReturnValue(new Promise(resolve => { resolveReport = resolve }))

      wrapper = mountComponent()
      await flushPromises()

      // Use store action to select source, then trigger report fetch
      store.selectedSourceId = mockSource.sourceId
      await wrapper.vm.$nextTick()

      // Start the report fetch (don't await - we want to check loading state)
      const fetchPromise = store.selectReportType('dashboard')

      expect(store.loading.report).toBe(true)
      await wrapper.vm.$nextTick()
      expect(wrapper.findComponent({ name: 'VSkeletonLoader' }).exists()).toBe(true)

      resolveReport!({ summary: { sourceName: 'Test', personCount: 100 }, genderDistribution: [], ageDistribution: { categories: [], series: [] }, cumulativeObservation: { categories: [], series: [] }, observationByMonth: { categories: [], series: [] } })
      await fetchPromise
      await flushPromises()
    })
  })

  describe('Report Rendering', () => {
    it('retries a failed report for the selected source and replaces the alert with the report', async () => {
      mockListDataSources.mockResolvedValue([createMockDataSource({ sourceKey: 'TEST', sourceId: 1 })])
      mockGetDashboardReport.mockRejectedValueOnce(new Error('Report unavailable')).mockResolvedValue({ summary: {} })
      wrapper = mountComponent()
      await flushPromises()
      expect(wrapper.get('.datasources-view__alert').text()).toContain('Report unavailable')
      await wrapper.get('.datasources-view__alert button').trigger('click')
      await flushPromises()
      expect(mockGetDashboardReport.mock.calls).toEqual([['TEST'], ['TEST']])
      expect(wrapper.find('.datasources-view__alert').exists()).toBe(false)
      expect(wrapper.findComponent({ name: 'DashboardReport' }).exists()).toBe(true)
    })

    it('switches to the source and report requested by a new route', async () => {
      mockListDataSources.mockResolvedValue([
        createMockDataSource({ sourceKey: 'FIRST', sourceId: 1 }),
        createMockDataSource({ sourceKey: 'SECOND', sourceId: 2 }),
      ])
      mockGetDashboardReport.mockResolvedValue({ summary: {} })
      mockGetDeathReport.mockResolvedValue({ summary: { sourceName: 'Second' } })
      wrapper = mountComponent({ sourceKey: 'FIRST', reportType: 'dashboard' })
      await flushPromises()
      await wrapper.setProps({ sourceKey: 'SECOND', reportType: 'death' })
      await flushPromises()
      expect(store.selectedSourceId).toBe(2)
      expect(mockGetDeathReport).toHaveBeenCalledWith('SECOND')
      expect(wrapper.getComponent({ name: 'DeathReport' }).props('data')).toEqual({ summary: { sourceName: 'Second' } })
    })

    it.each(['dashboard', 'datadensity', 'person', 'observationPeriod', 'death', 'visit'] as const)(
      'does not reuse stale data when the selected %s report is unavailable',
      async reportType => {
        mockListDataSources.mockResolvedValue([createMockDataSource({ sourceKey: 'TEST', sourceId: 1 })])
        mockGetDashboardReport.mockResolvedValue({ summary: {} })
        wrapper = mountComponent()
        await flushPromises()
        store.selectedReportType = reportType
        store.reportCache.clear()
        await wrapper.vm.$nextTick()
        expect(wrapper.find('[data-testid$="-report"]').exists()).toBe(false)
        expect(wrapper.find('.datasources-view__empty').exists()).toBe(true)
      }
    )

    it('should render DashboardReport when dashboard data is available', async () => {
      // Pinned non-zero for the same reason as the skeleton test above: the
      // store reads sourceId 0 as "no source selected".
      const mockSource = createMockDataSource({ sourceKey: 'TEST', sourceId: 1 })
      const mockReport: DashboardReport = {
        summary: { sourceName: 'Test', personCount: 1000 },
        genderDistribution: [],
        ageDistribution: { categories: [], series: [] },
        cumulativeObservation: { categories: [], series: [] },
        observationByMonth: { categories: [], series: [] },
      }

      mockListDataSources.mockResolvedValue([mockSource])
      mockGetDashboardReport.mockResolvedValue(mockReport)

      wrapper = mountComponent()
      await flushPromises()

      // Set source and fetch report
      store.selectedSourceId = mockSource.sourceId
      await store.selectReportType('dashboard')

      await flushPromises()
      expect(store.currentReport?.type).toBe('dashboard')
      expect(wrapper.findComponent({ name: 'DashboardReport' }).exists()).toBe(true)
    })

    it.each([
      ['datadensity', 'DataDensityReport', mockGetDataDensityReport],
      ['person', 'PersonReport', mockGetPersonReport],
      ['observationPeriod', 'ObservationPeriodReport', mockGetObservationPeriodReport],
      ['death', 'DeathReport', mockGetDeathReport],
    ] as const)('should render %s when report data is available', async (reportType, componentName, serviceMock) => {
      const mockSource = createMockDataSource({ sourceKey: 'TEST', sourceId: 1 })
      const payload = { summary: { sourceName: 'Test' } }
      mockListDataSources.mockResolvedValue([mockSource])
      serviceMock.mockResolvedValue(payload)

      wrapper = mountComponent()
      await flushPromises()

      store.selectedSourceId = mockSource.sourceId
      await store.selectReportType(reportType as never)
      await flushPromises()

      expect(wrapper.findComponent({ name: componentName }).exists()).toBe(true)
      expect(store.currentReport?.type).toBe(reportType)
    })

    it('should render ClinicalDomainReport for clinical report types', async () => {
      const mockSource = createMockDataSource({ sourceKey: 'TEST', sourceId: 1 })
      mockListDataSources.mockResolvedValue([mockSource])
      mockGetClinicalDomainReport.mockResolvedValue({ prevalenceData: [] })

      wrapper = mountComponent()
      await flushPromises()

      store.selectedSourceId = mockSource.sourceId
      await store.selectReportType('visit')
      await flushPromises()

      expect(mockGetClinicalDomainReport).toHaveBeenCalledWith('TEST', 'visit')
      expect(wrapper.findComponent({ name: 'ClinicalDomainReport' }).exists()).toBe(true)
      expect(store.currentReport?.type).toBe('clinical')
    })

    it('should show the unimplemented-report empty state for unknown report types', async () => {
      const mockSource = createMockDataSource({ sourceKey: 'TEST', sourceId: 1 })
      mockListDataSources.mockResolvedValue([mockSource])

      wrapper = mountComponent()
      await flushPromises()

      store.selectedSourceId = mockSource.sourceId
      store.selectedReportType = 'plugin:missing:report'
      await wrapper.vm.$nextTick()

      const empty = wrapper.find('.datasources-view__empty')
      expect(empty.exists()).toBe(true)
      expect(empty.text()).toContain(tr('views.dataSources.reportNotImplemented', { type: 'report' }))
    })
  })

  describe('Empty State', () => {
    it('should show empty state when no sources are available', async () => {
      mockListDataSources.mockResolvedValue([])

      wrapper = mountComponent()
      await flushPromises()

      const emptyState = wrapper.find('.datasources-view__empty')
      expect(emptyState.exists()).toBe(true)
      expect(emptyState.text()).toContain(tr('views.dataSources.noSources'))
    })

    it('should show database icon in empty state', async () => {
      mockListDataSources.mockResolvedValue([])

      wrapper = mountComponent()
      await flushPromises()

      const icon = wrapper.findComponent({ name: 'VIcon' })
      expect(icon.exists()).toBe(true)
      expect(icon.props('icon')).toBe('mdi-database-off')
    })
  })

  describe('Unknown source key', () => {
    const eunomia = () => createMockDataSource({ sourceKey: 'EUNOMIA', sourceId: 1, sourceName: 'Eunomia' })

    it('waits for the source list before resolving a deep link', async () => {
      mockListDataSources.mockResolvedValue([])
      mockGetDashboardReport.mockResolvedValue({ summary: {} })
      wrapper = mountComponent({ sourceKey: 'EUNOMIA', reportType: 'dashboard' })
      await flushPromises()
      expect(mockGetDashboardReport).not.toHaveBeenCalled()
      store.sources = [eunomia()]
      await flushPromises()
      expect(store.selectedSourceId).toBe(1)
      expect(mockGetDashboardReport).toHaveBeenCalledWith('EUNOMIA')
    })

    it('shows a not-found state instead of another source for an unknown key', async () => {
      mockListDataSources.mockResolvedValue([eunomia()])
      mockGetDashboardReport.mockResolvedValue({ summary: {} })

      wrapper = mountComponent({ sourceKey: 'NOPE', reportType: 'dashboard' })
      await flushPromises()

      expect(store.selectedSourceId).toBeNull()
      expect(mockGetDashboardReport).not.toHaveBeenCalled()
      expect(wrapper.findComponent({ name: 'DashboardReport' }).exists()).toBe(false)
      expect(wrapper.find('.datasources-view__empty').text()).toContain(
        tr('views.dataSources.sourceNotFound', { sourceKey: 'NOPE' })
      )
    })

    it('clears the earlier selection when the route switches to an unknown key', async () => {
      mockListDataSources.mockResolvedValue([eunomia()])
      mockGetDashboardReport.mockResolvedValue({ summary: {} })

      wrapper = mountComponent({ sourceKey: 'EUNOMIA', reportType: 'dashboard' })
      await flushPromises()
      expect(store.selectedSourceId).toBe(1)

      await wrapper.setProps({ sourceKey: 'NOPE' })
      await flushPromises()

      expect(store.selectedSourceId).toBeNull()
      expect(wrapper.findComponent({ name: 'DashboardReport' }).exists()).toBe(false)
      expect(wrapper.text()).toContain(tr('views.dataSources.sourceNotFound', { sourceKey: 'NOPE' }))
    })

    it('still selects the first source when no key is given', async () => {
      mockListDataSources.mockResolvedValue([eunomia()])
      mockGetDashboardReport.mockResolvedValue({ summary: {} })

      wrapper = mountComponent()
      await flushPromises()

      expect(store.selectedSourceId).toBe(1)
      expect(mockGetDashboardReport).toHaveBeenCalledWith('EUNOMIA')
    })
  })

  describe('Navigation Handling', () => {
    it('should update URL when source changes', async () => {
      const mockSource = createMockDataSource({ sourceId: 1, sourceKey: 'NEW_SOURCE' })
      mockListDataSources.mockResolvedValue([mockSource])

      wrapper = mountComponent()
      await flushPromises()

      store.selectedSourceId = mockSource.sourceId
      store.selectedReportType = 'dashboard'
      await wrapper.vm.$nextTick()

      await wrapper.vm.handleSourceChange(1)

      expect(mockPush).toHaveBeenCalledWith({
        name: 'datasources',
        params: {
          sourceKey: 'NEW_SOURCE',
          reportType: 'dashboard',
        },
      })
    })

    it('should not update URL when source change is null', async () => {
      wrapper = mountComponent()

      await wrapper.vm.handleSourceChange(null)

      expect(mockPush).not.toHaveBeenCalled()
    })

    it('should update URL when report type changes', async () => {
      const mockSource = createMockDataSource({ sourceKey: 'TEST_SOURCE' })
      mockListDataSources.mockResolvedValue([mockSource])

      wrapper = mountComponent()
      await flushPromises()

      store.selectedSourceId = mockSource.sourceId
      await wrapper.vm.$nextTick()

      await wrapper.vm.handleReportTypeChange('person')

      expect(mockPush).toHaveBeenCalledWith({
        name: 'datasources',
        params: {
          sourceKey: 'TEST_SOURCE',
          reportType: 'person',
        },
      })
    })

    it('should not update URL when report type change is null', async () => {
      wrapper = mountComponent()

      await wrapper.vm.handleReportTypeChange(null)

      expect(mockPush).not.toHaveBeenCalled()
    })
  })

  describe('Data Test IDs', () => {
    it('should have data-testid on DataSourceSelector', () => {
      wrapper = mountComponent()
      const selector = wrapper.find('[data-testid="datasource-selector"]')
      expect(selector.exists()).toBe(true)
    })

    it('should render the DataSourceSidebar component', () => {
      wrapper = mountComponent()
      // The sidebar replaces the old report-type dropdown.
      expect(wrapper.findComponent({ name: 'DataSourceSidebar' }).exists()).toBe(true)
    })
  })

  describe('Computed Properties', () => {
    it('should compute correct report type label', async () => {
      wrapper = mountComponent()

      store.selectedReportType = 'dashboard'
      await wrapper.vm.$nextTick()

      expect(wrapper.vm.reportTypeLabel).toBe('Dashboard')
    })

    it('should return empty string for report type label when no type selected', () => {
      wrapper = mountComponent()

      expect(wrapper.vm.reportTypeLabel).toBe('')
      expect(wrapper.vm.isClinicalDomainReport).toBe(false)
    })

    it('should identify clinical domain reports correctly', () => {
      wrapper = mountComponent()

      store.selectedReportType = 'visit'

      expect(wrapper.vm.isClinicalDomainReport).toBe(true)
    })

    it('should return false for non-clinical domain reports', () => {
      wrapper = mountComponent()

      store.selectedReportType = 'dashboard'

      expect(wrapper.vm.isClinicalDomainReport).toBe(false)
    })
  })

  describe('CSS Classes and Styling', () => {
    it('should apply page-wrapper class', () => {
      wrapper = mountComponent()
      expect(wrapper.find('.page-wrapper').exists()).toBe(true)
    })

    it('should apply page-card class', () => {
      wrapper = mountComponent()
      expect(wrapper.find('.page-card').exists()).toBe(true)
    })

    it('should apply datasources-view class to container', () => {
      wrapper = mountComponent()
      expect(wrapper.find('.datasources-view').exists()).toBe(true)
    })

    it('should apply selector toolbar class', () => {
      wrapper = mountComponent()
      expect(wrapper.find('.datasources-view__sidebar').exists()).toBe(true)
    })
  })

  describe('Accessibility', () => {
    it('should have semantic h1 page title via PageShell', () => {
      wrapper = mountComponent()
      const heading = wrapper.find('h1.page-header__title')
      expect(heading.exists()).toBe(true)
      expect(heading.text()).toContain(tr('dataSources.headingTitle'))
    })

    it('should render the report-type sidebar and the source picker', () => {
      wrapper = mountComponent()
      // Sidebar lives in the page body
      expect(wrapper.findComponent({ name: 'DataSourceSidebar' }).exists()).toBe(true)
      // Source picker lives in the sticky toolbar atop the content column,
      // not the page header, so it stays visible after the header scrolls away
      expect(wrapper.find('.datasources-view__toolbar [data-testid="datasource-selector"]').exists()).toBe(true)
      expect(wrapper.find('.page-header__actions').exists()).toBe(false)
    })
  })

  it('renders the plugin outlet for a plugin report type that is present in the resolved sidebar items', async () => {
    vi.mocked(usePluginMounts).mockReturnValue({
      items: computed(() => [
        {
          key: 'plugin:p1:my-report',
          pluginId: 'p1',
          itemId: 'my-report',
          surface: 'datasource-sidebar' as const,
          name: 'My Report',
          order: 10,
          visible: true,
        },
      ]),
    })
    const mockSource = createMockDataSource({ sourceId: 1, sourceName: 'S', sourceKey: 'SYNPUF' })
    mockListDataSources.mockResolvedValue([mockSource])

    wrapper = mountComponent()
    await flushPromises()

    store.selectedSourceId = 1
    store.selectedReportType = 'plugin:p1:my-report'
    await wrapper.vm.$nextTick()

    expect(wrapper.find('[data-testid="datasource-plugin-outlet"]').exists()).toBe(true)
  })

  it('does not render the plugin outlet when the report type key is absent from the resolved sidebar items', async () => {
    // usePluginMounts already filters unregistered plugins and permission-gated
    // items out of the sidebar item list; the view must not trust the URL/store
    // value on its own or a hand-typed/deep-linked key would mount a parcel for
    // a plugin the user cannot see (or that no longer exists).
    const mockSource = createMockDataSource({ sourceId: 1, sourceName: 'S', sourceKey: 'SYNPUF' })
    mockListDataSources.mockResolvedValue([mockSource])

    wrapper = mountComponent()
    await flushPromises()

    store.selectedSourceId = 1
    store.selectedReportType = 'plugin:gone:x'
    await wrapper.vm.$nextTick()

    expect(wrapper.find('[data-testid="datasource-plugin-outlet"]').exists()).toBe(false)
  })
})
