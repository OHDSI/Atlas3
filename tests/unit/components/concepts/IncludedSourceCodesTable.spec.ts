import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import IncludedSourceCodesTable from '@/components/concepts/IncludedSourceCodesTable.vue'
import { useConceptSetsStore } from '@/stores/concept-sets'
import { useWebAPIStore } from '@/stores/webapi'
import { fetchConceptRecordCounts } from '@/services/concept-search.service'
import { tr } from '../../../helpers/i18n-mock'

vi.mock('@/composables/useI18n', async () => {
  const { mockUseI18n } = await import('../../../helpers/i18n-mock')
  return mockUseI18n
})

vi.mock('@/services/concept-search.service', () => ({
  fetchConceptRecordCounts: vi.fn().mockResolvedValue(new Map()),
}))

const stubs = {
  AtlasAlert: { template: '<div class="stub-alert"><slot /></div>' },
  AtlasButton: { template: '<button><slot /></button>' },
  AtlasCard: { template: '<div class="stub-card"><slot /></div>' },
  AtlasChip: { template: '<span class="stub-chip"><slot /></span>' },
  AtlasDataTable: {
    name: 'AtlasDataTable',
    // multiSort is typed so the bare `multi-sort` attribute coerces to true,
    // the way v-data-table's own Boolean prop does.
    props: {
      items: { type: Array, default: () => [] },
      loading: Boolean,
      itemsPerPage: Number,
      multiSort: Boolean,
      sortBy: { type: Array, default: () => [] },
    },
    template: '<table class="stub-table"><thead><tr><th><slot name="header.select" /></th></tr></thead><tbody><tr v-for="i in items" :key="i.conceptId"><td><slot name="item.select" :item="i" /></td><td>{{ i.conceptName }}</td></tr></tbody><tfoot v-if="items.length === 0"><slot name="no-data" /></tfoot></table>',
  },
  // A plain input so the selection tests can drive it; this spec installs no
  // Vuetify, by design, and stubs every child.
  VCheckboxBtn: {
    name: 'VCheckboxBtn',
    props: ['modelValue', 'indeterminate'],
    emits: ['update:modelValue'],
    template: '<input type="checkbox" :checked="modelValue" @change="$emit(\'update:modelValue\', $event.target.checked)">',
  },
  ConceptAddOptions: {
    name: 'ConceptAddOptions',
    props: ['modelValue', 'selectedCount', 'disabled'],
    emits: ['update:modelValue', 'add'],
    template: '<div class="stub-add-options" />',
  },
  ConceptFacetFilters: {
    name: 'ConceptFacetFilters',
    props: ['facets', 'facetOptions', 'selected', 'activeFilterCount', 'resultFilter'],
    emits: ['update:facet', 'update:resultFilter', 'clear'],
    template: '<div class="stub-facets" />',
  },
  AtlasIcon: { template: '<i />' },
  AtlasSkeleton: { template: '<div class="stub-skeleton" />' },
}

function makeWrapper(props: Record<string, unknown> = {}) {
  return mount(IncludedSourceCodesTable, {
    props: { active: true, sourceKey: 'SYNPUF1K', ...props },
    global: { stubs },
  })
}

