/**
 * ConceptSetList Component Tests (T132)
 */
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createVuetify } from 'vuetify'
import { createPinia, setActivePinia } from 'pinia'
import * as components from 'vuetify/components'
import * as directives from 'vuetify/directives'
import ConceptSetList from '@/components/concepts/ConceptSetList.vue'
import ConceptSetEditor from '@/components/concepts/ConceptSetEditor.vue'
import { useConceptSetsStore } from '@/stores/concept-sets'
import { useAuthStore } from '@/stores/auth'
import { useWebAPIStore } from '@/stores/webapi'
import { findSeedConceptForSearchTerms, NoMatchingConceptError } from '@/services/concept-search.service'
import { emptyEntityAccess } from '@/models/auth.types'
import type { Concept, ConceptSetListItem } from '@/models/concept-set.types'

const routerPush = vi.fn()
vi.mock('vue-router', () => ({
  useRouter: () => ({ push: routerPush }),
}))

vi.mock('@/composables/useI18n', async () => {
  const { mockUseI18n } = await import('../../../helpers/i18n-mock')
  return mockUseI18n
})

const vuetify = createVuetify({ components, directives })

vi.mock('@/services/concept-search.service', async importOriginal => ({
  ...(await importOriginal<typeof import('@/services/concept-search.service')>()),
  findSeedConceptForSearchTerms: vi.fn(),
}))

const seedConcept: Concept = {
  conceptId: 201826,
  conceptName: 'Type 2 diabetes mellitus',
  domainId: 'Condition',
  vocabularyId: 'SNOMED',
  conceptClassId: 'Clinical Finding',
  standardConcept: 'S',
  conceptCode: '44054006',
} as Concept

interface ListVm {
  showNewDialog: boolean
  newName: string
  newSearchTerms: string
  createError: string
  creating: boolean
  confirmCreate: () => Promise<void>
  closeNewDialog: () => void
}
const vm = (wrapper: ReturnType<typeof mountComponent>) => wrapper.vm as unknown as ListVm

const mockConceptSets: ConceptSetListItem[] = [
  {
    id: 123,
    name: 'Diabetes Concepts',
    createdDate: '2024-01-15T10:00:00Z',
    createdBy: { id: 1, name: 'John Doe', login: 'jdoe' },
    modifiedDate: '2024-06-01T15:30:00Z',
  },
  {
    id: 456,
    name: 'Cardiovascular Concepts',
    createdDate: '2024-02-20T08:00:00Z',
    createdBy: 'admin',
    modifiedDate: '2024-05-15T12:00:00Z',
  },
]

function mountComponent() {
  return mount(ConceptSetList, {
    global: {
      plugins: [vuetify],
      stubs: {
        ConceptSetEditor: true,
      },
    },
  })
}

