import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createVuetify } from 'vuetify'
import * as components from 'vuetify/components'
import * as directives from 'vuetify/directives'
import ConceptSetOptimizeDialog from '@/components/concepts/ConceptSetOptimizeDialog.vue'
import { optimizeConceptSet } from '@/services/concept-set.service'
import type { ConceptSetItem } from '@/models/concept-set.types'

vi.mock('@/services/concept-set.service', () => ({
  optimizeConceptSet: vi.fn(),
}))

vi.mock('@/utils/logger', () => ({
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}))

const vuetify = createVuetify({ components, directives })

const item = (conceptId: number, name: string, flags: Partial<ConceptSetItem> = {}): ConceptSetItem => ({
  conceptId,
  conceptName: name,
  conceptCode: String(conceptId),
  domainId: 'Condition',
  vocabularyId: 'SNOMED',
  conceptClassId: 'Clinical Finding',
  standardConcept: 'S',
  invalidReason: null,
  isExcluded: false,
  includeDescendants: false,
  includeMapped: false,
  ...flags,
})

const parent = item(201820, 'Diabetes mellitus', { includeDescendants: true })
const child = item(201826, 'Type 2 diabetes mellitus')

function factory(props: Record<string, unknown> = {}) {
  return mount(ConceptSetOptimizeDialog, {
    props: {
      modelValue: true,
      items: [parent, child],
      sourceKey: 'SYNPUF1K',
      conceptSetName: 'Diabetes',
      canCreateNew: true,
      ...props,
    },
    global: {
      plugins: [vuetify],
      stubs: { AtlasDialog: { template: '<div><slot /><slot name="actions" /></div>' } },
    },
  })
}

