/**
 * PluginContainer Tests
 * The container must not report "not found" while plugin registration is
 * still in progress (issue #393).
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { reactive } from 'vue'
import { PluginRegistry } from '@/plugins/core/PluginRegistry'

const route = reactive({ params: { pluginId: 'datasources' } })
let registry: PluginRegistry
let resolveReady: () => void

vi.mock('vue-router', () => ({ useRoute: () => route }))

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

function mountContainer(loading: typeof LoadingStub & { methods?: { fail: () => void } } = LoadingStub) {
  return mount(PluginContainer, {
    global: { stubs: { PluginErrorUI: ErrorStub, PluginLoadingState: loading } },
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
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  beforeEach(() => {
    vi.useFakeTimers()
    registry = new PluginRegistry()
    route.params.pluginId = 'datasources'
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
})
