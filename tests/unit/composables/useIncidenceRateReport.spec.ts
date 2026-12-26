import { describe, it, expect, vi, beforeEach, beforeAll } from 'vitest'
import { ref, nextTick } from 'vue'
import { flushPromises } from '@vue/test-utils'
import { ApiError } from '@/services/api-error'

vi.mock('@/composables/useI18n', async () => (await import('../../helpers/i18n-mock')).mockUseI18n)
vi.mock('@/services/incidence-rate.service', () => ({
  getIncidenceRateReport: vi.fn().mockResolvedValue({
    success: true,
    data: {
      summary: { targetId: 1, outcomeId: 2, totalPersons: 0, cases: 0, timeAtRisk: 0, proportion: 0, rate: 0 },
      stratifyStats: [], treemapData: '{}',
    },
  }),
}))

let webapi: typeof import('@/services/incidence-rate.service')
let useIncidenceRateReport: typeof import('@/composables/useIncidenceRateReport').useIncidenceRateReport

beforeAll(async () => {
  vi.resetModules()
  webapi = await import('@/services/incidence-rate.service')
  ;({ useIncidenceRateReport } = await import('@/composables/useIncidenceRateReport'))
})

beforeEach(() => vi.clearAllMocks())

describe('useIncidenceRateReport', () => {
  it('does not fetch when any input is null', async () => {
    const irId = ref<number | null>(null)
    const sk = ref<string | null>('CCAE')
    const t = ref<number | null>(1)
    const o = ref<number | null>(2)
    useIncidenceRateReport(irId, sk, t, o)
    await nextTick()
    expect(webapi.getIncidenceRateReport).not.toHaveBeenCalled()
  })

  it('fetches when all inputs provided and refetches on change', async () => {
    const irId = ref<number | null>(7)
    const sk = ref<string | null>('CCAE')
    const t = ref<number | null>(1)
    const o = ref<number | null>(2)
    const r = useIncidenceRateReport(irId, sk, t, o)
    await nextTick()
    await flushPromises()
    expect(r.report.value).not.toBeNull()
    o.value = 3
    await nextTick()
    await flushPromises()
    expect(webapi.getIncidenceRateReport).toHaveBeenCalledTimes(2)
  })

  function deferReport() {
    let resolve!: (value: Awaited<ReturnType<typeof webapi.getIncidenceRateReport>>) => void
    let reject!: (error: Error) => void
    vi.mocked(webapi.getIncidenceRateReport).mockReturnValueOnce(new Promise((ok, fail) => {
      resolve = ok
      reject = fail
    }))
    return {
      succeed: (outcomeId: number) => resolve({
        success: true,
        data: {
          summary: { targetId: 1, outcomeId, totalPersons: 5, cases: 0, timeAtRisk: 0, proportion: 0, rate: 0 },
          stratifyStats: [], treemapData: '{}',
        },
      }),
      reject,
    }
  }

  it('ignores an old outcome that finishes after the new one', async () => {
    const first = deferReport()
    const second = deferReport()
    const outcome = ref(2)
    const state = useIncidenceRateReport(ref(7), ref('A'), ref(1), outcome)
    outcome.value = 3
    await nextTick()
    second.succeed(3)
    await flushPromises()
    first.succeed(2)
    await flushPromises()
    expect(state.report.value?.summary.outcomeId).toBe(3)
    expect(state.loading.value).toBe(false)
  })

  it('keeps the next source loading when the previous request fails', async () => {
    const first = deferReport()
    const second = deferReport()
    const source = ref('A')
    const state = useIncidenceRateReport(ref(7), source, ref(1), ref(2))
    source.value = 'B'
    await nextTick()
    first.reject(new Error('Old request'))
    await flushPromises()
    expect(state.error.value).toBeNull()
    expect(state.loading.value).toBe(true)
    second.succeed(2)
    await flushPromises()
    expect(state.report.value?.summary.totalPersons).toBe(5)
    expect(state.loading.value).toBe(false)
  })

  it('discards an in-flight report when the selection is cleared', async () => {
    const pending = deferReport()
    const target = ref<number | null>(1)
    const state = useIncidenceRateReport(ref(7), ref('A'), target, ref(2))
    target.value = null
    await nextTick()
    expect(state.loading.value).toBe(false)
    pending.succeed(2)
    await flushPromises()
    expect(state.report.value).toBeNull()
    expect(state.error.value).toBeNull()
  })

  it('clears the displayed result on failure and recovers on retry', async () => {
    const state = useIncidenceRateReport(ref(7), ref('A'), ref(1), ref(2))
    await flushPromises()
    expect(state.report.value).not.toBeNull()
    const service = vi.mocked(webapi.getIncidenceRateReport)
    service.mockRejectedValueOnce(new Error('Offline'))
    await state.refetch()
    expect(state.error.value).toBe('Offline')
    expect(state.report.value).toBeNull()
    service.mockRejectedValueOnce('Unavailable')
    await state.refetch()
    expect(state.error.value).toBe('Failed to fetch report')
    service.mockResolvedValueOnce({ success: false, error: new ApiError('No results', 404, null) })
    await state.refetch()
    expect(state.error.value).toBe('No results')
    await state.refetch()
    expect(state.error.value).toBeNull()
    expect(state.report.value).not.toBeNull()
  })
})
