import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createVuetify } from 'vuetify'
import * as components from 'vuetify/components'
import * as directives from 'vuetify/directives'
import { nextTick, ref } from 'vue'
import PathwayWorkbench from '@/components/pathway/PathwayWorkbench.vue'
import { usePathwayStore } from '@/stores/pathway'
import { logger } from '@/utils/logger'
import { generatePathway, listPathwayExecutions } from '@/services/pathway.service'

const vuetify = createVuetify({ components, directives })

const composableMocks = vi.hoisted(() => {
  const design = { value: null as any }
  const results = { value: null as any }
  const load = vi.fn()
  const generation = {
    execution: { value: null as any },
    polling: { value: false },
    error: { value: null as string | null },
    start: vi.fn(),
    cancel: vi.fn(),
    stopPolling: vi.fn(),
  }

  return { design, results, load, generation, fetchSources: vi.fn(), sources: [{ sourceKey: 's1', sourceName: 'Primary source' }] }
})

const pathwayStatsMock = vi.hoisted(() => vi.fn(() => ({
  nodeName: 'Path A',
  count: 12,
  percentage: 55,
})))

vi.mock('@/services/pathway.service', () => ({
  listPathwayExecutions: vi.fn().mockResolvedValue({ success: true, data: [] }),
  getPathwayExecution: vi.fn(),
  getPathwayDesignByGeneration: vi.fn(),
  getPathwayResults: vi.fn(),
  generatePathway: vi.fn(),
  cancelPathwayGeneration: vi.fn(),
}))

vi.mock('@/composables/usePathwayResults', () => ({
  usePathwayResults: () => ({
    design: composableMocks.design,
    results: composableMocks.results,
    load: composableMocks.load,
  }),
}))

vi.mock('@/composables/usePathwayGeneration', () => ({
  usePathwayGeneration: () => composableMocks.generation,
}))

vi.mock('@/stores/datasources', () => ({
  useDataSourcesStore: () => ({
    sources: composableMocks.sources,
    generationSources: [{ sourceKey: 's1', sourceName: 'Primary source' }],
    isLoading: false,
    fetchDataSources: composableMocks.fetchSources,
  }),
}))

vi.mock('@/composables/usePermissions', () => ({
  usePermissions: () => ({ hasPermission: () => true }),
}))

vi.mock('@/utils/pathway-path-stats', () => ({
  computePathStats: pathwayStatsMock,
}))

const stubChildren = [
  'PathwayDesignForm',
  'PathwayCohortResults',
  'PathwayTableView',
  'PathwayCanvasToolbar',
  'DataSourceRunTable',
  'PreviousRunsDialog',
]

