import { describe, expect, it, vi } from 'vitest'
import { nextTick, reactive, ref } from 'vue'
import { mountComponent } from '../../../../helpers/component-wrapper'
import WindowCriteria from '@/components/circe/criteria/WindowCriteria.vue'
import type { WindowPresetOption } from '@/components/circe/criteria/window-utils'
import type { WindowedCriteria } from '@/models/circe-types'

vi.mock('@/composables/useI18n', async () => {
  const { mockUseI18n } = await import('../../../../helpers/i18n-mock')
  return mockUseI18n
})

function mountEditor(initial: WindowedCriteria = {}) {
  const criteria = reactive(initial)
  const conceptSets = [{ id: 7, name: 'Antibiotics' }]
  const wrapper = mountComponent(WindowCriteria, {
    props: { criteria, conceptSets },
    stubs: {
      CriteriaRenderer: true,
      AtlasMenu: {
        props: ['modelValue'],
        emits: ['update:modelValue'],
        template: `<div>
          <slot name="activator" :props="{ onClick: () => $emit('update:modelValue', !modelValue) }" />
          <slot v-if="modelValue" />
        </div>`,
      },
    },
  })
  return { criteria, wrapper, conceptSets }
}

describe('WindowCriteria', () => {
  it('preserves existing criteria and forwards concept set actions to the parent', () => {
    const { wrapper, criteria, conceptSets } = mountEditor({ Criteria: { DrugExposure: {} } })
    const renderer = wrapper.getComponent({ name: 'CriteriaRenderer' })
    expect(renderer.props('criteria')).toEqual({ DrugExposure: {} })
    expect(renderer.props('conceptSets')).toEqual(conceptSets)
    const target = { targetRef: ref(7) }
    renderer.vm.$emit('select-concept-set', target)
    renderer.vm.$emit('edit-concept-set', target)
    renderer.vm.$emit('clear-concept-set')
    expect(wrapper.emitted('select-concept-set')?.[0][0]).toBe(target)
    expect(wrapper.emitted('edit-concept-set')?.[0][0]).toBe(target)
    expect(wrapper.emitted('clear-concept-set')).toEqual([[]])
    expect(criteria.Criteria).toEqual({ DrugExposure: {} })
  })

  it('defaults to a condition and toggles visit and observation restrictions independently', async () => {
    const { wrapper, criteria } = mountEditor()
    expect(criteria.Criteria).toHaveProperty('ConditionOccurrence')
    const [visit, observation] = wrapper.findAll('.window-criteria-editor__flags .v-chip')
    await visit.trigger('click')
    expect(criteria.RestrictVisit).toBe(true)
    expect(criteria.IgnoreObservationPeriod).toBeUndefined()
    await observation.trigger('click')
    await visit.trigger('click')
    expect(criteria).toMatchObject({ RestrictVisit: false, IgnoreObservationPeriod: true })
    await observation.trigger('click')
    expect(criteria.IgnoreObservationPeriod).toBe(false)
  })

  it('adds and removes a second window without losing the first', async () => {
    const { wrapper, criteria } = mountEditor()
    const chip = wrapper.get('.window-criteria-editor__window-chip')
    await chip.trigger('click')
    const start = criteria.StartWindow
    expect(start).toMatchObject({ Start: { Days: null, Coeff: -1 }, End: { Days: null, Coeff: 1 } })
    const summary = chip.text()
    const add = wrapper.get('.v-card-actions button')
    // A second click before Vue hides the button should preserve the same window.
    const firstClick = add.trigger('click')
    const end = criteria.EndWindow
    await Promise.all([firstClick, add.trigger('click')])
    expect(criteria.EndWindow).toBe(end)
    expect(criteria.EndWindow).toEqual(start)
    expect(criteria.EndWindow).not.toBe(start)
    expect(wrapper.findAll('.window-editor')).toHaveLength(2)
    expect(chip.text()).not.toBe(summary)
    await wrapper.get('.mdi-delete').trigger('click')
    expect(criteria.EndWindow).toBeUndefined()
    expect(criteria.StartWindow).toBe(start)
    expect(chip.text()).toBe(summary)
    await wrapper.findAll('.v-card-actions button')[1].trigger('click')
    expect(wrapper.find('.window-criteria-editor__window-menu').exists()).toBe(false)
  })

  it('isolates edits from reusable overlap presets and drops the end window for a baseline', async () => {
    const { wrapper, criteria } = mountEditor()
    await wrapper.get('.window-criteria-editor__window-chip').trigger('click')
    const select = wrapper.getComponent({ name: 'AtlasSelect' })
    const items = select.props('items') as WindowPresetOption[]
    const overlap = items.find(item => item.value.endWindow)!.value
    select.vm.$emit('update:modelValue', overlap)
    await nextTick()
    expect(criteria.StartWindow?.UseEventEnd).toBe(true)
    expect(criteria.EndWindow?.UseIndexEnd).toBe(true)
    criteria.StartWindow!.Start!.Days = 12
    criteria.EndWindow!.End!.Days = 15
    select.vm.$emit('update:modelValue', null)
    expect(criteria.StartWindow?.Start?.Days).toBe(12)
    expect(criteria.EndWindow?.End?.Days).toBe(15)
    select.vm.$emit('update:modelValue', overlap)
    expect(criteria.StartWindow?.Start?.Days).toBe(0)
    expect(criteria.EndWindow?.End?.Days).toBe(0)
    select.vm.$emit('update:modelValue', items[0].value)
    await nextTick()
    expect(criteria.StartWindow?.Start).toEqual({ Days: 30, Coeff: -1 })
    expect(criteria.EndWindow).toBeUndefined()
    expect(wrapper.findAll('.window-editor')).toHaveLength(1)
  })
})
