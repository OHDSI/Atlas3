import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createVuetify } from 'vuetify'
import * as components from 'vuetify/components'
import * as directives from 'vuetify/directives'
import { createPinia, setActivePinia } from 'pinia'

vi.mock('@/composables/useI18n', async () => {
  const { mockUseI18n } = await import('../../helpers/i18n-mock')
  return mockUseI18n
})

const notify = vi.hoisted(() => ({
  success: vi.fn(),
  danger: vi.fn(),
  warning: vi.fn(),
  info: vi.fn(),
}))
vi.mock('@/stores/notifications', () => ({ useNotifications: () => notify }))

vi.mock('@/composables/usePermissions', () => ({
  usePermissions: () => ({ hasPermission: () => true }),
}))

vi.mock('@/composables/useEntityAccess', async importOriginal => {
  const { ref } = await import('vue')
  const actual = await importOriginal<typeof import('@/composables/useEntityAccess')>()
  return { ...actual, useEntityAccess: () => ({ canWrite: ref(true), canRead: ref(true) }) }
})

import ConceptSetEditor from '@/components/concepts/ConceptSetEditor.vue'
import { useConceptSetsStore } from '@/stores/concept-sets'

const vuetify = createVuetify({ components, directives })

global.ResizeObserver = vi.fn().mockImplementation(function () {
  return { observe: vi.fn(), unobserve: vi.fn(), disconnect: vi.fn() }
})

beforeAll(() => {
  if (typeof localStorage === 'undefined') {
    const store: Record<string, string> = {}
    Object.defineProperty(globalThis, 'localStorage', {
      value: {
        getItem: (k: string) => store[k] ?? null,
        setItem: (k: string, v: string) => { store[k] = v },
        removeItem: (k: string) => { delete store[k] },
        clear: () => { Object.keys(store).forEach(k => delete store[k]) },
      },
      writable: true,
    })
  }
})

function mountEditor(pinia: ReturnType<typeof createPinia>, conceptSet?: Record<string, unknown>) {
  return mount(ConceptSetEditor, {
    global: {
      plugins: [vuetify, pinia],
      stubs: { AtlasSideSheet: { template: '<div><slot /></div>' } },
    },
    props: { modelValue: true, conceptSet: conceptSet as never },
  })
}

async function renameAndSave(wrapper: ReturnType<typeof mountEditor>, name: string) {
  await flushPromises()
  const save = () => wrapper.get('[data-testid="cs-editor-primary-btn"]')
  expect(save().attributes('disabled')).toBeDefined()
  await wrapper.get('input').setValue(name)
  await flushPromises()
  expect(save().attributes('disabled')).toBeUndefined()
  await save().trigger('click')
  await flushPromises()
}

describe('ConceptSetEditor save messages', () => {
  let pinia: ReturnType<typeof createPinia>

  beforeEach(() => {
    vi.clearAllMocks()
    pinia = createPinia()
    setActivePinia(pinia)
  })

  it('confirms an update of an existing concept set', async () => {
    const store = useConceptSetsStore()
    vi.spyOn(store, 'update').mockResolvedValue({ id: 2, name: 'Diabetes', items: [] } as never)
    vi.spyOn(store, 'syncTags').mockResolvedValue({ success: true } as never)

    const wrapper = mountEditor(pinia, { id: 2, name: 'Original', items: [], tags: [] })
    await renameAndSave(wrapper, 'Diabetes')

    expect(notify.success).toHaveBeenCalledWith('Concept set saved')
    expect(notify.danger).not.toHaveBeenCalled()
  })

  it('confirms the creation of a new concept set', async () => {
    const store = useConceptSetsStore()
    vi.spyOn(store, 'create').mockResolvedValue({ id: 5, name: 'New set', items: [] } as never)
    vi.spyOn(store, 'syncTags').mockResolvedValue({ success: true } as never)

    const wrapper = mountEditor(pinia)
    await renameAndSave(wrapper, 'New set')

    expect(notify.success).toHaveBeenCalledWith('Concept set created')
  })

  it('shows only the error when the save fails', async () => {
    const store = useConceptSetsStore()
    vi.spyOn(store, 'update').mockResolvedValue(null as never)

    const wrapper = mountEditor(pinia, { id: 2, name: 'Original', items: [], tags: [] })
    await renameAndSave(wrapper, 'Diabetes')

    expect(notify.danger).toHaveBeenCalled()
    expect(notify.success).not.toHaveBeenCalled()
  })
})
