import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { nextTick } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import ConceptSetEditorView from '@/views/ConceptSetEditorView.vue'
import { getConceptSetById } from '@/services/concept-set.service'
import type { Version } from '@/services/concept-set-versions.service'
import { useConceptSetsStore } from '@/stores/concept-sets'

vi.mock('@/services/concept-set.service', () => ({ getConceptSetById: vi.fn() }))

const routerPush = vi.fn()
const routerReplace = vi.fn()

vi.mock('vue-router', () => ({
  useRouter: () => ({ push: routerPush, replace: routerReplace }),
}))

vi.mock('@/composables/useI18n', () => ({
  useI18n: () => ({
    t: (key: string, fallback?: string) => ({ value: fallback ?? key }),
    tv: (key: string) => key,
  }),
}))

const ConceptSetEditorStub = {
  name: 'ConceptSetEditor',
  props: ['modelValue', 'conceptSet', 'presentation'],
  emits: ['update:modelValue', 'save', 'created-copy', 'back-to-current'],
  template: '<div data-testid="concept-set-editor" />',
}

function mountView(props: { id?: string; version?: string } = {}) {
  return mount(ConceptSetEditorView, {
    props,
    global: {
      stubs: {
        AtlasPageShell: { template: '<div><slot /></div>' },
        ConceptSetEditor: ConceptSetEditorStub,
      },
    },
  })
}

describe('ConceptSetEditorView', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
    vi.spyOn(useConceptSetsStore(), 'fetchAll').mockResolvedValue()
  })

  it('creates a routed draft for /conceptset/new', async () => {
    const wrapper = mountView()
    await nextTick()

    const editor = wrapper.getComponent(ConceptSetEditorStub)
    expect(editor.props('presentation')).toBe('page')
    expect(editor.props('modelValue')).toBe(true)
    expect(useConceptSetsStore().currentSet).toMatchObject({ name: '', items: [] })
  })

  it('keeps a seeded draft, ignores redundant open events and stays on the new route without an id', async () => {
    const store = useConceptSetsStore()
    store.openCreateEditor(undefined, 'Seeded')
    const wrapper = mountView()
    const editor = wrapper.getComponent(ConceptSetEditorStub)
    expect(editor.props('conceptSet')).toMatchObject({ name: 'Seeded' })
    editor.vm.$emit('update:modelValue', true)
    editor.vm.$emit('back-to-current')
    editor.vm.$emit('save', store.currentSet)
    await flushPromises()
    expect(store.fetchAll).toHaveBeenCalledOnce()
    expect(store.currentSet?.name).toBe('Seeded')
    expect(routerPush).not.toHaveBeenCalled()
    expect(routerReplace).not.toHaveBeenCalled()
  })

  it.each(['0', '-1', 'abc', '9007199254740992'])('redirects invalid id %s without fetching', async id => {
    const wrapper = mountView({ id })
    await flushPromises()
    expect(getConceptSetById).not.toHaveBeenCalled()
    expect(wrapper.findComponent(ConceptSetEditorStub).exists()).toBe(false)
    expect(routerReplace).toHaveBeenCalledWith({ name: 'concepts', query: { tab: 'sets' } })
  })

  it('loads the new route id and hides the previous editor when the next set is missing', async () => {
    vi.mocked(getConceptSetById)
      .mockResolvedValueOnce({ id: 14, name: 'Fourteen', items: [] })
      .mockResolvedValueOnce(null)
    const wrapper = mountView({ id: '14' })
    expect(wrapper.findComponent(ConceptSetEditorStub).exists()).toBe(false)
    await flushPromises()
    expect(wrapper.getComponent(ConceptSetEditorStub).props('conceptSet')).toMatchObject({ id: 14 })
    await wrapper.setProps({ id: '15' })
    await flushPromises()
    expect(getConceptSetById).toHaveBeenLastCalledWith(15, { rethrow: true })
    expect(wrapper.findComponent(ConceptSetEditorStub).exists()).toBe(false)
    expect(routerReplace).toHaveBeenCalledWith({ name: 'concepts', query: { tab: 'sets' } })
  })

  it('opens a set created from the current one under its own URL', async () => {
    vi.mocked(getConceptSetById).mockResolvedValueOnce({ id: 14, name: 'Fourteen', items: [] })
    const wrapper = mountView({ id: '14' })
    await flushPromises()

    wrapper
      .getComponent(ConceptSetEditorStub)
      .vm.$emit('created-copy', { id: 15, name: 'Fifteen', items: [] })
    await flushPromises()

    expect(routerPush).toHaveBeenCalledWith({ name: 'conceptset-edit', params: { id: '15' } })
  })

  it('keeps the preview until the current version route is opened, then reloads the saved set', async () => {
    const store = useConceptSetsStore()
    store.currentSet = { id: 8, name: 'Earlier', items: [] }
    store.previewVersion = { version: 2 } as Version
    vi.mocked(getConceptSetById).mockResolvedValueOnce({ id: 8, name: 'Current', items: [] })
    const wrapper = mountView({ id: '8', version: '2' })
    const editor = wrapper.getComponent(ConceptSetEditorStub)
    expect(editor.props('conceptSet')).toMatchObject({ name: 'Earlier' })
    expect(getConceptSetById).not.toHaveBeenCalled()
    editor.vm.$emit('back-to-current')
    expect(routerPush).toHaveBeenCalledWith({ name: 'conceptset-edit', params: { id: '8' } })
    await wrapper.setProps({ version: undefined })
    await flushPromises()
    expect(store.previewVersion).toBeNull()
    expect(wrapper.getComponent(ConceptSetEditorStub).props('conceptSet')).toMatchObject({ name: 'Current' })
  })

  it('returns to the repository browser when the editor closes', async () => {
    const wrapper = mountView()
    await nextTick()

    await wrapper.getComponent(ConceptSetEditorStub).vm.$emit('update:modelValue', false)

    expect(routerPush).toHaveBeenCalledWith({ name: 'concepts', query: { tab: 'sets' } })
  })

  it('replaces a new-set URL with the persisted concept-set route after save', async () => {
    const wrapper = mountView()
    await nextTick()

    await wrapper.getComponent(ConceptSetEditorStub).vm.$emit('save', {
      id: 21,
      name: 'Saved set',
      items: [],
    })

    expect(routerReplace).toHaveBeenCalledWith({
      name: 'conceptset-edit',
      params: { id: '21' },
    })
  })
})
