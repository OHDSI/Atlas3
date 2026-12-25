import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { computed } from 'vue'
import { createVuetify } from 'vuetify'
import * as components from 'vuetify/components'
import * as directives from 'vuetify/directives'
import { createPinia, setActivePinia } from 'pinia'
import { createRouter, createMemoryHistory } from 'vue-router'

import CohortGenerationSection from '@/components/cohort/CohortGenerationSection.vue'
import { useWebAPIStore } from '@/stores/webapi'
import { logger } from '@/utils/logger'
import { tr } from '../../../helpers/i18n-mock'

const mockSourceAccessFor = {
  canRead: vi.fn<(sourceId: number) => boolean>(),
  canWrite: vi.fn<(sourceId: number) => boolean>(),
}
mockSourceAccessFor.canRead.mockImplementation(() => true)
mockSourceAccessFor.canWrite.mockImplementation(() => true)

vi.mock('@/composables/useI18n', async () => {
  const { mockUseI18n } = await import('../../../helpers/i18n-mock')
  return mockUseI18n
})

vi.mock('@/composables/useEntityAccess', () => ({
  useSourceAccess: () => ({
    canRead: computed(() => true),
    canWrite: computed(() => true),
  }),
  useSourceAccessFor: () => mockSourceAccessFor,
}))

vi.mock('@/components/reports/inclusion/InclusionRuleReport.vue', () => ({
  default: { name: 'InclusionRuleReport', template: '<div />' },
}))
vi.mock('@/components/cohort-samples/CohortSamplesPanel.vue', () => ({
  default: { name: 'CohortSamplesPanel', template: '<div />' },
}))

const vuetify = createVuetify({ components, directives })

function makeRouter() {
  return createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/', component: { template: '<div />' } }],
  })
}

const generationDaimons = [
  { daimonType: 'CDM', tableQualifier: 'cdm', priority: 0 },
  { daimonType: 'Results', tableQualifier: 'results', priority: 0 },
]
const ccae = { sourceId: 1, sourceKey: 'CCAE', sourceName: 'CCAE', sourceDialect: 'postgresql', daimons: generationDaimons }
const mdcr = { sourceId: 2, sourceKey: 'MDCR', sourceName: 'MDCR', sourceDialect: 'postgresql', daimons: generationDaimons }

function mountSection(
  props: Record<string, unknown>,
  jobs: Array<Record<string, unknown>> = [],
  sourcesList: Array<Record<string, unknown>> = [],
  stubs: Record<string, unknown> = {}
) {
  return mountSectionWithRouter(props, jobs, sourcesList, stubs).wrapper
}

function mountSectionWithRouter(
  props: Record<string, unknown>,
  jobs: Array<Record<string, unknown>> = [],
  sourcesList: Array<Record<string, unknown>> = [],
  stubs: Record<string, unknown> = {}
) {
  setActivePinia(createPinia())
  const store = useWebAPIStore()
  store.sources = sourcesList as never
  for (const j of jobs) store.addGenerationJob(j as never)
  vi.spyOn(store, 'fetchSources').mockResolvedValue(undefined)
  vi.spyOn(store, 'fetchCohortGenerationInfo').mockResolvedValue(undefined)
  const router = makeRouter()
  const wrapper = mount(CohortGenerationSection, {
    attachTo: document.body,
    global: {
      plugins: [vuetify, router],
      stubs,
    },
    // validationStatus defaults to 'validated' here so the cases that are not
    // about the validation gate keep exercising the enabled path; the gate's own
    // cases pass it explicitly.
    props: { cohortId: 1, validationStatus: 'validated', ...props },
  })
  return { wrapper, router }
}

