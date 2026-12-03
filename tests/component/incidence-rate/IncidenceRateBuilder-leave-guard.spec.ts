import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import type { VueWrapper } from '@vue/test-utils'
import { createRouter, createMemoryHistory, type Router } from 'vue-router'
import IncidenceRateBuilder from '@/components/incidence-rate/IncidenceRateBuilder.vue'
import { useIncidenceRateStore } from '@/stores/incidence-rate'
import { tr } from '../../helpers/i18n-mock'
import { vuetify, pristinePinia } from './_test-helpers'

vi.mock('@/composables/useI18n', async () => {
  const { mockUseI18n } = await import('../../helpers/i18n-mock')
  return mockUseI18n
})

vi.mock('@/composables/useIncidenceRateBuilder', async () => {
  const { ref } = await import('vue')
  return { useIncidenceRateBuilder: () => ({ save: vi.fn(), feedback: ref(null) }) }
})

vi.mock('@/composables/usePermissions', () => ({
  usePermissions: () => ({ hasPermission: () => true }),
}))

vi.mock('@/composables/useEntityAccess', async () => {
  const { ref } = await import('vue')
  return { useEntityAccess: () => ({ canWrite: ref(true) }) }
})

vi.mock('@/services/incidence-rate.service', () => ({
  getIncidenceRateReport: vi.fn().mockResolvedValue({ success: true, data: null }),
  listIncidenceRateInfo: vi.fn().mockResolvedValue({ success: true, data: [] }),
  generateIncidenceRate: vi.fn(),
  cancelIncidenceRateGeneration: vi.fn(),
  exportIncidenceRate: vi.fn(),
  importIncidenceRate: vi.fn(),
  assignIncidenceRateTag: vi.fn(),
  unassignIncidenceRateTag: vi.fn(),
}))

const stubs = {
  IncidenceRateWorkbench: true,
  TagSelectionDialog: true,
  EntityAccessDialog: true,
  IncidenceRateVersionsPanel: true,
  ConceptSetEditor: true,
  ConceptSetsListDialog: true,
  AtlasSnackbar: true,
  AtlasDialog: {
    name: 'AtlasDialog',
    props: ['modelValue', 'title', 'eyebrow'],
    emits: ['close'],
    template: '<div v-if="modelValue" data-testid="atlas-dialog"><slot /><slot name="actions" /></div>',
  },
}

async function mountInRoute(): Promise<{ wrapper: VueWrapper; router: Router }> {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/analysis/incidence-rates', component: { template: '<div data-testid="ir-list" />' } },
      { path: '/incidence-rates/:id', component: IncidenceRateBuilder },
    ],
  })
  await router.push('/incidence-rates/42')
  await router.isReady()

  const store = useIncidenceRateStore()
  store.createNewIR()
  store.currentIR!.id = 42
  store.markClean()

  const wrapper = mount({ template: '<router-view />' }, { global: { plugins: [vuetify, router], stubs } })
  await flushPromises()
  return { wrapper, router }
}

async function settleNavigation() {
  await flushPromises()
  await new Promise<void>(resolve => setTimeout(resolve, 0))
  await flushPromises()
}

function dialogButton(wrapper: VueWrapper, label: string) {
  const button = wrapper
    .get('[data-testid="atlas-dialog"]')
    .findAll('button')
    .find(b => b.text() === label)
  if (!button) throw new Error(`no dialog button ${label}`)
  return button
}

describe('IncidenceRateBuilder leave guard', () => {
  let mounted: { wrapper: VueWrapper; router: Router } | null = null

  beforeEach(() => {
    pristinePinia()
  })

  afterEach(() => {
    mounted?.wrapper.unmount()
    mounted = null
  })

  it('leaves without asking when nothing changed', async () => {
    mounted = await mountInRoute()
    await mounted.router.push('/analysis/incidence-rates')
    await settleNavigation()

    expect(mounted.router.currentRoute.value.path).toBe('/analysis/incidence-rates')
    expect(mounted.wrapper.find('[data-testid="atlas-dialog"]').exists()).toBe(false)
  })

  it('asks before leaving with unsaved changes and stays on Cancel', async () => {
    mounted = await mountInRoute()
    useIncidenceRateStore().updateMeta({ name: 'Edited' })

    await mounted.router.push('/analysis/incidence-rates')
    await settleNavigation()

    expect(mounted.router.currentRoute.value.path).toBe('/incidence-rates/42')
    expect(mounted.wrapper.find('[data-testid="atlas-dialog"]').text()).toContain(tr('common.unsavedWarning'))

    await dialogButton(mounted.wrapper, tr('common.cancel')).trigger('click')
    await settleNavigation()

    expect(mounted.router.currentRoute.value.path).toBe('/incidence-rates/42')
    expect(mounted.wrapper.find('[data-testid="atlas-dialog"]').exists()).toBe(false)
  })

  it('leaves after the user discards the unsaved changes', async () => {
    mounted = await mountInRoute()
    useIncidenceRateStore().updateMeta({ name: 'Edited' })

    await mounted.router.push('/analysis/incidence-rates')
    await settleNavigation()
    await dialogButton(mounted.wrapper, tr('common.discard')).trigger('click')
    await settleNavigation()

    expect(mounted.router.currentRoute.value.path).toBe('/analysis/incidence-rates')
  })
})
