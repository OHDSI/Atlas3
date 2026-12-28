import { describe, it, expect, vi, beforeEach } from 'vitest'
import { nextTick, reactive, ref } from 'vue'
import { InlineAtlasMenuStub, mountComponent } from '../../../../helpers/component-wrapper'
import { removeActiveAttribute, selectMenuItem } from './criteria-editor-test-helpers'

import CustomEra from '@/components/circe/criteria/CustomEra.vue'

vi.mock('@/composables/useI18n', async () => {
  const { mockUseI18n } = await import('../../../../helpers/i18n-mock')
  return mockUseI18n
})

type CustomEraModel = Record<string, any>

function mountCustomEraEditor(stubRenderer = false) {
  const criteria = reactive({}) as { CustomEra?: CustomEraModel }
  const wrapper = mountComponent(CustomEra, {
    props: {
      criteria,
      conceptSets: [{ id: 42, name: 'Custom era concept set' }],
    },
    stubs: { AtlasMenu: InlineAtlasMenuStub, CriteriaRenderer: stubRenderer },
  })

  return { wrapper, criteria }
}

async function openMenu(wrapper: ReturnType<typeof mountCustomEraEditor>['wrapper'], selector: string) {
  await wrapper.get(selector).trigger('click')
  await nextTick()
}