const sourceRunTableStub = {
  name: 'DataSourceRunTable',
  props: [
    'sources',
    'executions',
    'loading',
    'showPatientCount',
    'hideCancel',
    'runDisabled',
    'runDisabledReason',
    'extraActions',
  ],
  emits: ['run', 'cancel', 'show-history', 'extra-action'],
  template: `
    <div data-testid="run-table-stub">
      <button
        v-for="source in sources"
        :key="source.sourceKey"
        :data-testid="'run-btn-' + source.sourceKey"
        @click="$emit('run', source.sourceKey)"
      >run</button>
      <button
        data-testid="history-btn"
        @click="$emit('show-history', sources[0] && sources[0].sourceKey)"
      >history</button>
      <button
        data-testid="extra-btn"
        @click="$emit('extra-action', 'inclusion', sources[0] && sources[0].sourceKey)"
      >extra</button>
    </div>
  `,
}

const cohortReportDrawerStub = {
  name: 'CohortReportDrawer',
  props: ['modelValue', 'cohortId', 'sourceKey', 'reportType', 'personId'],
  emits: ['update:modelValue', 'open-profile', 'back'],
  template: `
    <div
      data-testid="cohort-report-drawer-stub"
      :data-open="String(modelValue)"
      :data-source-key="sourceKey || ''"
      :data-report-type="reportType || ''"
    >
      <button data-testid="drawer-open-profile" @click="$emit('open-profile', '42')">profile</button>
      <button data-testid="drawer-back" @click="$emit('back')">back</button>
      <button data-testid="drawer-close" @click="$emit('update:modelValue', false)">close</button>
    </div>
  `,
}

const previousRunsDialogStub = {
  name: 'PreviousRunsDialog',
  props: ['modelValue', 'sourceName', 'sourceKey', 'executions', 'latestResultOnly'],
  emits: ['update:modelValue', 'select'],
  template: `
    <div
      data-testid="previous-runs-dialog-stub"
      :data-open="String(modelValue)"
      :data-source-key="sourceKey || ''"
      :data-source-name="sourceName || ''"
    >
      <button data-testid="history-select" @click="$emit('select')">select</button>
    </div>
  `,
}

const tooltipStub = {
  AtlasTooltip: {
    name: 'AtlasTooltip',
    template: '<div class="tt-stub"><slot name="activator" :props="{}" /><slot /></div>',
  },
}

