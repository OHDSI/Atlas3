import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { effectScope, type EffectScope } from 'vue'
import { useFeatureAnalyses } from '@/composables/useFeatureAnalyses'
import { useFeatureAnalysesStore } from '@/stores/feature-analyses'
import { listFeatureAnalyses } from '@/services/feature-analysis.service'
import { success } from '@/types/api'
import type { FeatureAnalysisListItem } from '@/models/feature-analysis.types'

const push = vi.fn()
vi.mock('vue-router', () => ({
  useRoute: () => ({ query: { page: '2', perPage: '2' } }),
  useRouter: () => ({ push }),
}))
vi.mock('@/services/feature-analysis.service', () => ({ listFeatureAnalyses: vi.fn() }))

const analyses: FeatureAnalysisListItem[] = [
  { id: 1, name: 'Age', type: 'PRESET' },
  { id: 2, name: 'Visit count', type: 'CRITERIA_SET' },
  { id: 3, name: 'Visit duration', type: 'CUSTOM_FE' },
  { id: 4, name: 'Drug exposure', type: 'CRITERIA_SET' },
  { id: 5, name: 'Visit cost', type: 'CUSTOM_FE' },
]

describe('useFeatureAnalyses', () => {
  let scope: EffectScope

  beforeEach(() => {
    setActivePinia(createPinia())
    scope = effectScope()
    push.mockClear()
    vi.useFakeTimers()
  })

  afterEach(() => {
    scope.stop()
    vi.useRealTimers()
  })

  it('paginates filtered results but keeps type counts for the full library', async () => {
    const list = scope.run(useFeatureAnalyses)!
    expect(list.byType.value).toEqual({ PRESET: 0, CRITERIA_SET: 0, CUSTOM_FE: 0 })
    vi.mocked(listFeatureAnalyses).mockResolvedValueOnce(success(analyses))
    await list.refresh()
    expect(list.rangeDisplay.value).toBe('3-4 of 5')
    expect(list.paginatedFeatureAnalyses.value.map(item => item.id)).toEqual([3, 4])

    list.setFilter('drug')
    list.setFilter('visit')
    await vi.advanceTimersByTimeAsync(299)
    expect(list.totalItems.value).toBe(5)
    await vi.advanceTimersByTimeAsync(1)
    expect(list.filteredFeatureAnalyses.value.map(item => item.id)).toEqual([2, 3, 5])
    expect(list.paginatedFeatureAnalyses.value.map(item => item.id)).toEqual([5])
    expect(list.rangeDisplay.value).toBe('3-3 of 3')
    expect(list.byType.value).toEqual({ PRESET: 1, CRITERIA_SET: 2, CUSTOM_FE: 2 })
    expect(push).not.toHaveBeenCalled()
  })

  it('returns to the first page when the filter leaves only one row', async () => {
    useFeatureAnalysesStore().featureAnalyses = analyses
    const list = scope.run(useFeatureAnalyses)!
    list.setFilter('duration')
    await vi.advanceTimersByTimeAsync(300)
    expect(list.page.value).toBe(1)
    expect(push).toHaveBeenCalledWith({ query: { page: '1', perPage: '2' } })
    expect(list.paginatedFeatureAnalyses.value).toEqual([analyses[2]])
    expect(list.canGoNext.value).toBe(false)
    list.setFilter('missing')
    await vi.advanceTimersByTimeAsync(300)
    expect(list.paginatedFeatureAnalyses.value).toEqual([])
    expect(list.isEmpty.value).toBe(false)
  })
})
