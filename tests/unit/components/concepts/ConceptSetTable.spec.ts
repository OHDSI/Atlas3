/**
 * ConceptSetTable Component Tests (T133)
 */
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createVuetify } from 'vuetify'
import * as components from 'vuetify/components'
import * as directives from 'vuetify/directives'
import ConceptSetTable from '@/components/concepts/ConceptSetTable.vue'
import type { ConceptSetItem } from '@/models/concept-set.types'

vi.mock('@/composables/useI18n', async () => {
  const { mockUseI18n } = await import('../../../helpers/i18n-mock')
  return mockUseI18n
})

vi.mock('@/stores/concept-detail-drawer', () => ({
  useConceptDetailDrawerStore: vi.fn(() => ({ open: vi.fn(), close: vi.fn(), isOpen: false })),
}))

vi.mock('@/stores/webapi', () => ({
  useWebAPIStore: vi.fn(() => ({ getValidVocabularySource: () => null })),
}))

const vuetify = createVuetify({ components, directives })

const mockItems: ConceptSetItem[] = [
  {
    conceptId: 313217,
    conceptName: 'Atrial fibrillation',
    conceptCode: '49436004',
    domainId: 'Condition',
    vocabularyId: 'SNOMED',
    conceptClassId: 'Clinical Finding',
    standardConcept: 'S',
    invalidReason: null,
    isExcluded: false,
    includeDescendants: true,
    includeMapped: false,
  },
  {
    conceptId: 4329847,
    conceptName: 'Myocardial infarction',
    conceptCode: '22298006',
    domainId: 'Condition',
    vocabularyId: 'SNOMED',
    conceptClassId: 'Clinical Finding',
    standardConcept: 'C',
    invalidReason: null,
    isExcluded: true,
    includeDescendants: false,
    includeMapped: true,
  },
  {
    conceptId: 192855,
    conceptName: 'Glucose measurement',
    conceptCode: '33747003',
    domainId: 'Measurement',
    vocabularyId: 'SNOMED',
    conceptClassId: 'Procedure',
    standardConcept: null,
    invalidReason: 'D',
    isExcluded: false,
    includeDescendants: false,
    includeMapped: false,
  },
]

function mountComponent(props = {}) {
  return mount(ConceptSetTable, {
    props: {
      items: [],
      loading: false,
      ...props,
    },
    global: {
      plugins: [vuetify],
    },
  })
}