describe('CohortGenerationSection', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockSourceAccessFor.canRead.mockImplementation(() => true)
    mockSourceAccessFor.canWrite.mockImplementation(() => true)
    document.body.innerHTML = ''
  })

  const stubs = {
    DataSourceRunTable: sourceRunTableStub,
    CohortReportDrawer: cohortReportDrawerStub,
    PreviousRunsDialog: previousRunsDialogStub,
  }

  it.each([
    [30, '30s ago'],
    [120, '2m ago'],
    [7200, '2h ago'],
    [172800, '2d ago'],
  ] as const)('shows the most recent completed run as %s seconds old', async (seconds, time) => {
    const now = Date.parse('2025-05-01T12:00:00Z')
    const clock = vi.spyOn(Date, 'now').mockReturnValue(now)
    try {
      const job = { cohortDefinitionId: 1, status: 'COMPLETE' }
      const wrapper = mountSection({}, [
        { ...job, id: 1, sourceKey: 'CCAE', startTime: '2025-01-01T00:00:00Z' },
        { ...job, id: 2, sourceKey: 'MDCR', startTime: new Date(now - seconds * 1000).toISOString() },
      ], [], stubs)
      await flushPromises()
      const section = wrapper.getComponent({ name: 'AtlasCollapsibleSection' })
      expect(section.props('meta')).toBe(tr('cohortDefinitions.generation.section.lastRunMeta', {
        time, source: 'MDCR',
      }))
      expect(section.props('stateChip')).toMatchObject({ label: '2 / 2 generated' })
    } finally {
      clock.mockRestore()
    }
  })

  it('uses source keys for unnamed datasets and exposes elapsed milliseconds in history', async () => {
    const startTime = '2025-01-01T00:00:00Z'
    const endTime = '2025-01-01T00:00:05Z'
    const wrapper = mountSection({}, [
      { id: 1, cohortDefinitionId: 1, sourceKey: 'CCAE', status: 'CANCELED', startTime, endTime },
    ], [{ ...ccae, sourceName: undefined }], stubs)
    await flushPromises()
    const section = wrapper.getComponent({ name: 'AtlasCollapsibleSection' })
    expect(section.props('stateChip')).toMatchObject({ tone: 'neutral' })
    const table = wrapper.getComponent({ name: 'DataSourceRunTable' })
    expect(table.props('sources')).toMatchObject([{ sourceName: 'CCAE' }])
    await wrapper.get('[data-testid="history-btn"]').trigger('click')
    const history = wrapper.getComponent({ name: 'PreviousRunsDialog' })
    expect(history.props('sourceName')).toBe('CCAE')
    expect(history.props('executions')).toMatchObject([{
      startTime: Date.parse(startTime), endTime: Date.parse(endTime), duration: 5000,
    }])
    await wrapper.setProps({ cohortId: null })
    expect(history.props('executions')).toEqual([])
    history.vm.$emit('update:modelValue', false)
    await flushPromises()
    expect(wrapper.findComponent({ name: 'PreviousRunsDialog' }).exists()).toBe(false)
  })

  it.each(['inclusion', 'samples'])('restores a linked %s report after the first save', async report => {
    const { wrapper, router } = mountSectionWithRouter({ cohortId: null }, [], [ccae], stubs)
    await router.push({ query: { report, source: 'CCAE' } })
    const store = useWebAPIStore()
    expect(store.fetchCohortGenerationInfo).not.toHaveBeenCalled()
    await wrapper.setProps({ cohortId: 9 })
    await flushPromises()
    expect(store.fetchSources).toHaveBeenCalledTimes(2)
    expect(store.fetchCohortGenerationInfo).toHaveBeenCalledWith(9)
    expect(wrapper.getComponent({ name: 'CohortReportDrawer' }).props()).toMatchObject({
      modelValue: true, sourceKey: 'CCAE', reportType: report,
    })
  })

  it.each([
    { report: 'samples', source: 'UNKNOWN' },
    { report: 'inclusion' },
    { report: 'profile', source: 'CCAE' },
  ])('ignores invalid report links %o', async query => {
    const { wrapper, router } = mountSectionWithRouter({ cohortId: null }, [], [ccae], stubs)
    await router.push({ query })
    await wrapper.setProps({ cohortId: 1 })
    await flushPromises()
    expect(wrapper.getComponent({ name: 'CohortReportDrawer' }).props('modelValue')).toBe(false)
  })

  it('returns from a patient profile to samples and preserves other query parameters', async () => {
    const { wrapper, router } = mountSectionWithRouter({}, [], [ccae], stubs)
    await router.push({ query: { tab: 'generation' } })
    const table = wrapper.getComponent({ name: 'DataSourceRunTable' })
    const drawer = wrapper.getComponent({ name: 'CohortReportDrawer' })
    table.vm.$emit('extra-action', 'unknown', 'CCAE')
    await flushPromises()
    expect(drawer.props('modelValue')).toBe(false)
    table.vm.$emit('extra-action', 'samples', 'CCAE')
    await flushPromises()
    expect(router.currentRoute.value.query).toEqual({ tab: 'generation', report: 'samples', source: 'CCAE' })
    await drawer.get('[data-testid="drawer-open-profile"]').trigger('click')
    expect(drawer.props()).toMatchObject({ reportType: 'profile', personId: '42' })
    await drawer.get('[data-testid="drawer-back"]').trigger('click')
    expect(drawer.props()).toMatchObject({ reportType: 'samples', personId: null })
    await drawer.get('[data-testid="drawer-close"]').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.query).toEqual({ tab: 'generation' })
  })

  it('ignores pending table actions after switching to an unsaved cohort', async () => {
    // Keep the callbacks a row captured while the original cohort was still selected.
    const wrapper = mountSection({}, [], [ccae], {
      ...stubs,
      DataSourceRunTable: {
        name: 'DataSourceRunTable',
        props: ['onRun', 'onCancel'],
        template: '<div />',
      },
    })
    await flushPromises()
    const store = useWebAPIStore()
    const run = vi.spyOn(store, 'generateCohort').mockResolvedValue(undefined as never)
    const cancel = vi.spyOn(store, 'cancelCohortGeneration').mockResolvedValue(undefined)
    const { onRun, onCancel } = wrapper.getComponent({ name: 'DataSourceRunTable' }).props()
    await wrapper.setProps({ cohortId: null })
    await onRun('CCAE')
    await onCancel('CCAE')
    expect(run).not.toHaveBeenCalled()
    expect(cancel).not.toHaveBeenCalled()
  })

  it('keeps history open when a selected run has no source key', async () => {
    const wrapper = mountSection({}, [], [ccae], stubs)
    await flushPromises()
    wrapper.getComponent({ name: 'DataSourceRunTable' }).vm.$emit('show-history', '')
    await flushPromises()
    await wrapper.get('[data-testid="history-select"]').trigger('click')
    expect(wrapper.findComponent({ name: 'PreviousRunsDialog' }).exists()).toBe(true)
    expect(wrapper.getComponent({ name: 'CohortReportDrawer' }).props('modelValue')).toBe(false)
  })

  it.each([
    ['run', 'generateCohort', 'generate'],
    ['cancel', 'cancelCohortGeneration', 'cancel'],
  ] as const)('logs the source when %s fails', async (event, method, action) => {
    const wrapper = mountSection({}, [], [ccae], stubs)
    await flushPromises()
    const error = new Error('Unavailable')
    const request = vi.spyOn(useWebAPIStore(), method).mockRejectedValueOnce(error)
    const log = vi.spyOn(logger, 'error').mockImplementation(() => {})
    try {
      wrapper.getComponent({ name: 'DataSourceRunTable' }).vm.$emit(event, 'CCAE')
      await flushPromises()
      expect(request).toHaveBeenCalledWith(1, 'CCAE')
      expect(log).toHaveBeenCalledWith('CohortGenerationSection', `${action} failed for CCAE`, error)
    } finally {
      log.mockRestore()
    }
  })

  it('shows "Save cohort to generate" chip when cohortId is null', async () => {
    const wrapper = mountSection({ cohortId: null }, [], [ccae])
    await flushPromises()
    expect(wrapper.text()).toMatch(/Save cohort to generate/)
  })

  it('shows "No generations yet" chip when saved with no jobs', async () => {
    const wrapper = mountSection({ cohortId: 1 }, [], [ccae, mdcr])
    await flushPromises()
    expect(wrapper.text()).toMatch(/No generations yet/)
  })

  it('shows "N / M generated" chip with mixed jobs', async () => {
    const wrapper = mountSection(
      { cohortId: 1 },
      [{ id: 1, cohortDefinitionId: 1, sourceKey: 'CCAE', status: 'COMPLETE', personCount: 8420 }],
      [ccae, mdcr]
    )
    await flushPromises()
    expect(wrapper.text()).toMatch(/1 \/ 2 generated/)
  })

  it('shows a danger state chip when a generation fails', async () => {
    const wrapper = mountSection(
      { cohortId: 1 },
      [{ id: 1, cohortDefinitionId: 1, sourceKey: 'CCAE', status: 'FAILED', failMessage: 'boom' }],
      [ccae]
    )
    await flushPromises()
    const section = wrapper.findComponent({ name: 'AtlasCollapsibleSection' })
    expect(section.props('stateChip')).toMatchObject({
      label: tr('cohortDefinitions.generation.section.statusCount', { done: 0, total: 1 }),
      tone: 'danger',
    })
  })

  it('shows the no-sources alert when a saved cohort has no data sources', async () => {
    const wrapper = mountSection({ cohortId: 1 }, [], [])
    await flushPromises()
    expect(wrapper.text()).toContain(tr('components.generation.noSourcesConfigured'))
  })

  it('starts collapsed when no jobs exist', async () => {
    const wrapper = mountSection({ cohortId: 1 }, [], [ccae])
    await flushPromises()
    const header = wrapper.find('[data-testid="cs-header"]')
    expect(header.attributes('aria-expanded')).toBe('false')
  })

  it('starts collapsed even when jobs exist (dataset list hidden by default)', async () => {
    const wrapper = mountSection(
      { cohortId: 1 },
      [{ id: 1, cohortDefinitionId: 1, sourceKey: 'CCAE', status: 'COMPLETE', personCount: 8420 }],
      [ccae]
    )
    await flushPromises()
    const header = wrapper.find('[data-testid="cs-header"]')
    expect(header.attributes('aria-expanded')).toBe('false')
  })

  it('opens drawer when row Inclusion-report button is clicked on a complete row', async () => {
    const wrapper = mountSection(
      { cohortId: 1 },
      [{ id: 1, cohortDefinitionId: 1, sourceKey: 'CCAE', status: 'COMPLETE', personCount: 8420 }],
      [ccae]
    )
    await flushPromises()
    const btn = wrapper.find('[data-testid="row-extra-inclusion-CCAE"]')
    expect(btn.exists()).toBe(true)
    expect(btn.attributes('disabled')).toBeUndefined()
    await btn.trigger('click')
    await flushPromises()
    expect(document.querySelector('[data-testid="cohort-report-drawer"]')).not.toBeNull()
  })

  it('opens the inclusion report from the generation history eye icon (#217)', async () => {
    const wrapper = mountSection(
      { cohortId: 1 },
      [{ id: 7, cohortDefinitionId: 1, sourceKey: 'CCAE', status: 'COMPLETE', personCount: 8420 }],
      [ccae]
    )
    await flushPromises()

    await wrapper.find('[data-testid="history-btn-CCAE"]').trigger('click')
    await flushPromises()

    const eye = document.querySelector('[data-testid="view-btn-7"]') as HTMLButtonElement
    expect(eye).not.toBeNull()
    expect(eye.disabled).toBe(false)
    // The icon carried only an aria-label before, so a sighted mouse user had
    // no way to tell what it did.
    expect(eye.getAttribute('aria-label')).toBe(tr('components.analysisExecution.viewResults'))

    eye.click()
    await flushPromises()

    expect(document.querySelector('[data-testid="cohort-report-drawer"]')).not.toBeNull()
  })

  it('disables the history eye icon on runs whose results no longer exist (#217)', async () => {
    // Cohort results are keyed by cohort + source, so a second generation
    // overwrites the first and WebAPI cannot serve the older run's report.
    const wrapper = mountSection(
      { cohortId: 1 },
      [
        { id: 1, cohortDefinitionId: 1, sourceKey: 'CCAE', status: 'COMPLETE', personCount: 10, startTime: 1000 },
        { id: 2, cohortDefinitionId: 1, sourceKey: 'CCAE', status: 'COMPLETE', personCount: 20, startTime: 2000 },
      ],
      [ccae]
    )
    await flushPromises()

    await wrapper.find('[data-testid="history-btn-CCAE"]').trigger('click')
    await flushPromises()

    const newest = document.querySelector('[data-testid="view-btn-2"]') as HTMLButtonElement
    const older = document.querySelector('[data-testid="view-btn-1"]') as HTMLButtonElement
    expect(newest.disabled).toBe(false)
    expect(older.disabled).toBe(true)
    expect(older.getAttribute('aria-label')).toBe(
      'Superseded: only the most recent run keeps its results'
    )
  })

  it('stops polling when the section unmounts for a saved cohort', async () => {
    const wrapper = mountSection({ cohortId: 1 }, [], [ccae])
    await flushPromises()
    const store = useWebAPIStore()
    const spy = vi.spyOn(store, 'stopPolling')

    wrapper.unmount()

    expect(spy).toHaveBeenCalledWith(1)
  })

  it('disables Inclusion report and Samples buttons for non-complete rows', async () => {
    const wrapper = mountSection(
      { cohortId: 1 },
      [{ id: 1, cohortDefinitionId: 1, sourceKey: 'CCAE', status: 'RUNNING' }],
      [ccae]
    )
    await flushPromises()
    expect(wrapper.find('[data-testid="row-extra-inclusion-CCAE"]').attributes('disabled')).toBeDefined()
    expect(wrapper.find('[data-testid="row-extra-samples-CCAE"]').attributes('disabled')).toBeDefined()
  })

  it('cancels an active cohort generation from the source row', async () => {
    const wrapper = mountSection(
      { cohortId: 1 },
      [{ id: 1, cohortDefinitionId: 1, sourceKey: 'CCAE', status: 'RUNNING' }],
      [ccae]
    )
    await flushPromises()
    const store = useWebAPIStore()
    const spy = vi.spyOn(store, 'cancelCohortGeneration').mockResolvedValue(undefined)

    await wrapper.find('[data-testid="run-btn-CCAE"]').trigger('click')

    expect(spy).toHaveBeenCalledWith(1, 'CCAE')
  })
})

