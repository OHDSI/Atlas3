import { afterEach, describe, expect, it } from 'vitest'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createVuetify } from 'vuetify'
import * as components from 'vuetify/components'
import * as directives from 'vuetify/directives'
import AtlasTextField from '@/components/ui/AtlasTextField.vue'
import AtlasCheckbox from '@/components/ui/AtlasCheckbox.vue'
import AtlasSelect from '@/components/ui/AtlasSelect.vue'

enableAutoUnmount(afterEach)

const global = { plugins: [createVuetify({ components, directives })] }

describe('Atlas field interactions', () => {
  it.each([false, true])('blocks disabled checkbox clicks and supports re-enabling (standalone=%s)', async standalone => {
    const wrapper = mount(AtlasCheckbox, {
      attachTo: document.body, global, props: { standalone, label: 'Exclude', disabled: true, indeterminate: true },
    })
    const input = wrapper.get('input')
    expect(input.attributes('aria-checked')).toBe('mixed')
    const mixedIcon = wrapper.get('.v-icon').classes()
    input.element.click()
    expect(wrapper.emitted('update:modelValue')).toBeUndefined()
    await wrapper.setProps({ disabled: false, indeterminate: false })
    expect(input.attributes('aria-checked')).not.toBe('mixed')
    expect(wrapper.get('.v-icon').classes()).not.toEqual(mixedIcon)
    input.element.click()
    expect(wrapper.emitted('update:modelValue')).toEqual([[true]])
  })

  it.each([false, true])('clears stale validation and accepts input after unlocking (multiline=%s)', async multiline => {
    const wrapper = mount(AtlasTextField, {
      global, props: { multiline, required: true, label: 'Name', error: 'Already taken', readonly: true },
    })
    const field = wrapper.get(multiline ? 'textarea' : 'input')
    expect(field.attributes('readonly')).toBeDefined()
    expect(field.attributes('aria-required')).toBe('true')
    expect(field.attributes('aria-invalid')).toBe('true')
    expect(wrapper.text()).toContain('Already taken')
    await wrapper.setProps({ error: '', readonly: false })
    await flushPromises()
    expect(field.attributes('aria-invalid')).not.toBe('true')
    expect(wrapper.text()).not.toContain('Already taken')
    expect(field.attributes('readonly')).toBeUndefined()
    await field.setValue('Unique')
    expect(wrapper.emitted('update:modelValue')).toEqual([['Unique']])
  })

  it('selects an option by keyboard only when enabled', async () => {
    const wrapper = mount(AtlasSelect, {
      global, props: { items: ['Alpha', 'Beta'], disabled: true, label: 'Source' },
    })
    const input = wrapper.get('input')
    expect(input.element.disabled).toBe(true)
    await input.trigger('keydown', { key: 'b' })
    expect(wrapper.emitted('update:modelValue')).toBeUndefined()
    await wrapper.setProps({ disabled: false })
    await input.trigger('keydown', { key: 'b' })
    expect(wrapper.emitted('update:modelValue')).toEqual([['Beta']])
  })
})
