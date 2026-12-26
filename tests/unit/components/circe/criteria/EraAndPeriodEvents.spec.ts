import { describe, expect, it, vi } from 'vitest'
import { nextTick, reactive, ref } from 'vue'
import { InlineAtlasMenuStub, mountComponent } from '../../../../helpers/component-wrapper'
import DoseEra from '@/components/circe/criteria/DoseEra.vue'
import DrugEra from '@/components/circe/criteria/DrugEra.vue'
import ObservationPeriod from '@/components/circe/criteria/ObservationPeriod.vue'
import PayerPlanPeriod from '@/components/circe/criteria/PayerPlanPeriod.vue'
import type { ConceptSetSelectionTarget } from '@/components/circe/criteria/criteria-editor.types'
import type { ConceptSetSelection } from '@/models/circe-types'

vi.mock('@/composables/useI18n', async () => {
  const { mockUseI18n } = await import('../../../../helpers/i18n-mock')
  return mockUseI18n
})

const eras = { DrugEra, DoseEra }
const editors = { ...eras, ObservationPeriod, PayerPlanPeriod }

function mountEditor(component: (typeof editors)[keyof typeof editors]) {
  const criteria = reactive<Partial<Record<keyof typeof eras, ConceptSetSelection>>>({})
  const wrapper = mountComponent(component, {
    props: { criteria, conceptSets: [{ id: 7, name: 'Test Set' }] },
    stubs: { AtlasMenu: InlineAtlasMenuStub },
  })
  return { criteria, wrapper }
}

describe.each(Object.entries(editors))('%s editor', (_, component) => {
  it('requests removal when the delete button is clicked', async () => {
    const { wrapper } = mountEditor(component)
    const remove = wrapper
      .findAllComponents({ name: 'AtlasButton' })
      .find(button => button.props('icon') === 'mdi-delete')
    await remove!.trigger('click')
    expect(wrapper.emitted('remove')).toEqual([[]])
  })

  it('preserves the attribute selection target when forwarding concept set actions', () => {
    const { wrapper } = mountEditor(component)
    const attributes = wrapper.getComponent({ name: 'CriteriaAttributes' })
    const target = { targetRef: ref<number>() }

    attributes.vm.$emit('select-concept-set', target)
    expect(wrapper.emitted('select-concept-set')?.[0][0]).toBe(target)
    target.targetRef.value = 7
    attributes.vm.$emit('edit-concept-set', target)
    expect(wrapper.emitted('edit-concept-set')?.[0][0]).toBe(target)
    attributes.vm.$emit('clear-concept-set')
    expect(wrapper.emitted('clear-concept-set')).toEqual([[]])
  })
})

it.each(['DrugEra', 'DoseEra'] as const)(
  '%s binds header concept set actions to the era',
  async name => {
    const { wrapper, criteria } = mountEditor(eras[name])
    await wrapper.get('[data-testid="concept-set-picker"]').trigger('click')
    const target = wrapper.emitted('select-concept-set')?.[0][0] as ConceptSetSelectionTarget
    target.targetRef.value = 7
    await nextTick()
    expect(criteria[name]?.CodesetId).toBe(7)

    const chip = wrapper.getComponent({ name: 'AtlasChip' })
    expect(chip.text()).toContain('Test Set')
    await chip.trigger('click')
    expect(wrapper.emitted('edit-concept-set')?.[0][0]).toBe(target)

    await chip.get('.v-chip__close').trigger('click')
    await nextTick()
    expect(wrapper.emitted('clear-concept-set')).toEqual([[]])
    expect(criteria[name]?.CodesetId).toBeUndefined()
    expect(wrapper.find('[data-testid="concept-set-picker"]').exists()).toBe(true)
  }
)
