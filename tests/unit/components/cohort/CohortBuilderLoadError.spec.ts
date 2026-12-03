import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createVuetify } from 'vuetify'
import * as components from 'vuetify/components'
import * as directives from 'vuetify/directives'
import { createRouter, createMemoryHistory } from 'vue-router'

vi.mock('@/composables/useI18n', async () => {
  const { mockUseI18n } = await import('../../../helpers/i18n-mock')
  return mockUseI18n
})

vi.mock('@/services/cohort-definition.service', () => ({
  availableCohortName: vi.fn(async (name: string) => name),
  getCohortDefinition: vi.fn().mockResolvedValue({ success: false, error: { status: 404 } }),
  saveCohortDefinition: vi
    .fn()
    .mockResolvedValue({ success: true, data: { id: 99, name: 'Draft cohort' } }),
  assignTagToCohort: vi.fn().mockResolvedValue({ success: true, data: undefined }),
  unassignTagFromCohort: vi.fn().mockResolvedValue({ success: true, data: undefined }),
}))

vi.mock('@/services/source.service', () => ({
  fetchCDMSources: vi.fn().mockResolvedValue({ success: true, data: [] }),
}))

vi.mock('@/services/concept-set.service', () => ({
  getConceptSetById: vi.fn().mockResolvedValue(null),
  getAllConceptSets: vi.fn().mockResolvedValue([]),
}))

vi.mock('@/services/cohort-definition-versions.service', () => ({
  getVersions: vi.fn().mockResolvedValue([]),
  getVersion: vi.fn().mockResolvedValue(null),
  updateVersion: vi.fn().mockResolvedValue(null),
  copyVersion: vi.fn().mockResolvedValue(null),
}))

// Permissions are the *other* half of the save gate. Grant everything so the
// tests below isolate the design-completeness half.
vi.mock('@/composables/usePermissions', () => ({
  usePermissions: () => ({
    hasPermission: () => true,
    hasAnyPermission: () => true,
    hasAllPermissions: () => true,
    cacheHitRate: { value: 1 },
    clearCache: () => {},
  }),
}))

vi.mock('@/composables/useEntityAccess', async () => {
  const { computed } = await import('vue')
  return {
    useEntityAccess: () => ({
      canRead: computed(() => true),
      canWrite: computed(() => true),
      canDelete: computed(() => true),
    }),
    useSourceAccess: () => ({
      canRead: computed(() => true),
      canWrite: computed(() => true),
    }),
    useSourceAccessFor: () => ({
      canRead: () => true,
      canWrite: () => true,
    }),
  }
})

import CohortBuilder from '@/components/cohort/CohortBuilder.vue'
import { getCohortDefinition } from '@/services/cohort-definition.service'
import { tr } from '../../../helpers/i18n-mock'

const vuetify = createVuetify({ components, directives })

global.ResizeObserver = class ResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

const childStubs = {
  ConceptSetSelectionDialog: true,
  ConceptSearchDialog: true,
  ConceptSetEditor: true,
  InclusionCriteriaPanel: true,
  ExitCriteriaPanel: true,
  CensorWindowEditor: true,
  GroupCriteriaUI: true,
  CohortGenerationSection: true,
  VersionsTabContent: true,
  CohortBreadcrumb: true,
  CohortToolbarActions: true,
  CohortToolbarStatus: true,
  ConceptSetsListDialog: true,
  ValidationMessagesDialog: true,
  CohortJsonDialog: true,
  TagSelectionDialog: true,
  'router-link': true,
} as const

describe('CohortBuilder load failures', () => {
  let router: ReturnType<typeof createRouter>

  beforeEach(async () => {
    setActivePinia(createPinia())
    router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/', component: { template: '<div>Home</div>' } },
        { path: '/cohorts', component: { template: '<div>Cohorts</div>' } },
        { path: '/cohorts/:id?', component: { template: '<div>Cohort</div>' } },
      ],
    })
    await router.push('/cohorts/999999')
    vi.clearAllMocks()
  })

  const createWrapper = async () => {
    const wrapper = mount(CohortBuilder, {
      props: { id: '999999' },
      global: { plugins: [vuetify, router], stubs: childStubs },
    })
    await flushPromises()
    return wrapper
  }

  const buttonLabels = (wrapper: Awaited<ReturnType<typeof createWrapper>>) =>
    wrapper.find('.cohort-builder__load-error').findAll('button').map(b => b.text())

  it('shows a not-found state without Retry when the cohort does not exist', async () => {
    vi.mocked(getCohortDefinition).mockResolvedValue({
      success: false,
      error: { status: 404, message: 'There is no cohort definition with id = 999999.' },
    } as never)

    const wrapper = await createWrapper()

    const alert = wrapper.find('.cohort-builder__load-error')
    expect(buttonLabels(wrapper)).not.toContain(tr('common.retry'))
    expect(alert.text()).not.toContain(tr('components.cohortBuilder.loadError'))
    expect(alert.text()).toContain(tr('components.cohortBuilder.notFound', { id: '999999' }))

    const back = alert.findAll('button').find(b => b.text() === tr('components.cohortBuilder.backToCohorts'))
    const push = vi.spyOn(router, 'push')
    await back?.trigger('click')
    expect(push).toHaveBeenCalledWith('/cohorts')
  })

  it('keeps the generic error with Retry for other failures', async () => {
    vi.mocked(getCohortDefinition).mockResolvedValue({
      success: false,
      error: { status: 500, message: 'boom' },
    } as never)

    const wrapper = await createWrapper()

    expect(wrapper.find('.cohort-builder__load-error').text()).toContain(
      tr('components.cohortBuilder.loadError')
    )
    expect(buttonLabels(wrapper)).toContain(tr('common.retry'))
  })
})