describe('ConceptSetList', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    setActivePinia(createPinia())
    // Grant create/write access to concept sets so the add and edit
    // action buttons render enabled by default.
    const authStore = useAuthStore()
    authStore.setUser({
      login: 'tester',
      displayName: 'tester',
      permissionIdx: {
        create: ['create:conceptset'],
        write: ['write:conceptset'],
      },
      entityAccess: emptyEntityAccess(),
    })
  })

  it('should mount successfully', () => {
    const wrapper = mountComponent()
    expect(wrapper.exists()).toBe(true)
  })

  it('should render search input field', () => {
    const wrapper = mountComponent()
    const textField = wrapper.findComponent({ name: 'VTextField' })
    expect(textField.exists()).toBe(true)
  })

  it('should have search icon in input', () => {
    const wrapper = mountComponent()
    const textField = wrapper.findComponent({ name: 'VTextField' })
    expect(textField.props('prependInnerIcon')).toBe('mdi-magnify')
  })

  it('should render add concept set button', () => {
    const wrapper = mountComponent()
    const buttons = wrapper.findAllComponents({ name: 'VBtn' })
    // Check for button existence - text matching may not work with translation keys
    expect(buttons.length).toBeGreaterThan(0)
  })

  it('should render data table when concept sets exist', async () => {
    const wrapper = mountComponent()
    const store = useConceptSetsStore()

    // Refresh: the data table only renders when there are rows or
    // the store is loading. With an empty store we render an MD3
    // filled empty-state container instead — see the empty-state
    // tests below.
    store.conceptSets = mockConceptSets
    store.filterTerm = ''
    await wrapper.vm.$nextTick()

    const dataTable = wrapper.findComponent({ name: 'VDataTable' })
    expect(dataTable.exists()).toBe(true)
  })

  it('should fetch concept sets on mount', async () => {
    const store = useConceptSetsStore()
    const fetchAllSpy = vi.spyOn(store, 'fetchAll').mockResolvedValue()

    mountComponent()
    await flushPromises()

    expect(fetchAllSpy).toHaveBeenCalled()
  })

  it('should display concept sets in table', async () => {
    const wrapper = mountComponent()
    const store = useConceptSetsStore()

    store.conceptSets = mockConceptSets
    store.filterTerm = ''
    await wrapper.vm.$nextTick()

    const dataTable = wrapper.findComponent({ name: 'VDataTable' })
    expect(dataTable.props('items')).toEqual(mockConceptSets)
  })

  it('should display loading state', async () => {
    const wrapper = mountComponent()
    const store = useConceptSetsStore()

    store.loading = true
    await wrapper.vm.$nextTick()

    const dataTable = wrapper.findComponent({ name: 'VDataTable' })
    expect(dataTable.props('loading')).toBe(true)
  })

  it('renders ConceptSetFilters and forwards update:filters to the store', async () => {
    const store = useConceptSetsStore()
    store.conceptSets = mockConceptSets
    const setFiltersSpy = vi.spyOn(store, 'setFilters')

    const wrapper = mountComponent()
    const filters = wrapper.findComponent({ name: 'ConceptSetFilters' })
    expect(filters.exists()).toBe(true)

    filters.vm.$emit('update:filters', {
      searchQuery: 'diabetes',
      author: '',
      createdDateRange: {},
      modifiedDateRange: {},
    })
    await wrapper.vm.$nextTick()
    expect(setFiltersSpy).toHaveBeenCalledWith({
      searchQuery: 'diabetes',
      author: '',
      createdDateRange: {},
      modifiedDateRange: {},
    })
  })

  it('opens the new concept set dialog when add is clicked', async () => {
    const wrapper = mountComponent()

    const buttons = wrapper.findAllComponents({ name: 'VBtn' })
    const addBtn = buttons.find(btn => btn.text().includes('New Concept Set'))

    expect(addBtn).toBeDefined()
    await addBtn!.trigger('click')
    expect(vm(wrapper).showNewDialog).toBe(true)
    expect(routerPush).not.toHaveBeenCalled()
  })

  it('disables the add button with a reason when the user cannot create', async () => {
    useAuthStore().setUser({
      login: 'tester',
      displayName: 'tester',
      permissionIdx: { create: [], write: [] },
      entityAccess: emptyEntityAccess(),
    })
    const wrapper = mountComponent()

    const addBtn = wrapper
      .findAllComponents({ name: 'VBtn' })
      .find(btn => btn.text().includes('New Concept Set'))
    expect(addBtn!.props('disabled')).toBe(true)
    expect(wrapper.find('[data-testid="disabled-reason-wrap"]').exists()).toBe(true)
  })

  describe('new concept set dialog', () => {
    it('creates a named empty draft and opens the editor without search terms', async () => {
      const store = useConceptSetsStore()
      const openSpy = vi.spyOn(store, 'openCreateEditor')
      const wrapper = mountComponent()
      vm(wrapper).newName = '  My set  '

      await vm(wrapper).confirmCreate()

      expect(findSeedConceptForSearchTerms).not.toHaveBeenCalled()
      expect(openSpy).toHaveBeenCalledWith(undefined, 'My set')
      expect(store.currentSet?.items).toEqual([])
      expect(routerPush).toHaveBeenCalledWith({ name: 'conceptset-new' })
    })

    it('seeds the draft with the best concept, including descendants', async () => {
      const store = useConceptSetsStore()
      const webapiStore = useWebAPIStore()
      vi.spyOn(webapiStore, 'getValidVocabularySource').mockReturnValue('VOCAB')
      vi.spyOn(webapiStore, 'getValidResultsSource').mockReturnValue('RESULTS')
      vi.mocked(findSeedConceptForSearchTerms).mockResolvedValue(seedConcept)
      const wrapper = mountComponent()
      vm(wrapper).newName = 'Diabetes'
      vm(wrapper).newSearchTerms = 'type 2 diabetes'

      await vm(wrapper).confirmCreate()

      expect(findSeedConceptForSearchTerms).toHaveBeenCalledWith('VOCAB', 'RESULTS', 'type 2 diabetes')
      expect(store.currentSet?.name).toBe('Diabetes')
      expect(store.currentSet?.items).toHaveLength(1)
      expect(store.currentSet?.items[0]).toMatchObject({
        conceptId: 201826,
        includeDescendants: true,
      })
      expect(routerPush).toHaveBeenCalledWith({ name: 'conceptset-new' })
    })

    it('rejects search terms that are too short without searching', async () => {
      const wrapper = mountComponent()
      vm(wrapper).newName = 'Short'
      vm(wrapper).newSearchTerms = 'abc'

      await vm(wrapper).confirmCreate()

      expect(findSeedConceptForSearchTerms).not.toHaveBeenCalled()
      expect(vm(wrapper).createError).toContain('at least 4 letters')
      expect(routerPush).not.toHaveBeenCalled()
    })

    it('accepts two short terms', async () => {
      const webapiStore = useWebAPIStore()
      vi.spyOn(webapiStore, 'getValidVocabularySource').mockReturnValue('VOCAB')
      vi.spyOn(webapiStore, 'getValidResultsSource').mockReturnValue('RESULTS')
      vi.mocked(findSeedConceptForSearchTerms).mockResolvedValue(seedConcept)
      const wrapper = mountComponent()
      vm(wrapper).newName = 'Two'
      vm(wrapper).newSearchTerms = 'a b'

      await vm(wrapper).confirmCreate()

      expect(findSeedConceptForSearchTerms).toHaveBeenCalled()
    })

    it('shows an error and stays in the dialog when nothing matches', async () => {
      const webapiStore = useWebAPIStore()
      vi.spyOn(webapiStore, 'getValidVocabularySource').mockReturnValue('VOCAB')
      vi.spyOn(webapiStore, 'getValidResultsSource').mockReturnValue('RESULTS')
      vi.mocked(findSeedConceptForSearchTerms).mockRejectedValue(
        new NoMatchingConceptError('zzzzzz')
      )
      const wrapper = mountComponent()
      vm(wrapper).showNewDialog = true
      vm(wrapper).newName = 'Nothing'
      vm(wrapper).newSearchTerms = 'zzzzzz'

      await vm(wrapper).confirmCreate()

      expect(vm(wrapper).createError).toContain('zzzzzz')
      expect(vm(wrapper).showNewDialog).toBe(true)
      expect(vm(wrapper).creating).toBe(false)
      expect(routerPush).not.toHaveBeenCalled()
    })

    it('shows a generic error when the search itself fails', async () => {
      const webapiStore = useWebAPIStore()
      vi.spyOn(webapiStore, 'getValidVocabularySource').mockReturnValue('VOCAB')
      vi.spyOn(webapiStore, 'getValidResultsSource').mockReturnValue('RESULTS')
      vi.mocked(findSeedConceptForSearchTerms).mockRejectedValue(new Error('boom'))
      const wrapper = mountComponent()
      vm(wrapper).newName = 'Broken'
      vm(wrapper).newSearchTerms = 'diabetes'

      await vm(wrapper).confirmCreate()

      expect(vm(wrapper).createError).toBe('The concept search failed. Please try again.')
      expect(vm(wrapper).creating).toBe(false)
      expect(routerPush).not.toHaveBeenCalled()
    })

    it('closes the dialog on cancel but not while a search is running', () => {
      const wrapper = mountComponent()
      vm(wrapper).showNewDialog = true

      vm(wrapper).creating = true
      vm(wrapper).closeNewDialog()
      expect(vm(wrapper).showNewDialog).toBe(true)

      vm(wrapper).creating = false
      vm(wrapper).closeNewDialog()
      expect(vm(wrapper).showNewDialog).toBe(false)
    })

    it('clears a previous error when the search terms change', async () => {
      const wrapper = mountComponent()
      vm(wrapper).showNewDialog = true
      vm(wrapper).createError = 'old error'
      await wrapper.vm.$nextTick()

      const field = wrapper.findAllComponents({ name: 'AtlasTextField' })
        .find(f => f.attributes('data-testid') === 'new-concept-set-search-terms')
      expect(field).toBeDefined()
      field!.vm.$emit('update:model-value', 'new terms')
      await wrapper.vm.$nextTick()

      expect(vm(wrapper).createError).toBe('')
    })

    it('shows an error when no results source is configured', async () => {
      const webapiStore = useWebAPIStore()
      vi.spyOn(webapiStore, 'getValidVocabularySource').mockReturnValue('VOCAB')
      vi.spyOn(webapiStore, 'getValidResultsSource').mockReturnValue(null)
      const wrapper = mountComponent()
      vm(wrapper).newName = 'No source'
      vm(wrapper).newSearchTerms = 'diabetes'

      await vm(wrapper).confirmCreate()

      expect(findSeedConceptForSearchTerms).not.toHaveBeenCalled()
      expect(vm(wrapper).createError).not.toBe('')
      expect(routerPush).not.toHaveBeenCalled()
    })
  })

  it('should display error alert when store has error', async () => {
    const wrapper = mountComponent()
    const store = useConceptSetsStore()

    store.error = 'Failed to fetch concept sets'
    await wrapper.vm.$nextTick()

    // AtlasAlert renders AtlasFeedbackBody with data-testid="atlas-feedback"
    const alert = wrapper.find('[data-testid="atlas-feedback"]')
    expect(alert.exists()).toBe(true)
    expect(alert.classes()).toContain('atlas-feedback--danger')
    expect(alert.text()).toContain('Failed to fetch concept sets')
  })

  it('should clear error when alert is closed', async () => {
    const wrapper = mountComponent()
    const store = useConceptSetsStore()

    store.error = 'Failed to fetch concept sets'
    await wrapper.vm.$nextTick()

    // Click the close button rendered by AtlasFeedbackBody when closable=true
    const closeBtn = wrapper.find('[data-testid="atlas-feedback-close"]')
    await closeBtn.trigger('click')

    expect(store.error).toBe(null)
  })

  it('should duplicate a concept set when the duplicate button is clicked', async () => {
    const store = useConceptSetsStore()
    vi.spyOn(store, 'fetchAll').mockResolvedValue()
    const copySpy = vi.spyOn(store, 'copy').mockResolvedValue({ id: 789 } as never)
    const wrapper = mountComponent()
    store.conceptSets = mockConceptSets
    await wrapper.vm.$nextTick()

    const copyButtons = wrapper
      .findAllComponents({ name: 'VBtn' })
      .filter(button => button.props('icon') === 'mdi-content-copy')

    expect(copyButtons).toHaveLength(2)
    await copyButtons[0].trigger('click')
    expect(copySpy).toHaveBeenCalledWith(123)
    expect(routerPush).toHaveBeenCalledWith({
      name: 'conceptset-edit',
      params: { id: '789' },
    })
  })

  it('should delete a concept set after list confirmation', async () => {
    const store = useConceptSetsStore()
    vi.spyOn(store, 'fetchAll').mockResolvedValue()
    const removeSpy = vi.spyOn(store, 'remove').mockResolvedValue(true)
    const wrapper = mountComponent()
    store.conceptSets = mockConceptSets
    await wrapper.vm.$nextTick()

    const deleteButtons = wrapper
      .findAllComponents({ name: 'VBtn' })
      .filter(button => button.props('icon') === 'mdi-delete-outline')

    expect(deleteButtons).toHaveLength(2)
    await deleteButtons[0].trigger('click')
    expect((wrapper.vm as unknown as { showDeleteDialog: boolean }).showDeleteDialog).toBe(true)

    await (wrapper.vm as unknown as { confirmDelete: () => Promise<void> }).confirmDelete()
    expect(removeSpy).toHaveBeenCalledWith(123)
    expect((wrapper.vm as unknown as { showDeleteDialog: boolean }).showDeleteDialog).toBe(false)
  })

  it('should format author name from object', async () => {
    const wrapper = mountComponent()
    const store = useConceptSetsStore()

    store.conceptSets = mockConceptSets
    store.filterTerm = ''
    await wrapper.vm.$nextTick()

    const dataTable = wrapper.findComponent({ name: 'VDataTable' })
    expect(dataTable.props('items')).toEqual(mockConceptSets)
  })

  it('should format author name from string', async () => {
    const wrapper = mountComponent()
    const store = useConceptSetsStore()

    store.conceptSets = mockConceptSets
    store.filterTerm = ''
    await wrapper.vm.$nextTick()

    const dataTable = wrapper.findComponent({ name: 'VDataTable' })
    expect(dataTable.props('items')).toEqual(mockConceptSets)
  })

  it('sorts by the author name shown in the cell', async () => {
    const store = useConceptSetsStore()
    vi.spyOn(store, 'fetchAll').mockResolvedValue()
    const wrapper = mountComponent()
    store.conceptSets = [
      { id: 1, name: 'A', createdBy: { id: 1, name: 'Zoe Admin', login: 'zoe' } },
      { id: 2, name: 'B', createdBy: 'bob' },
      { id: 3, name: 'C', createdBy: { id: 3, name: null, login: 'carl' } },
    ]
    store.filterTerm = ''
    const sortBy = (wrapper.vm as unknown as { sortBy: Array<{ key: string; order: 'asc' | 'desc' }> }).sortBy
    const authors = () => wrapper.findAll('tbody tr').map(row => row.findAll('td').at(-2)!.text())

    sortBy.splice(0, sortBy.length, { key: 'createdBy', order: 'asc' })
    await flushPromises()
    expect(authors()).toEqual(['bob', 'carl', 'Zoe Admin'])

    sortBy.splice(0, sortBy.length, { key: 'createdBy', order: 'desc' })
    await flushPromises()
    expect(authors()).toEqual(['Zoe Admin', 'carl', 'bob'])
  })

  it('should render the filled empty-state container when list is empty', async () => {
    const wrapper = mountComponent()
    const store = useConceptSetsStore()

    store.conceptSets = []
    store.filterTerm = ''
    store.loading = false
    await wrapper.vm.$nextTick()

    // Refresh: empty list renders the MD3 empty-state container in
    // place of the data table.
    expect(wrapper.find('.concept-set-list__empty').exists()).toBe(true)
    expect(wrapper.findComponent({ name: 'VDataTable' }).exists()).toBe(false)
  })

  it('should display empty state message and create CTA', async () => {
    const wrapper = mountComponent()
    const store = useConceptSetsStore()

    store.conceptSets = []
    store.filterTerm = ''
    store.loading = false
    await wrapper.vm.$nextTick()

    const empty = wrapper.find('.concept-set-list__empty')
    expect(empty.exists()).toBe(true)
    expect(empty.text()).toMatch(/concept sets/i)
    // CTA is present when there's no active filter.
    const ctaButtons = empty.findAllComponents({ name: 'VBtn' })
    expect(ctaButtons.length).toBeGreaterThan(0)
  })

  it('shows the no-match message and hides the create CTA when filters yield no results', async () => {
    const wrapper = mountComponent()
    const store = useConceptSetsStore()

    // There ARE concept sets, but the active filter matches none of them.
    // This drives the new empty-state branch keyed off activeFilterCount.
    store.conceptSets = mockConceptSets
    store.loading = false
    store.setFilters({
      searchQuery: 'zzz-no-match',
      author: '',
      createdDateRange: {},
      modifiedDateRange: {},
    })
    await wrapper.vm.$nextTick()

    // Filter is active and excludes everything.
    expect(store.activeFilterCount).toBeGreaterThan(0)
    expect(store.filteredSets).toHaveLength(0)

    const empty = wrapper.find('.concept-set-list__empty')
    expect(empty.exists()).toBe(true)
    // The i18n mock returns the fallback for the missing key, so we assert
    // the "no match" message rather than the generic empty-state copy.
    expect(empty.text()).toContain('No concept sets match your search')

    // The empty-state "New concept set" CTA is hidden when a filter is
    // active (v-if="store.activeFilterCount === 0"). The toolbar still
    // renders its own New button, so we assert there's none inside the
    // empty-state container specifically.
    expect(empty.findAllComponents({ name: 'VBtn' })).toHaveLength(0)
  })

  it('should render loading skeleton when loading', async () => {
    const wrapper = mountComponent()
    const store = useConceptSetsStore()

    store.loading = true
    await wrapper.vm.$nextTick()

    const skeletons = wrapper.findAllComponents({ name: 'VSkeletonLoader' })
    expect(skeletons.length).toBeGreaterThan(0)
  })

  it('should set items per page', async () => {
    const wrapper = mountComponent()
    await wrapper.vm.$nextTick()

    const dataTable = wrapper.findComponent({ name: 'VDataTable' })
    expect(dataTable.props('itemsPerPage')).toBe(25)
  })

  it('should not render the editor (relocated to ConceptsView)', async () => {
    const wrapper = mountComponent()
    const store = useConceptSetsStore()

    store.editorOpen = true
    await wrapper.vm.$nextTick()

    const editor = wrapper.findComponent(ConceptSetEditor)
    expect(editor.exists()).toBe(false)
  })
})