describe('CustomEra', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('resets the gap to zero when the day count is cleared', async () => {
    const { wrapper, criteria } = mountCustomEraEditor()
    await wrapper.get('.custom-era-editor__gap-days-chip').trigger('click')
    const input = wrapper.get('.custom-era-editor__gap-days-popover input')
    await input.setValue('14')
    expect(criteria.CustomEra?.GapDays).toBe(14)
    await input.setValue('')
    expect(criteria.CustomEra?.GapDays).toBe(0)
    expect(wrapper.get('.custom-era-editor__gap-days-chip').text()).toContain('0 days')
  })

  it('removes only the chosen criterion and emits remove only for the whole era', async () => {
    const { wrapper, criteria } = mountCustomEraEditor(true)
    criteria.CustomEra = { CriteriaList: [{ ConditionEra: {} }, { DrugEra: {} }] }
    await nextTick()
    wrapper.findAllComponents({ name: 'CriteriaRenderer' })[1].vm.$emit('remove')
    await nextTick()
    expect(criteria.CustomEra.CriteriaList).toEqual([{ ConditionEra: {} }])
    expect(wrapper.emitted('remove')).toBeUndefined()
    await wrapper.get('.custom-era-editor__header button.v-btn--variant-text').trigger('click')
    expect(wrapper.emitted('remove')).toEqual([[]])
  })

  it('ignores a pending removal after the parent resets the criteria list', async () => {
    const { wrapper, criteria } = mountCustomEraEditor(true)
    criteria.CustomEra = { CriteriaList: [{ ConditionEra: {} }] }
    await nextTick()
    const child = wrapper.getComponent({ name: 'CriteriaRenderer' })
    criteria.CustomEra = { GapDays: 3 }
    child.vm.$emit('remove')
    await nextTick()
    expect(criteria.CustomEra).toEqual({ GapDays: 3 })
    expect(wrapper.findComponent({ name: 'CriteriaRenderer' }).exists()).toBe(false)
  })

  it.each(['CriteriaRenderer', 'CriteriaAttributes'])(
    'preserves concept set actions from %s',
    async name => {
      const { wrapper, criteria } = mountCustomEraEditor(true)
      criteria.CustomEra = { CriteriaList: [{ DrugEra: {} }] }
      await nextTick()
      const child = wrapper.getComponent({ name })
      const target = { targetRef: ref<number>() }
      child.vm.$emit('select-concept-set', target)
      expect(wrapper.emitted('select-concept-set')?.[0][0]).toBe(target)
      target.targetRef.value = 42
      child.vm.$emit('edit-concept-set', target)
      expect(wrapper.emitted('edit-concept-set')?.[0][0]).toBe(target)
      child.vm.$emit('clear-concept-set')
      expect(wrapper.emitted('clear-concept-set')).toEqual([[]])
    }
  )

  it('renders the fixed criteria-list and gap-days sections', async () => {
    const { wrapper } = mountCustomEraEditor()

    expect(wrapper.get('.custom-era-editor__section-title').text()).toContain('Criteria List')
    expect(wrapper.get('.custom-era-editor__gap-days-chip').text()).toContain('0 days')
    expect(wrapper.text()).toContain('a custom era using')
    expect(wrapper.text()).toContain('gap of:')
    expect(wrapper.text()).toContain('Additional Attributes')
    expect(wrapper.text()).toContain('Date Adjustment')
    expect(wrapper.text()).toContain('Start Date')
    expect(wrapper.text()).toContain('End Date')
    expect(wrapper.text()).toContain('Nested Criteria')
  })

  it('adds nested criteria and optional attributes separately', async () => {
    const { wrapper, criteria } = mountCustomEraEditor()

    await openMenu(wrapper, '.custom-era-editor__add-criteria-button')
    await selectMenuItem(wrapper, 'Condition Era')

    expect(criteria.CustomEra?.CriteriaList).toHaveLength(1)

    await openMenu(wrapper, '.custom-era-editor__add-attribute-button')
    await selectMenuItem(wrapper, 'First Era')

    expect(criteria.CustomEra?.First).toBe(true)
    expect(wrapper.text()).toContain('First Era')

    await removeActiveAttribute(wrapper)
    expect(criteria.CustomEra?.First).toBeUndefined()

    await openMenu(wrapper, '.custom-era-editor__add-attribute-button')
    await selectMenuItem(wrapper, 'Date Adjustment')
    expect(wrapper.findComponent({ name: 'DateAdjustment' }).exists()).toBe(true)

    await openMenu(wrapper, '.custom-era-editor__add-attribute-button')
    await selectMenuItem(wrapper, 'Nested Criteria')
    expect(wrapper.findComponent({ name: 'CriteriaGroup' }).exists()).toBe(true)

    await wrapper.get('.custom-era-editor__gap-days-chip').trigger('click')
    await nextTick()

    const gapDaysInput = wrapper.get('.custom-era-editor__gap-days-popover input')
    await gapDaysInput.setValue('7')
    await nextTick()
    expect(criteria.CustomEra?.GapDays).toBe(7)
    expect(wrapper.get('.custom-era-editor__gap-days-chip').text()).toContain('7 days')
  })

  it('renders optional start and end date attributes when present', async () => {
    const { wrapper, criteria } = mountCustomEraEditor()

    criteria.CustomEra = {
      StartDate: { Value: '2020-01-01', Op: 'gte', Extent: undefined },
      EndDate: { Value: '2020-12-31', Op: 'lte', Extent: undefined },
    }

    await nextTick()

    expect(wrapper.text()).toContain('Start Date')
    expect(wrapper.text()).toContain('End Date')
    expect(wrapper.findAllComponents({ name: 'DateRange' })).toHaveLength(2)
  })

  it('adds and removes CustomEra Age at Start', async () => {
    const { wrapper, criteria } = mountCustomEraEditor()

    await openMenu(wrapper, '.custom-era-editor__add-attribute-button')
    await selectMenuItem(wrapper, 'Age at Start')

    expect(criteria.CustomEra?.AgeAtStart).toStrictEqual({ Value: undefined, Op: 'gte', Extent: undefined })

    await removeActiveAttribute(wrapper)
    expect(criteria.CustomEra?.AgeAtStart).toBeUndefined()
  })

  it('adds and removes CustomEra Gender Concept Set', async () => {
    const { wrapper, criteria } = mountCustomEraEditor()

    await openMenu(wrapper, '.custom-era-editor__add-attribute-button')
    await selectMenuItem(wrapper, 'Gender Concept Set')

    expect(criteria.CustomEra?.GenderCS).toStrictEqual({ CodesetId: undefined, IsExclusion: false })

    await removeActiveAttribute(wrapper)
    expect(criteria.CustomEra?.GenderCS).toBeUndefined()
  })

  it('adds and removes CustomEra Duration', async () => {
    const { wrapper, criteria } = mountCustomEraEditor()

    await openMenu(wrapper, '.custom-era-editor__add-attribute-button')
    await selectMenuItem(wrapper, 'Duration')

    expect(criteria.CustomEra?.Duration).toStrictEqual({ Value: undefined, Op: 'gte', Extent: undefined })

    await removeActiveAttribute(wrapper)
    expect(criteria.CustomEra?.Duration).toBeUndefined()
  })

  it('adds and removes CustomEra Start Date', async () => {
    const { wrapper, criteria } = mountCustomEraEditor()

    await openMenu(wrapper, '.custom-era-editor__add-attribute-button')
    await selectMenuItem(wrapper, 'Start Date')

    expect(criteria.CustomEra?.StartDate).toStrictEqual({ Value: '', Op: 'gte', Extent: undefined })

    await removeActiveAttribute(wrapper)
    expect(criteria.CustomEra?.StartDate).toBeUndefined()
  })

  it('adds and removes CustomEra End Date', async () => {
    const { wrapper, criteria } = mountCustomEraEditor()

    await openMenu(wrapper, '.custom-era-editor__add-attribute-button')
    await selectMenuItem(wrapper, 'End Date')

    expect(criteria.CustomEra?.EndDate).toStrictEqual({ Value: '', Op: 'lte', Extent: undefined })

    await removeActiveAttribute(wrapper)
    expect(criteria.CustomEra?.EndDate).toBeUndefined()
  })

  it('adds and removes CustomEra Date Adjustment', async () => {
    const { wrapper, criteria } = mountCustomEraEditor()

    await openMenu(wrapper, '.custom-era-editor__add-attribute-button')
    await selectMenuItem(wrapper, 'Date Adjustment')

    expect(criteria.CustomEra?.DateAdjustment).toBeDefined()

    await removeActiveAttribute(wrapper)
    expect(criteria.CustomEra?.DateAdjustment).toBeUndefined()
  })

  it('adds and removes CustomEra nested criteria', async () => {
    const { wrapper, criteria } = mountCustomEraEditor()

    await openMenu(wrapper, '.custom-era-editor__add-attribute-button')
    await selectMenuItem(wrapper, 'Nested Criteria')

    expect(criteria.CustomEra?.CorrelatedCriteria).toBeDefined()

    const criteriaGroup = wrapper.getComponent({ name: 'CriteriaGroup' })
    await criteriaGroup.get('.group-header .v-btn--variant-text').trigger('click')
    await nextTick()

    expect(criteria.CustomEra?.CorrelatedCriteria).toBeUndefined()
  })
})