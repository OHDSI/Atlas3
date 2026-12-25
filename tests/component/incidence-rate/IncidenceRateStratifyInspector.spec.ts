import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { vuetify, pristinePinia } from './_test-helpers'
import IncidenceRateStratifyInspector from '@/components/incidence-rate/IncidenceRateStratifyInspector.vue'

vi.mock('@/components/incidence-rate/IncidenceRateStratifyRuleEditor.vue', () => ({
  default: {
    name: 'IncidenceRateStratifyRuleEditor',
    props: ['rule'],
    emits: ['add-concept-set'],
    template: '<div data-testid="stub-editor"><button data-testid="mutate-draft" @click="rule.expression.Type = \'MUTATED\'">mutate</button></div>',
  },
}))

vi.mock('@/components/ui', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/components/ui')>()
  return {
    ...actual,
    AtlasDialog: {
      name: 'AtlasDialog',
      props: ['modelValue'],
      emits: ['update:modelValue', 'close'],
      template: '<div><slot /><slot v-if="modelValue" name="actions" /><button data-testid="ir-strata-inspector-close" @click="$emit(\'update:modelValue\', false)">x</button></div>',
    },
    AtlasSideSheet: {
      name: 'AtlasSideSheet',
      props: ['modelValue', 'ariaLabel'],
      emits: ['update:modelValue'],
      template: '<div><slot /></div>',
    },
  }
})

import type { StratifyRule } from '@/models/incidence-rate.types'

const rule: StratifyRule = { name: 'Age band', description: '', expression: { Type: 'ALL', CriteriaList: [] } }

describe('IncidenceRateStratifyInspector', () => {
  it('renders no sheet without a rule', () => {
    const w = mount(IncidenceRateStratifyInspector, {
      global: { plugins: [pristinePinia(), vuetify] },
      props: { modelValue: true, rule: null, conceptSets: [] },
    })
    expect(w.findComponent({ name: 'AtlasSideSheet' }).exists()).toBe(false)
  })

  it('keeps the draft when dismissal is canceled and forwards added concept sets', async () => {
    const w = mount(IncidenceRateStratifyInspector, {
      global: { plugins: [pristinePinia(), vuetify] },
      props: { modelValue: true, rule: { ...rule, name: '' }, conceptSets: [] },
    })
    const sheet = w.getComponent({ name: 'AtlasSideSheet' })
    const editor = w.getComponent({ name: 'IncidenceRateStratifyRuleEditor' })
    const added = { id: 3, name: 'Drug', expression: { items: [] } }
    editor.vm.$emit('add-concept-set', added)
    expect(w.emitted('add-concept-set')).toEqual([[added]])
    sheet.vm.$emit('update:modelValue', true)
    await w.get('[data-testid="mutate-draft"]').trigger('click')
    const dialog = w.getComponent({ name: 'AtlasDialog' })
    sheet.vm.$emit('update:modelValue', false)
    await w.vm.$nextTick()
    await w.get('[data-testid="ir-strata-keep-editing"]').trigger('click')
    expect(dialog.props('modelValue')).toBe(false)
    sheet.vm.$emit('update:modelValue', false)
    await w.vm.$nextTick()
    expect(dialog.props('modelValue')).toBe(true)
    dialog.vm.$emit('update:modelValue', false)
    await w.vm.$nextTick()
    expect(dialog.props('modelValue')).toBe(false)
    expect(w.emitted('update:modelValue')).toBeUndefined()
    expect(editor.props('rule').expression.Type).toBe('MUTATED')
  })

  it('renders the editor when modelValue=true and rule is provided', () => {
    const w = mount(IncidenceRateStratifyInspector, {
      attachTo: document.body,
      global: {
        plugins: [pristinePinia(), vuetify],

      },
      props: { modelValue: true, rule, conceptSets: [] },
    })
    expect(document.body.querySelector('[data-testid="stub-editor"]')).toBeTruthy()
    w.unmount()
  })

  it('closes an unchanged draft without a discard confirmation', async () => {
    const w = mount(IncidenceRateStratifyInspector, {
      attachTo: document.body,
      global: {
        plugins: [pristinePinia(), vuetify],

      },
      props: { modelValue: true, rule, conceptSets: [] },
    })
    await w.get('[data-testid="ir-strata-cancel"]').trigger('click')
    expect(w.emitted('update:modelValue')).toEqual([[false]])
    expect(w.emitted('apply')).toBeUndefined()
    expect(rule.expression.Type).toBe('ALL')
    w.unmount()
  })

  it('requires confirmation before discarding changed draft criteria', async () => {
    const w = mount(IncidenceRateStratifyInspector, {
      attachTo: document.body,
      global: {
        plugins: [pristinePinia(), vuetify],

      },
      props: { modelValue: true, rule, conceptSets: [] },
    })
    await w.get('[data-testid="mutate-draft"]').trigger('click')
    await w.get('[data-testid="ir-strata-cancel"]').trigger('click')

    expect(w.emitted('update:modelValue')).toBeUndefined()
    expect(w.get('[data-testid="ir-strata-discard"]').exists()).toBe(true)

    await w.get('[data-testid="ir-strata-discard"]').trigger('click')
    expect(w.emitted('update:modelValue')).toEqual([[false]])
    expect(rule.expression.Type).toBe('ALL')
    w.unmount()
  })

  it('emits the edited draft when applied without mutating the supplied rule', async () => {
    const w = mount(IncidenceRateStratifyInspector, {
      attachTo: document.body,
      global: {
        plugins: [pristinePinia(), vuetify],

      },
      props: { modelValue: true, rule, conceptSets: [] },
    })
    await w.get('[data-testid="mutate-draft"]').trigger('click')
    await w.get('[data-testid="ir-strata-apply"]').trigger('click')

    expect(rule.expression.Type).toBe('ALL')
    expect(w.emitted('apply')).toContainEqual([
      expect.objectContaining({ expression: expect.objectContaining({ Type: 'MUTATED' }) }),
    ])
    w.unmount()
  })
})