describe('CohortGenerationSection — CRITICAL design findings block generation', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockSourceAccessFor.canRead.mockImplementation(() => true)
    mockSourceAccessFor.canWrite.mockImplementation(() => true)
    document.body.innerHTML = ''
  })

  it('disables per-source Generate and explains why when a CRITICAL finding exists', async () => {
    const wrapper = mountSection({ cohortId: 1, criticalCount: 1 }, [], [ccae], tooltipStub)
    await flushPromises()
    expect(wrapper.find('[data-testid="run-btn-CCAE"]').attributes('disabled')).toBeDefined()
    expect(wrapper.text()).toContain(tr('const.disabledReason.invalidDesign'))
  })

  it('does not call generateCohort for a design with a CRITICAL finding', async () => {
    const wrapper = mountSection({ cohortId: 1, criticalCount: 1 }, [], [ccae], tooltipStub)
    await flushPromises()
    const store = useWebAPIStore()
    const spy = vi.spyOn(store, 'generateCohort').mockResolvedValue(undefined as never)
    await wrapper.find('[data-testid="run-btn-CCAE"]').trigger('click')
    await flushPromises()
    expect(spy).not.toHaveBeenCalled()
  })

  it('allows generation when findings are only WARNING or INFO', async () => {
    const wrapper = mountSection({ cohortId: 1, criticalCount: 0 }, [], [ccae], tooltipStub)
    await flushPromises()
    expect(wrapper.find('[data-testid="run-btn-CCAE"]').attributes('disabled')).toBeUndefined()
    expect(wrapper.text()).not.toContain(tr('const.disabledReason.invalidDesign'))
    const store = useWebAPIStore()
    const spy = vi.spyOn(store, 'generateCohort').mockResolvedValue(undefined as never)
    await wrapper.find('[data-testid="run-btn-CCAE"]').trigger('click')
    await flushPromises()
    expect(spy).toHaveBeenCalledWith(1, 'CCAE')
  })
})

