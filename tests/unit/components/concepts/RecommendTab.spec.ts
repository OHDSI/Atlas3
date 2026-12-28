/**
 * RecommendTab — the "recommendations unavailable" notice.
 *
 * Atlas 2.15 showed the same notice on a 501 from the recommend endpoint and
 * linked to the OHDSI forum thread explaining how to install the PHOEBE 2.0
 * tables. Without that link the user learns what is wrong but not how to fix
 * it (#155).
 */
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { ref } from 'vue'
import { mount } from '@vue/test-utils'
import { createVuetify } from 'vuetify'
import { createPinia, setActivePinia } from 'pinia'
import * as components from 'vuetify/components'
import * as directives from 'vuetify/directives'

import { useWebAPIStore } from '@/stores/webapi'
import type { FacetDefinition } from '@/composables/useConceptFacets'
import ConceptTable from '@/components/concepts/ConceptTable.vue'
import RecommendTab from '@/components/concepts/RecommendTab.vue'
import ConceptFacetFilters from '@/components/concepts/ConceptFacetFilters.vue'
import ConceptAddOptions from '@/components/concepts/ConceptAddOptions.vue'
import { useConceptSetsStore } from '@/stores/concept-sets'
import type { Concept } from '@/models/concept-set.types'

vi.mock('@/composables/useI18n', async () => {
  const { mockUseI18n } = await import('../../../helpers/i18n-mock')
  return mockUseI18n
})

const vuetify = createVuetify({ components, directives })

global.ResizeObserver = vi.fn().mockImplementation(function () {
  return {
    observe: vi.fn(),
    unobserve: vi.fn(),
    disconnect: vi.fn(),
  }
})

function mountTab(active = false, sourceKey = ref('SYNPUF1K')) {
  return mount(RecommendTab, {
    props: { active },
    global: {
      plugins: [vuetify],
      provide: { sourceKey },
    },
  })
}

describe('RecommendTab unavailable notice (#155)', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('links to the PHOEBE 2.0 setup instructions when recommendations are unavailable', () => {
    const store = useConceptSetsStore()
    store.isRecommendedAvailable = false

    const wrapper = mountTab()
    const notice = wrapper.find('[data-testid="recommend-not-available"]')
    expect(notice.exists()).toBe(true)

    const link = wrapper.find('[data-testid="recommend-setup-link"]')
    expect(link.exists()).toBe(true)
    expect(link.attributes('href')).toBe('https://forums.ohdsi.org/t/phoebe-2-0/17410')
    expect(link.attributes('target')).toBe('_blank')
    expect(link.attributes('rel')).toBe('noopener noreferrer')
  })

  it('shows neither the notice nor the link while recommendations are available', () => {
    const store = useConceptSetsStore()
    store.isRecommendedAvailable = true

    const wrapper = mountTab()
    expect(wrapper.find('[data-testid="recommend-not-available"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="recommend-setup-link"]').exists()).toBe(false)
  })
})

function concept(id: number, overrides: Partial<Concept> = {}): Concept {
  return {
    conceptId: id,
    conceptName: `Concept ${id}`,
    conceptCode: `C${id}`,
    domainId: 'Condition',
    vocabularyId: 'SNOMED',
    conceptClassId: 'Clinical Finding',
    standardConcept: 'S',
    invalidReason: null,
    ...overrides,
  }
}

function primeRecommendations() {
  const store = useConceptSetsStore()
  store.isRecommendedAvailable = true
  store.currentSet = {
    id: 1,
    name: 'Seed set',
    items: [
      {
        ...concept(100),
        isExcluded: false,
        includeDescendants: false,
        includeMapped: false,
      },
    ],
  }
  store.recommendedConcepts = [
    concept(1, {
      conceptName: 'Asthma',
      relationships: ['Lexical via standard', 'Patient context'],
    }),
    concept(2, {
      conceptName: 'Wheezing',
      domainId: 'Observation',
      relationships: ['Patient context'],
    }),
    concept(3, {
      conceptName: 'Asthma attack',
      vocabularyId: 'ICD10CM',
      standardConcept: null,
      relationships: ['Lexical via standard', 'Lexical via standard'],
    }),
  ]
  return store
}

function rowIds(wrapper: ReturnType<typeof mountTab>): number[] {
  return wrapper
    .findAll('[data-testid^="concept-table-row-checkbox-"]')
    .map(w => Number(w.attributes('data-testid')!.replace('concept-table-row-checkbox-', '')))
}

