import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { mount, type VueWrapper } from '@vue/test-utils'
import { computed, ref, nextTick } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { createVuetify } from 'vuetify'
import * as components from 'vuetify/components'
import * as directives from 'vuetify/directives'
import JobsSection from '@/components/config/JobsSection.vue'
import { AtlasDataTable, AtlasFacetFilterBar, AtlasSwitch } from '@/components/ui'
import { useAuthStore } from '@/stores/auth'
import { getJobEntityRoute, type Job } from '@/models/jobs.types'

const vuetify = createVuetify({ components, directives })

vi.mock('@/composables/useI18n', async () => {
  const { mockUseI18n } = await import('../../../helpers/i18n-mock')
  return mockUseI18n
})

function makeJob(overrides: Partial<Job> = {}): Job {
  return {
    id: 1,
    executionId: 1,
    type: 'generateCohort',
    name: 'Job',
    status: 'COMPLETED',
    author: 'alice',
    startTime: null,
    endTime: null,
    duration: null,
    entityId: null,
    sourceKey: null,
    exitMessage: null,
    ...overrides,
  }
}

const jobs = ref<Job[]>([])
const isLoading = ref(false)
const error = ref<string | null>(null)
const pollingEnabled = ref(false)
const lastFetched = ref<Date | null>(null)
const setFilter = vi.fn()
const navigateToJobEntity = vi.fn()
const refresh = vi.fn().mockResolvedValue(undefined)
const stopPolling = vi.fn()

vi.mock('@/composables/useJobs', () => ({
  useJobs: () => ({
    filteredJobs: computed(() => jobs.value),
    isLoading,
    error,
    pollingEnabled,
    statusFilter: computed(() => 'all'),
    lastFetched,
    runningJobsCount: computed(() => jobs.value.filter(job => job.status === 'STARTED').length),
    totalJobsCount: computed(() => jobs.value.length),
    hasJobs: computed(() => jobs.value.length > 0),
    getStatusDisplay: () => ({ label: 'Completed', color: 'green', icon: 'mdi-check-circle' }),
    getTypeLabel: () => 'Cohort Generation',
    getTypeIcon: () => 'mdi-account-group',
    formatJobDuration: () => '-',
    formatDate: () => '-',
    navigateToJobEntity,
    canNavigateToEntity: (job: Job) => getJobEntityRoute(job) !== null,
    refresh,
    setFilter,
    togglePolling: () => { pollingEnabled.value = !pollingEnabled.value },
    stopPolling,
  }),
}))

function tableIds(wrapper: VueWrapper): number[] {
  const items = wrapper.findComponent(AtlasDataTable).props('items') as Job[]
  return items.map(j => j.id)
}

describe('JobsSection filtering', () => {
  let wrapper: VueWrapper

  beforeEach(() => {
    vi.clearAllMocks()
    isLoading.value = false
    error.value = null
    pollingEnabled.value = false
    lastFetched.value = null
    setActivePinia(createPinia())
    jobs.value = [
      makeJob({ id: 1, executionId: 11, name: 'Diabetes cohort', author: 'alice' }),
      makeJob({ id: 2, executionId: 12, name: 'Asthma cohort', author: 'bob' }),
      makeJob({ id: 3, executionId: 13, name: 'Heart failure', author: 'alice' }),
    ]
  })

  afterEach(() => {
    wrapper?.unmount()
  })

  function mountSection() {
    wrapper = mount(JobsSection, { global: { plugins: [vuetify] } })
    return wrapper
  }

  it('distinguishes loading, retryable failure and an empty result', async () => {
    jobs.value = []
    isLoading.value = true
    mountSection()
    expect(refresh).toHaveBeenCalledOnce()
    expect(wrapper.findComponent({ name: 'AtlasProgressCircular' }).exists()).toBe(true)
    isLoading.value = false
    error.value = 'Could not load jobs'
    await nextTick()
    const alert = wrapper.getComponent({ name: 'AtlasAlert' })
    expect(alert.text()).toContain('Could not load jobs')
    await alert.get('button').trigger('click')
    expect(refresh).toHaveBeenCalledTimes(2)
    error.value = null
    await nextTick()
    expect(wrapper.text()).toContain('No Jobs Found')
    expect(wrapper.findComponent(AtlasDataTable).exists()).toBe(false)
  })

  it('shows the running count and routes the status selection to the jobs store', async () => {
    jobs.value = [makeJob({ status: 'STARTED' })]
    mountSection()
    const running = wrapper.get('.v-btn-toggle').findAll('button')[1]!
    expect(running.get('.v-chip').text()).toBe('1')
    await running.trigger('click')
    expect(setFilter).toHaveBeenCalledWith('running')
  })

  it('toggles automatic refresh, allows manual refresh and stops polling on unmount', async () => {
    lastFetched.value = new Date()
    mountSection()
    expect(wrapper.text()).toContain('Last updated')
    await wrapper.get('.mdi-sync-off').trigger('click')
    expect(wrapper.text()).toContain('Auto-refresh on')
    await wrapper.get('.mdi-refresh').trigger('click')
    expect(refresh).toHaveBeenCalledTimes(2)
    wrapper.unmount()
    expect(stopPolling).toHaveBeenCalledOnce()
  })

  it('links only jobs with a source entity and marks missing authors', async () => {
    const cohort = makeJob({ entityId: 42, name: 'Cohort run', author: '' })
    jobs.value = [cohort, makeJob({ id: 2, executionId: 2, name: 'Background task' })]
    mountSection()
    const links = wrapper.findAll('tbody a')
    expect(links).toHaveLength(1)
    expect(links[0]!.text()).toBe('Cohort run')
    expect(wrapper.get('tbody .text-disabled').text()).toBe('-')
    await links[0]!.trigger('click')
    expect(navigateToJobEntity).toHaveBeenCalledWith(cohort)
  })

  it('narrows the table by free text', async () => {
    mountSection()
    expect(tableIds(wrapper)).toEqual([1, 2, 3])

    wrapper.findComponent(AtlasFacetFilterBar).vm.$emit('update:resultFilter', 'failure')
    await nextTick()
    expect(tableIds(wrapper)).toEqual([3])
  })

  it('filters by author facet', async () => {
    mountSection()
    wrapper
      .findComponent(AtlasFacetFilterBar)
      .vm.$emit('update:facet', { key: 'author', values: ['bob'] })
    await nextTick()
    expect(tableIds(wrapper)).toEqual([2])
    const bar = wrapper.getComponent(AtlasFacetFilterBar)
    const label = bar.props('facetLabel')!
    expect(label('author')).toBe('Author')
    expect(label('type')).toBe('Type')
    bar.vm.$emit('clear')
    await nextTick()
    expect(tableIds(wrapper)).toEqual([1, 2, 3])
  })

  it('shows only the signed-in user\'s jobs when "My jobs" is on', async () => {
    useAuthStore().user = { login: 'alice' } as never
    mountSection()

    const toggle = wrapper.findComponent(AtlasSwitch)
    expect(toggle.exists()).toBe(true)

    toggle.vm.$emit('update:modelValue', true)
    await nextTick()
    expect(tableIds(wrapper)).toEqual([1, 3])
    expect(wrapper.findComponent(AtlasSwitch).props('modelValue')).toBe(true)

    wrapper.findComponent(AtlasSwitch).vm.$emit('update:modelValue', false)
    await nextTick()
    expect(tableIds(wrapper)).toEqual([1, 2, 3])
  })

  it('hides the "My jobs" toggle when nobody is signed in', () => {
    mountSection()
    expect(wrapper.findComponent(AtlasSwitch).exists()).toBe(false)
  })
})