describe('IncludedSourceCodesTable', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    // Prevent the watcher from calling the real resolveSourceCodes, which would
    // reset sourceCodeItems/sourceCodeError when includedItems is empty.
    vi.spyOn(useConceptSetsStore(), 'resolveSourceCodes').mockResolvedValue()
  })

  it('renders rows for the store source-code items', () => {
    const store = useConceptSetsStore()
    store.sourceCodeItems = [
      {
        conceptId: 45542738,
        conceptName: 'Type 2 diabetes mellitus',
        conceptCode: 'E11.9',
        domainId: 'Condition',
        vocabularyId: 'ICD10CM',
        conceptClassId: 'ICD10 code',
        standardConcept: null,
        invalidReason: null,
      },
    ]
    const wrapper = makeWrapper()
    expect(wrapper.text()).toContain('Type 2 diabetes mellitus')
  })

  it('shows the empty state when there are no source codes', () => {
    const store = useConceptSetsStore()
    store.sourceCodeItems = []
    const wrapper = makeWrapper()
    expect(wrapper.text()).toContain(tr('cs.manager.sourceCodesEmptyNoIncluded'))
  })

  it('distinguishes included concepts without source codes from an empty expression', () => {
    const store = useConceptSetsStore()
    store.includedItems = [{ conceptId: 42 }] as never
    const wrapper = makeWrapper()
    expect(wrapper.text()).toContain(tr('cs.manager.sourceCodesEmpty'))
    expect(wrapper.text()).not.toContain(tr('cs.manager.sourceCodesEmptyNoIncluded'))
  })

  it('triggers resolveSourceCodes when activated', async () => {
    const store = useConceptSetsStore()
    const spy = vi.spyOn(store, 'resolveSourceCodes').mockResolvedValue()
    const wrapper = makeWrapper({ active: false })
    expect(spy).not.toHaveBeenCalled()

    await wrapper.setProps({ active: true })
    expect(spy).toHaveBeenCalledWith('SYNPUF1K')
  })

  it('retries a failed resolution using the current source', async () => {
    const store = useConceptSetsStore()
    store.sourceCodeError = 'Network error'
    const wrapper = makeWrapper()
    expect(wrapper.get('.stub-alert').text()).toContain('Network error')
    await wrapper.setProps({ sourceKey: 'OTHER' })
    await wrapper.get('[data-testid="source-codes-retry-btn"]').trigger('click')
    expect(vi.mocked(store.resolveSourceCodes).mock.calls).toEqual([['SYNPUF1K'], ['OTHER'], ['OTHER']])
  })
})

describe('IncludedSourceCodesTable — filtering and pagination (issue #266)', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.spyOn(useConceptSetsStore(), 'resolveSourceCodes').mockResolvedValue()
  })

  const code = (id: number, over: Record<string, unknown> = {}) => ({
    conceptId: id,
    conceptName: `Code ${id}`,
    conceptCode: `C${id}`,
    domainId: 'Condition',
    vocabularyId: 'ICD10CM',
    conceptClassId: 'ICD10 code',
    standardConcept: null,
    invalidReason: null,
    ...over,
  })

  function seed(items: ReturnType<typeof code>[]) {
    const store = useConceptSetsStore()
    store.sourceCodeItems = items as never
    return store
  }

  const facetBar = (wrapper: ReturnType<typeof makeWrapper>) =>
    wrapper.findComponent({ name: 'ConceptFacetFilters' })

  it('offers facets for the categorical columns this table shows', () => {
    seed([code(1)])
    const keys = (facetBar(makeWrapper()).props('facets') as { key: string }[]).map(f => f.key)

    expect(keys).toEqual(expect.arrayContaining(['conceptClassId', 'domainId', 'vocabularyId']))
    // Standard and validity are not columns on the source-codes table.
    expect(keys).not.toContain('standardConcept')
    expect(keys).not.toContain('invalidReason')
  })

  it('narrows the rows to a selected facet value', async () => {
    seed([code(1, { vocabularyId: 'ICD10CM' }), code(2, { vocabularyId: 'READ' })])
    const wrapper = makeWrapper()
    expect(wrapper.text()).toContain('Code 2')

    facetBar(wrapper).vm.$emit('update:facet', { key: 'vocabularyId', values: ['ICD10CM'] })
    await wrapper.vm.$nextTick()

    expect(wrapper.text()).toContain('Code 1')
    expect(wrapper.text()).not.toContain('Code 2')

    facetBar(wrapper).vm.$emit('clear')
    await wrapper.vm.$nextTick()
    expect(facetBar(wrapper).props('activeFilterCount')).toBe(0)
    expect(wrapper.text()).toContain('Code 2')
  })

  it('matches the free-text filter on a substring', async () => {
    seed([code(1, { conceptName: 'Diabetes mellitus' }), code(2, { conceptName: 'Hypertension' })])
    const wrapper = makeWrapper()

    facetBar(wrapper).vm.$emit('update:resultFilter', 'betes')
    await wrapper.vm.$nextTick()

    expect(wrapper.text()).toContain('Diabetes mellitus')
    expect(wrapper.text()).not.toContain('Hypertension')
  })

  it('drops stale filters when the included set changes', async () => {
    const store = seed([code(1, { vocabularyId: 'ICD10CM' })])
    const wrapper = makeWrapper()

    facetBar(wrapper).vm.$emit('update:facet', { key: 'vocabularyId', values: ['ICD10CM'] })
    await wrapper.vm.$nextTick()
    expect(facetBar(wrapper).props('activeFilterCount')).toBe(1)

    // A different included set resolves to a different value space; keeping the
    // old selection would hide every row the new resolve produced.
    store.includedItems = [{ conceptId: 99 }] as never
    await wrapper.vm.$nextTick()

    expect(facetBar(wrapper).props('activeFilterCount')).toBe(0)
  })

  it('lets the table own the page size so the rows-per-page control is live', async () => {
    seed([code(1)])
    const wrapper = makeWrapper()
    const table = wrapper.findComponent({ name: 'AtlasDataTable' })

    expect(table.props('itemsPerPage')).toBe(50)

    table.vm.$emit('update:itemsPerPage', 25)
    await wrapper.vm.$nextTick()
    expect(table.props('itemsPerPage')).toBe(25)
  })

  it('retains the chosen multi-column sort when the page size changes', async () => {
    seed([code(1)])
    const wrapper = makeWrapper()
    const table = wrapper.getComponent({ name: 'AtlasDataTable' })
    expect(table.props('multiSort')).toBe(true)
    const sort = [{ key: 'domainId', order: 'asc' }, { key: 'conceptId', order: 'desc' }]
    table.vm.$emit('update:sortBy', sort)
    table.vm.$emit('update:itemsPerPage', 25)
    await wrapper.vm.$nextTick()
    expect(table.props('sortBy')).toEqual(sort)
  })

  it('offers a way back when the filters match nothing', async () => {
    seed([code(1)])
    const wrapper = makeWrapper()

    facetBar(wrapper).vm.$emit('update:resultFilter', 'no-such-code')
    await wrapper.vm.$nextTick()
    expect(wrapper.text()).toContain(tr('cs.manager.emptyFilteredMessage'))

    await wrapper.find('[data-testid="source-codes-clear-filters-btn"]').trigger('click')
    await wrapper.vm.$nextTick()
    expect(wrapper.text()).toContain('Code 1')
  })
})

