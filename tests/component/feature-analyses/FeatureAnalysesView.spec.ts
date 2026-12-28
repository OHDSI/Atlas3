/**
 * FeatureAnalysesView component tests
 *
 * Smoke-level tests: the view mounts with the store, the table renders rows,
 * the search input updates the filter, and the create button navigates.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createVuetify } from 'vuetify'
import * as components from 'vuetify/components'
import * as directives from 'vuetify/directives'
import { setActivePinia, createPinia } from 'pinia'
import { createRouter, createMemoryHistory, type Router } from 'vue-router'

import type { FeatureAnalysisListItem } from '@/models/feature-analysis.types'

// Mock i18n with real translations
vi.mock('@/composables/useI18n', async () => {
  const { mockUseI18n } = await import('../../helpers/i18n-mock')
  return mockUseI18n
})

// Mock service layer (the store calls into this)
vi.mock('@/services/feature-analysis.service', () => ({
  listFeatureAnalyses: vi.fn(),
  getFeatureAnalysis: vi.fn(),
  createFeatureAnalysis: vi.fn(),
  updateFeatureAnalysis: vi.fn(),
  deleteFeatureAnalysis: vi.fn(),
  copyFeatureAnalysis: vi.fn(),
  listFeatureAnalysisDomains: vi.fn(),
  listFeatureAnalysisAggregates: vi.fn(),
}))

vi.mock('@/services/characterization.service', () => ({
  listCharacterizationsUsingFeatureAnalysis: vi.fn(),
}))

vi.mock('@/utils/logger', () => ({
  logger: {
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  },
}))

import { copyFeatureAnalysis, listFeatureAnalyses } from '@/services/feature-analysis.service'
import { listCharacterizationsUsingFeatureAnalysis } from '@/services/characterization.service'
import { failure, success } from '@/types/api'
import { ApiError } from '@/services/api-error'
import FeatureAnalysesView from '@/views/FeatureAnalysesView.vue'
import { useAuthStore } from '@/stores/auth'
import { useFeatureAnalysesStore } from '@/stores/feature-analyses'
import { emptyEntityAccess } from '@/models/auth.types'
import { InlineAtlasMenuStub } from '../../helpers/component-wrapper'
import { tr } from '../../helpers/i18n-mock'

const vuetify = createVuetify({ components, directives })

global.ResizeObserver = vi.fn().mockImplementation(function () {
  return {
    observe: vi.fn(),
    unobserve: vi.fn(),
    disconnect: vi.fn(),
  }
})

const sampleList: FeatureAnalysisListItem[] = [
  {
    id: 1,
    name: 'Demographics PRESET',
    type: 'PRESET',
    domain: 'Demographics',
    statType: 'PREVALENCE',
    createdBy: { login: 'admin', name: 'Admin' },
    createdDate: 1737000000000,
    modifiedDate: 1737500000000,
  },
  {
    id: 2,
    name: 'Conditions Criteria',
    type: 'CRITERIA_SET',
    domain: 'Condition',
    statType: 'PREVALENCE',
    createdBy: 'ohdsi',
    createdDate: 1737100000000,
    modifiedDate: 1737200000000,
  },
]

function makeRouter(): Router {
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/analysis/feature-analyses', name: 'feature-analyses', component: { template: '<div />' } },
      { path: '/feature-analyses', redirect: { name: 'feature-analyses' } },
      { path: '/feature-analyses/new', name: 'feature-analysis-new', component: { template: '<div />' } },
      { path: '/feature-analyses/:id', name: 'feature-analysis-edit', component: { template: '<div />' } },
    ],
  })
}

async function mountView(initialPath = '/feature-analyses') {
  const router = makeRouter()
  await router.push(initialPath)
  await router.isReady()

  // Set up a permitted user so the new permission gate doesn't disable the
  // Create button (the view now requires create:feature-analysis).
  const pinia = createPinia()
  setActivePinia(pinia)
  const authStore = useAuthStore()
  authStore.setUser({
    login: 'tester',
    displayName: 'tester',
    permissionIdx: { create: ['create:feature-analysis'] },
    entityAccess: emptyEntityAccess(),
  })

  const wrapper = mount(FeatureAnalysesView, {
    global: { plugins: [vuetify, pinia, router], stubs: { AtlasMenu: InlineAtlasMenuStub } },
  })

  await flushPromises()
  return { wrapper, router }
}

describe('FeatureAnalysesView', () => {
  let mounted: { wrapper: ReturnType<typeof mount>; router: Router } | null = null

  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
    vi.useRealTimers()
  })

  afterEach(() => {
    mounted?.wrapper.unmount()
    mounted = null
  })

  it('mounts with the create and search controls', async () => {
    vi.mocked(listFeatureAnalyses).mockResolvedValue(success([]))
    mounted = await mountView()

    expect(mounted.wrapper.find('[data-testid="feature-analyses-create"]').exists()).toBe(true)
    expect(mounted.wrapper.find('[data-testid="feature-analyses-search"]').exists()).toBe(true)
    expect(mounted.wrapper.text()).toContain('New feature analysis')
  })

  it('renders the id, created and updated columns', async () => {
    vi.mocked(listFeatureAnalyses).mockResolvedValue(success(sampleList))
    mounted = await mountView()

    const headers = mounted.wrapper
      .findAll('[data-testid="feature-analyses-table"] thead th')
      .map(h => h.text())
    expect(headers).toContain(tr('columns.id'))
    expect(headers).toContain('Created')
    expect(headers).toContain('Updated')
    expect(headers).not.toContain('Modified')

    const row = mounted.wrapper
      .find('[data-testid="feature-analyses-table-row-name"]')
      .element.closest('tr')
    expect(row?.textContent).toContain('1')
  })

  it('titles the domain column without a form-label colon', async () => {
    vi.mocked(listFeatureAnalyses).mockResolvedValue(success(sampleList))
    mounted = await mountView()

    const headers = mounted.wrapper
      .findAll('[data-testid="feature-analyses-table"] thead th')
      .map(h => h.text())
    expect(headers).toContain(tr('columns.domain'))
    expect(headers.filter(h => h.endsWith(':'))).toEqual([])
  })

  it('renders rows from the store after fetch', async () => {
    vi.mocked(listFeatureAnalyses).mockResolvedValue(success(sampleList))
    mounted = await mountView()

    expect(mounted.wrapper.text()).toContain('Demographics PRESET')
    expect(mounted.wrapper.text()).toContain('Conditions Criteria')
    expect(mounted.wrapper.text()).toContain('PRESET')
    expect(mounted.wrapper.text()).toContain('CRITERIA_SET')
  })

  it('sorts all feature analyses before selecting the current page', async () => {
    const analyses: FeatureAnalysisListItem[] = Array.from({ length: 51 }, (_, index) => ({
      id: index + 1,
      name: `Feature analysis ${String(index + 1).padStart(3, '0')}`,
      type: 'CUSTOM_FE',
      createdBy: 'ohdsi',
      createdDate: index,
      modifiedDate: index,
    }))
    vi.mocked(listFeatureAnalyses).mockResolvedValue(success(analyses))
    mounted = await mountView('/feature-analyses?page=2&perPage=25')

    const table = mounted.wrapper.findComponent({ name: 'AnalysisDataTable' })
    table.vm.$emit('update:sortBy', [{ key: 'id', order: 'desc' }])
    await flushPromises()

    const rows = table.props('items') as FeatureAnalysisListItem[]
    expect(rows[0]?.id).toBe(26)
    expect(rows.at(-1)?.id).toBe(2)
  })

  it('paginates sorted rows and preserves the page size when navigating', async () => {
    const rows: FeatureAnalysisListItem[] = [
      ...sampleList, { id: 3, name: 'Custom SQL', type: 'CUSTOM_FE', modifiedDate: 1 },
    ]
    vi.mocked(listFeatureAnalyses).mockResolvedValue(success(rows))
    mounted = await mountView('/feature-analyses?perPage=2')
    const { wrapper, router } = mounted
    const pager = wrapper.get('.analysis-list__pagination')
    const previous = pager.get('button[aria-label="Previous page"]')
    const next = pager.get('button[aria-label="Next page"]')
    const scroll = vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    try {
      expect(pager.text()).toContain('1-2 of 3')
      expect(previous.attributes('disabled')).toBeDefined()
      await next.trigger('click')
      await vi.waitFor(() => expect(router.currentRoute.value.query).toMatchObject({ page: '2', perPage: '2' }))
      expect(wrapper.get('tbody').text()).toContain('Custom SQL')
      expect(pager.text()).toContain('3-3 of 3')
      expect(next.attributes('disabled')).toBeDefined()
      await previous.trigger('click')
      await vi.waitFor(() => expect(router.currentRoute.value.query.page).toBe('1'))
      expect(wrapper.get('tbody').text()).not.toContain('Custom SQL')
    } finally {
      scroll.mockRestore()
    }
  })

  it('sorts tied author names stably and uses the login when the name is absent', async () => {
    const rows: FeatureAnalysisListItem[] = [
      { id: 1, name: 'Z', type: 'CUSTOM_FE', createdBy: { login: 'zoe' } },
      { id: 2, name: 'A', type: 'CUSTOM_FE', createdBy: { login: 'other', name: 'Alex' } },
      { id: 3, name: 'B', type: 'CUSTOM_FE', createdBy: 'alex' },
      { id: 4, name: 'Unknown', type: 'CUSTOM_FE' },
    ]
    vi.mocked(listFeatureAnalyses).mockResolvedValue(success(rows))
    mounted = await mountView()
    const table = mounted.wrapper.getComponent({ name: 'AnalysisDataTable' })
    table.vm.$emit('update:sortBy', [{ key: 'createdBy', order: 'asc' }])
    await flushPromises()
    expect((table.props('items') as FeatureAnalysisListItem[]).map(item => item.id)).toEqual([4, 2, 3, 1])
  })

  it('stays on the list and reports a failed copy', async () => {
    vi.mocked(listFeatureAnalyses).mockResolvedValue(success(sampleList))
    vi.mocked(copyFeatureAnalysis).mockResolvedValueOnce(failure(new ApiError('Unable to copy', 500, null)))
    mounted = await mountView()
    mounted.wrapper.getComponent({ name: 'AnalysisDataTable' }).vm.$emit('copy', sampleList[1])
    await flushPromises()
    expect(copyFeatureAnalysis).toHaveBeenCalledWith(2)
    expect(mounted.router.currentRoute.value.name).toBe('feature-analyses')
    expect(mounted.wrapper.text()).toContain('Unable to copy')
    mounted.wrapper.getComponent({ name: 'AnalysisListLayout' }).vm.$emit('clear-error')
    await flushPromises()
    expect(mounted.wrapper.text()).not.toContain('Unable to copy')
  })

  it('sorts user values and restores the filtered order when sorting is cleared', async () => {
    vi.mocked(listFeatureAnalyses).mockResolvedValue(success(sampleList))
    mounted = await mountView()
    const table = mounted.wrapper.findComponent({ name: 'AnalysisDataTable' })

    table.vm.$emit('update:sortBy', [{ key: 'createdBy', order: 'asc' }])
    await flushPromises()
    expect((table.props('items') as FeatureAnalysisListItem[])[0]?.id).toBe(1)

    table.vm.$emit('update:sortBy', [])
    await flushPromises()
    expect((table.props('items') as FeatureAnalysisListItem[])[0]?.id).toBe(1)
  })

  it('copies and deletes editable analyses', async () => {
    vi.mocked(listFeatureAnalyses).mockResolvedValue(success([sampleList[1]!]))
    vi.mocked(listCharacterizationsUsingFeatureAnalysis).mockResolvedValue(success([]))
    mounted = await mountView()
    const store = useFeatureAnalysesStore()
    vi.spyOn(store, 'copy').mockResolvedValue({ ...sampleList[1]!, id: 3 })
    vi.spyOn(store, 'remove').mockResolvedValue(true)

    const table = mounted.wrapper.findComponent({ name: 'AnalysisDataTable' })
    table.vm.$emit('copy', sampleList[1])
    await flushPromises()
    await new Promise<void>(resolve => setTimeout(resolve, 0))
    await flushPromises()
    expect(store.copy).toHaveBeenCalledWith(2)
    expect(mounted.router.currentRoute.value.path).toBe('/feature-analyses/3')

    table.vm.$emit('delete', sampleList[1])
    await flushPromises()
    await (mounted.wrapper.vm as unknown as { confirmDelete(): Promise<void> }).confirmDelete()
    expect(store.remove).toHaveBeenCalledWith(2)
  })

  describe('delete confirmation', () => {
    async function openDelete() {
      vi.mocked(listFeatureAnalyses).mockResolvedValue(success([sampleList[1]!]))
      mounted = await mountView()
      mounted.wrapper.findComponent({ name: 'AnalysisDataTable' }).vm.$emit('delete', sampleList[1])
      await flushPromises()
      return mounted.wrapper
    }

    it('ignores an earlier usage check after cancelling and selecting a different analysis', async () => {
      let resolveFirst!: (value: Awaited<ReturnType<typeof listCharacterizationsUsingFeatureAnalysis>>) => void
      vi.mocked(listCharacterizationsUsingFeatureAnalysis)
        .mockReturnValueOnce(new Promise(resolve => (resolveFirst = resolve)))
        .mockResolvedValueOnce(success([{ id: 70, name: 'Current design' }]))
      const second: FeatureAnalysisListItem = { id: 3, name: 'Other analysis', type: 'CUSTOM_FE' }
      vi.mocked(listFeatureAnalyses).mockResolvedValue(success([sampleList[1]!, second]))
      mounted = await mountView()
      const { wrapper } = mounted
      const table = wrapper.getComponent({ name: 'AnalysisDataTable' })
      const dialog = wrapper.getComponent({ name: 'AtlasDialog' })
      table.vm.$emit('delete', sampleList[1])
      await flushPromises()
      const cancel = dialog.findAllComponents({ name: 'AtlasButton' }).find(b => b.text() === tr('common.cancel'))!
      await cancel.trigger('click')
      expect(dialog.props('modelValue')).toBe(false)

      table.vm.$emit('delete', second)
      await flushPromises()
      resolveFirst(success([{ id: 60, name: 'Old design' }]))
      await flushPromises()
      const alert = wrapper.findComponent('[data-testid="feature-analyses-delete-usage"]')
      expect(alert.findAll('li').map(li => li.text())).toEqual(['Current design'])
      dialog.vm.$emit('update:modelValue', false)
      dialog.vm.$emit('close')
      await flushPromises()
      expect(dialog.props('modelValue')).toBe(false)
      expect(useFeatureAnalysesStore().featureAnalyses).toHaveLength(2)
    })

    it('allows retrying after a rejected deletion and ignores duplicate confirmation after success', async () => {
      vi.mocked(listCharacterizationsUsingFeatureAnalysis).mockResolvedValueOnce(success([]))
      const wrapper = await openDelete()
      const remove = vi.spyOn(useFeatureAnalysesStore(), 'remove')
        .mockRejectedValueOnce(new Error('Disconnected'))
        .mockResolvedValueOnce(true)
      const dialog = wrapper.getComponent({ name: 'AtlasDialog' })
      const button = dialog.findAllComponents({ name: 'AtlasButton' }).find(b => b.props('variant') === 'danger')!
      await button.trigger('click')
      await flushPromises()
      expect(dialog.props('modelValue')).toBe(true)
      expect(button.props('loading')).toBe(false)
      await button.trigger('click')
      await flushPromises()
      expect(dialog.props('modelValue')).toBe(false)
      await (wrapper.vm as unknown as { confirmDelete(): Promise<void> }).confirmDelete()
      expect(remove.mock.calls).toEqual([[2], [2]])
    })

    it('names the characterizations that use the feature analysis', async () => {
      vi.mocked(listCharacterizationsUsingFeatureAnalysis).mockResolvedValue(
        success([
          { id: 10, name: 'Diabetes baseline' },
          { id: 11, name: 'Heart failure baseline' },
        ])
      )

      const wrapper = await openDelete()

      expect(listCharacterizationsUsingFeatureAnalysis).toHaveBeenCalledWith(2)
      const alert = wrapper.findComponent('[data-testid="feature-analyses-delete-usage"]')
      expect(alert.exists()).toBe(true)
      expect(alert.text()).toContain(tr('featureAnalyses.list.deleteInUse', { count: 2 }))
      expect(alert.findAll('li').map(li => li.text())).toEqual(['Diabetes baseline', 'Heart failure baseline'])
    })

    it('shows no usage warning when no characterization uses it', async () => {
      vi.mocked(listCharacterizationsUsingFeatureAnalysis).mockResolvedValue(success([]))

      const wrapper = await openDelete()

      expect(wrapper.findComponent('[data-testid="feature-analyses-delete-usage"]').exists()).toBe(false)
      expect(wrapper.findComponent('[data-testid="feature-analyses-delete-usage-unknown"]').exists()).toBe(false)
    })

    it('says the usage is unknown when the check fails, and still allows the delete', async () => {
      vi.mocked(listCharacterizationsUsingFeatureAnalysis).mockResolvedValue(failure(new ApiError('boom', 500, null)))

      const wrapper = await openDelete()
      const store = useFeatureAnalysesStore()
      vi.spyOn(store, 'remove').mockResolvedValue(true)

      expect(wrapper.findComponent('[data-testid="feature-analyses-delete-usage-unknown"]').exists()).toBe(true)
      await (wrapper.vm as unknown as { confirmDelete(): Promise<void> }).confirmDelete()
      expect(store.remove).toHaveBeenCalledWith(2)
    })

    it('disables Delete until the usage check has answered', async () => {
      vi.mocked(listCharacterizationsUsingFeatureAnalysis).mockReturnValue(new Promise(() => {}))

      const wrapper = await openDelete()

      expect(document.querySelector('[data-testid="feature-analyses-delete-usage-checking"]')).not.toBeNull()
      const deleteButton = wrapper
        .findAllComponents({ name: 'AtlasButton' })
        .find(button => button.props('variant') === 'danger')
      expect(deleteButton?.props('disabled')).toBe(true)
    })
  })

  it('shows empty state when there are no items', async () => {
    vi.mocked(listFeatureAnalyses).mockResolvedValue(success([]))
    mounted = await mountView()

    // After i18n migration the empty-state label uses generic "No data" (common.noData)
    expect(mounted.wrapper.text()).toContain(tr('featureAnalyses.list.empty'))
    const state = mounted.wrapper.vm as unknown as { deleteMessage: string }
    expect(mounted.wrapper.find('.analysis-list__pagination').exists()).toBe(false)
    expect(state.deleteMessage).toBe('')
  })

  it('search box narrows the visible rows', async () => {
    // Was asserting store.filterTerm. The view filters through the facet bar
    // now, so the store's own text filter is no longer what drives this list;
    // assert what the user sees instead of which field held the term (#264).
    vi.mocked(listFeatureAnalyses).mockResolvedValue(success(sampleList))
    mounted = await mountView()

    const rows = () =>
      mounted!.wrapper.findAll('[data-testid="feature-analyses-table"] tbody tr')
    expect(rows()).toHaveLength(2)

    const searchEl = mounted.wrapper.find('[data-testid="feature-analyses-search"] input')
    await searchEl.setValue('Demographics')
    await flushPromises()

    expect(rows()).toHaveLength(1)
    expect(rows()[0]!.text()).toContain('Demographics PRESET')
  })

  it.each(['prevalence', 'distribution'])('opens a %s criteria editor from the create menu', async kind => {
    vi.mocked(listFeatureAnalyses).mockResolvedValue(success([]))
    mounted = await mountView()
    const { wrapper, router } = mounted
    await wrapper.get(`[data-testid="feature-analyses-create-${kind}"]`).trigger('click')
    await vi.waitFor(() => expect(router.currentRoute.value.path).toBe('/feature-analyses/new'))
    expect(router.currentRoute.value.query).toEqual({ type: 'CRITERIA_SET', statType: kind.toUpperCase() })
  })

  it('clicking Create opens a menu; choosing Custom SQL navigates to /feature-analyses/new', async () => {
    vi.mocked(listFeatureAnalyses).mockResolvedValue(success([]))
    mounted = await mountView()
    const { wrapper, router } = mounted

    const createEl = wrapper.get('[data-testid="feature-analyses-create"]').element as HTMLElement
    ;(createEl as HTMLButtonElement).click()
    await flushPromises()

    const customItem = wrapper.get('[data-testid="feature-analyses-create-custom"]')
      .element as HTMLElement
    customItem.click()
    await flushPromises()
    // Drain microtasks for router.push (which is itself async).
    await new Promise<void>((resolve) => setTimeout(resolve, 0))
    await flushPromises()

    expect(router.currentRoute.value.path).toBe('/feature-analyses/new')
    expect(router.currentRoute.value.query.type).toBe('CUSTOM_FE')
  })
})

/**
 * Issue #264: the list offered only a text box, so there was no way to narrow
 * by domain or the other column attributes. It now carries the same facet bar
 * the characterization design editor's picker uses.
 */
