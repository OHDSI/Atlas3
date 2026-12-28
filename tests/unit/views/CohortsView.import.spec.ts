/**
 * Component Tests: CohortsView cohort JSON import flow
 *
 * `confirmImport` parses JSON, validates shape, saves, navigates and
 * handles four distinct failure paths. This file exercises those paths
 * directly (as opposed to CohortsView.spec.ts's "Import Dialog" describe
 * block, which only checks that the dialog opens and closes).
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { createVuetify } from 'vuetify'
import * as components from 'vuetify/components'
import * as directives from 'vuetify/directives'
import { ref } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import type { CohortDefinitionSummary } from '@/models/webapi.types'

// Mock vue-router
vi.mock('vue-router', () => ({
  useRouter: vi.fn(),
  useRoute: vi.fn()
}))

// Mock useI18n
vi.mock('@/composables/useI18n', () => ({
  useI18n: vi.fn()
}))

// Mock useCohorts composable
vi.mock('@/composables/useCohorts', () => ({
  useCohorts: vi.fn()
}))

// Mock usePagination composable
vi.mock('@/composables/usePagination', () => ({
  usePagination: vi.fn()
}))

// Mock webapi services
vi.mock('@/services/cohort-definition.service', () => ({
  availableCohortName: vi.fn(),
  deleteCohort: vi.fn(),
  getCohortDefinition: vi.fn(),
  getCohortPrintFriendly: vi.fn(),
  saveCohortDefinition: vi.fn()
}))

import { ApiError } from '@/services/api-error'

// Mock logger
vi.mock('@/utils/logger', () => ({
  logger: {
    debug: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
    warn: vi.fn()
  }
}))

// usePermissions reads from the auth store (not initialised here); mock as
// a permissive admin so CohortsView's gated buttons stay visible in the tests.
vi.mock('@/composables/usePermissions', () => ({
  usePermissions: () => ({
    hasPermission: () => true,
    hasAnyPermission: () => true,
    hasAllPermissions: () => true,
    cacheHitRate: ref(0),
    clearCache: vi.fn(),
  }),
}))

// Mock child components
vi.mock('@/components/cohort/CohortGrid.vue', () => ({
  default: {
    name: 'CohortGrid',
    template: '<div class="cohort-grid-mock"></div>',
    props: ['cohorts', 'loading', 'error', 'searchQuery', 'selectedTags', 'canCopy', 'copyingId']
  }
}))

vi.mock('@/components/cohort/CohortTable.vue', () => ({
  default: {
    name: 'CohortTable',
    template: '<div class="cohort-table-mock"></div>',
    props: ['cohorts', 'loading', 'error', 'searchQuery', 'selectedTags', 'canCopy', 'copyingId']
  }
}))

vi.mock('@/components/cohort/CohortPagination.vue', () => ({
  default: {
    name: 'CohortPagination',
    template: '<div class="cohort-pagination-mock"></div>',
    props: ['page', 'itemsPerPage', 'itemsPerPageOptions', 'totalItems', 'canGoPrevious', 'canGoNext', 'rangeDisplay']
  }
}))

vi.mock('@/components/cohort/CohortFilters.vue', () => ({
  default: {
    name: 'CohortFilters',
    template: '<div class="cohort-filters-mock"><slot name="actions" /></div>',
    props: ['filters', 'availableTags', 'availableAuthors', 'activeFilterCount']
  }
}))

// Import after mocks are set up
import CohortsView from '@/views/CohortsView.vue'

// Now we can import the mocked modules to access their mocks
import { useRouter, useRoute } from 'vue-router'
import { useI18n } from '@/composables/useI18n'
import { useCohorts } from '@/composables/useCohorts'
import { usePagination } from '@/composables/usePagination'
import { availableCohortName, saveCohortDefinition } from '@/services/cohort-definition.service'
import { createI18nMock, tr } from '../../helpers/i18n-mock'

// Create mock implementations
const mockPush = vi.fn()
const mockFetchCohorts = vi.fn()
const mockClearFilters = vi.fn()
const mockCohorts = ref<CohortDefinitionSummary[]>([])
const mockLoading = ref(false)
const mockFiltering = ref(false)
const mockError = ref<Error | null>(null)
const mockSearchQuery = ref('')
const mockFilters = ref({
  searchQuery: '',
  selectedTags: [] as string[],
  author: '',
  createdDateRange: {},
  modifiedDateRange: {}
})
const mockFilteredCohorts = ref<CohortDefinitionSummary[]>([])
const mockAvailableTags = ref<string[]>([])
const mockAvailableAuthors = ref<string[]>([])
const mockActiveFilterCount = ref(0)
const mockPage = ref(1)
const mockItemsPerPage = ref(60)
const mockNextPage = vi.fn()
const mockPreviousPage = vi.fn()
const mockSetItemsPerPage = vi.fn()

// Setup mock implementations
vi.mocked(useRouter).mockReturnValue({
  push: mockPush
} as any)

vi.mocked(useRoute).mockReturnValue({
  query: {}
} as any)

vi.mocked(useI18n).mockReturnValue(createI18nMock())

vi.mocked(useCohorts).mockReturnValue({
  cohorts: mockCohorts,
  loading: mockLoading,
  filtering: mockFiltering,
  error: mockError,
  searchQuery: mockSearchQuery,
  filters: mockFilters,
  filteredCohorts: mockFilteredCohorts,
  availableTags: mockAvailableTags,
  availableAuthors: mockAvailableAuthors,
  activeFilterCount: mockActiveFilterCount,
  fetchCohorts: mockFetchCohorts,
  clearFilters: mockClearFilters
} as any)

vi.mocked(usePagination).mockReturnValue({
  page: mockPage,
  itemsPerPage: mockItemsPerPage,
  itemsPerPageOptions: [60, 120, 240],
  canGoPrevious: ref(false),
  canGoNext: ref(true),
  rangeDisplay: ref('1-60 of 100'),
  nextPage: mockNextPage,
  previousPage: mockPreviousPage,
  setItemsPerPage: mockSetItemsPerPage
} as any)

const vuetify = createVuetify({ components, directives })

describe('CohortsView cohort import', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    setActivePinia(createPinia())
  })

  it('rejects malformed JSON with an invalid-JSON message and does not save', async () => {
    const wrapper = mount(CohortsView, { global: { plugins: [vuetify] } })
    wrapper.vm.importName = 'My Cohort'
    wrapper.vm.importJson = '{ not json'

    await wrapper.vm.confirmImport()

    expect(wrapper.vm.importError).toBe(tr('cohortDefinitions.importInvalidJson'))
    expect(saveCohortDefinition).not.toHaveBeenCalled()
  })

  it('rejects a JSON scalar with a shape message and does not save', async () => {
    const wrapper = mount(CohortsView, { global: { plugins: [vuetify] } })
    wrapper.vm.importName = 'My Cohort'
    wrapper.vm.importJson = '42'

    await wrapper.vm.confirmImport()

    expect(wrapper.vm.importError).toBe(tr('cohortDefinitions.importInvalidShape'))
    expect(saveCohortDefinition).not.toHaveBeenCalled()
  })

  it('rejects JSON null with a shape message and does not save', async () => {
    const wrapper = mount(CohortsView, { global: { plugins: [vuetify] } })
    wrapper.vm.importName = 'My Cohort'
    wrapper.vm.importJson = 'null'

    await wrapper.vm.confirmImport()

    expect(wrapper.vm.importError).toBe(tr('cohortDefinitions.importInvalidShape'))
    expect(saveCohortDefinition).not.toHaveBeenCalled()
  })

  it('saves a valid object with the trimmed name and SIMPLE_EXPRESSION type', async () => {
    vi.mocked(saveCohortDefinition).mockResolvedValue({
      success: true,
      data: { id: 77, name: 'My Cohort' },
    })
    const wrapper = mount(CohortsView, { global: { plugins: [vuetify] } })
    wrapper.vm.importName = '  My Cohort  '
    wrapper.vm.importJson = '{"ConceptSets":[],"PrimaryCriteria":{"CriteriaList":[]}}'

    await wrapper.vm.confirmImport()

    expect(saveCohortDefinition).toHaveBeenCalledWith({
      name: 'My Cohort',
      expressionType: 'SIMPLE_EXPRESSION',
      expression: { ConceptSets: [], PrimaryCriteria: { CriteriaList: [] } },
    })
    expect(wrapper.vm.importError).toBeNull()
  })

  it('navigates to the new cohort and refreshes the list on success', async () => {
    vi.mocked(saveCohortDefinition).mockResolvedValue({
      success: true,
      data: { id: 77, name: 'My Cohort' },
    })
    const wrapper = mount(CohortsView, { global: { plugins: [vuetify] } })
    wrapper.vm.handleImportCohort()
    expect(wrapper.vm.showImportDialog).toBe(true)
    wrapper.vm.importName = 'My Cohort'
    wrapper.vm.importJson = '{"ConceptSets":[]}'

    await wrapper.vm.confirmImport()

    expect(mockFetchCohorts).toHaveBeenCalled()
    expect(mockPush).toHaveBeenCalledWith('/cohorts/77')
    expect(wrapper.vm.showImportDialog).toBe(false)
  })

  it('reports failure and stays on the dialog when the save returns an error result', async () => {
    vi.mocked(saveCohortDefinition).mockResolvedValue({
      success: false,
      error: new ApiError('boom', 500, null),
    })
    const wrapper = mount(CohortsView, { global: { plugins: [vuetify] } })
    wrapper.vm.handleImportCohort()
    wrapper.vm.importName = 'My Cohort'
    wrapper.vm.importJson = '{"ConceptSets":[]}'

    await wrapper.vm.confirmImport()

    expect(wrapper.vm.importError).toBe(tr('cohortDefinitions.importFailed'))
    expect(wrapper.vm.showImportDialog).toBe(true)
    expect(mockPush).not.toHaveBeenCalled()
  })

  it('says the name is taken when the server rejects it as a duplicate', async () => {
    vi.mocked(saveCohortDefinition).mockResolvedValue({
      success: false,
      error: new ApiError('HTTP 409: Key (name)=(My Cohort) already exists.', 409, null),
    })
    const wrapper = mount(CohortsView, { global: { plugins: [vuetify] } })
    wrapper.vm.handleImportCohort()
    wrapper.vm.importName = 'My Cohort'
    wrapper.vm.importJson = '{"ConceptSets":[]}'

    await wrapper.vm.confirmImport()

    expect(wrapper.vm.importError).toBe(tr('cohortDefinitions.nameExists'))
    expect(wrapper.vm.showImportDialog).toBe(true)
    expect(mockPush).not.toHaveBeenCalled()
  })

  it('reports failure when the save resolves without an id', async () => {
    vi.mocked(saveCohortDefinition).mockResolvedValue({
      success: true,
      data: { name: 'My Cohort' },
    })
    const wrapper = mount(CohortsView, { global: { plugins: [vuetify] } })
    wrapper.vm.importName = 'My Cohort'
    wrapper.vm.importJson = '{"ConceptSets":[]}'

    await wrapper.vm.confirmImport()

    expect(wrapper.vm.importError).toBe(tr('cohortDefinitions.importFailed'))
    expect(mockPush).not.toHaveBeenCalled()
  })

  it('clears the importing flag after a thrown save', async () => {
    vi.mocked(saveCohortDefinition).mockRejectedValue(new Error('network'))
    const wrapper = mount(CohortsView, { global: { plugins: [vuetify] } })
    wrapper.vm.importName = 'My Cohort'
    wrapper.vm.importJson = '{"ConceptSets":[]}'

    await wrapper.vm.confirmImport()

    expect(wrapper.vm.importError).toBe(tr('cohortDefinitions.importFailed'))
    expect(wrapper.vm.importing).toBe(false)
  })

  it('sets importing while the save is in flight and clears it after', async () => {
    let resolveSave: (value: unknown) => void = () => {}
    vi.mocked(saveCohortDefinition).mockImplementation(
      () => new Promise(resolve => { resolveSave = resolve })
    )
    const wrapper = mount(CohortsView, { global: { plugins: [vuetify] } })
    wrapper.vm.importName = 'My Cohort'
    wrapper.vm.importJson = '{"ConceptSets":[]}'

    const importPromise = wrapper.vm.confirmImport()
    await wrapper.vm.$nextTick()
    expect(wrapper.vm.importing).toBe(true)

    resolveSave({ success: true, data: { id: 77, name: 'My Cohort' } })
    await importPromise

    expect(wrapper.vm.importing).toBe(false)
  })

  it('disables import until both name and JSON are non-blank', async () => {
    const wrapper = mount(CohortsView, { global: { plugins: [vuetify] } })

    wrapper.vm.importName = '   '
    wrapper.vm.importJson = '{}'
    await wrapper.vm.$nextTick()
    expect(wrapper.vm.canImport).toBe(false)

    wrapper.vm.importName = 'Name'
    wrapper.vm.importJson = '   '
    await wrapper.vm.$nextTick()
    expect(wrapper.vm.canImport).toBe(false)

    wrapper.vm.importName = 'Name'
    wrapper.vm.importJson = '{}'
    await wrapper.vm.$nextTick()
    expect(wrapper.vm.canImport).toBe(true)
  })
})

describe('CohortsView Strategus specification import', () => {
  const expression = (conceptSetName: string) => ({
    ConceptSets: [{ id: 0, name: conceptSetName, expression: { items: [] } }],
    PrimaryCriteria: { CriteriaList: [] },
  })

  const specification = (cohortDefinitions: unknown[], extra: Record<string, unknown> = {}) =>
    JSON.stringify({
      sharedResources: [{ cohortDefinitions, ...extra }],
      moduleSpecifications: [],
    })

  const threeCohorts = () =>
    specification([
      { cohortId: 1, cohortName: 'Celecoxib', cohortDefinition: JSON.stringify(expression('a')) },
      { cohortId: 2, cohortName: 'Diclofenac', cohortDefinition: JSON.stringify(expression('b')) },
      { cohortId: 3, cohortName: 'GI bleed', cohortDefinition: expression('c') },
    ])

  async function mountWithJson(json: string) {
    const wrapper = mount(CohortsView, { global: { plugins: [vuetify] } })
    wrapper.vm.handleImportCohort()
    wrapper.vm.importJson = json
    await wrapper.vm.$nextTick()
    // Discards the list load on mount so assertions only see refreshes after an import.
    mockFetchCohorts.mockClear()
    return wrapper
  }

  beforeEach(() => {
    vi.clearAllMocks()
    setActivePinia(createPinia())
    vi.mocked(availableCohortName).mockImplementation(async (name: string) => name)
    let nextId = 100
    vi.mocked(saveCohortDefinition).mockImplementation(async cohort => ({
      success: true,
      data: { id: nextId++, name: cohort.name },
    }))
  })

  it('lists the embedded cohorts with all of them selected and no name required', async () => {
    const wrapper = await mountWithJson(threeCohorts())

    expect(wrapper.vm.strategus?.cohorts.map(cohort => cohort.cohortName)).toEqual([
      'Celecoxib',
      'Diclofenac',
      'GI bleed',
    ])
    expect(wrapper.vm.strategusSelection).toEqual([true, true, true])
    expect(wrapper.vm.importName).toBe('')
    expect(wrapper.vm.canImport).toBe(true)
    const list = document.body.querySelector('[data-testid="strategus-cohort-list"]')
    expect(list?.textContent).toContain('Diclofenac')
    expect(list?.textContent).toContain(tr('cohortDefinitions.strategus.cohortId', { id: 2 }))
    wrapper.unmount()
  })

  it('saves every selected cohort under its own name and reports each one', async () => {
    const wrapper = await mountWithJson(threeCohorts())

    await wrapper.vm.confirmImport()

    expect(vi.mocked(saveCohortDefinition).mock.calls.map(([cohort]) => cohort)).toEqual([
      { name: 'Celecoxib', expressionType: 'SIMPLE_EXPRESSION', expression: expression('a') },
      { name: 'Diclofenac', expressionType: 'SIMPLE_EXPRESSION', expression: expression('b') },
      { name: 'GI bleed', expressionType: 'SIMPLE_EXPRESSION', expression: expression('c') },
    ])
    expect(wrapper.vm.strategusResults).toEqual([
      { name: 'Celecoxib', id: 100, error: null },
      { name: 'Diclofenac', id: 101, error: null },
      { name: 'GI bleed', id: 102, error: null },
    ])
    expect(mockFetchCohorts).toHaveBeenCalledTimes(1)
    expect(mockPush).not.toHaveBeenCalled()
    expect(wrapper.vm.showImportDialog).toBe(true)
    expect(wrapper.vm.importing).toBe(false)
    wrapper.unmount()
  })

  it('imports only the cohorts left selected', async () => {
    const wrapper = await mountWithJson(threeCohorts())
    wrapper.vm.strategusSelection = [false, true, false]

    await wrapper.vm.confirmImport()

    expect(vi.mocked(saveCohortDefinition).mock.calls.map(([cohort]) => cohort.name)).toEqual(['Diclofenac'])
    wrapper.unmount()
  })

  it('cannot import when nothing is selected', async () => {
    const wrapper = await mountWithJson(threeCohorts())
    wrapper.vm.strategusSelection = [false, false, false]
    await wrapper.vm.$nextTick()

    expect(wrapper.vm.canImport).toBe(false)
    await wrapper.vm.confirmImport()

    expect(saveCohortDefinition).not.toHaveBeenCalled()
    expect(wrapper.vm.strategusResults).toBeNull()
    wrapper.unmount()
  })

  it('keeps going when one cohort fails to save or to validate', async () => {
    vi.mocked(saveCohortDefinition)
      .mockResolvedValueOnce({ success: false, error: new ApiError('boom', 500, null) })
      .mockRejectedValueOnce(new Error('network'))
    const wrapper = await mountWithJson(
      specification([
        { cohortId: 1, cohortName: 'Rejected', cohortDefinition: expression('a') },
        { cohortId: 2, cohortName: 'Thrown', cohortDefinition: expression('b') },
        { cohortId: 3, cohortName: 'Misspelled', cohortDefinition: { ...expression('c'), PrimaryCriterias: {} } },
        { cohortId: 4, cohortName: 'Fine', cohortDefinition: expression('d') },
      ])
    )

    await wrapper.vm.confirmImport()
    await wrapper.vm.$nextTick()

    const results = wrapper.vm.strategusResults ?? []
    expect(results.map(result => result.name)).toEqual(['Rejected', 'Thrown', 'Misspelled', 'Fine'])
    expect(results[0].error).toBe(tr('cohortDefinitions.strategus.saveFailed'))
    expect(results[1].error).toBe(tr('cohortDefinitions.strategus.saveFailed'))
    expect(results[2].error).toContain('PrimaryCriterias')
    expect(results[3]).toEqual({ name: 'Fine', id: 100, error: null })
    expect(saveCohortDefinition).toHaveBeenCalledTimes(3)
    expect(mockFetchCohorts).toHaveBeenCalledTimes(1)
    const summary = document.body.querySelector('[data-testid="strategus-results"]')
    expect(summary?.textContent).toContain('Fine')
    expect(summary?.textContent).toContain(tr('cohortDefinitions.strategus.saveFailed'))
    wrapper.unmount()
  })

  it('does not refresh the list when every cohort fails', async () => {
    vi.mocked(saveCohortDefinition).mockResolvedValue({
      success: false,
      error: new ApiError('boom', 500, null),
    })
    const wrapper = await mountWithJson(threeCohorts())

    await wrapper.vm.confirmImport()

    expect(wrapper.vm.strategusResults?.every(result => result.error !== null)).toBe(true)
    expect(mockFetchCohorts).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('saves under the free name when the cohort name is already taken', async () => {
    vi.mocked(availableCohortName).mockImplementation(async (name: string) => `${name} (2)`)
    const wrapper = await mountWithJson(
      specification([{ cohortId: 1, cohortName: 'Celecoxib', cohortDefinition: expression('a') }])
    )

    await wrapper.vm.confirmImport()

    expect(vi.mocked(saveCohortDefinition).mock.calls[0][0].name).toBe('Celecoxib (2)')
    expect(wrapper.vm.strategusResults).toEqual([{ name: 'Celecoxib (2)', id: 100, error: null }])
    wrapper.unmount()
  })

  it('names a cohort without a name after its id', async () => {
    const wrapper = await mountWithJson(specification([{ cohortId: 7, cohortDefinition: expression('a') }]))

    await wrapper.vm.confirmImport()

    expect(vi.mocked(saveCohortDefinition).mock.calls[0][0].name).toBe(
      tr('cohortDefinitions.strategus.unnamedCohortWithId', { id: 7 })
    )
    wrapper.unmount()
  })

  it('leaves a cohort whose definition is not valid JSON unselected and does not import it', async () => {
    const wrapper = await mountWithJson(
      specification([
        { cohortId: 1, cohortName: 'Broken', cohortDefinition: '{ "ConceptSets": [' },
        { cohortId: 2, cohortName: 'Fine', cohortDefinition: JSON.stringify(expression('b')) },
      ])
    )

    expect(wrapper.vm.strategusSelection).toEqual([false, true])
    expect(document.body.textContent).toContain(tr('cohortDefinitions.strategus.invalidJson'))
    wrapper.vm.strategusSelection = [true, true]
    await wrapper.vm.confirmImport()

    expect(vi.mocked(saveCohortDefinition).mock.calls.map(([cohort]) => cohort.name)).toEqual(['Fine'])
    wrapper.unmount()
  })

  it('tells the user how many subset definitions were skipped', async () => {
    const wrapper = await mountWithJson(
      specification(
        [{ cohortId: 1, cohortName: 'Celecoxib', cohortDefinition: expression('a') }],
        { subsetDefs: [JSON.stringify({ name: 'Adults' }), JSON.stringify({ name: 'Women' })] }
      )
    )

    expect(wrapper.vm.strategus?.subsetDefinitionCount).toBe(2)
    expect(document.body.querySelector('[data-testid="strategus-subsets-skipped"]')?.textContent).toContain(
      tr('cohortDefinitions.strategus.subsetsSkipped', { count: 2 })
    )
    wrapper.unmount()
  })

  it('reports a specification without cohort definitions and does not save', async () => {
    const wrapper = await mountWithJson(specification([]))

    expect(wrapper.vm.importError).toBe(tr('cohortDefinitions.strategus.noCohorts'))
    expect(wrapper.vm.canImport).toBe(false)
    wrapper.vm.importName = 'Named'
    await wrapper.vm.confirmImport()

    expect(wrapper.vm.importError).toBe(tr('cohortDefinitions.strategus.noCohorts'))
    expect(saveCohortDefinition).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('returns to the single cohort form when the dialog is reopened', async () => {
    const wrapper = await mountWithJson(threeCohorts())
    await wrapper.vm.confirmImport()

    wrapper.vm.handleImportCohort()
    await wrapper.vm.$nextTick()

    expect(wrapper.vm.strategus).toBeNull()
    expect(wrapper.vm.strategusResults).toBeNull()
    expect(wrapper.vm.strategusSelection).toEqual([])
    wrapper.unmount()
  })
})
