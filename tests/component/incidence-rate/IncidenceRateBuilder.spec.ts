import { describe, it, expect, vi, beforeEach } from 'vitest'
import { ref } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import type { VueWrapper } from '@vue/test-utils'
import { createRouter, createMemoryHistory } from 'vue-router'
import IncidenceRateBuilder from '@/components/incidence-rate/IncidenceRateBuilder.vue'
import { useConceptSetsStore } from '@/stores/concept-sets'
import { useIncidenceRateStore } from '@/stores/incidence-rate'
import { tr } from '../../helpers/i18n-mock'
import { vuetify, pristinePinia } from './_test-helpers'

vi.mock('@/composables/useI18n', async () => {
  const { mockUseI18n } = await import('../../helpers/i18n-mock')
  return mockUseI18n
})

const builderMocks = vi.hoisted(() => ({
  save: vi.fn(),
  feedback: { value: null as { message: string; color: 'success' | 'error' | 'info' } | null },
}))

const serviceMocks = vi.hoisted(() => ({
  exportIncidenceRate: vi.fn(),
  importIncidenceRate: vi.fn(),
}))

const accessMocks = vi.hoisted(() => ({
  fetchEntityAccessRoles: vi.fn().mockResolvedValue({ success: true, data: [] }),
  loadRoleSuggestions: vi.fn().mockResolvedValue({ success: true, data: [] }),
  grantEntityAccess: vi.fn().mockResolvedValue({ success: true, data: undefined }),
  revokeEntityAccess: vi.fn().mockResolvedValue({ success: true, data: undefined }),
}))

vi.mock('@/composables/useIncidenceRateBuilder', () => ({
  useIncidenceRateBuilder: () => ({
    save: builderMocks.save,
    feedback: builderMocks.feedback,
  }),
}))

vi.mock('@/composables/usePermissions', () => ({
  usePermissions: () => ({ hasPermission: () => true }),
}))

vi.mock('@/composables/useEntityAccess', () => ({
  useEntityAccess: () => ({ canWrite: { value: true } }),
}))

vi.mock('@/services/incidence-rate.service', () => ({
  getIncidenceRateReport: vi.fn().mockResolvedValue({ success: true, data: null }),
  listIncidenceRateInfo: vi.fn().mockResolvedValue({ success: true, data: [] }),
  generateIncidenceRate: vi.fn(),
  cancelIncidenceRateGeneration: vi.fn(),
  exportIncidenceRate: serviceMocks.exportIncidenceRate,
  importIncidenceRate: serviceMocks.importIncidenceRate,
  assignIncidenceRateTag: vi.fn(),
  unassignIncidenceRateTag: vi.fn(),
}))

vi.mock('@/services/access.service', () => ({
  fetchEntityAccessRoles: accessMocks.fetchEntityAccessRoles,
  loadRoleSuggestions: accessMocks.loadRoleSuggestions,
  grantEntityAccess: accessMocks.grantEntityAccess,
  revokeEntityAccess: accessMocks.revokeEntityAccess,
}))

const stubs = [
  'IncidenceRateWorkbench',
  'TagSelectionDialog',
  'EntityAccessDialog',
  'IncidenceRateConceptSetsPanel',
  'IncidenceRateVersionsPanel',
  'ConceptSetEditor',
  'AtlasDialog',
]

const router = createRouter({
  history: createMemoryHistory(),
  routes: [{ path: '/', component: { template: '<div/>' } }],
})

async function clickToolsMenuItem(wrapper: VueWrapper, testId: string) {
  await wrapper.get('[data-testid="ir-builder-tools-menu"]').trigger('click')
  await flushPromises()
  const item = document.body.querySelector<HTMLElement>(`[data-testid="${testId}"]`)
  expect(item).not.toBeNull()
  item!.click()
}