describe('RecommendTab derivation and filters (#509)', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('shows how each recommendation was derived', () => {
    primeRecommendations()
    const wrapper = mountTab()

    expect(wrapper.text()).toContain('Recommended via')
    const chips = (id: number) =>
      wrapper
        .find(`[data-testid="concept-relationships-${id}"]`)
        .findAll('.v-chip')
        .map(c => c.text())
    expect(chips(1)).toEqual(['Lexical via standard', 'Patient context'])
    expect(chips(2)).toEqual(['Patient context'])
    expect(chips(3)).toEqual(['Lexical via standard'])
  })

  it('narrows the recommendations with the text search', async () => {
    primeRecommendations()
    const wrapper = mountTab()
    expect(rowIds(wrapper).sort()).toEqual([1, 2, 3])

    await wrapper.find('[data-testid="recommend-result-filter"] input').setValue('asthma')

    expect(rowIds(wrapper).sort()).toEqual([1, 3])
  })

  it('offers domain, vocabulary, class, standard and relationship facets', () => {
    primeRecommendations()
    const wrapper = mountTab()
    const filters = wrapper.findComponent(ConceptFacetFilters)

    expect((filters.props('facets') as { key: string }[]).map(f => f.key)).toEqual([
      'vocabularyId',
      'domainId',
      'standardConcept',
      'conceptClassId',
      'relationships',
    ])
    const relationships = (filters.props('facets') as FacetDefinition[]).find(f => f.key === 'relationships')!
    expect(relationships.display(concept(4))).toBe('')
    expect(relationships.display(concept(5, { relationships: ['A', 'A', 'B'] }))).toBe('A, B')
    const options = filters.props('facetOptions') as Record<string, { value: string; count: number }[]>
    expect(options.relationships.map(o => [o.value, o.count])).toEqual([
      ['Lexical via standard', 2],
      ['Patient context', 2],
    ])
  })

  it('filters by relationship and by domain', async () => {
    primeRecommendations()
    const wrapper = mountTab()
    const filters = wrapper.findComponent(ConceptFacetFilters)

    filters.vm.$emit('update:facet', { key: 'relationships', values: ['Patient context'] })
    await wrapper.vm.$nextTick()
    expect(rowIds(wrapper).sort()).toEqual([1, 2])

    filters.vm.$emit('update:facet', { key: 'domainId', values: ['Observation'] })
    await wrapper.vm.$nextTick()
    expect(rowIds(wrapper)).toEqual([2])

    filters.vm.$emit('clear')
    await wrapper.vm.$nextTick()
    expect(filters.props('activeFilterCount')).toBe(0)
    expect(rowIds(wrapper).sort()).toEqual([1, 2, 3])
  })

  it('adds only the selected recommendations', async () => {
    const store = primeRecommendations()
    const wrapper = mountTab()

    await wrapper.find('[data-testid="concept-table-row-checkbox-2"] input').setValue(true)
    await wrapper.get('[data-testid="add-option-descendants"] input').setValue(true)
    await wrapper.get('[data-testid="add-selected"]').trigger('click')
    await wrapper.vm.$nextTick()

    expect(store.currentSet!.items.map(i => i.conceptId)).toEqual([100, 2])
    expect(store.currentSet!.items[1]).toMatchObject({ includeDescendants: true })
    expect(wrapper.emitted('concepts-added')).toEqual([[1]])
    expect(store.recommendedConcepts.map(c => c.conceptId)).toEqual([1, 3])
  })
})