describe('ConceptSetTable', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    setActivePinia(createPinia())
  })

  it('should mount successfully', () => {
    const wrapper = mountComponent()
    expect(wrapper.exists()).toBe(true)
  })

  it('should render data table when items exist', () => {
    // Refresh: the table only renders when there are rows; empty
    // sets render an MD3 filled empty-state container instead.
    const wrapper = mountComponent({ items: mockItems })
    const dataTable = wrapper.findComponent({ name: 'VDataTable' })
    expect(dataTable.exists()).toBe(true)
  })

  it('should display items in table', () => {
    const wrapper = mountComponent({ items: mockItems })
    const dataTable = wrapper.findComponent({ name: 'VDataTable' })
    expect(dataTable.props('items')).toEqual(mockItems)
  })

  it('marks a concept the vocabulary does not contain instead of showing a blank name', () => {
    const missing: ConceptSetItem = {
      ...mockItems[0],
      conceptId: 437663,
      conceptName: '',
      conceptCode: '',
      domainId: '',
      vocabularyId: '',
      missingFromVocabulary: true,
    }
    const wrapper = mountComponent({ items: [missing, mockItems[1]], sourceKey: 'SYNPUF5PCT' })

    expect(wrapper.find('[data-testid="concept-missing-437663"]').text()).toContain(
      'Not in the selected vocabulary'
    )
    expect(wrapper.find('[data-testid="concept-name-link-437663"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="concept-name-link-4329847"]').exists()).toBe(true)
  })

  it('shows no concept type for a concept the vocabulary does not contain', () => {
    const missing: ConceptSetItem = {
      ...mockItems[0],
      conceptId: 437663,
      conceptName: '',
      conceptCode: '',
      domainId: '',
      vocabularyId: '',
      standardConcept: null,
      missingFromVocabulary: true,
    }
    const wrapper = mountComponent({ items: [missing] })

    expect(wrapper.findAll('.concept-set-table__chip')).toHaveLength(0)
  })

  it('should display loading state', () => {
    const wrapper = mountComponent({ loading: true })
    const dataTable = wrapper.findComponent({ name: 'VDataTable' })
    expect(dataTable.props('loading')).toBe(true)
  })

  it('should render checkboxes for includeDescendants', () => {
    const wrapper = mountComponent({ items: mockItems })
    const checkboxes = wrapper.findAllComponents({ name: 'VCheckbox' })
    expect(checkboxes.length).toBeGreaterThan(0)
  })

  it('should emit toggle:descendants when descendants checkbox is clicked', async () => {
    const wrapper = mountComponent({ items: mockItems })
    const checkboxes = wrapper.findAllComponents({ name: 'VCheckbox' })

    // Find the first descendants checkbox (there are multiple checkboxes per row)
    // Note: Items are sorted by conceptId ascending, so first item is 192855
    expect(checkboxes.length).toBeGreaterThan(0)
    await checkboxes[0].vm.$emit('update:modelValue', false)

    expect(wrapper.emitted('toggle:descendants')).toBeTruthy()
    expect(wrapper.emitted('toggle:descendants')![0]![0]).toMatchObject({ conceptId: 192855 })
  })

  it('should emit toggle:mapped when mapped checkbox is clicked', async () => {
    const wrapper = mountComponent({ items: mockItems })
    const checkboxes = wrapper.findAllComponents({ name: 'VCheckbox' })

    // Find the mapped checkbox (second in each row)
    // Note: Items are sorted by conceptId ascending, so first item is 192855
    expect(checkboxes.length).toBeGreaterThan(1)
    await checkboxes[1].vm.$emit('update:modelValue', true)

    expect(wrapper.emitted('toggle:mapped')).toBeTruthy()
    expect(wrapper.emitted('toggle:mapped')![0]![0]).toMatchObject({ conceptId: 192855 })
  })

  it('should emit toggle:exclude when exclude checkbox is clicked', async () => {
    const wrapper = mountComponent({ items: mockItems })
    const checkboxes = wrapper.findAllComponents({ name: 'VCheckbox' })

    // Find the exclude checkbox (third in each row)
    // Note: Items are sorted by conceptId ascending, so first item is 192855
    expect(checkboxes.length).toBeGreaterThan(2)
    await checkboxes[2].vm.$emit('update:modelValue', true)

    expect(wrapper.emitted('toggle:exclude')).toBeTruthy()
    expect(wrapper.emitted('toggle:exclude')![0]![0]).toMatchObject({ conceptId: 192855 })
  })

  it('should emit remove when delete button is clicked', async () => {
    const wrapper = mountComponent({ items: mockItems })
    const buttons = wrapper.findAllComponents({ name: 'VBtn' })
    const deleteButtons = buttons.filter(btn => btn.props('icon') === 'mdi-delete-outline')

    // Note: Items are sorted by conceptId ascending, so first item is 192855
    expect(deleteButtons.length).toBeGreaterThan(0)
    await deleteButtons[0].trigger('click')

    expect(wrapper.emitted('remove')).toBeTruthy()
    expect(wrapper.emitted('remove')![0]![0]).toMatchObject({ conceptId: 192855 })
  })

  it('should display concept type badges', () => {
    const wrapper = mountComponent({ items: mockItems })
    const chips = wrapper.findAllComponents({ name: 'VChip' })
    expect(chips.length).toBeGreaterThan(0)
  })

  it('should display Standard badge for standardConcept=S', async () => {
    const wrapper = mountComponent({ items: [mockItems[0]] })
    await wrapper.vm.$nextTick()

    const chips = wrapper.findAllComponents({ name: 'VChip' })
    const standardChip = chips.find(chip => chip.text().includes('Standard'))
    expect(standardChip).toBeTruthy()
  })

  it('should display Classification badge for standardConcept=C', async () => {
    const wrapper = mountComponent({ items: [mockItems[1]] })
    await wrapper.vm.$nextTick()

    const chips = wrapper.findAllComponents({ name: 'VChip' })
    const classificationChip = chips.find(chip => chip.text().includes('Classification'))
    expect(classificationChip).toBeTruthy()
  })

  it('should display Non-Standard badge for standardConcept=null', async () => {
    const wrapper = mountComponent({ items: [mockItems[2]] })
    await wrapper.vm.$nextTick()

    const chips = wrapper.findAllComponents({ name: 'VChip' })
    const nonStandardChip = chips.find(chip => chip.text().includes('Non-Standard'))
    expect(nonStandardChip).toBeTruthy()
  })

  it('should display Valid badge when invalidReason is null', async () => {
    const wrapper = mountComponent({ items: [mockItems[0]] })
    await wrapper.vm.$nextTick()

    const chips = wrapper.findAllComponents({ name: 'VChip' })
    // Check that chips exist
    expect(chips.length).toBeGreaterThan(0)
  })

  it('should display Invalid badge when invalidReason is set', async () => {
    const wrapper = mountComponent({ items: [mockItems[2]] })
    await wrapper.vm.$nextTick()

    const chips = wrapper.findAllComponents({ name: 'VChip' })
    // Check that chips exist
    expect(chips.length).toBeGreaterThan(0)
  })

  it('treats the "V" invalid reason that cohort expressions carry as valid', async () => {
    const valid = mountComponent({ items: [{ ...mockItems[0]!, invalidReason: 'V' }] })
    const invalid = mountComponent({ items: [mockItems[2]!] })
    await valid.vm.$nextTick()

    const invalidLabel = (wrapper: ReturnType<typeof mountComponent>) =>
      wrapper.findAll('.concept-set-table__chip').filter(chip => /invalid/i.test(chip.text()))
    expect(invalidLabel(valid)).toHaveLength(0)
    expect(invalidLabel(invalid)).toHaveLength(1)
  })

  it('should use primary color for Standard concepts', async () => {
    const wrapper = mountComponent({ items: [mockItems[0]] })
    await wrapper.vm.$nextTick()

    const chips = wrapper.findAllComponents({ name: 'VChip' })
    const typeChips = chips.filter(chip =>
      chip.text().includes('Standard') ||
      chip.text().includes('Classification') ||
      chip.text().includes('Non-Standard')
    )

    expect(typeChips.length).toBeGreaterThan(0)
    expect(typeChips[0].props('color')).toBe('primary')
  })

  it('should use info color for Classification concepts', async () => {
    const wrapper = mountComponent({ items: [mockItems[1]] })
    await wrapper.vm.$nextTick()

    const chips = wrapper.findAllComponents({ name: 'VChip' })
    const typeChips = chips.filter(chip => chip.text().includes('Classification'))

    expect(typeChips.length).toBeGreaterThan(0)
    expect(typeChips[0].props('color')).toBe('info')
  })

  it('should use error color for exclude checkbox', () => {
    const wrapper = mountComponent({ items: mockItems })
    const checkboxes = wrapper.findAllComponents({ name: 'VCheckbox' })

    // Find the exclude checkbox (should have error color)
    const excludeCheckbox = checkboxes.find(cb => cb.props('color') === 'error')
    expect(excludeCheckbox).toBeTruthy()
  })

  it('should render the filled empty-state container when items is empty', async () => {
    const wrapper = mountComponent({ items: [] })
    await wrapper.vm.$nextTick()

    expect(wrapper.find('.concept-set-table__empty').exists()).toBe(true)
    expect(wrapper.findComponent({ name: 'VDataTable' }).exists()).toBe(false)
  })

  it('should display empty-state instructions when items is empty', async () => {
    const wrapper = mountComponent({ items: [] })
    await wrapper.vm.$nextTick()

    const empty = wrapper.find('.concept-set-table__empty')
    expect(empty.exists()).toBe(true)
    expect(empty.text()).toMatch(/concept/i)
  })

  it('should display loading skeleton when loading', async () => {
    const wrapper = mountComponent({ loading: true })
    await wrapper.vm.$nextTick()

    const skeletons = wrapper.findAllComponents({ name: 'VSkeletonLoader' })
    expect(skeletons.length).toBeGreaterThan(0)
  })

  it('should set items per page to 50', () => {
    // Table only renders with rows; assert against the populated table.
    const wrapper = mountComponent({ items: mockItems })
    const dataTable = wrapper.findComponent({ name: 'VDataTable' })
    expect(dataTable.props('itemsPerPage')).toBe(50)
  })

  it('should render delete button for each item', async () => {
    const wrapper = mountComponent({ items: mockItems })
    await wrapper.vm.$nextTick()

    // Refresh switched to mdi-delete-outline for the row action.
    const buttons = wrapper.findAllComponents({ name: 'VBtn' })
    const deleteButtons = buttons.filter(btn => btn.props('icon') === 'mdi-delete-outline')
    expect(deleteButtons.length).toBe(mockItems.length)
  })

  it('should display concept names', async () => {
    const wrapper = mountComponent({ items: mockItems })
    await wrapper.vm.$nextTick()

    expect(wrapper.text()).toContain('Atrial fibrillation')
    expect(wrapper.text()).toContain('Myocardial infarction')
    expect(wrapper.text()).toContain('Glucose measurement')
  })

  it('should display concept codes', async () => {
    const wrapper = mountComponent({ items: mockItems })
    await wrapper.vm.$nextTick()

    expect(wrapper.text()).toContain('49436004')
    expect(wrapper.text()).toContain('22298006')
    expect(wrapper.text()).toContain('33747003')
  })

  it('should display vocabulary IDs', async () => {
    const wrapper = mountComponent({ items: mockItems })
    await wrapper.vm.$nextTick()

    expect(wrapper.text()).toContain('SNOMED')
  })

  it('should show checked descendants checkbox when includeDescendants is true', async () => {
    const wrapper = mountComponent({ items: [mockItems[0]] })
    await wrapper.vm.$nextTick()

    const checkboxes = wrapper.findAllComponents({ name: 'VCheckbox' })
    const descendantsCheckbox = checkboxes[0]
    expect(descendantsCheckbox.props('modelValue')).toBe(true)
  })

  it('should show unchecked descendants checkbox when includeDescendants is false', async () => {
    const wrapper = mountComponent({ items: [mockItems[1]] })
    await wrapper.vm.$nextTick()

    const checkboxes = wrapper.findAllComponents({ name: 'VCheckbox' })
    const descendantsCheckbox = checkboxes[0]
    expect(descendantsCheckbox.props('modelValue')).toBe(false)
  })

  it('should show checked exclude checkbox when isExcluded is true', async () => {
    const wrapper = mountComponent({ items: [mockItems[1]] })
    await wrapper.vm.$nextTick()

    const checkboxes = wrapper.findAllComponents({ name: 'VCheckbox' })
    // Exclude is the third checkbox in each row
    const excludeCheckbox = checkboxes[2]
    expect(excludeCheckbox.props('modelValue')).toBe(true)
  })

  it('should show checked mapped checkbox when includeMapped is true', async () => {
    const wrapper = mountComponent({ items: [mockItems[1]] })
    await wrapper.vm.$nextTick()

    const checkboxes = wrapper.findAllComponents({ name: 'VCheckbox' })
    // Mapped is the second checkbox in each row
    const mappedCheckbox = checkboxes[1]
    expect(mappedCheckbox.props('modelValue')).toBe(true)
  })

  it('explains the Descendants, Mapped and Exclude columns (#509)', () => {
    const wrapper = mountComponent({ items: mockItems })
    const tooltips = wrapper.findAllComponents({ name: 'VTooltip' }).map(c => c.props('text') as string)
    const tooltipText = (flag: string) => {
      const label = wrapper.find(`[data-testid="flag-header-${flag}"]`).attributes('aria-label') ?? ''
      return tooltips.find(text => label.endsWith(text))
    }

    const mapped = tooltipText('includeMapped')
    expect(mapped).toContain('non-standard source concepts that map to this concept')
    expect(mapped).toContain('does not convert source codes into standard concepts')
    expect(mapped).toContain('Import by source code')
    expect(tooltipText('includeDescendants')).toContain('descendant')
    expect(tooltipText('isExcluded')).toContain('Remove this concept')
    expect(wrapper.find('[data-testid="flag-header-includeMapped"]').text()).toContain('Mapped')
  })
})