/**
 * Issue #224: source codes resolve out of the expression the same way included
 * concepts do, so acting on one means adding an expression item for it. That
 * needed multi-select here too.
 */
describe('IncludedSourceCodesTable multi-select (#224)', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.spyOn(useConceptSetsStore(), 'resolveSourceCodes').mockResolvedValue()
  })

  const code = (id: number, over: Record<string, unknown> = {}) => ({
    conceptId: id,
    conceptName: `Code ${id}`,
    conceptCode: `C${id}`,
    domainId: 'Condition',
    vocabularyId: 'ICD10CM',
    conceptClassId: 'ICD10 code',
    standardConcept: null,
    invalidReason: null,
    ...over,
  })

  function seed(items: ReturnType<typeof code>[]) {
    useConceptSetsStore().sourceCodeItems = items as never
  }

  const addOptions = (wrapper: ReturnType<typeof makeWrapper>) =>
    wrapper.findComponent({ name: 'ConceptAddOptions' })

  it('pre-checks Exclude, as the included concepts tab does', () => {
    seed([code(1)])
    const flags = addOptions(makeWrapper()).props('modelValue') as Record<string, boolean>

    expect(flags.isExcluded).toBe(true)
    expect(flags.includeDescendants).toBe(false)
    expect(flags.includeMapped).toBe(false)
  })

  it('emits the picked source codes with the current flags', async () => {
    seed([code(1), code(2), code(3)])
    const wrapper = makeWrapper()

    await wrapper.get('[data-testid="included-source-codes-row-checkbox-1"] input').setValue(true)
    await wrapper.get('[data-testid="included-source-codes-row-checkbox-3"] input').setValue(true)
    expect(addOptions(wrapper).props('selectedCount')).toBe(2)

    const chosen = { isExcluded: false, includeDescendants: true, includeMapped: true }
    addOptions(wrapper).vm.$emit('update:modelValue', chosen)
    await wrapper.vm.$nextTick()
    addOptions(wrapper).vm.$emit('add')
    await wrapper.vm.$nextTick()

    const emitted = wrapper.emitted('add-concepts')
    expect(emitted).toHaveLength(1)
    const [concepts, flags] = emitted![0] as [Array<{ conceptId: number }>, Record<string, boolean>]
    expect(concepts.map(c => c.conceptId)).toEqual([1, 3])
    expect(flags).toEqual(chosen)
  })

  it('cannot select source-to-concept-map rows, which have no concept to add', async () => {
    seed([code(1), code(0, { conceptName: 'LOCAL-123', vocabularyId: 'JNJ_LOCAL' })])
    const wrapper = makeWrapper()

    expect(wrapper.text()).toContain('LOCAL-123')
    expect(wrapper.find('[data-testid="included-source-codes-row-checkbox-0"] input').exists()).toBe(false)

    await wrapper.get('[data-testid="included-source-codes-select-all"] input').setValue(true)
    expect(addOptions(wrapper).props('selectedCount')).toBe(1)
  })

  it('clears the selection after adding', async () => {
    seed([code(1)])
    const wrapper = makeWrapper()
    await wrapper.get('[data-testid="included-source-codes-row-checkbox-1"] input').setValue(true)

    addOptions(wrapper).vm.$emit('add')
    await wrapper.vm.$nextTick()

    expect(addOptions(wrapper).props('selectedCount')).toBe(0)
  })

  it('emits nothing when no row is picked', async () => {
    seed([code(1)])
    const wrapper = makeWrapper()

    addOptions(wrapper).vm.$emit('add')
    await wrapper.vm.$nextTick()

    expect(wrapper.emitted('add-concepts')).toBeUndefined()
  })

  // Select-all must not reach rows the facets have filtered away.
  it('selects only the rows left on screen by the filters', async () => {
    seed([code(1, { vocabularyId: 'ICD10CM' }), code(2, { vocabularyId: 'READ' })])
    const wrapper = makeWrapper()

    wrapper.findComponent({ name: 'ConceptFacetFilters' })
      .vm.$emit('update:facet', { key: 'vocabularyId', values: ['ICD10CM'] })
    await wrapper.vm.$nextTick()

    await wrapper.get('[data-testid="included-source-codes-select-all"] input').setValue(true)

    expect(addOptions(wrapper).props('selectedCount')).toBe(1)

    addOptions(wrapper).vm.$emit('add')
    await wrapper.vm.$nextTick()
    const [concepts] = wrapper.emitted('add-concepts')![0] as [Array<{ conceptId: number }>]
    expect(concepts.map(c => c.conceptId)).toEqual([1])
  })

  it('unchecks a row and clears select-all for the visible rows', async () => {
    seed([code(1), code(2)])
    const wrapper = makeWrapper()

    await wrapper.get('[data-testid="included-source-codes-select-all"] input').setValue(true)
    expect(addOptions(wrapper).props('selectedCount')).toBe(2)

    await wrapper.get('[data-testid="included-source-codes-row-checkbox-1"] input').setValue(false)
    expect(addOptions(wrapper).props('selectedCount')).toBe(1)

    await wrapper.get('[data-testid="included-source-codes-select-all"] input').setValue(true)
    expect(addOptions(wrapper).props('selectedCount')).toBe(2)

    await wrapper.get('[data-testid="included-source-codes-select-all"] input').setValue(false)
    expect(addOptions(wrapper).props('selectedCount')).toBe(0)
  })
})

