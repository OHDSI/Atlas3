/**
 * PluginContainer Tests
 * The container must not report "not found" while plugin registration is
 * still in progress (issue #393).
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, flushPromises, enableAutoUnmount } from '@vue/test-utils'
import { reactive } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { PluginRegistry } from '@/plugins/core/PluginRegistry'
import { usePluginUnsavedChangesStore } from '@/stores/plugin-unsaved-changes'

const route = reactive({ params: { pluginId: 'datasources' } })
let registry: PluginRegistry
let resolveReady: () => void

type Guard = (to: any, from: any, next: (arg?: unknown) => void) => void
const guards: { leave?: Guard; update?: Guard } = {}
const push = vi.fn()

vi.mock('vue-router', () => ({
  useRoute: () => route,
  useRouter: () => ({ push }),
  onBeforeRouteLeave: (guard: Guard) => {
    guards.leave = guard
  },
  onBeforeRouteUpdate: (guard: Guard) => {
    guards.update = guard
  },
}))

vi.mock('@/composables/useI18n', () => ({
  useI18n: () => ({ t: (key: string) => ({ value: key }) }),
}))

vi.mock('@/plugins/index', () => ({
  get pluginRegistry() {
    return registry
  },
  whenPluginFrameworkReady: () =>
    new Promise<void>(resolve => {
      resolveReady = resolve
    }),
}))

vi.mock('@/utils/logger', () => ({
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}))

import PluginContainer from '@/plugins/components/PluginContainer.vue'

const ErrorStub = {
  name: 'PluginErrorUI',
  props: ['error', 'pluginId'],
  emits: ['retry'],
  template: '<button class="error-ui" @click="$emit(\'retry\')">{{ error?.message }}</button>',
}
const LoadingStub = { name: 'PluginLoadingState', template: '<div class="loading-ui" />' }
const DialogStub = {
  name: 'AtlasDialog',
  props: ['modelValue'],
  template: '<div v-if="modelValue" class="leave-dialog"><slot /><slot name="actions" /></div>',
}
const ButtonStub = { name: 'AtlasButton', template: '<button v-bind="$attrs"><slot /></button>' }

function mountContainer(loading: typeof LoadingStub & { methods?: { fail: () => void } } = LoadingStub) {
  return mount(PluginContainer, {
    global: {
      stubs: {
        PluginErrorUI: ErrorStub,
        PluginLoadingState: loading,
        AtlasDialog: DialogStub,
        AtlasButton: ButtonStub,
      },
    },
  })
}

function register(id: string) {
  return registry.registerPlugin(
    { id, name: id, entryPoint: `${id}.js` } as any,
    {} as any,
    {} as any
  )
}

describe('PluginContainer', () => {
  enableAutoUnmount(afterEach)
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  beforeEach(() => {
    vi.useFakeTimers()
    setActivePinia(createPinia())
    registry = new PluginRegistry()
    route.params.pluginId = 'datasources'
    push.mockReset()
  })

  it('discards a registration that finishes after navigation to another plugin', async () => {
    register('reports')
    registry.updatePluginState('reports', 'loaded')
    const wrapper = mountContainer()
    route.params.pluginId = 'reports'
    await flushPromises()
    resolveReady()
    await flushPromises()
    expect(wrapper.get('#plugin-reports').classes()).not.toContain('plugin-mount-point--hidden')
    expect(wrapper.find('.error-ui').exists()).toBe(false)
    wrapper.unmount()
  })

  it('shows registry failures and delegates retries to the current loader', async () => {
    const retryPlugin = vi.fn()
    vi.stubGlobal('__pluginLoader', { retryPlugin })
    register('datasources')
    const wrapper = mountContainer()
    registry.setPluginError('datasources', new Error('offline'))
    await flushPromises()
    expect(wrapper.get('.error-ui').text()).toBe('offline')
    await wrapper.get('.error-ui').trigger('click')
    expect(retryPlugin).toHaveBeenCalledWith('datasources')
    expect(wrapper.find('.error-ui').exists()).toBe(false)
    wrapper.unmount()
  })

  it('isolates a loading view error and allows dismissal when no loader is available', async () => {
    vi.stubGlobal('__pluginLoader', undefined)
    register('datasources')
    const wrapper = mountContainer({
      ...LoadingStub,
      template: '<button class="loading-ui" @click="fail" />',
      methods: { fail() { throw new Error('loading view failed') } },
    })
    await wrapper.get('.loading-ui').trigger('click')
    await flushPromises()
    expect(wrapper.get('.error-ui').text()).toBe('loading view failed')
    await wrapper.get('.error-ui').trigger('click')
    expect(wrapper.find('.error-ui').exists()).toBe(false)
    wrapper.unmount()
  })

  it('shows the error view even when a failed plugin has no error details', async () => {
    register('datasources')
    const wrapper = mountContainer()
    registry.updatePluginState('datasources', 'error')
    await flushPromises()
    expect(wrapper.getComponent({ name: 'PluginErrorUI' }).props('error')).toBeNull()
    wrapper.unmount()
  })

  it('keeps loading while the plugin is not yet registered, even past 2s', async () => {
    const wrapper = mountContainer()
    await vi.advanceTimersByTimeAsync(5000)

    expect(wrapper.find('.loading-ui').exists()).toBe(true)
    expect(wrapper.find('.error-ui').exists()).toBe(false)
  })

  it('follows the plugin once it registers late', async () => {
    const wrapper = mountContainer()
    await vi.advanceTimersByTimeAsync(5000)

    register('datasources')
    await flushPromises()
    registry.updatePluginState('datasources', 'loaded')
    await flushPromises()

    expect(wrapper.find('.error-ui').exists()).toBe(false)
    expect(wrapper.find('.loading-ui').exists()).toBe(false)
  })

  it('reports not found only once the framework is ready without the plugin', async () => {
    const wrapper = mountContainer()
    await flushPromises()

    resolveReady()
    await flushPromises()

    expect(wrapper.find('.error-ui').text()).toBe('Plugin datasources not found')
  })

  it('re-runs the lookup when the route pluginId changes', async () => {
    register('other')
    registry.updatePluginState('other', 'loaded')
    const wrapper = mountContainer()
    await flushPromises()
    resolveReady()
    await flushPromises()
    expect(wrapper.find('.error-ui').exists()).toBe(true)

    route.params.pluginId = 'other'
    await flushPromises()

    expect(wrapper.find('.error-ui').exists()).toBe(false)
    expect(wrapper.find('.loading-ui').exists()).toBe(false)
  })

  describe('unsaved changes', () => {
    const from = { params: { pluginId: 'datasources' }, fullPath: '/plugins/datasources/' }
    const toConcepts = { params: {}, fullPath: '/concepts' }

    function runGuard(guard: Guard | undefined, to: any) {
      const next = vi.fn()
      guard!(to, from, next)
      return next
    }

    function routingEvent(newUrl: string, notMounted: string[]) {
      const cancelNavigation = vi.fn()
      window.dispatchEvent(
        new CustomEvent('single-spa:before-routing-event', {
          detail: { newUrl, appsByNewStatus: { NOT_MOUNTED: notMounted }, cancelNavigation },
        })
      )
      return cancelNavigation
    }

    it('lets the route change through when the plugin reported no unsaved changes', () => {
      const wrapper = mountContainer()

      expect(runGuard(guards.leave, toConcepts)).toHaveBeenCalledWith()
      expect(wrapper.find('.leave-dialog').exists()).toBe(false)
    })

    it('holds the route change and asks before leaving a dirty plugin', async () => {
      const wrapper = mountContainer()
      usePluginUnsavedChangesStore().setDirty('datasources', true)

      expect(runGuard(guards.leave, toConcepts)).toHaveBeenCalledWith(false)
      await flushPromises()
      expect(wrapper.find('.leave-dialog').exists()).toBe(true)

      await wrapper.find('[data-test="plugin-leave-confirm"]').trigger('click')

      expect(push).toHaveBeenCalledWith('/concepts')
      expect(usePluginUnsavedChangesStore().isDirty('datasources')).toBe(false)
      expect(wrapper.find('.leave-dialog').exists()).toBe(false)
    })

    it('stays on the plugin with its changes when the user cancels', async () => {
      const wrapper = mountContainer()
      usePluginUnsavedChangesStore().setDirty('datasources', true)
      runGuard(guards.leave, toConcepts)
      await flushPromises()

      await wrapper.find('[data-test="plugin-leave-cancel"]').trigger('click')

      expect(push).not.toHaveBeenCalled()
      expect(usePluginUnsavedChangesStore().isDirty('datasources')).toBe(true)
      expect(wrapper.find('.leave-dialog').exists()).toBe(false)
    })

    it('guards a switch to another plugin but not a move inside the same one', () => {
      mountContainer()
      usePluginUnsavedChangesStore().setDirty('datasources', true)

      const inside = { params: { pluginId: 'datasources' }, fullPath: '/plugins/datasources/x' }
      expect(runGuard(guards.update, inside)).toHaveBeenCalledWith()

      const other = { params: { pluginId: 'other' }, fullPath: '/plugins/other/' }
      expect(runGuard(guards.update, other)).toHaveBeenCalledWith(false)
    })

    it('cancels a Back or typed-URL navigation in single-spa before the plugin unmounts', async () => {
      const wrapper = mountContainer()
      usePluginUnsavedChangesStore().setDirty('datasources', true)

      const cancel = routingEvent('https://atlas.example/#/concepts?x=1', ['datasources'])
      await flushPromises()

      expect(cancel).toHaveBeenCalled()
      await wrapper.find('[data-test="plugin-leave-confirm"]').trigger('click')
      expect(push).toHaveBeenCalledWith('/concepts?x=1')
    })

    it('leaves single-spa navigations alone when the plugin stays mounted or is clean', () => {
      mountContainer()

      expect(routingEvent('https://atlas.example/#/concepts', ['datasources'])).not.toHaveBeenCalled()

      usePluginUnsavedChangesStore().setDirty('datasources', true)
      expect(
        routingEvent('https://atlas.example/#/plugins/datasources/x', [])
      ).not.toHaveBeenCalled()
    })

    it('warns on tab close only while the plugin is dirty', () => {
      mountContainer()
      const clean = new Event('beforeunload', { cancelable: true })
      window.dispatchEvent(clean)
      expect(clean.defaultPrevented).toBe(false)

      usePluginUnsavedChangesStore().setDirty('datasources', true)
      const dirty = new Event('beforeunload', { cancelable: true })
      window.dispatchEvent(dirty)
      expect(dirty.defaultPrevented).toBe(true)
    })

    it('forgets the dirty flag and stops listening once unmounted', () => {
      const wrapper = mountContainer()
      usePluginUnsavedChangesStore().setDirty('datasources', true)

      wrapper.unmount()

      expect(usePluginUnsavedChangesStore().isDirty('datasources')).toBe(false)
      usePluginUnsavedChangesStore().setDirty('datasources', true)
      expect(routingEvent('https://atlas.example/#/concepts', ['datasources'])).not.toHaveBeenCalled()
    })
  })
})