describe('ConceptSetOptimizeDialog', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
  })

  it('optimizes on open and shows the optimized and removed items', async () => {
    vi.mocked(optimizeConceptSet).mockResolvedValue({ optimizedItems: [parent], removedItems: [child] })
    const w = factory()
    expect(w.find('[data-testid="cs-optimize-loading"]').exists()).toBe(true)
    await flushPromises()

    expect(optimizeConceptSet).toHaveBeenCalledWith('SYNPUF1K', [parent, child])
    expect(w.find('[data-testid="cs-optimize-optimized"]').text()).toContain('Diabetes mellitus')
    expect(w.find('[data-testid="cs-optimize-removed"]').text()).toContain('Type 2 diabetes mellitus')
  })

  it('says the set is already optimal when nothing was removed', async () => {
    vi.mocked(optimizeConceptSet).mockResolvedValue({ optimizedItems: [parent, child], removedItems: [] })
    const w = factory()
    await flushPromises()

    expect(w.find('[data-testid="cs-optimize-optimal"]').exists()).toBe(true)
    expect(w.find('[data-testid="cs-optimize-not-smaller"]').exists()).toBe(false)
    expect(w.find('[data-testid="cs-optimize-overwrite"]').attributes('disabled')).toBeDefined()
    expect(w.find('[data-testid="cs-optimize-create"]').attributes('disabled')).toBeDefined()
  })

  it('treats a same-size result with different items as a result, not as optimal', async () => {
    const other = item(4329847, 'Myocardial infarction')
    vi.mocked(optimizeConceptSet).mockResolvedValue({ optimizedItems: [parent, other], removedItems: [] })
    const w = factory()
    await flushPromises()

    expect(w.find('[data-testid="cs-optimize-optimal"]').exists()).toBe(false)
    expect(w.find('[data-testid="cs-optimize-not-smaller"]').exists()).toBe(true)
    expect(w.find('[data-testid="cs-optimize-overwrite"]').attributes('disabled')).toBeUndefined()
  })

  it('warns and recommends keeping the current set when the optimized set is larger', async () => {
    const exclusion = item(201254, 'Type 1 diabetes mellitus', { isExcluded: true })
    const expanded = Array.from({ length: 5 }, (_, i) => item(300000 + i, `Expanded ${i}`))
    vi.mocked(optimizeConceptSet).mockResolvedValue({
      optimizedItems: expanded,
      removedItems: [parent, exclusion],
    })
    const w = factory({ items: [parent, exclusion] })
    await flushPromises()

    const warning = w.find('[data-testid="cs-optimize-not-smaller"]')
    expect(warning.text()).toContain('The optimized concept set has 5 entries, the current one has 2.')
    expect(warning.text()).toContain('keeping the current concept set is recommended')

    const keep = w.find('[data-testid="cs-optimize-cancel"]')
    const overwrite = w.find('[data-testid="cs-optimize-overwrite"]')
    expect(keep.text()).toBe('Keep Current Concept Set')
    expect(keep.classes()).toContain('v-btn--variant-flat')
    expect(overwrite.classes()).not.toContain('v-btn--variant-flat')
    expect(overwrite.attributes('disabled')).toBeUndefined()
    expect(w.find('[data-testid="cs-optimize-create"]').attributes('disabled')).toBeUndefined()

    await overwrite.trigger('click')
    expect(w.emitted('overwrite')).toEqual([[expanded]])

    await keep.trigger('click')
    expect(w.emitted('update:modelValue')).toEqual([[false]])
  })

  it('keeps overwrite as the primary action when the optimized set is smaller', async () => {
    vi.mocked(optimizeConceptSet).mockResolvedValue({ optimizedItems: [parent], removedItems: [child] })
    const w = factory()
    await flushPromises()

    expect(w.find('[data-testid="cs-optimize-not-smaller"]').exists()).toBe(false)
    expect(w.find('[data-testid="cs-optimize-cancel"]').text()).toBe('Cancel')
    expect(w.find('[data-testid="cs-optimize-overwrite"]').classes()).toContain('v-btn--variant-flat')
  })

  it('shows the error and retries', async () => {
    vi.mocked(optimizeConceptSet)
      .mockRejectedValueOnce(new Error('HTTP 500: optimizer down'))
      .mockResolvedValueOnce({ optimizedItems: [parent], removedItems: [child] })
    const w = factory()
    await flushPromises()

    expect(w.find('[data-testid="cs-optimize-error"]').text()).toContain('optimizer down')

    await w.findAll('button').find(b => b.text() === 'Retry')!.trigger('click')
    await flushPromises()

    expect(w.find('[data-testid="cs-optimize-removed"]').exists()).toBe(true)
  })

  it('emits the optimized items to overwrite the current set', async () => {
    vi.mocked(optimizeConceptSet).mockResolvedValue({ optimizedItems: [parent], removedItems: [child] })
    const w = factory()
    await flushPromises()

    await w.find('[data-testid="cs-optimize-overwrite"]').trigger('click')

    expect(w.emitted('overwrite')).toEqual([[[parent]]])
  })

  it('asks for a name, suggesting the ATLAS 2 default, before creating a new set', async () => {
    vi.mocked(optimizeConceptSet).mockResolvedValue({ optimizedItems: [parent], removedItems: [child] })
    const w = factory()
    await flushPromises()

    await w.find('[data-testid="cs-optimize-create"]').trigger('click')
    const input = w.find('[data-testid="cs-optimize-new-name"] input')
    expect((input.element as HTMLInputElement).value).toBe('Diabetes - OPTIMIZED')

    await input.setValue('Diabetes (optimized)')
    await w.find('[data-testid="cs-optimize-save-new"]').trigger('click')

    expect(w.emitted('create')).toEqual([[{ name: 'Diabetes (optimized)', items: [parent] }]])
  })

  it('offers only overwrite when creating a new set is not allowed', async () => {
    vi.mocked(optimizeConceptSet).mockResolvedValue({ optimizedItems: [parent], removedItems: [child] })
    const w = factory({ canCreateNew: false })
    await flushPromises()

    expect(w.find('[data-testid="cs-optimize-create"]').exists()).toBe(false)
    expect(w.find('[data-testid="cs-optimize-overwrite"]').exists()).toBe(true)
  })
})
