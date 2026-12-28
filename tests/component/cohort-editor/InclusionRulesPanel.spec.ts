import { beforeEach, describe, expect, it, vi } from 'vitest'
import { shallowMount } from '@vue/test-utils'
import { nextTick, ref } from 'vue'
import { VBtnToggle } from 'vuetify/components'
import InclusionRulesPanel from '@/components/cohort-editor/inclusion-rules/InclusionRulesPanel.vue'
import InclusionRuleRail from '@/components/cohort-editor/inclusion-rules/InclusionRuleRail.vue'
import InclusionRuleDetail from '@/components/cohort-editor/inclusion-rules/InclusionRuleDetail.vue'
import type { InclusionRule } from '@/models/circe-types'
import type { InclusionStatsResult } from '@/models/trexsql.types'

const cache = {
  isTrexSQLEnabled: ref(true),
  selectedCacheStatus: ref<{ status: string } | null>(null),
  isCacheReady: ref(false),
}
const preview = {
  stats: ref<InclusionStatsResult | null>(null),
  error: ref<string | null>(null),
  isPending: ref(false),
  isInvalidExpression: ref(false),
}

vi.mock('@/composables/useTrexSQLCache', () => ({ useTrexSQLCache: () => cache }))
vi.mock('@/composables/useInclusionStats', () => ({ useInclusionStats: () => preview }))
vi.mock('@/composables/useI18n', async () => (await import('../../helpers/i18n-mock')).mockUseI18n)

function rule(name: string): InclusionRule {
  return { name, expression: { Type: 'ALL', CriteriaList: [] } }
}

function mountPanel(modelValue = [rule('First'), rule('Second'), rule('Third')]) {
  return shallowMount(InclusionRulesPanel, {
    props: { modelValue, conceptSets: [] },
    global: { components: { VBtnToggle } },
  })
}

describe('InclusionRulesPanel', () => {
  beforeEach(() => {
    cache.isTrexSQLEnabled.value = true
    cache.selectedCacheStatus.value = null
    cache.isCacheReady.value = false
    preview.stats.value = null
    preview.error.value = null
    preview.isPending.value = false
    preview.isInvalidExpression.value = false
  })

  it('distinguishes a ready source from a cache that is still loading or stale', async () => {
    const rail = mountPanel().getComponent(InclusionRuleRail)
    expect(rail.props('cacheState')).toBe('unavailable')
    cache.selectedCacheStatus.value = { status: 'building' }
    await nextTick()
    expect(rail.props('cacheState')).toBe('building')
    cache.selectedCacheStatus.value = { status: 'ready' }
    await nextTick()
    expect(rail.props('cacheState')).toBe('unavailable')
    cache.isCacheReady.value = true
    await nextTick()
    expect(rail.props('cacheState')).toBe('ready')
    cache.selectedCacheStatus.value = { status: 'stale' }
    await nextTick()
    expect(rail.props('cacheState')).toBe('stale')
    cache.isTrexSQLEnabled.value = false
    await nextTick()
    expect(rail.props('cacheState')).toBe('unavailable')
  })

  it('passes through a completed preview with zero remaining patients', async () => {
    cache.selectedCacheStatus.value = { status: 'ready' }
    cache.isCacheReady.value = true
    preview.isPending.value = true
    const rail = mountPanel([rule('First')]).getComponent(InclusionRuleRail)
    expect(rail.props()).toMatchObject({ isComputing: true, finalCount: null, ruleCounts: null })
    const ruleCounts = [{ ruleIndex: 0, ruleName: 'First', cumulativeCount: 0 }]
    preview.stats.value = { totalPatientCount: 100, entryEventCount: 17, finalCount: 0, ruleCounts, executionTimeMs: 50 }
    preview.isPending.value = false
    await nextTick()
    expect(rail.props()).toMatchObject({
      isComputing: false, totalDatasetCount: 100, entryEventCount: 17, finalCount: 0, ruleCounts,
    })
  })

  it('reports preview failures but suppresses them while the expression is incomplete', async () => {
    preview.error.value = 'Preview timed out'
    const panel = mountPanel()
    const error = '[data-testid="inclusion-stats-error"]'
    expect(panel.get(error).text()).toBe('Preview timed out')
    preview.isInvalidExpression.value = true
    await nextTick()
    expect(panel.find(error).exists()).toBe(false)
  })

  it('keeps the active rule selected when a later rule moves in front of it', async () => {
    const panel = mountPanel()
    const rail = panel.getComponent(InclusionRuleRail)
    rail.vm.$emit('select', 1)
    rail.vm.$emit('reorder', { fromIndex: 2, toIndex: 0 })
    const reordered = panel.emitted<[InclusionRule[]]>('update:modelValue')![0]![0]
    expect(reordered.map(r => r.name)).toEqual(['Third', 'First', 'Second'])
    await panel.setProps({ modelValue: reordered })
    expect(rail.props('selectedIndex')).toBe(2)
    expect(panel.getComponent(InclusionRuleDetail).props('rule')).toEqual(rule('Second'))
    rail.vm.$emit('reorder', { fromIndex: 3, toIndex: 0 })
    expect(panel.emitted('update:modelValue')).toHaveLength(1)
  })

  it('selects the previous rule after deleting the last and ignores repeated removal once empty', async () => {
    const panel = mountPanel([rule('First'), rule('Second')])
    const rail = panel.getComponent(InclusionRuleRail)
    const detail = panel.getComponent(InclusionRuleDetail)
    rail.vm.$emit('select', 1)
    await nextTick()
    detail.vm.$emit('remove')
    expect(panel.emitted('update:modelValue')).toEqual([[[rule('First')]]])
    await panel.setProps({ modelValue: [rule('First')] })
    expect(rail.props('selectedIndex')).toBe(0)
    expect(detail.props('rule')).toEqual(rule('First'))
    detail.vm.$emit('remove')
    await nextTick()
    expect(detail.props('rule')).toBeNull()
    detail.vm.$emit('remove')
    expect(panel.emitted('update:modelValue')).toEqual([[[rule('First')]], [[]]])
    await panel.setProps({ modelValue: [] })
    expect(panel.find('[data-testid="inclusion-empty-add"]').exists()).toBe(true)
  })
})
