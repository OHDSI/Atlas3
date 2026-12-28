import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createRouter, createMemoryHistory } from 'vue-router'
import { setActivePinia, createPinia } from 'pinia'
import IncidenceRateWorkbench from '@/components/incidence-rate/IncidenceRateWorkbench.vue'
import { useIncidenceRateStore } from '@/stores/incidence-rate'
import { generateIncidenceRate, cancelIncidenceRateGeneration, getIncidenceRateReport } from '@/services/incidence-rate.service'
import { tr } from '../../helpers/i18n-mock'
import { vuetify, pristinePinia } from './_test-helpers'

vi.mock('@/composables/useI18n', async () => {
  const { mockUseI18n } = await import('../../helpers/i18n-mock')
  return mockUseI18n
})

const { mockBuildCsvExport } = vi.hoisted(() => ({
  mockBuildCsvExport: vi.fn(),
}))

const mockGenerate = vi.mocked(generateIncidenceRate)
const mockCancel = vi.mocked(cancelIncidenceRateGeneration)

vi.mock('@/services/incidence-rate.service', () => ({
  getIncidenceRateReport: vi.fn().mockResolvedValue({ success: true, data: null }),
  listIncidenceRateInfo: vi.fn().mockResolvedValue({ success: true, data: [] }),
  generateIncidenceRate: vi.fn().mockResolvedValue({
    success: true,
    data: { id: { analysisId: 42, sourceId: 7 }, status: 'PENDING' },
  }),
  cancelIncidenceRateGeneration: vi.fn().mockResolvedValue({ success: true }),
}))

vi.mock('@/components/incidence-rate/incidence-rate-workbench-state', async importOriginal => {
  const actual = await importOriginal<typeof import('@/components/incidence-rate/incidence-rate-workbench-state')>()
  return {
    ...actual,
    buildCsvExport: mockBuildCsvExport,
  }
})

vi.mock('@/stores/datasources', () => ({
  useDataSourcesStore: () => ({ sources: [], generationSources: [], isLoading: false, fetchDataSources: vi.fn() }),
}))

vi.mock('@/composables/usePermissions', () => ({
  usePermissions: () => ({ hasPermission: () => true }),
}))

const stubs = [
  'IncidenceRateDesignRail',
  'IncidenceRateCanvasToolbar',
  'IncidenceRateRunMeta',
  'IncidenceRateTreemap',
  'IncidenceRateComparisonChart',
  'IncidenceRateRatesTable',
  'IncidenceRateInsightsRail',
  'IncidenceRateEmptyState',
  'IncidenceRateStratifyInspector',
  'DataSourceRunTable',
  'PreviousRunsDialog',
]

const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { template: '<div/>' } }] })