describe('FeatureAnalysesView facets (#264)', () => {
  let mounted: { wrapper: ReturnType<typeof mount>; router: Router } | null = null

  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
    vi.useRealTimers()
  })

  afterEach(() => {
    mounted?.wrapper.unmount()
    mounted = null
  })

  const filterBar = (wrapper: ReturnType<typeof mount>) =>
    wrapper.findComponent({ name: 'AtlasFacetFilterBar' })

  const rowText = (wrapper: ReturnType<typeof mount>) =>
    wrapper
      .findAll('[data-testid="feature-analyses-table"] tbody tr')
      .map(row => row.text())

  it('offers the same facets the design editor picker offers', async () => {
    vi.mocked(listFeatureAnalyses).mockResolvedValue(success(sampleList))
    mounted = await mountView()

    const facets = filterBar(mounted.wrapper).props('facets') as Array<{ key: string }>

    expect(facets.map(f => f.key)).toEqual([
      'type', 'domain', 'created', 'updated', 'author', 'designs',
    ])
  })

  it('narrows the table to the selected domain', async () => {
    vi.mocked(listFeatureAnalyses).mockResolvedValue(success(sampleList))
    mounted = await mountView()
    expect(rowText(mounted.wrapper)).toHaveLength(2)

    filterBar(mounted.wrapper).vm.$emit('update:facet', { key: 'domain', values: ['Condition'] })
    await flushPromises()

    const rows = rowText(mounted.wrapper)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toContain('Conditions Criteria')
  })

  it('restores every row when the filters are cleared', async () => {
    vi.mocked(listFeatureAnalyses).mockResolvedValue(success(sampleList))
    mounted = await mountView()

    filterBar(mounted.wrapper).vm.$emit('update:facet', { key: 'domain', values: ['Condition'] })
    await flushPromises()
    expect(rowText(mounted.wrapper)).toHaveLength(1)

    filterBar(mounted.wrapper).vm.$emit('clear')
    await flushPromises()

    expect(rowText(mounted.wrapper)).toHaveLength(2)
  })

  it('narrows the table by the text box in the bar', async () => {
    vi.mocked(listFeatureAnalyses).mockResolvedValue(success(sampleList))
    mounted = await mountView()

    filterBar(mounted.wrapper).vm.$emit('update:resultFilter', 'Demographics')
    await flushPromises()

    const rows = rowText(mounted.wrapper)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toContain('Demographics PRESET')
  })

  // The pager reads the filtered length, not the whole list. Reading the
  // unfiltered count would offer pages that render nothing.
  it('counts pages against the filtered rows, not the whole list', async () => {
    vi.mocked(listFeatureAnalyses).mockResolvedValue(success(sampleList))
    mounted = await mountView()

    filterBar(mounted.wrapper).vm.$emit('update:facet', { key: 'domain', values: ['Condition'] })
    await flushPromises()

    const vm = mounted.wrapper.vm as unknown as { totalItems: number }
    expect(vm.totalItems).toBe(1)
  })
})