describe('IncidenceRateBuilder', () => {
  beforeEach(() => pristinePinia())
  beforeEach(() => {
    vi.clearAllMocks()
    builderMocks.feedback = ref(null)
  })

  function loadIR(id = 42, name = 'Foo', description = 'Bar') {
    const store = useIncidenceRateStore()
    store.createNewIR()
    if (store.currentIR) {
      store.currentIR.id = id
      store.updateMeta({ name, description })
      store.addTargetCohortId(1, 'Target')
      store.addOutcomeCohortId(2, 'Outcome')
    }
    return store
  }

  it('writes inline metadata edits back to the design', async () => {
    const store = loadIR()
    const w = mount(IncidenceRateBuilder, { global: { plugins: [vuetify, router], stubs } })
    await flushPromises()
    const title = w.get('[data-testid="ir-builder-name"]')
    const description = w.get('[data-testid="ir-builder-description"]')
    await title.setValue('Updated design')
    await description.setValue('A longer note')
    expect(store.currentIR).toMatchObject({ name: 'Updated design', description: 'A longer note' })
  })

  it('keeps version history in sync with both dismissal actions', async () => {
    loadIR()
    const w = mount(IncidenceRateBuilder, { global: { plugins: [vuetify, router], stubs } })
    await flushPromises()
    const versions = w.findAllComponents({ name: 'AtlasDialog' })
      .find(dialog => dialog.props('title') === tr('ir.tabs.versions'))!
    const button = w.get('[data-testid="ir-builder-versions-icon"]')
    await button.trigger('click')
    expect(versions.props('modelValue')).toBe(true)
    versions.vm.$emit('update:modelValue', false)
    await flushPromises()
    expect(versions.props('modelValue')).toBe(false)
    await button.trigger('click')
    versions.vm.$emit('close')
    await flushPromises()
    expect(versions.props('modelValue')).toBe(false)
  })

  it('requests a return to the current version and clears dismissed feedback', async () => {
    const store = loadIR()
    store.previewVersion = { version: 3 } as never
    const clearPreview = vi.spyOn(store, 'clearPreviewVersion').mockResolvedValue(undefined)
    builderMocks.feedback.value = { message: 'Saved', color: 'success' }
    const w = mount(IncidenceRateBuilder, { global: { plugins: [vuetify, router], stubs } })
    await flushPromises()
    await w.get('[data-testid="ir-builder-back-to-current"]').trigger('click')
    expect(clearPreview).toHaveBeenCalledOnce()
    const snackbar = w.getComponent({ name: 'AtlasSnackbar' })
    snackbar.vm.$emit('update:modelValue', true)
    expect(builderMocks.feedback.value?.message).toBe('Saved')
    snackbar.vm.$emit('update:modelValue', false)
    expect(builderMocks.feedback.value).toBeNull()
  })

  it('closes the concept set list without changing the design', async () => {
    const store = loadIR()
    store.markClean()
    const w = mount(IncidenceRateBuilder, { global: { plugins: [vuetify, router], stubs } })
    await flushPromises()
    await w.get('[data-testid="ir-builder-conceptsets-icon"]').trigger('click')
    const list = w.getComponent({ name: 'ConceptSetsListDialog' })
    expect(list.props('modelValue')).toBe(true)
    list.vm.$emit('update:modelValue', false)
    await flushPromises()
    expect(list.props('modelValue')).toBe(false)
    expect(store.isDirty).toBe(false)
  })

  it('keeps the draft on the editor route after dismissing the unsaved changes prompt', async () => {
    const store = loadIR()
    const routes = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/edit', component: IncidenceRateBuilder },
        { path: '/list', component: { template: '<div />' } },
      ],
    })
    await routes.push('/edit')
    const w = mount({ template: '<router-view />' }, { global: { plugins: [vuetify, routes], stubs } })
    await flushPromises()
    await w.get('[data-testid="ir-builder-name"]').setValue('Draft')
    await routes.push('/list')
    await flushPromises()
    const prompt = w.findAllComponents({ name: 'AtlasDialog' })
      .find(dialog => dialog.props('title') === tr('common.unsavedChanges'))!
    expect(prompt.props('modelValue')).toBe(true)
    prompt.vm.$emit('update:modelValue', false)
    prompt.vm.$emit('close')
    await flushPromises()
    expect(prompt.props('modelValue')).toBe(false)
    expect(routes.currentRoute.value.path).toBe('/edit')
    expect(store.currentIR?.name).toBe('Draft')
    w.unmount()
  })

  it('renders the workbench when an IR is loaded', async () => {
    loadIR()
    const w = mount(IncidenceRateBuilder, {
      global: { plugins: [vuetify, router], stubs },
    })
    await flushPromises()
    expect(w.findComponent({ name: 'AnalysisBuilderShell' }).exists()).toBe(true)
    expect(w.findComponent({ name: 'IncidenceRateWorkbench' }).exists()).toBe(true)
  })

  it('counts only directly assigned tags in the manage-tags badge', async () => {
    const store = loadIR()
    store.currentIR!.tags = [
      { id: 17, name: 'test', groups: [] },
      { id: 18, name: 'Some Tag', groups: [{ id: 17, name: 'test' }] },
    ]
    const w = mount(IncidenceRateBuilder, {
      global: { plugins: [vuetify, router], stubs },
    })
    await flushPromises()

    expect(w.find('[data-testid="ir-builder-tags-badge"] .v-badge__badge').text()).toBe('1')
  })

  it('renders the shell fallback when no IR is loaded', async () => {
    const w = mount(IncidenceRateBuilder, {
      global: { plugins: [vuetify, router], stubs },
    })
    await flushPromises()

    expect(w.findComponent({ name: 'AnalysisBuilderShell' }).props('title')).toBe(tr('ir.editor.analysisTitle'))
    expect(w.find('[data-testid="ir-builder-name"]').exists()).toBe(false)
    expect(w.find('[data-testid="ir-builder-description"]').exists()).toBe(false)
    expect(w.findComponent({ name: 'IncidenceRateWorkbench' }).exists()).toBe(false)
  })

  it('renders an inline title input bound to currentIR.name', async () => {
    loadIR(42, 'Foo')
    const w = mount(IncidenceRateBuilder, {
      global: { plugins: [vuetify, router], stubs },
    })
    await flushPromises()
    const inp = w.find('[data-testid="ir-builder-name"]').element as HTMLInputElement
    expect(inp.value).toBe('Foo')
  })

  it('renders the inline subtitle from the current IR metadata', async () => {
    loadIR(42, 'Foo', 'Short note')
    const w = mount(IncidenceRateBuilder, {
      global: { plugins: [vuetify, router], stubs },
    })
    await flushPromises()
    const inp = w.find('[data-testid="ir-builder-description"]').element as HTMLInputElement
    expect(inp.value).toBe('Short note')
    expect((w.findComponent({ name: 'AnalysisBuilderShell' }).props('subtitle') as string)).toBe(
      '#42 · Short note'
    )
  })

  it('disables Save and explains why when the draft has no name', async () => {
    const store = useIncidenceRateStore()
    store.createNewIR()
    store.addTargetCohortId(1, 'Target')
    const w = mount(IncidenceRateBuilder, {
      global: { plugins: [vuetify, router], stubs },
    })
    await flushPromises()

    expect(w.get('[data-testid="ir-builder-save"]').attributes('disabled')).toBeDefined()
    expect((w.vm as unknown as { saveDisabledReason: string }).saveDisabledReason).toMatch(/name/i)

    store.updateMeta({ name: 'Named draft' })
    await w.vm.$nextTick()
    expect(w.get('[data-testid="ir-builder-save"]').attributes('disabled')).toBeUndefined()
    expect((w.vm as unknown as { saveDisabledReason: string }).saveDisabledReason).toBe('')
  })

  it('routes back and forwards save actions to the builder composable', async () => {
    const store = loadIR()
    const pushSpy = vi.spyOn(router, 'push')
    builderMocks.save.mockResolvedValue(true)

    const w = mount(IncidenceRateBuilder, {
      global: { plugins: [vuetify, router], stubs },
    })
    await flushPromises()

    expect(w.get('[data-testid="ir-builder-save"]').attributes('disabled')).toBeUndefined()

    await w.get('[data-testid="ir-builder-close"]').trigger('click')
    await w.get('[data-testid="ir-builder-save"]').trigger('click')
    await flushPromises()

    expect(pushSpy).toHaveBeenCalledWith('/analysis/incidence-rates')
    expect(builderMocks.save).toHaveBeenCalled()
    expect(w.find('[data-testid="ir-builder-delete"]').exists()).toBe(false)
    expect(w.find('[data-testid="ir-builder-copy"]').exists()).toBe(false)
    expect(store.currentIR?.id).toBe(42)
  })

  it('returns early from export and import handlers when there is no loaded IR or no file', async () => {
    const w = mount(IncidenceRateBuilder, {
      global: { plugins: [vuetify, router], stubs },
    })
    await flushPromises()

    await expect((w.vm as any).$.setupState.handleExport()).resolves.toBeUndefined()
    await expect(
      (w.vm as any).$.setupState.handleImportFileChange({ target: { files: [], value: 'x' } })
    ).resolves.toBeUndefined()

    expect(serviceMocks.exportIncidenceRate).not.toHaveBeenCalled()
  })

  it('surfaces an export error and does not navigate when an imported design has no id', async () => {
    loadIR(42, 'Export Me')
    serviceMocks.exportIncidenceRate.mockRejectedValueOnce(new Error('boom'))
    serviceMocks.importIncidenceRate.mockResolvedValueOnce({ id: null })
    const pushSpy = vi.spyOn(router, 'push')

    const w = mount(IncidenceRateBuilder, {
      global: { plugins: [vuetify, router], stubs },
    })
    await flushPromises()

    await (w.vm as any).$.setupState.handleExport()
    expect(builderMocks.feedback.value?.message).toBe(tr('commonErrors.exportFailed'))
    expect(builderMocks.feedback.value?.color).toBe('error')

    const importedFile = { text: async () => JSON.stringify({ name: 'Imported' }) }
    await (w.vm as any).$.setupState.handleImportFileChange({ target: { files: [importedFile], value: '' } })
    await flushPromises()

    expect(serviceMocks.importIncidenceRate).toHaveBeenCalled()
    expect(pushSpy).not.toHaveBeenCalled()
  })

  it('handles concept-set helper branches with real items and both delete paths', async () => {
    const store = loadIR(42, 'Criteria Edit')
    store.currentIR!.expression.ConceptSets = [
      { id: 11, name: 'Used set', expression: { items: [] } } as never,
    ]
    store.currentIR!.expression.strata = [
      {
        expression: {
          Type: 'ALL',
          CriteriaList: [{ Criteria: { ConditionOccurrence: { CodesetId: 11 } } }],
          DemographicCriteriaList: [],
          Groups: [],
        },
      },
      {
        expression: {
          Type: 'ALL',
          CriteriaList: [{ Criteria: { ConditionOccurrence: { CodesetId: 11 } } }],
          DemographicCriteriaList: [],
          Groups: [],
        },
      },
    ] as never

    const conceptSetsStore = useConceptSetsStore()
    const openCreateEditorSpy = vi.spyOn(conceptSetsStore, 'openCreateEditor')
    const openEmbeddedEditorSpy = vi.spyOn(conceptSetsStore, 'openEmbeddedEditor')

    const w = mount(IncidenceRateBuilder, {
      global: { plugins: [vuetify, router], stubs },
    })
    await flushPromises()

    const setupState = w.vm as any

    const importInput = w.get('[data-testid="ir-builder-import-input"]').element as HTMLInputElement
    const importClickSpy = vi.spyOn(importInput, 'click').mockImplementation(() => undefined)
    setupState.$.setupState.handleImportClick()
    expect(importClickSpy).toHaveBeenCalled()

    setupState.$.setupState.createConceptSet()
    expect(openCreateEditorSpy).toHaveBeenCalled()

    setupState.$.setupState.handleViewConceptSet({ id: undefined, name: 'New set', items: [] })
    expect(openEmbeddedEditorSpy).toHaveBeenCalledWith({ id: undefined, name: 'New set', items: [] })

    store.markClean()
    setupState.$.setupState.handleConceptSetApplied({
      name: 'Applied set',
      items: [
        {
          concept: {
            CONCEPT_ID: 123,
            CONCEPT_NAME: 'Alpha concept',
            CONCEPT_CODE: 'A123',
            DOMAIN_ID: 'Condition',
            VOCABULARY_ID: 'SNOMED',
            CONCEPT_CLASS_ID: 'Clinical Finding',
            STANDARD_CONCEPT: 'S',
            INVALID_REASON: null,
          },
          isExcluded: true,
          includeDescendants: true,
          includeMapped: false,
        },
      ],
    })
    expect(store.isDirty).toBe(true)

    setupState.$.setupState.handleDeleteConceptSet({ id: 'bad' as any, name: 'Ignored set', items: [] })

    store.markClean()
    const used = { id: 11, name: 'Used set', items: [] }
    w.getComponent({ name: 'ConceptSetsListDialog' }).vm.$emit('delete', used)
    await flushPromises()
    const prompt = w.findAllComponents({ name: 'AtlasDialog' })
      .find(dialog => dialog.props('title') === tr('components.conceptSetDelete.title'))!
    expect(prompt.props('modelValue')).toBe(true)
    prompt.vm.$emit('update:modelValue', false)
    prompt.vm.$emit('close')
    await flushPromises()
    expect(prompt.props('modelValue')).toBe(false)
    expect(store.currentIR!.expression.ConceptSets.some(set => set.id === 11)).toBe(true)
    setupState.$.setupState.handleDeleteConceptSet(used)
    await flushPromises()
    setupState.$.setupState.confirmDeleteConceptSet()
    expect(store.currentIR!.expression.ConceptSets.find(set => set.id === 11)).toBeUndefined()
    expect(store.isDirty).toBe(true)

    setupState.$.setupState.cancelDeleteConceptSet()

    store.currentIR!.expression.ConceptSets.push({ id: 22, name: 'Unused set', expression: { items: [] } } as never)
    store.markClean()
    setupState.$.setupState.handleDeleteConceptSet({ id: 22, name: 'Unused set', items: [] })
    expect(store.currentIR!.expression.ConceptSets.find(set => set.id === 22)).toBeUndefined()
    expect(store.isDirty).toBe(true)
  })

  it('persists tag changes when the dialog applies them', async () => {
    const store = loadIR()
    const syncSpy = vi.spyOn(store, 'syncTags').mockResolvedValue(true)

    const w = mount(IncidenceRateBuilder, {
      global: { plugins: [vuetify, router], stubs },
    })
    await flushPromises()

    await w.get('[data-testid="ir-builder-tags-icon"]').trigger('click')
    const dialog = w.findComponent({ name: 'TagSelectionDialog' })
    expect(dialog.exists()).toBe(true)

    const onApply = dialog.props('onApply') as (tags: Array<{ id: number; name: string }>) => Promise<boolean>
    await expect(onApply([{ id: 1, name: 'trial' }])).resolves.toBe(true)
    expect(syncSpy).toHaveBeenCalledWith([{ id: 1, name: 'trial' }])
    dialog.vm.$emit('update:modelValue', false)
    await flushPromises()
    expect(dialog.props('modelValue')).toBe(false)
  })

  it('opens the access dialog from the action bar', async () => {
    loadIR()

    const w = mount(IncidenceRateBuilder, {
      global: { plugins: [vuetify, router], stubs },
    })
    await flushPromises()

    await w.get('[data-testid="ir-builder-access-icon"]').trigger('click')
    await flushPromises()

    const access = w.getComponent({ name: 'EntityAccessDialog' })
    expect(access.props('modelValue')).toBe(true)
    access.vm.$emit('update:modelValue', false)
    await flushPromises()
    expect(access.props('modelValue')).toBe(false)
    await w.get('[data-testid="ir-builder-access-icon"]').trigger('click')
    access.vm.$emit('close')
    await flushPromises()
    expect(access.props('modelValue')).toBe(false)
  })

  it('closes the embedded concept-set editor when it is dismissed', async () => {
    loadIR()
    const conceptSetsStore = useConceptSetsStore()
    conceptSetsStore.openCreateEditor()

    const w = mount(IncidenceRateBuilder, {
      global: { plugins: [vuetify, router], stubs },
    })
    await flushPromises()

    await w.findComponent({ name: 'ConceptSetEditor' }).vm.$emit('update:modelValue', false)
    expect(conceptSetsStore.editorOpen).toBe(false)
  })

  it('exports and imports incidence rate designs through the file handlers', async () => {
    loadIR(42, 'Export Me')
    serviceMocks.exportIncidenceRate.mockResolvedValue({ name: 'Exported IR' })
    serviceMocks.importIncidenceRate.mockResolvedValue({ id: 77 })

    const originalCreateObjectURL = (URL as typeof URL & { createObjectURL?: typeof URL.createObjectURL }).createObjectURL
    const originalRevokeObjectURL = (URL as typeof URL & { revokeObjectURL?: typeof URL.revokeObjectURL }).revokeObjectURL
    const createObjectURLMock = vi.fn(() => 'blob:mock')
    const revokeObjectURLMock = vi.fn()
    Object.defineProperty(URL, 'createObjectURL', { value: createObjectURLMock, configurable: true })
    Object.defineProperty(URL, 'revokeObjectURL', { value: revokeObjectURLMock, configurable: true })
    const originalCreateElement = document.createElement.bind(document)
    const createElementSpy = vi.spyOn(document, 'createElement').mockImplementation(((tagName: string) => {
      if (tagName === 'a') {
        const anchor = originalCreateElement('a')
        vi.spyOn(anchor, 'click').mockImplementation(() => undefined)
        return anchor
      }
      return originalCreateElement(tagName)
    }) as typeof document.createElement)

    vi.spyOn(router, 'push').mockResolvedValue(undefined)
    const w = mount(IncidenceRateBuilder, {
      global: { plugins: [vuetify, router], stubs },
    })
    await flushPromises()

    await clickToolsMenuItem(w, 'ir-builder-export-icon')
    expect(serviceMocks.exportIncidenceRate).toHaveBeenCalledWith(42)
    expect(createObjectURLMock).toHaveBeenCalled()
    expect(revokeObjectURLMock).toHaveBeenCalledWith('blob:mock')

    const badFile = { text: async () => '{not-json' }
    await (w.vm as any).handleImportFileChange({ target: { files: [badFile], value: '' } })
    await flushPromises()
    expect(serviceMocks.importIncidenceRate).not.toHaveBeenCalled()

    const goodFile = { text: async () => JSON.stringify({ name: 'Imported' }) }
    await (w.vm as any).handleImportFileChange({ target: { files: [goodFile], value: '' } })
    await flushPromises()

    expect(serviceMocks.importIncidenceRate).toHaveBeenCalled()

    createElementSpy.mockRestore()
    if (originalCreateObjectURL) Object.defineProperty(URL, 'createObjectURL', { value: originalCreateObjectURL, configurable: true })
    else delete (URL as typeof URL & { createObjectURL?: typeof URL.createObjectURL }).createObjectURL
    if (originalRevokeObjectURL) Object.defineProperty(URL, 'revokeObjectURL', { value: originalRevokeObjectURL, configurable: true })
    else delete (URL as typeof URL & { revokeObjectURL?: typeof URL.revokeObjectURL }).revokeObjectURL
  })
})