// ATLAS 2.15 cohort-definition-manager.js canGenerate is
// `!(isDirty || isNew) && hasInitialEvent && criticalCount() <= 0`; without the
// isDirty term WebAPI would generate the last saved expression while the editor
// shows the edited one.
describe('CohortGenerationSection — unsaved changes block generation', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockSourceAccessFor.canRead.mockImplementation(() => true)
    mockSourceAccessFor.canWrite.mockImplementation(() => true)
    document.body.innerHTML = ''
  })

  it('disables per-source Generate and explains why when the design is dirty', async () => {
    const wrapper = mountSection({ cohortId: 1, isDirty: true }, [], [ccae], tooltipStub)
    await flushPromises()
    expect(wrapper.find('[data-testid="run-btn-CCAE"]').attributes('disabled')).toBeDefined()
    expect(wrapper.text()).toContain(tr('const.disabledReason.dirty'))
  })

  it('does not call generateCohort for a dirty design', async () => {
    const wrapper = mountSection({ cohortId: 1, isDirty: true }, [], [ccae], tooltipStub)
    await flushPromises()
    const store = useWebAPIStore()
    const spy = vi.spyOn(store, 'generateCohort').mockResolvedValue(undefined as never)
    await wrapper.find('[data-testid="run-btn-CCAE"]').trigger('click')
    await flushPromises()
    expect(spy).not.toHaveBeenCalled()
  })

  it('allows generation once the saved cohort is clean', async () => {
    const wrapper = mountSection({ cohortId: 1, isDirty: false }, [], [ccae], tooltipStub)
    await flushPromises()
    expect(wrapper.find('[data-testid="run-btn-CCAE"]').attributes('disabled')).toBeUndefined()
    expect(wrapper.text()).not.toContain(tr('const.disabledReason.dirty'))
    const store = useWebAPIStore()
    const spy = vi.spyOn(store, 'generateCohort').mockResolvedValue(undefined as never)
    await wrapper.find('[data-testid="run-btn-CCAE"]').trigger('click')
    await flushPromises()
    expect(spy).toHaveBeenCalledWith(1, 'CCAE')
  })

  it('opens and closes the report drawer from a row extra action', async () => {
    const { wrapper, router } = mountSectionWithRouter(
      { cohortId: 1 },
      [{ id: 1, cohortDefinitionId: 1, sourceKey: 'CCAE', status: 'COMPLETE', personCount: 10 }],
      [ccae],
      {
        DataSourceRunTable: sourceRunTableStub,
        CohortReportDrawer: cohortReportDrawerStub,
        PreviousRunsDialog: previousRunsDialogStub,
      }
    )
    await flushPromises()

    await wrapper.find('[data-testid="extra-btn"]').trigger('click')
    await flushPromises()

    const drawer = wrapper.findComponent({ name: 'CohortReportDrawer' })
    expect(drawer.props('modelValue')).toBe(true)
    expect(drawer.props('reportType')).toBe('inclusion')
    expect(drawer.props('sourceKey')).toBe('CCAE')
    expect(router.currentRoute.value.query).toMatchObject({ report: 'inclusion', source: 'CCAE' })

    await drawer.find('[data-testid="drawer-close"]').trigger('click')
    await flushPromises()

    expect(drawer.props('modelValue')).toBe(false)
    expect(router.currentRoute.value.query).toEqual({})
  })

  it('opens history and replays the inclusion report from a selected run', async () => {
    const { wrapper } = mountSectionWithRouter(
      { cohortId: 1 },
      [{ id: 1, cohortDefinitionId: 1, sourceKey: 'CCAE', status: 'COMPLETE', personCount: 10 }],
      [ccae],
      {
        DataSourceRunTable: sourceRunTableStub,
        CohortReportDrawer: cohortReportDrawerStub,
        PreviousRunsDialog: previousRunsDialogStub,
      }
    )
    await flushPromises()

    await wrapper.find('[data-testid="history-btn"]').trigger('click')
    await flushPromises()
    expect(wrapper.findComponent({ name: 'PreviousRunsDialog' }).props('modelValue')).toBe(true)

    await wrapper.find('[data-testid="history-select"]').trigger('click')
    await flushPromises()

    const drawer = wrapper.findComponent({ name: 'CohortReportDrawer' })
    expect(drawer.props('modelValue')).toBe(true)
    expect(drawer.props('reportType')).toBe('inclusion')

    await drawer.find('[data-testid="drawer-open-profile"]').trigger('click')
    await flushPromises()
    expect(drawer.props('reportType')).toBe('profile')

    await drawer.find('[data-testid="drawer-back"]').trigger('click')
    await flushPromises()
    expect(drawer.props('reportType')).toBe('samples')
  })

  it('reports the invalid design before the dirty flag, as 2.15 orders them', async () => {
    const wrapper = mountSection(
      { cohortId: 1, isDirty: true, criticalCount: 1 },
      [],
      [ccae],
      tooltipStub
    )
    await flushPromises()
    expect(wrapper.text()).toContain(tr('const.disabledReason.invalidDesign'))
    expect(wrapper.text()).not.toContain(tr('const.disabledReason.dirty'))
  })
})