describe('IncidenceRateWorkbench', () => {
  beforeEach(() => {
    pristinePinia()
    vi.clearAllMocks()
    vi.mocked(getIncidenceRateReport).mockResolvedValue({ success: true, data: null })
  })

  function loadedStore() {
    const store = useIncidenceRateStore()
    store.createNewIR()
    if (store.currentIR) {
      store.currentIR.id = 42
      store.updateMeta({ name: 'Test IR' })
      store.addTargetCohortId(1, 'Target')
      store.addOutcomeCohortId(2, 'Outcome')
      store.markClean()
    }
    return store
  }

  it('synchronizes toolbar and chart selections while retaining the selected run on refresh', async () => {
    const store = loadedStore()
    store.addTargetCohortId(3, 'Other target')
    store.addOutcomeCohortId(4, 'Other outcome')
    store.setSelectedTargetOutcome(1, 2)
    const completed = (sourceId: number) => ({
      executionInfo: { id: { analysisId: 42, sourceId }, status: 'COMPLETED' as const, startTime: 100 },
      summaryList: [],
    })
    store.setExecutionInfo('CCAE', completed(7))
    const r = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { template: '<div/>' } }] })
    const w = mount(IncidenceRateWorkbench, { global: { plugins: [vuetify, r], stubs } })
    await flushPromises()
    expect(r.currentRoute.value.query.run).toBe('7')
    store.setExecutionInfo('MDCR', completed(8))
    await flushPromises()
    expect(r.currentRoute.value.query.run).toBe('7')
    const toolbar = w.getComponent({ name: 'IncidenceRateCanvasToolbar' })
    toolbar.vm.$emit('update:mode', 'table')
    toolbar.vm.$emit('update:selectedTargetId', 3)
    toolbar.vm.$emit('update:selectedOutcomeId', 4)
    toolbar.vm.$emit('update:multiplier', 10000)
    await flushPromises()
    expect(toolbar.props()).toMatchObject({ mode: 'table', selectedTargetId: 3, selectedOutcomeId: 4, multiplier: 10000 })
    w.getComponent({ name: 'IncidenceRateComparisonChart' }).vm.$emit('select', 2)
    await flushPromises()
    expect(toolbar.props()).toMatchObject({ selectedTargetId: 3, selectedOutcomeId: 2 })
  })

  it('adds and replaces inspector concept sets by id and records both edits', async () => {
    const store = loadedStore()
    const w = mount(IncidenceRateWorkbench, { global: { plugins: [vuetify, router], stubs } })
    await flushPromises()
    w.getComponent({ name: 'IncidenceRateDesignRail' }).vm.$emit('strata:add')
    await flushPromises()
    const inspector = w.getComponent({ name: 'IncidenceRateStratifyInspector' })
    const original = { id: 1, name: 'Conditions', expression: { items: [] } }
    const updated = { ...original, name: 'Edited' }
    store.markClean()
    inspector.vm.$emit('add-concept-set', original)
    expect(store.isDirty).toBe(true)
    expect(store.currentIR!.expression.ConceptSets).toEqual([original])
    store.markClean()
    inspector.vm.$emit('add-concept-set', updated)
    expect(store.currentIR!.expression.ConceptSets).toEqual([updated])
    expect(store.isDirty).toBe(true)
    inspector.vm.$emit('update:modelValue', false)
    await flushPromises()
    expect(inspector.props('modelValue')).toBe(false)
  })

  it('renders the workbench shell when there is no IR (no-id empty state)', () => {
    const w = mount(IncidenceRateWorkbench, {
      global: { plugins: [vuetify, router], stubs },
    })
    expect(w.find('[data-testid="ir-workbench"]').exists()).toBe(true)
    expect(w.findComponent({ name: 'IncidenceRateEmptyState' }).exists()).toBe(true)
  })

  it('renders all three lanes when an IR is loaded', async () => {
    loadedStore()
    const w = mount(IncidenceRateWorkbench, {
      global: { plugins: [vuetify, router], stubs },
    })
    await flushPromises()
    expect(w.find('[data-testid="ir-workbench-rail"]').exists()).toBe(true)
    expect(w.find('[data-testid="ir-workbench-canvas"]').exists()).toBe(true)
    expect(w.find('[data-testid="ir-workbench-insights"]').exists()).toBe(true)
  })

  it('disables Run when a validation-relevant design field becomes invalid', async () => {
    const store = loadedStore()
    const w = mount(IncidenceRateWorkbench, {
      global: { plugins: [vuetify, router], stubs },
    })
    await flushPromises()

    const runTable = w.findComponent({ name: 'DataSourceRunTable' })
    expect(runTable.props('runDisabled')).toBe(false)

    store.removeTargetCohortId(1)
    store.markClean()
    await flushPromises()

    expect(runTable.props('runDisabled')).toBe(true)
    expect(runTable.props('runDisabledReason')).toBe(tr('components.generation.fixErrors'))
  })

  it('shows validation messages from the warning indicator', async () => {
    const store = loadedStore()
    const w = mount(IncidenceRateWorkbench, {
      global: { plugins: [vuetify, router], stubs },
    })
    await flushPromises()
    expect(w.find('[data-testid="ir-validation-messages-toggle"]').exists()).toBe(false)

    store.removeTargetCohortId(1)
    store.markClean()
    await flushPromises()

    await w.get('[data-testid="ir-validation-messages-toggle"]').trigger('click')
    expect(w.findComponent({ name: 'AtlasDialog' }).props('modelValue')).toBe(true)
    expect(document.body.textContent).toContain('At least one target cohort is required')
    const dialog = w.getComponent({ name: 'AtlasDialog' })
    await dialog.getComponent({ name: 'AtlasButton' }).trigger('click')
    expect(dialog.props('modelValue')).toBe(false)
    await w.get('[data-testid="ir-validation-messages-toggle"]').trigger('click')
    dialog.vm.$emit('update:modelValue', false)
    await flushPromises()
    expect(dialog.props('modelValue')).toBe(false)

    store.addTargetCohortId(1, 'Target')
    store.markClean()
    await flushPromises()
    expect(w.find('[data-testid="ir-validation-messages-toggle"]').exists()).toBe(false)
  })

  it('auto-selects the latest completed run when no ?run is set', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const store = loadedStore()

    store.setExecutionInfo('CCAE', {
      executionInfo: { id: { analysisId: 42, sourceId: 7 }, status: 'COMPLETED', startTime: 100 },
      summaryList: [],
    })

    let pushed: unknown = null
    const r = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/', component: { template: '<div/>' } }],
    })
    const origReplace = r.replace.bind(r)
    r.replace = ((to: unknown) => { pushed = to; return origReplace(to as never) }) as typeof r.replace

    mount(IncidenceRateWorkbench, {
      global: { plugins: [vuetify, r, pinia], stubs },
    })
    await flushPromises()
    expect(pushed).toMatchObject({ query: { run: '7' } })
  })

  it('routes the eye icon selection back to the run query', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const store = loadedStore()

    store.setExecutionInfo('CCAE', {
      executionInfo: { id: { analysisId: 42, sourceId: 7 }, status: 'COMPLETED', startTime: 100 },
      summaryList: [],
    })

    const r = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/', component: { template: '<div/>' } }],
    })
    const replaceSpy = vi.spyOn(r, 'replace')

    const w = mount(IncidenceRateWorkbench, {
      global: { plugins: [vuetify, r, pinia], stubs },
    })
    await flushPromises()

    await w.findComponent({ name: 'DataSourceRunTable' }).vm.$emit('select-result', 7)

    expect(replaceSpy).toHaveBeenCalledWith({ query: expect.objectContaining({ run: '7' }) })
  })

  it('runs the selected source when the table emits run', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    loadedStore()

    const r = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/', component: { template: '<div/>' } }],
    })

    const w = mount(IncidenceRateWorkbench, {
      global: { plugins: [vuetify, r, pinia], stubs },
    })
    await flushPromises()

    await w.findComponent({ name: 'DataSourceRunTable' }).vm.$emit('run', 'CCAE')
    await flushPromises()

    expect(mockGenerate).toHaveBeenCalledWith(42, 'CCAE')
  })

  it('cancels the selected source when the table emits cancel', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    loadedStore()

    const r = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/', component: { template: '<div/>' } }],
    })

    const w = mount(IncidenceRateWorkbench, {
      global: { plugins: [vuetify, r, pinia], stubs },
    })
    await flushPromises()

    await w.findComponent({ name: 'DataSourceRunTable' }).vm.$emit('cancel', 'CCAE')
    await flushPromises()

    expect(mockCancel).toHaveBeenCalledWith(42, 'CCAE')
  })

  it('opens the history dialog when the table emits show-history', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    loadedStore()

    const r = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/', component: { template: '<div/>' } }],
    })

    const w = mount(IncidenceRateWorkbench, {
      global: { plugins: [vuetify, r, pinia], stubs },
    })
    await flushPromises()

    await w.findComponent({ name: 'DataSourceRunTable' }).vm.$emit('show-history', 'CCAE')

    const history = w.getComponent({ name: 'PreviousRunsDialog' })
    expect(history.props('modelValue')).toBe(true)
    history.vm.$emit('update:modelValue', false)
    await flushPromises()
    expect(history.props('modelValue')).toBe(false)
    await w.get('.atlas-switch input').setValue(true)
    expect(w.getComponent({ name: 'AtlasSwitch' }).props('modelValue')).toBe(true)
  })

  it('selects the new default run when a different IR design loads', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const store = loadedStore()

    store.setExecutionInfo('CCAE', {
      executionInfo: { id: { analysisId: 42, sourceId: 11 }, status: 'COMPLETED', startTime: 100 },
      summaryList: [],
    })

    const r = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/', component: { template: '<div/>' } }],
    })
    await r.push({ path: '/', query: { run: '999' } })
    await r.isReady()
    const replaceSpy = vi.spyOn(r, 'replace')

    mount(IncidenceRateWorkbench, {
      global: { plugins: [vuetify, r, pinia], stubs },
    })
    await flushPromises()

    expect(replaceSpy).toHaveBeenCalledWith({ query: { run: '11' } })
  })

  it('auto-selects the first target/outcome when the design already has them', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const store = loadedStore()

    store.currentIR!.expression.targetIds = [11, 12]
    store.currentIR!.expression.outcomeIds = [21, 22]

    const setSelectedTargetOutcomeSpy = vi.spyOn(store, 'setSelectedTargetOutcome')

    const r = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/', component: { template: '<div/>' } }],
    })

    mount(IncidenceRateWorkbench, {
      global: { plugins: [vuetify, r, pinia], stubs },
    })
    await flushPromises()

    store.setExecutionInfo('CCAE', {
      executionInfo: { id: { analysisId: 42, sourceId: 7 }, status: 'COMPLETED', startTime: 100 },
      summaryList: [],
    })
    await flushPromises()

    expect(setSelectedTargetOutcomeSpy).toHaveBeenCalledWith(11, 21)
  })

  it('leaves no run selected when the design has no generations', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    loadedStore()

    const r = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/', component: { template: '<div/>' } }],
    })
    await r.push({ path: '/', query: { run: '999' } })
    await r.isReady()
    const replaceSpy = vi.spyOn(r, 'replace')

    mount(IncidenceRateWorkbench, {
      global: { plugins: [vuetify, r, pinia], stubs },
    })
    await flushPromises()

    expect(replaceSpy).toHaveBeenCalledWith({ query: {} })
    expect(replaceSpy).not.toHaveBeenCalledWith({ query: expect.objectContaining({ run: expect.any(String) }) })
  })

  it('toggles the design rail and fires the strata add/edit handlers', async () => {
    const store = loadedStore()
    const addSpy = vi.spyOn(store, 'addStratifyRule').mockImplementation(() => undefined)
    const w = mount(IncidenceRateWorkbench, {
      global: { plugins: [vuetify, router], stubs },
    })
    await flushPromises()

    const toggle = w.get('button.rail-toggle')
    const expanded = toggle.attributes('aria-expanded')
    expect(w.get('[data-testid="ir-workbench-rail"]').attributes('id')).toBe(toggle.attributes('aria-controls'))
    expect(w.find('main').exists()).toBe(false)
    await toggle.trigger('click')
    expect(toggle.attributes('aria-expanded')).toBe(expanded === 'true' ? 'false' : 'true')
    await toggle.trigger('click')
    expect(toggle.attributes('aria-expanded')).toBe(expanded)
    await w.findComponent({ name: 'IncidenceRateDesignRail' }).vm.$emit('strata:add')
    await w.findComponent({ name: 'IncidenceRateDesignRail' }).vm.$emit('strata:edit', 0)

    expect(addSpy).toHaveBeenCalled()
    expect(w.find('[data-testid="ir-workbench-rail"]').exists()).toBe(true)
    expect(w.findComponent({ name: 'IncidenceRateStratifyInspector' }).props('modelValue')).toBe(true)
  })

  it('commits an applied inspector draft through the stratify-rule store action', async () => {
    const store = loadedStore()
    store.addStratifyRule({ name: 'Original', expression: { Type: 'ALL', CriteriaList: [] } })
    store.markClean()
    const w = mount(IncidenceRateWorkbench, {
      global: { plugins: [vuetify, router], stubs },
    })
    await flushPromises()

    await w.findComponent({ name: 'IncidenceRateDesignRail' }).vm.$emit('strata:edit', 0)
    await w.findComponent({ name: 'IncidenceRateStratifyInspector' }).vm.$emit('apply', {
      name: 'Applied',
      expression: { Type: 'ANY', CriteriaList: [] },
    })

    expect(store.currentIR!.expression.strata[0]).toMatchObject({
      name: 'Applied',
      expression: { Type: 'ANY' },
    })
    expect(store.isDirty).toBe(true)
  })

  it('routes history selections back to the run query', async () => {
    loadedStore()
    const r = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { template: '<div/>' } }] })
    const pushSpy = vi.spyOn(r, 'replace')
    const w = mount(IncidenceRateWorkbench, {
      global: { plugins: [vuetify, r], stubs },
    })
    await flushPromises()
    await w.findComponent({ name: 'PreviousRunsDialog' }).vm.$emit('select', '7')
    expect(pushSpy).toHaveBeenCalledWith({ query: expect.objectContaining({ run: '7' }) })
  })

  it('passes available targets/outcomes into the toolbar and exports csv', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const store = loadedStore()
    store.currentIR!.expression.targetIds = [11, 12]
    store.currentIR!.expression.outcomeIds = [21]
    store.setSelectedTargetOutcome(11, 21)
    store.cohortNameById.set(11, 'Target A')
    store.cohortNameById.set(12, 'Target B')
    store.cohortNameById.set(21, 'Outcome A')
    vi.mocked(getIncidenceRateReport).mockResolvedValueOnce({
      success: true,
      data: {
      summary: { totalPersons: 10, cases: 2, timeAtRisk: 30 },
      stratifyStats: [{ name: 'Row 1', totalPersons: 10, cases: 2, timeAtRisk: 30 }],
      treemapData: '{}',
      },
    })

    const r = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/', component: { template: '<div/>' } }],
    })

    const w = mount(IncidenceRateWorkbench, {
      global: { plugins: [vuetify, r, pinia], stubs },
    })
    await flushPromises()
    await flushPromises()

    const toolbar = w.findComponent({ name: 'IncidenceRateCanvasToolbar' })
    expect(toolbar.props('availableTargets')).toEqual([
      { id: 11, name: 'Target A' },
      { id: 12, name: 'Target B' },
    ])
    expect(toolbar.props('availableOutcomes')).toEqual([{ id: 21, name: 'Outcome A' }])

    await toolbar.vm.$emit('export', 'csv')

    expect(mockBuildCsvExport).toHaveBeenCalledWith({
      selectedExecutionId: null,
      report: null,
    })
  })

  it('ignores non-csv export formats and invalid run selections', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    loadedStore()

    const r = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/', component: { template: '<div/>' } }],
    })
    const replaceSpy = vi.spyOn(r, 'replace')

    const w = mount(IncidenceRateWorkbench, {
      global: { plugins: [vuetify, r, pinia], stubs },
    })
    await flushPromises()

    await w.findComponent({ name: 'IncidenceRateCanvasToolbar' }).vm.$emit('export', 'svg')
    await w.findComponent({ name: 'DataSourceRunTable' }).vm.$emit('select-result', 'not-a-number')

    expect(mockBuildCsvExport).not.toHaveBeenCalled()
    expect(replaceSpy).not.toHaveBeenCalled()
  })
})