describe('IncludedSourceCodesTable record counts', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.spyOn(useConceptSetsStore(), 'resolveSourceCodes').mockResolvedValue()
    vi.mocked(fetchConceptRecordCounts).mockReset().mockResolvedValue(new Map())
  })

  const row = {
    conceptId: 1,
    conceptName: 'Code 1',
    conceptCode: 'C1',
    domainId: 'Condition',
    vocabularyId: 'ICD10CM',
    conceptClassId: 'ICD10 code',
    standardConcept: null,
    invalidReason: null,
  }

  // Renders the slots the shared stub leaves out: name link and the count cells.
  const richTable = {
    name: 'AtlasDataTable',
    props: { items: { type: Array, default: () => [] }, sortBy: { type: Array, default: () => [] }, mustSort: Boolean },
    template:
      '<table><tbody><tr v-for="i in items" :key="i.conceptId"><td><slot name="item.conceptName" :item="i" /></td><td class="rc"><slot name="item.recordCount" :item="i" /></td><td class="drc"><slot name="item.descendantRecordCount" :item="i" /></td></tr></tbody></table>',
  }

  const picker = {
    name: 'AtlasSelect',
    props: ['modelValue', 'items'],
    emits: ['update:modelValue'],
    template: '<select class="stub-picker" />',
  }

  const progress = { name: 'AtlasProgressCircular', template: '<i class="stub-progress" />' }

  function mountRich(props: Record<string, unknown> = {}) {
    useConceptSetsStore().sourceCodeItems = [row] as never
    return mount(IncludedSourceCodesTable, {
      props: { active: true, sourceKey: 'SYNPUF1K', ...props },
      global: {
        stubs: {
          ...stubs,
          AtlasDataTable: richTable,
          AtlasSelect: picker,
          AtlasProgressCircular: progress,
          ConceptFacetFilters: { template: '<div><slot name="append" /></div>' },
        },
      },
    })
  }

  it('links the name to the concept detail when a source key is present', async () => {
    const wrapper = mountRich()
    await wrapper.get('[data-testid="source-code-name-link-1"]').trigger('click')

    expect(wrapper.emitted('view-concept')).toEqual([[{ conceptId: 1, sourceKey: 'SYNPUF1K' }]])
  })

  it('renders the name as plain text without a source key', () => {
    const wrapper = mountRich({ sourceKey: undefined })

    expect(wrapper.find('[data-testid="source-code-name-link-1"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('Code 1')
  })

  it('sorts by descendant record count and requires a direction', () => {
    const table = mountRich().findComponent({ name: 'AtlasDataTable' })

    expect(table.props('sortBy')).toEqual([{ key: 'descendantRecordCount', order: 'desc' }])
    expect(table.props('mustSort')).toBe(true)
  })

  it('offers a record count source picker and shows the fetched counts', async () => {
    useWebAPIStore().sources = [
      { sourceKey: 'RES', sourceName: 'Results', daimons: [{ daimonType: 'Results' }] },
    ] as never
    vi.mocked(fetchConceptRecordCounts).mockResolvedValue(
      new Map([[1, { recordCount: 1234, descendantRecordCount: 5678, personCount: 1, descendantPersonCount: 2 }]])
    )
    const wrapper = mountRich()
    await flushPromises()

    wrapper.findComponent({ name: 'AtlasSelect' }).vm.$emit('update:modelValue', 'RES')
    await flushPromises()
    expect(fetchConceptRecordCounts).toHaveBeenLastCalledWith('RES', [1])
    expect(wrapper.find('.rc').text()).toMatch(/^1.?234$/)
    expect(wrapper.find('.drc').text()).toMatch(/^5.?678$/)
  })

  it('shows a spinner in the count cells while the counts load', async () => {
    vi.spyOn(useWebAPIStore(), 'getValidResultsSource').mockReturnValue('RES')
    vi.mocked(fetchConceptRecordCounts).mockReturnValue(new Promise(() => {}))
    const wrapper = mountRich()
    await wrapper.vm.$nextTick()

    expect(wrapper.find('.rc .stub-progress').exists()).toBe(true)
  })
  it('explains that counts cannot be shown when there is no results source', async () => {
    vi.spyOn(useWebAPIStore(), 'getValidResultsSource').mockReturnValue(null)
    const wrapper = mountRich()
    await flushPromises()

    const alert = wrapper.find('[data-testid="source-codes-record-counts-no-source"]')
    expect(alert.exists()).toBe(true)
    expect(alert.text()).toContain(tr('search.recordCountsNoSource'))
    expect(fetchConceptRecordCounts).not.toHaveBeenCalled()
  })

  it('warns when the counts fail to load and retries on request', async () => {
    useWebAPIStore().sources = [
      { sourceKey: 'RES', sourceName: 'Results DB', daimons: [{ daimonType: 'Results' }] },
    ] as never
    vi.mocked(fetchConceptRecordCounts)
      .mockRejectedValueOnce(new Error('Gateway Timeout'))
      .mockResolvedValueOnce(
        new Map([[1, { recordCount: 7, descendantRecordCount: 8, personCount: 1, descendantPersonCount: 2 }]])
      )
    const wrapper = mountRich()
    await flushPromises()

    const alert = wrapper.find('[data-testid="source-codes-record-counts-error"]')
    expect(alert.exists()).toBe(true)
    expect(alert.text()).toContain('Results DB')
    expect(wrapper.find('.rc').text()).toBe('-')

    await wrapper.get('[data-testid="source-codes-record-counts-retry-btn"]').trigger('click')
    await flushPromises()

    expect(fetchConceptRecordCounts).toHaveBeenCalledTimes(2)
    expect(wrapper.find('[data-testid="source-codes-record-counts-error"]').exists()).toBe(false)
    expect(wrapper.find('.rc').text()).toBe('7')
  })
})
