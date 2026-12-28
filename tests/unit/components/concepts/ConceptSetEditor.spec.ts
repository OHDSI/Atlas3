/**
 * ConceptSetEditor Component Tests (T131)
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { defineComponent } from 'vue'

// Some sandboxed jsdom builds don't expose a global `localStorage`, which the
// WebAPI store (and http-client) read directly. Provide a minimal in-memory
// shim so the editor's source-resolution computed can run. No-op when the
// environment already supplies localStorage (e.g. CI).
if (typeof globalThis.localStorage === 'undefined') {
  const store = new Map<string, string>()
  const shim = {
    getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
    setItem: (k: string, v: string) => void store.set(k, String(v)),
    removeItem: (k: string) => void store.delete(k),
    clear: () => store.clear(),
    key: (i: number) => [...store.keys()][i] ?? null,
    get length() {
      return store.size
    },
  }
  Object.defineProperty(globalThis, 'localStorage', { value: shim, configurable: true })
}
import { mount, flushPromises } from '@vue/test-utils'
import { createVuetify } from 'vuetify'
import { createPinia, setActivePinia } from 'pinia'
import * as components from 'vuetify/components'
import * as directives from 'vuetify/directives'
import ConceptSetEditor from '@/components/concepts/ConceptSetEditor.vue'
import { useConceptSetsStore } from '@/stores/concept-sets'
import { useNotifications } from '@/stores/notifications'
import { useWebAPIStore } from '@/stores/webapi'
import { useAuthStore } from '@/stores/auth'
import { emptyEntityAccess } from '@/models/auth.types'
import type { ConceptSet, Concept } from '@/models/concept-set.types'
import * as conceptSearchService from '@/services/concept-search.service'

vi.mock('@/composables/useI18n', async () => {
  const { mockUseI18n } = await import('../../../helpers/i18n-mock')
  return mockUseI18n
})

// Default getValidVocabularySource to a non-SYNPUF source so we can prove the
// editor uses the store source (not the old hardcoded 'SYNPUF1K' default) when
// nothing is injected.
vi.mock('@/services/concept-search.service', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/concept-search.service')>()
  return {
    ...actual,
    getConceptsByIds: vi.fn(),
    getConceptsBySourceCodes: vi.fn(),
    getStandardConceptMappings: vi.fn().mockResolvedValue([]),
  }
})

vi.mock('@/services/concept-set-versions.service', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/concept-set-versions.service')>()
  return {
    ...actual,
    getVersions: vi.fn().mockResolvedValue([]),
  }
})
import { getVersions as mockedGetVersions } from '@/services/concept-set-versions.service'

const vuetify = createVuetify({ components, directives })

const mockConceptSet: ConceptSet = {
  id: 123,
  name: 'Test Concept Set',
  createdDate: '2024-01-15T10:00:00Z',
  createdBy: 'testuser',
  items: [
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
  ],
}

const mockConcept: Concept = {
  conceptId: 4329847,
  conceptName: 'Myocardial infarction',
  conceptCode: '22298006',
  domainId: 'Condition',
  vocabularyId: 'SNOMED',
  conceptClassId: 'Clinical Finding',
  standardConcept: 'S',
  invalidReason: null,
}

const EntityAccessLockButtonStub = defineComponent({
  name: 'EntityAccessLockButton',
  emits: ['click'],
  template: '<button data-testid="concept-set-access-btn" @click="$emit(\'click\', $event)">Lock</button>',
})

const EntityAccessDialogStub = defineComponent({
  name: 'EntityAccessDialog',
  props: {
    modelValue: { type: Boolean, default: false },
    entityType: { type: String, required: true },
    entityId: { type: [Number, String, null], default: null },
    title: { type: String, default: '' },
    subtitle: { type: String, default: '' },
  },
  emits: ['close', 'update:modelValue'],
  template: '<div data-testid="concept-set-access-dialog" />',
})

const TagSelectionDialogStub = defineComponent({
  name: 'TagSelectionDialog',
  props: {
    modelValue: { type: Boolean, default: false },
    selectedTags: { type: Array, default: () => [] },
  },
  template: '<div data-testid="concept-set-tags-dialog" />',
})

function mountComponent(props = {}) {
  return mount(ConceptSetEditor, {
    props: {
      modelValue: true,
      conceptSet: null,
      ...props,
    },
    global: {
      plugins: [vuetify],
      stubs: {
        EntityAccessDialog: EntityAccessDialogStub,
        EntityAccessLockButton: EntityAccessLockButtonStub,
        TagSelectionDialog: TagSelectionDialogStub,
        ConceptSearchInline: true,
        ConceptSetTable: true,
        // AtlasSideSheet teleports into Vuetify's overlay container; render
        // it inline so find / findComponent reach the editor content.
        AtlasSideSheet: {
          template: '<div class="atlas-side-sheet-stub"><slot /></div>',
        },
      },
    },
  })
}

describe('ConceptSetEditor', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    setActivePinia(createPinia())
    // The editor's Save/Delete buttons are now permission-gated. Set up an
    // authenticated user with global write+create on concept sets so the
    // existing button-click assertions still fire.
    const authStore = useAuthStore()
    authStore.setUser({
      login: 'tester',
      displayName: 'tester',
      permissionIdx: {
        create: ['create:conceptset'],
        write: ['write:conceptset'],
        read: ['read:conceptset'],
      },
      entityAccess: emptyEntityAccess(),
    })
  })

  it('should mount successfully', () => {
    const wrapper = mountComponent()
    expect(wrapper.exists()).toBe(true)
  })

  it('uses a single header actions menu instead of import controls in the tab rail', () => {
    const wrapper = mountComponent({ conceptSet: mockConceptSet })

    expect(wrapper.find('[data-testid="cs-editor-actions-menu"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="cs-editor-optimize-btn"]').exists()).toBe(false)
  })

  it('replaces the full expression when JSON view/edit applies validated items', () => {
    const wrapper = mountComponent({ conceptSet: mockConceptSet })
    const store = useConceptSetsStore()
    store.currentSet = { ...mockConceptSet, items: [...mockConceptSet.items] }
    const replacement = {
      ...mockConceptSet.items[0],
      conceptId: 999,
      conceptName: 'Replacement concept',
    }

    const vm = wrapper.vm as unknown as {
      applyExpressionJson: (items: typeof mockConceptSet.items) => void
    }
    vm.applyExpressionJson([replacement])

    expect(store.currentSet.items).toEqual([replacement])
    expect((wrapper.vm as unknown as { hasUnsavedChanges: boolean }).hasUnsavedChanges).toBe(true)
  })

  it('should render in a side sheet', () => {
    const wrapper = mountComponent()
    expect(wrapper.find('.atlas-side-sheet-stub').exists()).toBe(true)
  })

  it('opens the tag dialog from the drawer action', async () => {
    const wrapper = mountComponent({ conceptSet: mockConceptSet })

    await wrapper.get('[data-testid="cs-editor-tags-btn"]').trigger('click')
    await wrapper.vm.$nextTick()

    expect(wrapper.findComponent({ name: 'TagSelectionDialog' }).props('modelValue')).toBe(true)
  })

  it('should display create mode title when no concept set ID', () => {
    const wrapper = mountComponent({ conceptSet: { name: '', items: [] } })
    const buttons = wrapper.findAllComponents({ name: 'VBtn' })
    // Should have create button instead of save
    const createBtn = buttons.find(btn => btn.props('color') === 'primary' && btn.props('variant') === 'flat')
    expect(createBtn).toBeTruthy()
  })

  // Discussion #97: new concept sets open on the Search tab so the user can
  // start adding concepts immediately; existing sets open on Selected.
  it('opens new concept sets on the Search tab', async () => {
    const wrapper = mountComponent({ conceptSet: null })
    await wrapper.vm.$nextTick()
    expect(wrapper.vm.activeTab).toBe('search')
  })

  it('opens new concept sets already seeded with concepts on the Selected tab', async () => {
    const wrapper = mountComponent({
      conceptSet: {
        name: 'Seeded',
        items: [{ conceptId: 201826, conceptName: 'Type 2 diabetes mellitus', includeDescendants: true }],
      },
    })
    await wrapper.vm.$nextTick()
    expect(wrapper.vm.activeTab).toBe('selected')
  })

  it('opens existing concept sets on the Selected tab', async () => {
    const wrapper = mountComponent({ conceptSet: mockConceptSet })
    await wrapper.vm.$nextTick()
    expect(wrapper.vm.activeTab).toBe('selected')
  })

  it('warns about concepts the selected vocabulary does not contain', async () => {
    const store = useConceptSetsStore()
    store.currentSet = {
      ...mockConceptSet,
      items: [
        ...mockConceptSet.items,
        {
          ...mockConceptSet.items[0],
          conceptId: 437663,
          conceptName: '',
          missingFromVocabulary: true,
        },
      ],
    }
    const wrapper = mountComponent({ conceptSet: store.currentSet })
    await wrapper.vm.$nextTick()

    const alert = wrapper.find('[data-testid="cs-editor-missing-concepts"]')
    expect(alert.exists()).toBe(true)
    expect(alert.text()).toContain('437663')
    expect(alert.text()).not.toContain('313217')
  })

  it('shows no missing-concepts warning when every concept resolves', async () => {
    const store = useConceptSetsStore()
    store.currentSet = mockConceptSet
    const wrapper = mountComponent({ conceptSet: mockConceptSet })
    await wrapper.vm.$nextTick()

    expect(wrapper.find('[data-testid="cs-editor-missing-concepts"]').exists()).toBe(false)
  })

  it('should render the inline name input', () => {
    const wrapper = mountComponent()
    // Refresh: the name field is now an inline-edit input styled
    // like the title rather than a v-text-field below the header.
    const titleInput = wrapper.find('input.cs-editor__title-input')
    expect(titleInput.exists()).toBe(true)
  })

  it('should populate the inline name input with the concept set name', async () => {
    const wrapper = mountComponent({ conceptSet: mockConceptSet })
    await wrapper.vm.$nextTick()

    const titleInput = wrapper.find('input.cs-editor__title-input')
    expect(titleInput.exists()).toBe(true)
    expect((titleInput.element as HTMLInputElement).value).toBe('Test Concept Set')
  })

  it('should render tabs for search and selected concepts', () => {
    const wrapper = mountComponent()
    const tabs = wrapper.findComponent({ name: 'VTabs' })
    expect(tabs.exists()).toBe(true)
  })

  it('should render tab windows', () => {
    const wrapper = mountComponent()
    const window = wrapper.findComponent({ name: 'VWindow' })
    expect(window.exists()).toBe(true)
  })

  it('should render save button', () => {
    const wrapper = mountComponent()
    const buttons = wrapper.findAllComponents({ name: 'VBtn' })
    const saveBtn = buttons.find(btn => btn.text().includes('Save') || btn.text().includes('Create'))
    expect(saveBtn).toBeTruthy()
  })

  it('should render close button', () => {
    const wrapper = mountComponent()
    expect(wrapper.find('[data-testid="cs-editor-close-btn"]').exists()).toBe(true)
  })

  it('places tools, close, and save in that order', () => {
    const wrapper = mountComponent()
    const tools = wrapper.get('[data-testid="cs-editor-actions-menu"]').element
    const close = wrapper.get('[data-testid="cs-editor-close-btn"]').element
    const save = wrapper.get('[data-testid="cs-editor-primary-btn"]').element

    expect(tools.compareDocumentPosition(close) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(close.compareDocumentPosition(save) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('should render the access lock button next to tags in edit mode', () => {
    const wrapper = mountComponent({ conceptSet: mockConceptSet })

    const accessButton = wrapper.findComponent({ name: 'EntityAccessLockButton' })
    expect(accessButton.exists()).toBe(true)
    expect(accessButton.attributes('data-testid')).toBe('cs-editor-access-btn')
  })

  it('should not render the access lock button in create mode', () => {
    const wrapper = mountComponent({ conceptSet: { name: '', items: [] } })

    expect(wrapper.findComponent({ name: 'EntityAccessLockButton' }).exists()).toBe(false)
  })

  it('should open the access dialog when the lock button is clicked', async () => {
    const wrapper = mountComponent({ conceptSet: mockConceptSet })

    const accessButton = wrapper.findComponent({ name: 'EntityAccessLockButton' })
    expect(accessButton.exists()).toBe(true)

    await accessButton.vm.$emit('click', new MouseEvent('click'))
    await wrapper.vm.$nextTick()

    const accessDialog = wrapper.findComponent({ name: 'EntityAccessDialog' })
    expect(accessDialog.props('modelValue')).toBe(true)
    expect(accessDialog.props('entityType')).toBe('CONCEPT_SET')
    expect(accessDialog.props('entityId')).toBe(123)
    expect(accessDialog.props('subtitle')).toBe('Test Concept Set')
  })

  it('should disable save button when form is invalid', async () => {
    const wrapper = mountComponent()
    await wrapper.vm.$nextTick()

    const buttons = wrapper.findAllComponents({ name: 'VBtn' })
    const saveBtn = buttons.find(btn => btn.text().includes('Save') || btn.text().includes('Create'))

    expect(saveBtn).toBeDefined()
    expect(saveBtn!.props('disabled')).toBe(true)
  })

  it('should emit update:modelValue when close button is clicked', async () => {
    const wrapper = mountComponent()

    await wrapper.get('[data-testid="cs-editor-close-btn"]').trigger('click')

    expect(wrapper.emitted('update:modelValue')).toBeTruthy()
  })

  it('should call store update when save is triggered in edit mode', async () => {
    const wrapper = mountComponent({ conceptSet: mockConceptSet })
    const store = useConceptSetsStore()
    store.currentSet = mockConceptSet

    const updateSpy = vi.spyOn(store, 'update').mockResolvedValue(mockConceptSet)

    // Set form to valid state by accessing the ref
    wrapper.vm.formValid = true
    await wrapper.vm.$nextTick()

    // Manually call the save method
    await wrapper.vm.onSave()
    await flushPromises()

    expect(updateSpy).toHaveBeenCalled()
  })

  it('should call store create when save is triggered in create mode', async () => {
    const newSet = { name: 'New Set', items: [] }
    const wrapper = mountComponent({ conceptSet: newSet })
    const store = useConceptSetsStore()
    store.currentSet = newSet

    const createSpy = vi.spyOn(store, 'create').mockResolvedValue({ id: 456, ...newSet })

    // Set form to valid state by accessing the ref
    wrapper.vm.formValid = true
    await wrapper.vm.$nextTick()

    // Manually call the save method
    await wrapper.vm.onSave()
    await flushPromises()

    expect(createSpy).toHaveBeenCalled()
  })

  it('should open confirmation dialog when closing with unsaved changes', async () => {
    const wrapper = mountComponent({ conceptSet: mockConceptSet })

    // Simulate user changes via the inline title input — the input
    // event handler is what marks the form dirty (the deep watcher
    // on form was removed because it false-positived on initial
    // load when props.conceptSet populated form.value).
    const titleInput = wrapper.find('input.cs-editor__title-input')
    expect(titleInput.exists()).toBe(true)
    ;(titleInput.element as HTMLInputElement).value = 'Modified Name'
    await titleInput.trigger('input')
    await wrapper.vm.$nextTick()

    await wrapper.get('[data-testid="cs-editor-close-btn"]').trigger('click')
    expect((wrapper.vm as unknown as { showCloseConfirm: boolean }).showCloseConfirm).toBe(true)
  })

  describe('embedded mode (#133)', () => {
    const embeddedSet: ConceptSet = { id: 3, name: 'Embedded Set', items: [] }

    function mountEmbedded(props = {}) {
      return mountComponent({ conceptSet: embeddedSet, embedded: true, ...props })
    }

    it('renders Apply and Close instead of Save/Delete/Tags/Versions', () => {
      const wrapper = mountEmbedded()
      const buttons = wrapper.findAllComponents({ name: 'VBtn' })
      expect(buttons.find(btn => btn.text().includes('Apply'))).toBeTruthy()
      expect(buttons.find(btn => btn.text().includes('Close'))).toBeTruthy()
      expect(buttons.find(btn => btn.text().includes('Save'))).toBeFalsy()
      expect(buttons.find(btn => btn.text().includes('Delete'))).toBeFalsy()
      expect(wrapper.find('[data-testid="cs-editor-tags-btn"]').exists()).toBe(false)
      expect(buttons.find(btn => btn.props('icon') === 'mdi-history')).toBeFalsy()
    })

    it('does not fetch version history for the cohort-local id', async () => {
      vi.mocked(mockedGetVersions).mockClear()
      mountEmbedded()
      await flushPromises()
      expect(mockedGetVersions).not.toHaveBeenCalled()
    })

    it('Apply emits the edited set without any store persistence call', async () => {
      const wrapper = mountEmbedded()
      const store = useConceptSetsStore()
      store.currentSet = { id: 3, name: 'Embedded Set', items: [mockConceptSet.items[0]!] }
      const updateSpy = vi.spyOn(store, 'update')
      const createSpy = vi.spyOn(store, 'create')

      wrapper.vm.formValid = true
      await wrapper.vm.$nextTick()
      wrapper.vm.onApply()

      expect(wrapper.emitted('apply')).toBeTruthy()
      expect(wrapper.emitted('apply')![0]![0]).toMatchObject({
        id: 3,
        name: 'Embedded Set',
        items: [expect.objectContaining({ conceptId: 313217 })],
      })
      expect(wrapper.emitted('update:modelValue')).toEqual([[false]])
      expect(updateSpy).not.toHaveBeenCalled()
      expect(createSpy).not.toHaveBeenCalled()
    })

    it('Close with unsaved edits opens the confirm dialog; discarding closes without apply', async () => {
      const wrapper = mountEmbedded()
      const titleInput = wrapper.find('input.cs-editor__title-input')
      ;(titleInput.element as HTMLInputElement).value = 'Modified'
      await titleInput.trigger('input')

      await wrapper.get('[data-testid="cs-editor-close-btn"]').trigger('click')
      expect((wrapper.vm as unknown as { showCloseConfirm: boolean }).showCloseConfirm).toBe(true)
      expect(wrapper.emitted('update:modelValue')).toBeFalsy()
      ;(wrapper.vm as unknown as { confirmClose: () => void }).confirmClose()
      await wrapper.vm.$nextTick()

      expect(wrapper.emitted('update:modelValue')).toEqual([[false]])
      expect(wrapper.emitted('apply')).toBeFalsy()
    })

    it('Close with no edits closes immediately', async () => {
      const wrapper = mountEmbedded()
      await wrapper.get('[data-testid="cs-editor-close-btn"]').trigger('click')

      expect((wrapper.vm as unknown as { showCloseConfirm: boolean }).showCloseConfirm).toBe(false)
      expect(wrapper.emitted('update:modelValue')).toEqual([[false]])
    })
  })

  it('should add concept to set when add-concept is emitted', async () => {
    const wrapper = mountComponent({ conceptSet: mockConceptSet })
    const store = useConceptSetsStore()
    store.currentSet = mockConceptSet
    const addConceptSpy = vi.spyOn(store, 'addConceptToSet')

    // Component is stubbed, so we can manually call the handler
    await wrapper.vm.onAddConcept(mockConcept)

    expect(addConceptSpy).toHaveBeenCalledWith(mockConcept, undefined)
  })

  it('should pass add-time flags straight through to the store', async () => {
    const wrapper = mountComponent({ conceptSet: mockConceptSet })
    const store = useConceptSetsStore()
    store.currentSet = mockConceptSet
    const addConceptSpy = vi.spyOn(store, 'addConceptToSet')
    const flags = { isExcluded: true, includeDescendants: true, includeMapped: false }

    await wrapper.vm.onAddConcept(mockConcept, flags)

    expect(addConceptSpy).toHaveBeenCalledWith(mockConcept, flags)
  })

  it('should add every concept of a bulk add with the same flags', async () => {
    const wrapper = mountComponent({ conceptSet: mockConceptSet })
    const store = useConceptSetsStore()
    store.currentSet = mockConceptSet
    const addConceptSpy = vi.spyOn(store, 'addConceptToSet')
    const second = { ...mockConcept, conceptId: mockConcept.conceptId + 1 }
    const flags = { isExcluded: false, includeDescendants: true, includeMapped: false }

    await wrapper.vm.onAddConcepts([mockConcept, second], flags)

    expect(addConceptSpy).toHaveBeenNthCalledWith(1, mockConcept, flags)
    expect(addConceptSpy).toHaveBeenNthCalledWith(2, second, flags)
  })

  it('switches to the Selected tab after the first concept lands in an empty set, not on later adds (#210)', async () => {
    const wrapper = mountComponent({ conceptSet: null })
    const store = useConceptSetsStore()
    store.currentSet = { id: 'new', name: '', items: [] }
    await wrapper.vm.$nextTick()
    expect(wrapper.vm.activeTab).toBe('search')

    await wrapper.vm.onAddConcept(mockConcept)
    expect(wrapper.vm.activeTab).toBe('selected')

    // A second add to an already-populated set should not force a tab
    // switch back if the user has since navigated away from Selected.
    wrapper.vm.activeTab = 'search'
    await wrapper.vm.onAddConcept({ ...mockConcept, conceptId: 999 })
    expect(wrapper.vm.activeTab).toBe('search')
  })

  it('switches to the Selected tab when a recommend batch fills an empty set (#210)', async () => {
    const wrapper = mountComponent({ conceptSet: null })
    const store = useConceptSetsStore()
    store.currentSet = { id: 'new', name: '', items: [] }
    await wrapper.vm.$nextTick()
    expect(wrapper.vm.activeTab).toBe('search')

    // RecommendTab adds the concepts itself and reports how many landed.
    store.currentSet.items = [
      { ...mockConcept, isExcluded: false, includeDescendants: false, includeMapped: false },
      { ...mockConcept, conceptId: 999, isExcluded: false, includeDescendants: false, includeMapped: false },
    ]
    await wrapper.vm.onRecommendedConceptsAdded(2)

    expect(wrapper.vm.activeTab).toBe('selected')
  })

  it('leaves the tab alone when a recommend batch adds to an already populated set (#210)', async () => {
    const wrapper = mountComponent({ conceptSet: null })
    const store = useConceptSetsStore()
    store.currentSet = {
      id: 'new',
      name: '',
      items: [
        { ...mockConcept, isExcluded: false, includeDescendants: false, includeMapped: false },
        { ...mockConcept, conceptId: 999, isExcluded: false, includeDescendants: false, includeMapped: false },
      ],
    }
    await wrapper.vm.$nextTick()
    wrapper.vm.activeTab = 'search'

    // Only one of the two is new, so the set was not empty beforehand.
    await wrapper.vm.onRecommendedConceptsAdded(1)

    expect(wrapper.vm.activeTab).toBe('search')
  })

  it('leaves the tab alone when a recommend batch adds nothing (#210)', async () => {
    const wrapper = mountComponent({ conceptSet: null })
    const store = useConceptSetsStore()
    store.currentSet = { id: 'new', name: '', items: [] }
    await wrapper.vm.$nextTick()

    await wrapper.vm.onRecommendedConceptsAdded(0)

    expect(wrapper.vm.activeTab).toBe('search')
  })

  it('should remove concept from set when remove-concept is emitted', async () => {
    const wrapper = mountComponent({ conceptSet: mockConceptSet })
    const store = useConceptSetsStore()
    store.currentSet = mockConceptSet
    const removeConceptSpy = vi.spyOn(store, 'removeConceptFromSet')

    // Component is stubbed, so we can manually call the handler
    await wrapper.vm.onRemoveConcept(mockConcept)

    expect(removeConceptSpy).toHaveBeenCalledWith(mockConcept.conceptId)
  })

  it('should toggle descendants when ConceptSetTable emits toggle:descendants', async () => {
    const wrapper = mountComponent({ conceptSet: mockConceptSet })
    const store = useConceptSetsStore()
    store.currentSet = mockConceptSet
    const toggleFlagSpy = vi.spyOn(store, 'toggleConceptItemFlag')
    const row = store.currentSet!.items[0]!

    // Component is stubbed, so we can manually call the handler
    await wrapper.vm.onToggleDescendants(row)

    expect(toggleFlagSpy).toHaveBeenCalledWith(row, 'includeDescendants')
  })

  it('should toggle mapped when ConceptSetTable emits toggle:mapped', async () => {
    const wrapper = mountComponent({ conceptSet: mockConceptSet })
    const store = useConceptSetsStore()
    store.currentSet = mockConceptSet
    const toggleFlagSpy = vi.spyOn(store, 'toggleConceptItemFlag')
    const row = store.currentSet!.items[0]!

    // Component is stubbed, so we can manually call the handler
    await wrapper.vm.onToggleMapped(row)

    expect(toggleFlagSpy).toHaveBeenCalledWith(row, 'includeMapped')
  })

  it('should toggle exclude when ConceptSetTable emits toggle:exclude', async () => {
    const wrapper = mountComponent({ conceptSet: mockConceptSet })
    const store = useConceptSetsStore()
    store.currentSet = mockConceptSet
    const toggleFlagSpy = vi.spyOn(store, 'toggleConceptItemFlag')
    const row = store.currentSet!.items[0]!

    // Component is stubbed, so we can manually call the handler
    await wrapper.vm.onToggleExclude(row)

    expect(toggleFlagSpy).toHaveBeenCalledWith(row, 'isExcluded')
  })

  it('should remove concept when ConceptSetTable emits remove', async () => {
    const wrapper = mountComponent({ conceptSet: mockConceptSet })
    const store = useConceptSetsStore()
    store.currentSet = mockConceptSet
    const removeConceptSpy = vi.spyOn(store, 'removeConceptItem')
    const row = store.currentSet!.items[0]!

    // Component is stubbed, so we can manually call the handler
    await wrapper.vm.onRemoveFromSet(row)

    expect(removeConceptSpy).toHaveBeenCalledWith(row)
  })

  it('should display item count in selected tab', async () => {
    const wrapper = mountComponent({ conceptSet: mockConceptSet })
    const store = useConceptSetsStore()
    store.currentSet = mockConceptSet
    await wrapper.vm.$nextTick()

    // Check that tabs exist
    const tabs = wrapper.findComponent({ name: 'VTabs' })
    expect(tabs.exists()).toBe(true)
  })

  it('should have loading state', async () => {
    const wrapper = mountComponent({ conceptSet: mockConceptSet })

    // Verify component has loading state
    expect(wrapper.vm.loading).toBeDefined()

    const buttons = wrapper.findAllComponents({ name: 'VBtn' })
    // Check that buttons exist
    expect(buttons.length).toBeGreaterThan(0)
  })

  it('should reset form when concept set prop changes to null', async () => {
    const wrapper = mountComponent({ conceptSet: mockConceptSet })
    await wrapper.vm.$nextTick()

    await wrapper.setProps({ conceptSet: null })
    await wrapper.vm.$nextTick()

    // The inline name field is a plain input (see the title-input test
    // above), not a VTextField.
    const titleInput = wrapper.find('input.cs-editor__title-input')
    expect(titleInput.exists()).toBe(true)
    expect((titleInput.element as HTMLInputElement).value).toBe('')
  })

  describe('source resolution (#94)', () => {
    it('falls back to webapiStore.getValidVocabularySource() when no sourceKey is injected', () => {
      const webapi = useWebAPIStore()
      vi.spyOn(webapi, 'getValidVocabularySource').mockReturnValue('MY_VOCAB')

      const wrapper = mountComponent()
      // The computed must NOT be the old hardcoded 'SYNPUF1K' default.
      expect((wrapper.vm as unknown as { sourceKey: string }).sourceKey).toBe('MY_VOCAB')
    })
  })

  describe('paste IDs import (#95 Part B)', () => {
    it('resolves pasted IDs via the batch endpoint and reports unresolved IDs', async () => {
      const webapi = useWebAPIStore()
      vi.spyOn(webapi, 'getValidVocabularySource').mockReturnValue('MY_VOCAB')

      const resolved: Concept = { ...mockConcept, conceptId: 201826 }
      vi.mocked(conceptSearchService.getConceptsByIds).mockResolvedValue([resolved])

      const wrapper = mountComponent()
      const vm = wrapper.vm as unknown as {
        pasteInput: string
        resolvePastedIds: () => Promise<void>
        pasteResolved: Concept[]
        pasteUnresolved: number[]
      }

      vm.pasteInput = '201826 999999'
      await vm.resolvePastedIds()

      // One batch call with the resolved source key (not 'SYNPUF1K').
      expect(conceptSearchService.getConceptsByIds).toHaveBeenCalledWith('MY_VOCAB', [201826, 999999])
      expect(vm.pasteResolved).toHaveLength(1)
      expect(vm.pasteUnresolved).toEqual([999999])
    })

    it('resets resolved/unresolved state when the input is edited after a failed resolve (issue #159)', async () => {
      const webapi = useWebAPIStore()
      vi.spyOn(webapi, 'getValidVocabularySource').mockReturnValue('MY_VOCAB')
      vi.mocked(conceptSearchService.getConceptsByIds).mockResolvedValue([])

      const wrapper = mountComponent()
      const vm = wrapper.vm as unknown as {
        pasteInput: string
        resolvePastedIds: () => Promise<void>
        pasteResolved: Concept[]
        pasteUnresolved: number[]
      }

      vm.pasteInput = '999999'
      await vm.resolvePastedIds()
      expect(vm.pasteUnresolved).toEqual([999999])

      // Correcting the input previously left pasteUnresolved stale, so the
      // dialog stayed stuck on a disabled "Add" button instead of reverting
      // to "Resolve" for the user to re-validate.
      vm.pasteInput = '201826'
      await wrapper.vm.$nextTick()

      expect(vm.pasteResolved).toEqual([])
      expect(vm.pasteUnresolved).toEqual([])
    })
  })

  describe('source code import (#95 Part A)', () => {
    it('resolves pasted source codes and reports unresolved codes', async () => {
      const webapi = useWebAPIStore()
      vi.spyOn(webapi, 'getValidVocabularySource').mockReturnValue('MY_VOCAB')

      const resolved: Concept = { ...mockConcept, conceptId: 1, conceptCode: 'E11.9' }
      vi.mocked(conceptSearchService.getConceptsBySourceCodes).mockResolvedValue([resolved])

      const wrapper = mountComponent()
      const vm = wrapper.vm as unknown as {
        sourceCodeInput: string
        resolvePastedSourceCodes: () => Promise<void>
        sourceCodeResolved: Concept[]
        sourceCodeUnresolved: string[]
      }

      vm.sourceCodeInput = 'E11.9, BADCODE'
      await vm.resolvePastedSourceCodes()

      expect(conceptSearchService.getConceptsBySourceCodes).toHaveBeenCalledWith('MY_VOCAB', [
        'E11.9',
        'BADCODE',
      ])
      expect(vm.sourceCodeResolved).toHaveLength(1)
      expect(vm.sourceCodeUnresolved).toEqual(['BADCODE'])
    })

    it('treats a resolved code as found even when its case differs from the input', async () => {
      const webapi = useWebAPIStore()
      vi.spyOn(webapi, 'getValidVocabularySource').mockReturnValue('MY_VOCAB')

      // User typed 'e11.9'; the vocabulary returns the canonical 'E11.9'.
      const resolved: Concept = { ...mockConcept, conceptId: 1, conceptCode: 'E11.9' }
      vi.mocked(conceptSearchService.getConceptsBySourceCodes).mockResolvedValue([resolved])

      const wrapper = mountComponent()
      const vm = wrapper.vm as unknown as {
        sourceCodeInput: string
        resolvePastedSourceCodes: () => Promise<void>
        sourceCodeResolved: Concept[]
        sourceCodeUnresolved: string[]
      }

      vm.sourceCodeInput = 'e11.9'
      await vm.resolvePastedSourceCodes()

      expect(vm.sourceCodeResolved).toHaveLength(1)
      // Must NOT be reported as unresolved just because of a case mismatch.
      expect(vm.sourceCodeUnresolved).toEqual([])
    })

    it('filters resolved concepts and adds only the user-selected concepts', async () => {
      const webapi = useWebAPIStore()
      vi.spyOn(webapi, 'getValidVocabularySource').mockReturnValue('MY_VOCAB')
      const conditionConcept: Concept = {
        ...mockConcept,
        conceptId: 1,
        conceptName: 'Type 2 diabetes mellitus',
        conceptCode: 'E11.9',
        domainId: 'Condition',
        vocabularyId: 'SNOMED',
      }
      const drugConcept: Concept = {
        ...mockConcept,
        conceptId: 2,
        conceptName: 'Metformin',
        conceptCode: 'A10BA02',
        domainId: 'Drug',
        vocabularyId: 'RxNorm',
      }
      vi.mocked(conceptSearchService.getConceptsBySourceCodes).mockResolvedValue([
        conditionConcept,
        drugConcept,
      ])

      const wrapper = mountComponent({ conceptSet: { name: 'Set', items: [] } })
      const store = useConceptSetsStore()
      store.currentSet = { name: 'Set', items: [] }
      const addSpy = vi.spyOn(store, 'addConceptToSet')
      const vm = wrapper.vm as unknown as {
        sourceCodeInput: string
        resolvePastedSourceCodes: () => Promise<void>
        applySourceCodeConcepts: () => void
        sourceCodeSelectedIds: number[]
        filteredSourceCodeConcepts: Concept[]
        setSourceCodeTextFilter: (value: string) => void
        setSourceCodeFacet: (key: string, values: string[]) => void
      }

      vm.sourceCodeInput = 'E11.9, A10BA02'
      await vm.resolvePastedSourceCodes()

      expect(vm.sourceCodeSelectedIds).toEqual([])
      expect(vm.filteredSourceCodeConcepts).toHaveLength(2)

      vm.setSourceCodeTextFilter('metformin')
      expect(vm.filteredSourceCodeConcepts).toEqual([drugConcept])

      vm.setSourceCodeTextFilter('')
      vm.setSourceCodeFacet('domainId', ['Condition'])
      expect(vm.filteredSourceCodeConcepts).toEqual([conditionConcept])

      vm.sourceCodeSelectedIds = [drugConcept.conceptId]
      vm.applySourceCodeConcepts()
      expect(addSpy).toHaveBeenCalledTimes(1)
      expect(addSpy).toHaveBeenCalledWith(
        expect.objectContaining({ conceptId: drugConcept.conceptId }),
        expect.any(Object)
      )
    })

    describe('mapped standard concepts (#551)', () => {
      const e119: Concept = {
        ...mockConcept,
        conceptId: 45542738,
        conceptName: 'Type 2 diabetes mellitus without complications',
        conceptCode: 'E11.9',
        vocabularyId: 'ICD10CM',
        standardConcept: null,
      }
      const icd9: Concept = {
        ...e119,
        conceptId: 44824073,
        conceptCode: '250.00',
        vocabularyId: 'ICD9CM',
      }
      const unmapped: Concept = { ...e119, conceptId: 45600000, conceptCode: 'Z99.9' }
      const t2dm: Concept = {
        ...mockConcept,
        conceptId: 201826,
        conceptName: 'Type 2 diabetes mellitus',
        conceptCode: '44054006',
        vocabularyId: 'SNOMED',
      }

      afterEach(() => {
        vi.mocked(conceptSearchService.getStandardConceptMappings).mockResolvedValue([])
      })

      interface SourceCodeVm {
        sourceCodeInput: string
        resolvePastedSourceCodes: () => Promise<void>
        applySourceCodeConcepts: () => void
        sourceCodeSelectedIds: number[]
        sourceCodeImportTarget: 'source' | 'standard' | 'both'
        sourceCodeStandardsBySource: Map<number, Concept[]>
        sourceCodeMappingsFailed: boolean
        sourceCodeConceptsToAdd: Concept[]
      }

      async function resolveCodes() {
        const webapi = useWebAPIStore()
        vi.spyOn(webapi, 'getValidVocabularySource').mockReturnValue('MY_VOCAB')
        vi.mocked(conceptSearchService.getConceptsBySourceCodes).mockResolvedValue([
          e119,
          icd9,
          unmapped,
        ])
        const wrapper = mountComponent({ conceptSet: { name: 'Set', items: [] } })
        const store = useConceptSetsStore()
        store.currentSet = { name: 'Set', items: [] }
        const vm = wrapper.vm as unknown as SourceCodeVm
        vm.sourceCodeInput = 'E11.9, 250.00, Z99.9'
        await vm.resolvePastedSourceCodes()
        return { vm, store }
      }

      it('looks up the standard concepts for the resolved source concepts', async () => {
        vi.mocked(conceptSearchService.getStandardConceptMappings).mockResolvedValue([
          { concept: t2dm, mappedFromIds: [e119.conceptId, icd9.conceptId] },
        ])

        const { vm } = await resolveCodes()

        expect(conceptSearchService.getStandardConceptMappings).toHaveBeenCalledWith('MY_VOCAB', [
          e119.conceptId,
          icd9.conceptId,
          unmapped.conceptId,
        ])
        expect(vm.sourceCodeStandardsBySource.get(e119.conceptId)).toEqual([t2dm])
        expect(vm.sourceCodeStandardsBySource.has(unmapped.conceptId)).toBe(false)
        expect(vm.sourceCodeImportTarget).toBe('source')
      })

      it('adds each mapped standard concept once, with the chosen flags', async () => {
        vi.mocked(conceptSearchService.getStandardConceptMappings).mockResolvedValue([
          { concept: t2dm, mappedFromIds: [e119.conceptId, icd9.conceptId] },
        ])
        const { vm, store } = await resolveCodes()
        const addSpy = vi.spyOn(store, 'addConceptToSet')

        vm.sourceCodeSelectedIds = [e119.conceptId, icd9.conceptId, unmapped.conceptId]
        vm.sourceCodeImportTarget = 'standard'
        expect(vm.sourceCodeConceptsToAdd).toEqual([t2dm])

        vm.applySourceCodeConcepts()
        expect(addSpy).toHaveBeenCalledTimes(1)
        expect(addSpy).toHaveBeenCalledWith(
          expect.objectContaining({ conceptId: t2dm.conceptId }),
          expect.any(Object)
        )
        expect(store.currentSet?.items.map(item => item.conceptId)).toEqual([t2dm.conceptId])
      })

      it('adds source and standard concepts together for the both target', async () => {
        vi.mocked(conceptSearchService.getStandardConceptMappings).mockResolvedValue([
          { concept: t2dm, mappedFromIds: [e119.conceptId, icd9.conceptId] },
        ])
        const { vm, store } = await resolveCodes()

        vm.sourceCodeSelectedIds = [e119.conceptId, unmapped.conceptId]
        vm.sourceCodeImportTarget = 'both'
        vm.applySourceCodeConcepts()

        expect(store.currentSet?.items.map(item => item.conceptId)).toEqual([
          e119.conceptId,
          unmapped.conceptId,
          t2dm.conceptId,
        ])
      })

      it('keeps the source concepts importable when the mapping lookup fails', async () => {
        vi.mocked(conceptSearchService.getStandardConceptMappings).mockRejectedValue(
          new Error('404')
        )
        const { vm, store } = await resolveCodes()

        expect(vm.sourceCodeMappingsFailed).toBe(true)
        vm.sourceCodeSelectedIds = [e119.conceptId]
        vm.applySourceCodeConcepts()
        expect(store.currentSet?.items.map(item => item.conceptId)).toEqual([e119.conceptId])
      })
    })

    it('resets resolved/unresolved state when the input is edited after a failed resolve (issue #159)', async () => {
      const webapi = useWebAPIStore()
      vi.spyOn(webapi, 'getValidVocabularySource').mockReturnValue('MY_VOCAB')
      vi.mocked(conceptSearchService.getConceptsBySourceCodes).mockResolvedValue([])

      const wrapper = mountComponent()
      const vm = wrapper.vm as unknown as {
        sourceCodeInput: string
        resolvePastedSourceCodes: () => Promise<void>
        sourceCodeResolved: Concept[]
        sourceCodeUnresolved: string[]
      }

      vm.sourceCodeInput = 'BADCODE'
      await vm.resolvePastedSourceCodes()
      expect(vm.sourceCodeUnresolved).toEqual(['BADCODE'])

      // Correcting the code previously left the dialog stuck showing a
      // disabled "Add" button because sourceCodeUnresolved never cleared.
      vm.sourceCodeInput = 'E11.9'
      await wrapper.vm.$nextTick()

      expect(vm.sourceCodeResolved).toEqual([])
      expect(vm.sourceCodeUnresolved).toEqual([])
    })

    it('clears source-code selection and filters when input changes', async () => {
      const webapi = useWebAPIStore()
      vi.spyOn(webapi, 'getValidVocabularySource').mockReturnValue('MY_VOCAB')
      vi.mocked(conceptSearchService.getConceptsBySourceCodes).mockResolvedValue([
        { ...mockConcept, conceptId: 1, conceptCode: 'E11.9' },
      ])

      const wrapper = mountComponent()
      const vm = wrapper.vm as unknown as {
        sourceCodeInput: string
        resolvePastedSourceCodes: () => Promise<void>
        sourceCodeSelectedIds: number[]
        sourceCodeTextFilter: string
        sourceCodeFacetSelection: Record<string, string[]>
        setSourceCodeTextFilter: (value: string) => void
        setSourceCodeFacet: (key: string, values: string[]) => void
      }

      vm.sourceCodeInput = 'E11.9'
      await vm.resolvePastedSourceCodes()
      vm.sourceCodeSelectedIds = [1]
      vm.setSourceCodeTextFilter('diabetes')
      vm.setSourceCodeFacet('domainId', ['Condition'])

      vm.sourceCodeInput = 'A10BA02'
      await wrapper.vm.$nextTick()

      expect(vm.sourceCodeSelectedIds).toEqual([])
      expect(vm.sourceCodeTextFilter).toBe('')
      expect(vm.sourceCodeFacetSelection).toEqual({})
    })
  })

  describe('JSON import (#95 Part A)', () => {
    it('parses pasted expression JSON and adds items with flags preserved', async () => {
      const wrapper = mountComponent({ conceptSet: { name: 'Set', items: [] } })
      const store = useConceptSetsStore()
      store.currentSet = { name: 'Set', items: [] }

      const vm = wrapper.vm as unknown as {
        jsonInput: string
        parseJsonImport: () => void
        applyJsonItems: (mode: 'append' | 'overwrite') => void
        jsonItems: unknown[]
        jsonError: string
      }

      vm.jsonInput = JSON.stringify({
        items: [
          {
            concept: {
              CONCEPT_ID: 201826,
              CONCEPT_NAME: 'Type 2 diabetes mellitus',
              CONCEPT_CODE: '44054006',
              DOMAIN_ID: 'Condition',
              VOCABULARY_ID: 'SNOMED',
              CONCEPT_CLASS_ID: 'Clinical Finding',
              STANDARD_CONCEPT: 'S',
              INVALID_REASON: null,
            },
            isExcluded: false,
            includeDescendants: true,
            includeMapped: false,
          },
        ],
      })
      vm.parseJsonImport()
      expect(vm.jsonError).toBe('')
      expect(vm.jsonItems).toHaveLength(1)

      vm.applyJsonItems('append')
      expect(store.currentSet?.items).toHaveLength(1)
      expect(store.currentSet?.items[0]).toMatchObject({
        conceptId: 201826,
        includeDescendants: true,
      })
    })

    it('does not flip the flags of a concept already in the set on re-import', () => {
      // The concept is already present with includeDescendants ON. Importing JSON
      // that also has includeDescendants ON must leave it ON — a blind toggle
      // would flip it OFF, silently destroying the user's setting.
      const existing = {
        ...mockConcept,
        conceptId: 201826,
        isExcluded: false,
        includeDescendants: true,
        includeMapped: false,
      }
      const wrapper = mountComponent({ conceptSet: { name: 'Set', items: [existing] } })
      const store = useConceptSetsStore()
      store.currentSet = { name: 'Set', items: [{ ...existing }] }

      const vm = wrapper.vm as unknown as {
        jsonInput: string
        parseJsonImport: () => void
        applyJsonItems: (mode: 'append' | 'overwrite') => void
      }

      vm.jsonInput = JSON.stringify({
        items: [
          {
            concept: {
              CONCEPT_ID: 201826,
              CONCEPT_NAME: 'Type 2 diabetes mellitus',
              CONCEPT_CODE: '44054006',
              DOMAIN_ID: 'Condition',
              VOCABULARY_ID: 'SNOMED',
              CONCEPT_CLASS_ID: 'Clinical Finding',
              STANDARD_CONCEPT: 'S',
              INVALID_REASON: null,
            },
            isExcluded: false,
            includeDescendants: true,
            includeMapped: false,
          },
        ],
      })
      vm.parseJsonImport()
      vm.applyJsonItems('append')

      expect(store.currentSet?.items).toHaveLength(1)
      const item = store.currentSet?.items.find(i => i.conceptId === 201826)
      expect(item?.includeDescendants).toBe(true)
    })

    it('surfaces an error for malformed JSON', () => {
      const wrapper = mountComponent({ conceptSet: { name: 'Set', items: [] } })
      const vm = wrapper.vm as unknown as {
        jsonInput: string
        parseJsonImport: () => void
        jsonError: string
        jsonItems: unknown[]
      }

      vm.jsonInput = '{ not valid'
      vm.parseJsonImport()
      expect(vm.jsonError).toMatch(/invalid json/i)
      expect(vm.jsonItems).toHaveLength(0)
    })
  })

  describe('Tag sync on save', () => {
    it('notifies with the server message when tag sync fails after save', async () => {
      const store = useConceptSetsStore()
      vi.spyOn(store, 'update').mockResolvedValue(mockConceptSet)
      vi.spyOn(store, 'syncTags').mockResolvedValue({
        success: false,
        error: 'Tag "protected" may only be assigned once',
      })
      const notifications = useNotifications()
      const dangerSpy = vi.spyOn(notifications, 'danger')

      const wrapper = mountComponent({ conceptSet: mockConceptSet })
      await flushPromises()
      const vm = wrapper.vm as unknown as {
        formValid: boolean
        onSave: () => Promise<void>
      }
      vm.formValid = true
      await vm.onSave()

      expect(store.syncTags).toHaveBeenCalledWith(mockConceptSet.id, expect.anything(), expect.anything())
      expect(dangerSpy).toHaveBeenCalledWith(
        'Failed to update tags',
        expect.objectContaining({ message: 'Tag "protected" may only be assigned once' })
      )
    })

    it('assigns a newly added tag even though saving re-seeds the tag refs', async () => {
      const store = useConceptSetsStore()
      const newTag = { id: 42, name: 'cardiology' }
      vi.spyOn(store, 'syncTags').mockResolvedValue({ success: true })

      const wrapper = mountComponent({ conceptSet: { ...mockConceptSet, tags: [] } })
      await flushPromises()

      // Persisting hands back a concept set that does not carry the pending tag
      // yet. In the app that value flows straight back into props.conceptSet, so
      // the seeding watcher runs mid-save and clears both refs — reading them
      // after the await would diff nothing and silently drop the tag.
      vi.spyOn(store, 'update').mockImplementation(async () => {
        const persisted = { ...mockConceptSet, tags: [] }
        await wrapper.setProps({ conceptSet: persisted })
        return persisted
      })

      const vm = wrapper.vm as unknown as {
        formValid: boolean
        selectedTags: typeof newTag[]
        onSave: () => Promise<void>
      }
      vm.selectedTags = [newTag]
      vm.formValid = true
      await vm.onSave()

      expect(store.syncTags).toHaveBeenCalledWith(mockConceptSet.id, [], [newTag])
      expect(vm.selectedTags).toEqual([newTag])
    })
  })

  describe('source codes tab count (#509)', () => {
    const countChip = (wrapper: ReturnType<typeof mountComponent>) =>
      wrapper.find('[data-testid="cs-editor-source-codes-count"]')

    it('shows no count until source codes are resolved, then the real count', async () => {
      const store = useConceptSetsStore()
      store.currentSet = { ...mockConceptSet, items: [...mockConceptSet.items] }
      const wrapper = mountComponent({ conceptSet: store.currentSet })
      await flushPromises()

      expect(countChip(wrapper).exists()).toBe(false)

      vi.spyOn(conceptSearchService, 'resolveConceptSetExpression').mockResolvedValue([
        mockConceptSet.items[0],
      ])
      vi.spyOn(conceptSearchService, 'getMappedSourceCodes').mockResolvedValue([
        { ...mockConceptSet.items[0], conceptId: 501 },
        { ...mockConceptSet.items[0], conceptId: 502 },
      ])
      await store.resolveIncluded('K')
      await store.resolveSourceCodes('K')
      await wrapper.vm.$nextTick()

      expect(countChip(wrapper).text()).toBe('2')

      store.currentSet.items[0].includeMapped = !store.currentSet.items[0].includeMapped
      await wrapper.vm.$nextTick()
      expect(countChip(wrapper).exists()).toBe(false)
    })
  })

  describe('version history button (#509)', () => {
    const versionsButton = (wrapper: ReturnType<typeof mountComponent>) =>
      wrapper.find('[data-testid="cs-editor-versions-btn"]')

    it('says the badge number is the count of saved versions', async () => {
      vi.mocked(mockedGetVersions).mockResolvedValueOnce([
        { version: 1, assetId: 123, createdDate: '2024-01-01T00:00:00Z', archived: false },
        { version: 2, assetId: 123, createdDate: '2024-01-02T00:00:00Z', archived: false },
        { version: 3, assetId: 123, createdDate: '2024-01-03T00:00:00Z', archived: false },
      ])
      const wrapper = mountComponent({ conceptSet: mockConceptSet })
      await flushPromises()

      expect(versionsButton(wrapper).attributes('aria-label')).toBe('Version history (3 saved versions)')
      const tooltip = wrapper
        .findAllComponents({ name: 'VTooltip' })
        .find(c => c.props('text') === 'Version history (3 saved versions)')
      expect(tooltip).toBeDefined()
    })

    it('uses the singular for one saved version', async () => {
      vi.mocked(mockedGetVersions).mockResolvedValueOnce([
        { version: 1, assetId: 123, createdDate: '2024-01-01T00:00:00Z', archived: false },
      ])
      const wrapper = mountComponent({ conceptSet: mockConceptSet })
      await flushPromises()

      expect(versionsButton(wrapper).attributes('aria-label')).toBe('Version history (1 saved version)')
    })

    it('says when there are no saved versions yet', async () => {
      const wrapper = mountComponent({ conceptSet: mockConceptSet })
      await flushPromises()

      expect(versionsButton(wrapper).attributes('aria-label')).toBe(
        'Version history (no saved versions yet)'
      )
    })
  })

  describe('current version row (#509)', () => {
    type CurrentRowVm = { versionsConfig: { currentVersion: () => { createdBy: { id: number; name: string } } } }
    const currentRow = (wrapper: ReturnType<typeof mountComponent>) =>
      (wrapper.vm as unknown as CurrentRowVm).versionsConfig.currentVersion()

    it('names the author of a WebAPI user object instead of printing it', () => {
      const withUserObject = {
        ...mockConceptSet,
        modifiedBy: { id: 7, login: 'ada', name: 'Ada Lovelace' },
      } as unknown as ConceptSet
      const wrapper = mountComponent({ conceptSet: withUserObject })

      expect(currentRow(wrapper).createdBy).toEqual({ id: 7, name: 'Ada Lovelace' })
    })

    it('keeps the bare login string older records carry', () => {
      const wrapper = mountComponent({ conceptSet: mockConceptSet })
      expect(currentRow(wrapper).createdBy).toEqual({ id: 0, name: 'testuser' })
    })

    it('describes the latest saved set, not the previewed version, while previewing', () => {
      const store = useConceptSetsStore()
      const latest = {
        ...mockConceptSet,
        modifiedBy: 'latest-author',
        modifiedDate: '2024-06-01T00:00:00Z',
      }
      const historic = {
        ...mockConceptSet,
        modifiedBy: { id: 9, login: 'old', name: 'Old Author' },
        modifiedDate: '2024-01-20T00:00:00Z',
      } as unknown as ConceptSet
      store.latestSavedSet = latest
      store.previewVersion = { version: 2, assetId: 123, createdDate: '2024-01-20T00:00:00Z', archived: false }
      const wrapper = mountComponent({ conceptSet: historic })

      const row = currentRow(wrapper) as unknown as { createdBy: { name: string }; createdDate: string }
      expect(row.createdBy.name).toBe('latest-author')
      expect(row.createdDate).toBe('2024-06-01T00:00:00Z')
    })
  })
})