describe('PathwayWorkbench', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
    composableMocks.design.value = null
    composableMocks.results.value = null
    composableMocks.load.mockReset()
    composableMocks.generation.execution.value = null
    composableMocks.generation.polling.value = false
    composableMocks.generation.error.value = null
    composableMocks.generation.start.mockReset()
    composableMocks.generation.cancel.mockReset()
    composableMocks.generation.stopPolling.mockReset()
    pathwayStatsMock.mockClear()
  })

  it('loads missing sources and filters out datasets without completed executions', async () => {
    const sources = composableMocks.sources
    composableMocks.sources = []
    const w = mount(PathwayWorkbench, {
      props: { pathwayId: 1 },
      global: { plugins: [vuetify], stubs: stubChildren },
    })
    composableMocks.sources = sources
    await flushPromises()
    expect(composableMocks.fetchSources).toHaveBeenCalledOnce()
    const table = w.getComponent({ name: 'DataSourceRunTable' })
    expect(table.props('sources')).toHaveLength(1)
    await w.get('.atlas-switch input').setValue(true)
    expect(table.props('sources')).toEqual([])
  })

  it('logs failed source actions and refreshes the execution list after each failure', async () => {
    const log = vi.spyOn(logger, 'error').mockImplementation(() => {})
    try {
      vi.mocked(listPathwayExecutions).mockResolvedValueOnce({ success: false, error: 'offline' })
      const w = mount(PathwayWorkbench, {
        props: { pathwayId: 1 },
        global: { plugins: [vuetify], stubs: stubChildren },
      })
      await flushPromises()
      expect(log).toHaveBeenCalledWith('PathwayWorkbench', 'PathwayWorkbench listPathwayExecutions failed', 'offline')
      const table = w.getComponent({ name: 'DataSourceRunTable' })
      composableMocks.generation.error.value = 'unauthorized'
      composableMocks.generation.start.mockResolvedValue(false)
      composableMocks.generation.cancel.mockResolvedValue(false)
      table.vm.$emit('run', 's1')
      await flushPromises()
      expect(log).toHaveBeenCalledWith('PathwayWorkbench', 'PathwayWorkbench start failed', 'unauthorized')
      table.vm.$emit('cancel', 's1')
      await flushPromises()
      expect(log).toHaveBeenCalledWith('PathwayWorkbench', 'PathwayWorkbench cancel failed', 'unauthorized')
      expect(listPathwayExecutions).toHaveBeenCalledTimes(3)
    } finally {
      log.mockRestore()
    }
  })

  it('renders the empty-canvas state when no pathwayId is given', () => {
    const w = mount(PathwayWorkbench, {
      props: { pathwayId: null },
      global: { plugins: [vuetify], stubs: stubChildren },
    })
    expect(w.find('[data-testid="canvas-empty"]').exists()).toBe(true)
  })

  it('renders the design and canvas panes with a loaded pathway and no execution', () => {
    const store = usePathwayStore()
    store.createNewPathway()
    if (store.currentPathway) store.currentPathway.id = 1
    const w = mount(PathwayWorkbench, {
      props: { pathwayId: 1 },
      global: { plugins: [vuetify], stubs: stubChildren },
    })
    expect(w.find('[data-testid="workbench-design-rail"]').exists()).toBe(true)
    expect(w.find('[data-testid="workbench-canvas"]').exists()).toBe(true)
    expect(w.find('[data-testid="workbench-insights-rail"]').exists()).toBe(false)
  })

  it('shows a validation warning beside the design toggle after a refused save until the design is edited', async () => {
    const store = usePathwayStore()
    store.createNewPathway()
    store.updateMeta({ name: 'X' })
    const w = mount(PathwayWorkbench, {
      props: { pathwayId: null },
      global: { plugins: [vuetify], stubs: stubChildren },
    })
    const toggle = () => w.find('[data-testid="pathway-validation-messages-toggle"]')
    expect(toggle().exists()).toBe(false)

    await store.validatePathway()
    await nextTick()
    expect(toggle().exists()).toBe(true)
    await toggle().trigger('click')
    const dialog = w.getComponent({ name: 'AtlasDialog' })
    expect(dialog.props('modelValue')).toBe(true)
    await dialog.getComponent({ name: 'AtlasButton' }).trigger('click')
    expect(dialog.props('modelValue')).toBe(false)
    await toggle().trigger('click')
    expect(dialog.props('modelValue')).toBe(true)
    dialog.vm.$emit('update:modelValue', false)
    await nextTick()
    expect(dialog.props('modelValue')).toBe(false)

    store.addTargetCohort({ id: 1, name: 'T' })
    await nextTick()
    expect(toggle().exists()).toBe(false)
  })

  // A run the agent starts belongs to no composable on this page, so nothing
  // polled it: the workbench sat on "No runs yet" until a manual reload and a
  // perfectly good generation looked like it had never happened.
  it('polls a run the agent started, and stops once it reaches a terminal state', async () => {
    vi.useFakeTimers()
    const store = usePathwayStore()
    store.createNewPathway()
    if (store.currentPathway) store.currentPathway.id = 1
    vi.mocked(listPathwayExecutions).mockResolvedValue({
      success: true,
      data: [{ id: 9, status: 'RUNNING' }],
    } as never)

    const w = mount(PathwayWorkbench, {
      props: { pathwayId: 1 },
      global: { plugins: [vuetify], stubs: stubChildren },
    })
    await flushPromises()
    const calls = () => vi.mocked(listPathwayExecutions).mock.calls.length
    const atMount = calls()

    store.notifyAgentGeneration()
    await flushPromises()
    expect(calls(), 'the signal should trigger an immediate refresh').toBeGreaterThan(atMount)

    const afterSignal = calls()
    await vi.advanceTimersByTimeAsync(2000)
    expect(calls(), 'polling should continue while the run is RUNNING').toBeGreaterThan(afterSignal)

    vi.mocked(listPathwayExecutions).mockResolvedValue({
      success: true,
      data: [{ id: 9, status: 'COMPLETED' }],
    } as never)
    await vi.advanceTimersByTimeAsync(2000)
    const atTerminal = calls()
    await vi.advanceTimersByTimeAsync(10000)
    expect(calls(), 'polling should stop once the run finishes').toBe(atTerminal)

    w.unmount()
    vi.useRealTimers()
  })

  it('shows the new run once a run started here finishes', async () => {
    composableMocks.generation.polling = ref(true)
    const store = usePathwayStore()
    store.createNewPathway()
    if (store.currentPathway) store.currentPathway.id = 1
    vi.mocked(listPathwayExecutions).mockResolvedValue({
      success: true,
      data: [{ id: 11, status: 'RUNNING' }, { id: 9, status: 'COMPLETED' }],
    } as never)

    const w = mount(PathwayWorkbench, {
      props: { pathwayId: 1, selectedExecutionId: 9 },
      global: { plugins: [vuetify], stubs: stubChildren },
    })
    await flushPromises()
    expect(w.emitted('execution:select')).toBeUndefined()

    vi.mocked(listPathwayExecutions).mockResolvedValue({
      success: true,
      data: [{ id: 11, status: 'COMPLETED' }, { id: 9, status: 'COMPLETED' }],
    } as never)
    composableMocks.generation.polling.value = false
    await flushPromises()

    expect(w.emitted('execution:select')?.at(-1)).toEqual([11])
    w.unmount()
  })

  it('stays on the shown run when the run started here fails', async () => {
    composableMocks.generation.polling = ref(true)
    const store = usePathwayStore()
    store.createNewPathway()
    if (store.currentPathway) store.currentPathway.id = 1
    vi.mocked(listPathwayExecutions).mockResolvedValue({
      success: true,
      data: [{ id: 11, status: 'RUNNING' }, { id: 9, status: 'COMPLETED' }, { id: 7, status: 'COMPLETED' }],
    } as never)

    const w = mount(PathwayWorkbench, {
      props: { pathwayId: 1, selectedExecutionId: 7 },
      global: { plugins: [vuetify], stubs: stubChildren },
    })
    await flushPromises()

    vi.mocked(listPathwayExecutions).mockResolvedValue({
      success: true,
      data: [{ id: 11, status: 'FAILED' }, { id: 9, status: 'COMPLETED' }, { id: 7, status: 'COMPLETED' }],
    } as never)
    composableMocks.generation.polling.value = false
    await flushPromises()

    expect(w.emitted('execution:select')).toBeUndefined()
    w.unmount()
  })

  it('renders one results row per target cohort group, labelled by cohort name', async () => {
    const store = usePathwayStore()
    store.createNewPathway()
    if (store.currentPathway) {
      store.currentPathway.id = 1
      store.currentPathway.targetCohorts = [{ id: 5, name: 'Target A' }, { id: 7, name: 'Target B' }]
    }
    composableMocks.design.value = store.currentPathway
    composableMocks.results.value = {
      pathwayGroups: [
        { targetCohortId: 5, totalPathwaysCount: 10, targetCohortCount: 4 },
        { targetCohortId: 7, totalPathwaysCount: 6, targetCohortCount: 3 },
      ],
      eventCodes: [{ code: 1, isCombo: false }],
    }
    const w = mount(PathwayWorkbench, {
      props: { pathwayId: 1, selectedExecutionId: 2 },
      global: { plugins: [vuetify], stubs: stubChildren },
    })
    await flushPromises()
    const rows = w.findAllComponents({ name: 'PathwayCohortResults' })
    expect(rows.map(r => r.props('cohortName'))).toEqual(['Target A', 'Target B'])
  })

  it('toggles the rail and switches table mode', async () => {
    const store = usePathwayStore()
    store.createNewPathway()
    if (store.currentPathway) {
      store.currentPathway.id = 1
      store.currentPathway.targetCohorts = [{ id: 5, name: 'Target' }]
      store.currentPathway.eventCohorts = [{ id: 6, name: 'Event', code: 1 } as never]
    }
    composableMocks.design.value = store.currentPathway
    composableMocks.results.value = {
      pathwayGroups: [{ targetCohortId: 5, totalPathwaysCount: 10, targetCohortCount: 4 }],
      eventCodes: [{ code: 1, isCombo: false }],
    }

    const w = mount(PathwayWorkbench, {
      props: { pathwayId: 1, selectedExecutionId: 2 },
      global: { plugins: [vuetify], stubs: stubChildren },
    })
    await flushPromises()

    expect(w.find('[data-testid="workbench-design-rail"]').exists()).toBe(true)
    const toggle = w.get('.rail-toggle')
    expect(w.get('[data-testid="workbench-design-rail"]').attributes('id')).toBe(toggle.attributes('aria-controls'))
    expect(toggle.attributes('aria-expanded')).toBe('false')
    expect(w.find('main').exists()).toBe(false)
    await toggle.trigger('click')
    expect(toggle.attributes('aria-expanded')).toBe('true')

    const color = w.getComponent({ name: 'PathwayCohortResults' }).props('colors')
    expect(color('1')).toBe('#1f77b4')
    expect(color('unknown')).toBe('#ccc')
    await w.findComponent({ name: 'PathwayCanvasToolbar' }).vm.$emit('update:mode', 'tabular')
    await nextTick()
    expect(w.findComponent({ name: 'PathwayTableView' }).exists()).toBe(true)
  })

  it('starts, cancels, and opens history from the run table', async () => {
    const store = usePathwayStore()
    store.createNewPathway()
    if (store.currentPathway) store.currentPathway.id = 1
    composableMocks.design.value = store.currentPathway
    composableMocks.results.value = {
      pathwayGroups: [{ targetCohortId: 5, totalPathwaysCount: 10, targetCohortCount: 4 }],
      eventCodes: [],
    }
    composableMocks.generation.start.mockResolvedValue(true)
    composableMocks.generation.cancel.mockResolvedValue(true)
    vi.mocked(listPathwayExecutions).mockResolvedValue({
      success: true,
      data: [{ id: 11, sourceKey: 's1', status: 'COMPLETED', executionDate: Date.now() }],
    } as never)

    const w = mount(PathwayWorkbench, {
      props: { pathwayId: 1 },
      global: { plugins: [vuetify], stubs: stubChildren },
    })
    await flushPromises()

    const runTable = w.findComponent({ name: 'DataSourceRunTable' })
    await runTable.vm.$emit('run', 's1')
    await runTable.vm.$emit('cancel', 's1')
    await runTable.vm.$emit('show-history', 's1')
    await flushPromises()

    expect(composableMocks.generation.start).toHaveBeenCalledWith('s1')
    expect(composableMocks.generation.cancel).toHaveBeenCalledWith('s1')
    expect(w.findComponent({ name: 'PreviousRunsDialog' }).props('modelValue')).toBe(true)

    const history = w.getComponent({ name: 'PreviousRunsDialog' })
    history.vm.$emit('select', undefined)
    await nextTick()
    expect(history.props('modelValue')).toBe(true)
    history.vm.$emit('update:modelValue', false)
    await nextTick()
    expect(history.props('modelValue')).toBe(false)
    await runTable.vm.$emit('show-history', 's1')
    await history.vm.$emit('select', '11')
    expect(w.emitted('execution:select')?.at(-1)).toEqual([11])
  })

  it('starts a batch of sources directly and polls the list until every run has finished', async () => {
    vi.useFakeTimers()
    try {
      const store = usePathwayStore()
      store.createNewPathway()
      if (store.currentPathway) store.currentPathway.id = 1
      composableMocks.design.value = store.currentPathway
      vi.mocked(generatePathway).mockImplementation(async (_id, sourceKey) => (
        sourceKey === 's2'
          ? { success: false, error: new Error('s2 is offline') }
          : { success: true, data: null }
      ) as never)
      vi.mocked(listPathwayExecutions).mockResolvedValue({
        success: true,
        data: [
          { id: 12, sourceKey: 's1', status: 'RUNNING', executionDate: Date.now() },
          { id: 13, sourceKey: 's3', status: 'COMPLETED', executionDate: Date.now() },
        ],
      } as never)

      const w = mount(PathwayWorkbench, {
        props: { pathwayId: 1, selectedExecutionId: 13 },
        global: { plugins: [vuetify], stubs: stubChildren },
      })
      await flushPromises()

      await w.findComponent({ name: 'DataSourceRunTable' }).vm.$emit('run-many', ['s1', 's2', 's3'])
      await flushPromises()

      expect(vi.mocked(generatePathway).mock.calls).toEqual([[1, 's1'], [1, 's2'], [1, 's3']])
      expect(composableMocks.generation.start).not.toHaveBeenCalled()

      const listCalls = () => vi.mocked(listPathwayExecutions).mock.calls.length
      const afterStart = listCalls()
      await vi.advanceTimersByTimeAsync(2000)
      expect(listCalls()).toBe(afterStart + 1)

      vi.mocked(listPathwayExecutions).mockResolvedValue({
        success: true,
        data: [
          { id: 12, sourceKey: 's1', status: 'COMPLETED', executionDate: Date.now() },
          { id: 13, sourceKey: 's3', status: 'COMPLETED', executionDate: Date.now() },
        ],
      } as never)
      await vi.advanceTimersByTimeAsync(2000)
      const settled = listCalls()
      await vi.advanceTimersByTimeAsync(6000)
      expect(listCalls()).toBe(settled)
      w.unmount()
    } finally {
      vi.useRealTimers()
    }
  })

  it('selects a pathway result from the main run table eye', async () => {
    const store = usePathwayStore()
    store.createNewPathway()
    if (store.currentPathway) store.currentPathway.id = 1
    composableMocks.design.value = store.currentPathway
    composableMocks.results.value = {
      pathwayGroups: [{ targetCohortId: 5, totalPathwaysCount: 10, targetCohortCount: 4 }],
      eventCodes: [],
    }
    vi.mocked(listPathwayExecutions).mockResolvedValue({
      success: true,
      data: [{ id: 11, sourceKey: 's1', status: 'COMPLETED', executionDate: Date.now() }],
    } as never)

    const w = mount(PathwayWorkbench, {
      props: { pathwayId: 1, selectedExecutionId: 11 },
      global: { plugins: [vuetify], stubs: stubChildren },
    })
    await flushPromises()

    const runTable = w.findComponent({ name: 'DataSourceRunTable' })
    await runTable.vm.$emit('select-result', 11)
    await flushPromises()

    expect(w.emitted('execution:select')?.at(-1)).toEqual([11])
  })
})
