/**
 * RecommendTab — the "recommendations unavailable" notice.
 *
 * Atlas 2.15 showed the same notice on a 501 from the recommend endpoint and
 * linked to the OHDSI forum thread explaining how to install the PHOEBE 2.0
 * tables. Without that link the user learns what is wrong but not how to fix
 * it (#155).
 */
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createVuetify } from 'vuetify'
import { createPinia, setActivePinia } from 'pinia'
import * as components from 'vuetify/components'
import * as directives from 'vuetify/directives'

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

global.ResizeObserver = vi.fn().mockImplementation(() => ({
  observe: vi.fn(),
  unobserve: vi.fn(),
  disconnect: vi.fn(),
}))

function mountTab() {
  return mount(RecommendTab, {
    global: {
      plugins: [vuetify],
      provide: { sourceKey: { value: 'SYNPUF1K' } },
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
  })

  it('adds only the selected recommendations', async () => {
    const store = primeRecommendations()
    const wrapper = mountTab()

    await wrapper.find('[data-testid="concept-table-row-checkbox-2"] input').setValue(true)
    wrapper.findComponent(ConceptAddOptions).vm.$emit('add')
    await wrapper.vm.$nextTick()

    expect(store.currentSet!.items.map(i => i.conceptId)).toEqual([100, 2])
    expect(store.recommendedConcepts.map(c => c.conceptId)).toEqual([1, 3])
  })
})
