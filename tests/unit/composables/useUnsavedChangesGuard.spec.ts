import { describe, it, expect, vi, afterEach } from 'vitest'
import { defineComponent, h, ref } from 'vue'
import { mount, flushPromises, type VueWrapper } from '@vue/test-utils'
import { createRouter, createMemoryHistory, RouterView, type Router } from 'vue-router'
import {
  useUnsavedChangesGuard,
  type UnsavedChangesGuard,
} from '@/composables/useUnsavedChangesGuard'

const dirty = ref(false)
const onDiscard = vi.fn()
let guard: UnsavedChangesGuard

const Editor = defineComponent({
  setup() {
    guard = useUnsavedChangesGuard(() => dirty.value, { onDiscard })
    return () => h('div', 'editor')
  },
})
const Other = defineComponent({ render: () => h('div', 'other') })

async function setup(): Promise<{ router: Router; wrapper: VueWrapper }> {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/editor', component: Editor },
      { path: '/other', component: Other },
    ],
  })
  await router.push('/editor')
  await router.isReady()
  const wrapper = mount(defineComponent({ render: () => h(RouterView) }), {
    global: { plugins: [router] },
  })
  await flushPromises()
  return { router, wrapper }
}

function fireBeforeUnload(): Event {
  const event = new Event('beforeunload', { cancelable: true })
  window.dispatchEvent(event)
  return event
}

afterEach(() => {
  dirty.value = false
  onDiscard.mockReset()
})

describe('useUnsavedChangesGuard', () => {
  it('lets navigation through when nothing is unsaved', async () => {
    const { router, wrapper } = await setup()
    await router.push('/other')
    expect(router.currentRoute.value.path).toBe('/other')
    expect(onDiscard).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('blocks navigation and opens the dialog when there are unsaved changes', async () => {
    const { router, wrapper } = await setup()
    dirty.value = true
    await router.push('/other')
    expect(router.currentRoute.value.path).toBe('/editor')
    expect(guard.showDialog.value).toBe(true)
    wrapper.unmount()
  })

  it('stays on the page when the user cancels', async () => {
    const { router, wrapper } = await setup()
    dirty.value = true
    await router.push('/other')
    guard.cancelLeave()
    await flushPromises()
    expect(guard.showDialog.value).toBe(false)
    expect(router.currentRoute.value.path).toBe('/editor')
    expect(onDiscard).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('continues to the requested route and runs onDiscard when the user confirms', async () => {
    const { router, wrapper } = await setup()
    dirty.value = true
    await router.push('/other')
    await guard.confirmLeave()
    expect(router.currentRoute.value.path).toBe('/other')
    expect(onDiscard).toHaveBeenCalledTimes(1)
    wrapper.unmount()
  })

  it('asks the browser to warn on tab close only while there are unsaved changes', async () => {
    const { wrapper } = await setup()
    expect(fireBeforeUnload().defaultPrevented).toBe(false)
    dirty.value = true
    expect(fireBeforeUnload().defaultPrevented).toBe(true)
    wrapper.unmount()
    expect(fireBeforeUnload().defaultPrevented).toBe(false)
  })
})