// criticalCount is 0 until the first validateCohortDefinition round-trip resolves
// (behind a 2000ms debounce), so a gate reading only criticalCount opens for the
// first seconds of every cohort, whatever is wrong with it. validationStatus
// separates "nothing found" from "nothing checked".
describe('CohortGenerationSection — unvalidated designs block generation', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockSourceAccessFor.canRead.mockImplementation(() => true)
    mockSourceAccessFor.canWrite.mockImplementation(() => true)
    document.body.innerHTML = ''
  })

  it('disables Generate before the first validation completes, despite a zero CRITICAL count', async () => {
    const wrapper = mountSection(
      { cohortId: 1, criticalCount: 0, isDirty: false, validationStatus: 'unvalidated' },
      [],
      [ccae],
      tooltipStub
    )
    await flushPromises()
    expect(wrapper.find('[data-testid="run-btn-CCAE"]').attributes('disabled')).toBeDefined()
    expect(wrapper.findComponent({ name: 'DataSourceRunTable' }).props('runDisabledReason')).toBe(
      'Loading...'
    )
  })

  it('disables Generate while a validation request is in flight', async () => {
    const wrapper = mountSection(
      { cohortId: 1, criticalCount: 0, isDirty: false, validationStatus: 'validating' },
      [],
      [ccae],
      tooltipStub
    )
    await flushPromises()
    expect(wrapper.find('[data-testid="run-btn-CCAE"]').attributes('disabled')).toBeDefined()
  })

  it('does not call generateCohort before the design has been validated', async () => {
    const wrapper = mountSection(
      { cohortId: 1, criticalCount: 0, isDirty: false, validationStatus: 'unvalidated' },
      [],
      [ccae],
      tooltipStub
    )
    await flushPromises()
    const store = useWebAPIStore()
    const spy = vi.spyOn(store, 'generateCohort').mockResolvedValue(undefined as never)
    await wrapper.find('[data-testid="run-btn-CCAE"]').trigger('click')
    await flushPromises()
    expect(spy).not.toHaveBeenCalled()
  })

  it('releases Generate once validation resolves clean', async () => {
    const wrapper = mountSection(
      { cohortId: 1, criticalCount: 0, isDirty: false, validationStatus: 'unvalidated' },
      [],
      [ccae],
      tooltipStub
    )
    await flushPromises()
    await wrapper.setProps({ validationStatus: 'validated' })
    await flushPromises()
    expect(wrapper.find('[data-testid="run-btn-CCAE"]').attributes('disabled')).toBeUndefined()
    const store = useWebAPIStore()
    const spy = vi.spyOn(store, 'generateCohort').mockResolvedValue(undefined as never)
    await wrapper.find('[data-testid="run-btn-CCAE"]').trigger('click')
    await flushPromises()
    expect(spy).toHaveBeenCalledWith(1, 'CCAE')
  })

  // ATLAS 2.15 has no term for "not checked yet" (js/const.js disabledReasons), so
  // its invalid-then-dirty precedence stays intact and the transient reason is
  // reported only when it is the sole blocker.
  it('reports the dirty flag ahead of the pending validation', async () => {
    const wrapper = mountSection(
      { cohortId: 1, criticalCount: 0, isDirty: true, validationStatus: 'unvalidated' },
      [],
      [ccae],
      tooltipStub
    )
    await flushPromises()
    expect(wrapper.findComponent({ name: 'DataSourceRunTable' }).props('runDisabledReason')).toBe(
      tr('const.disabledReason.dirty')
    )
  })
})