describe('RecommendTab loading and selection', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('waits for a source and reloads on activation, source change and refresh', async () => {
    const store = primeRecommendations()
    const load = vi.spyOn(store, 'loadRecommendedConcepts').mockResolvedValue()
    const source = ref('')
    const wrapper = mountTab(true, source)
    const refresh = wrapper.get('.recommend-tab__bar-left button')
    await refresh.trigger('click')
    expect(load).not.toHaveBeenCalled()

    source.value = 'A'
    await wrapper.vm.$nextTick()
    await wrapper.get('[data-testid="recommend-result-filter"] input').setValue('Wheezing')
    await wrapper.setProps({ active: false })
    await wrapper.setProps({ active: true })
    expect(rowIds(wrapper)).toEqual([2])
    source.value = 'B'
    await wrapper.vm.$nextTick()
    expect(rowIds(wrapper).sort()).toEqual([1, 2, 3])
    await refresh.trigger('click')
    expect(load.mock.calls).toEqual([['A'], ['A'], ['B'], ['B']])
  })

  it('prefers the resolved vocabulary and drops filters when the seed changes', async () => {
    const store = primeRecommendations()
    vi.spyOn(useWebAPIStore(), 'getValidVocabularySource').mockReturnValue('VOCAB')
    const load = vi.spyOn(store, 'loadRecommendedConcepts').mockResolvedValue()
    const wrapper = mountTab(true)
    await wrapper.get('[data-testid="recommend-result-filter"] input').setValue('Asthma')
    store.addConceptToSet(concept(99))
    await wrapper.vm.$nextTick()
    expect(load.mock.calls).toEqual([['VOCAB'], ['VOCAB']])
    expect(rowIds(wrapper).sort()).toEqual([1, 2, 3])

    store.currentSet!.items.forEach(item => (item.isExcluded = true))
    await wrapper.vm.$nextTick()
    expect(store.recommendedConcepts).toEqual([])
    expect(wrapper.find('[data-testid="recommend-no-seed"]').exists()).toBe(true)
    expect(load).toHaveBeenCalledTimes(2)
  })

  it('shows a spinner for the first load and retains the table during refresh', async () => {
    const store = primeRecommendations()
    store.recommendedConcepts = []
    store.loadingRecommended = true
    const wrapper = mountTab()
    expect(wrapper.find('[data-testid="recommend-loading"]').exists()).toBe(true)
    expect(wrapper.findComponent(ConceptTable).exists()).toBe(false)
    store.recommendedConcepts = [concept(1)]
    await wrapper.vm.$nextTick()
    expect(wrapper.find('[data-testid="recommend-loading"]').exists()).toBe(false)
    expect(wrapper.getComponent(ConceptTable).props('loading')).toBe(true)
    expect(wrapper.getComponent(ConceptAddOptions).props('disabled')).toBe(true)
  })

  it('dismisses a load error without clearing the results', async () => {
    const store = primeRecommendations()
    store.recommendedError = 'Refresh failed'
    const wrapper = mountTab()
    expect(wrapper.text()).toContain('Refresh failed')
    wrapper.getComponent({ name: 'AtlasAlert' }).vm.$emit('close')
    await wrapper.vm.$nextTick()
    expect(store.recommendedError).toBeNull()
    expect(wrapper.text()).not.toContain('Refresh failed')
    expect(rowIds(wrapper).sort()).toEqual([1, 2, 3])
  })

  it('resets pagination when the page size or search changes', async () => {
    const store = primeRecommendations()
    store.recommendedConcepts = Array.from({ length: 12 }, (_, i) => concept(i + 1))
    const wrapper = mountTab()
    const table = wrapper.getComponent(ConceptTable)
    table.vm.$emit('update:itemsPerPage', 5)
    await wrapper.vm.$nextTick()
    table.vm.$emit('update:page', 2)
    await wrapper.vm.$nextTick()
    expect(table.props()).toMatchObject({ page: 2, itemsPerPage: 5 })
    table.vm.$emit('update:itemsPerPage', 10)
    await wrapper.vm.$nextTick()
    expect(table.props()).toMatchObject({ page: 1, itemsPerPage: 10 })
    table.vm.$emit('update:page', 2)
    await wrapper.vm.$nextTick()
    await wrapper.get('[data-testid="recommend-result-filter"] input').setValue('Concept 12')
    expect(table.props('page')).toBe(1)
    expect(rowIds(wrapper)).toEqual([12])
  })

  it('ignores empty selections and exact duplicates without announcing additions', async () => {
    const store = primeRecommendations()
    const wrapper = mountTab()
    const options = wrapper.getComponent(ConceptAddOptions)
    const add = vi.spyOn(store, 'addConceptToSet')
    options.vm.$emit('add')
    expect(add).not.toHaveBeenCalled()
    await wrapper.get('[data-testid="concept-table-row-checkbox-2"] input').setValue(true)
    store.addConceptToSet(concept(2))
    options.vm.$emit('add')
    await wrapper.vm.$nextTick()
    expect(options.props('selectedCount')).toBe(0)
    expect(store.currentSet!.items.map(i => i.conceptId)).toEqual([100, 2])
    expect(wrapper.emitted('concepts-added')).toBeUndefined()
  })

  it('ignores a pending addition when the set has just closed', async () => {
    const store = primeRecommendations()
    const wrapper = mountTab()
    await wrapper.get('[data-testid="concept-table-row-checkbox-2"] input').setValue(true)
    const options = wrapper.getComponent(ConceptAddOptions)
    store.currentSet = null
    options.vm.$emit('add')
    await wrapper.vm.$nextTick()
    expect(store.currentSet).toBeNull()
    expect(wrapper.emitted('concepts-added')).toBeUndefined()
    expect(wrapper.find('[data-testid="recommend-no-seed"]').exists()).toBe(true)
  })
})
