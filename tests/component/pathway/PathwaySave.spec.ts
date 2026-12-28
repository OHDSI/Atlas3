import { afterEach, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { createMemoryHistory, createRouter, isNavigationFailure } from 'vue-router'
import { createVuetify } from 'vuetify'
import * as components from 'vuetify/components'
import * as directives from 'vuetify/directives'
import PathwayBuilder from '@/components/pathway/PathwayBuilder.vue'
import { STORAGE_KEY_PATHWAY_DRAFT } from '@/models/pathway.types'
import { usePathwayStore } from '@/stores/pathway'

enableAutoUnmount(afterEach)
afterEach(() => {
  vi.unstubAllGlobals()
  sessionStorage.removeItem(STORAGE_KEY_PATHWAY_DRAFT)
})

it('keeps the user on the page until edits typed during Save are persisted', async () => {
  const pinia = createPinia()
  const store = usePathwayStore(pinia)
  store.createNewPathway()
  store.currentPathway!.id = 41
  store.updateMeta({ name: 'Original' })
  store.addTargetCohort({ id: 1, name: 'Target' })
  store.addEventCohort({ id: 2, name: 'Event' })

  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/pathways/41', component: PathwayBuilder },
      { path: '/list', component: { template: '<div />' } },
    ],
  })
  await router.push('/pathways/41')
  const wrapper = mount({ template: '<router-view />' }, {
    global: {
      plugins: [pinia, router, createVuetify({ components, directives })],
      stubs: ['PathwayWorkbench', 'TagSelectionDialog', 'EntityAccessDialog', 'VersionsTabContent', 'AtlasSnackbar'],
    },
  })
  const button = wrapper.get('[data-testid="pathway-builder-save"]')
  const title = wrapper.get('[data-testid="pathway-builder-name"]')
  let finish!: (response: Response) => void
  const response = new Promise<Response>(resolve => { finish = resolve })
  const request = vi.fn<typeof fetch>().mockReturnValueOnce(response)
  vi.stubGlobal('fetch', request)
  await button.trigger('click')
  await vi.waitFor(() => expect(request).toHaveBeenCalledOnce())
  expect(button.attributes('disabled')).toBeDefined()
  const original = JSON.parse(String(request.mock.calls[0]![1]!.body))
  expect(original.name).toBe('Original')
  await title.setValue('A later edit')
  finish(Response.json(original))
  await flushPromises()
  expect((title.element as HTMLTextAreaElement).value).toBe('A later edit')
  expect(button.attributes('disabled')).toBeUndefined()
  expect(isNavigationFailure(await router.push('/list'))).toBe(true)
  expect(router.currentRoute.value.path).toBe('/pathways/41')

  const dialog = wrapper.findAllComponents({ name: 'AtlasDialog' }).find(d => d.props('modelValue'))!
  dialog.vm.$emit('close')
  await flushPromises()
  request.mockImplementationOnce(async (_, init) => Response.json(JSON.parse(String(init?.body))))
  await button.trigger('click')
  await vi.waitFor(() => expect(request).toHaveBeenCalledTimes(2))
  await flushPromises()
  expect(JSON.parse(String(request.mock.calls[1]![1]!.body)).name).toBe('A later edit')
  expect(button.attributes('disabled')).toBeDefined()
  await router.push('/list')
  expect(router.currentRoute.value.path).toBe('/list')
})
