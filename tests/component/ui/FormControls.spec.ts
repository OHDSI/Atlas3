import { afterEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { defineComponent, h } from 'vue'
import { createVuetify } from 'vuetify'
import * as components from 'vuetify/components'
import * as directives from 'vuetify/directives'
import {
  AtlasButtonGroup, AtlasButtonToggle, AtlasCheckbox, AtlasChipGroup, AtlasColorPicker,
  AtlasCombobox, AtlasDatePicker, AtlasFileInput, AtlasForm, AtlasInlineField, AtlasRadio,
  AtlasSelect, AtlasSlider, AtlasSwitch, AtlasTextField,
} from '@/components/ui'

enableAutoUnmount(afterEach)
const global = { plugins: [createVuetify({ components, directives })] }

describe('Atlas form controls', () => {
  it('exposes validation and reset to dialogs', async () => {
    const wrapper = mount(AtlasForm, {
      global,
      slots: { default: '<v-text-field :rules="[v => !!v || \'Required\']" />' },
    })
    expect((await wrapper.vm.validate()).valid).toBe(false)
    wrapper.vm.resetValidation()
    await wrapper.get('input').setValue('valid')
    expect((await wrapper.vm.validate()).valid).toBe(true)
    wrapper.vm.reset()
    await flushPromises()
    expect((await wrapper.vm.validate()).valid).toBe(false)
  })

  it('keeps date displays synchronized and opens the calendar from the keyboard', async () => {
    const wrapper = mount(AtlasDatePicker, {
      global: {
        ...global,
        stubs: {
          AtlasDialog: { props: ['modelValue'], template: '<div v-if="modelValue"><slot /></div>' },
          VDatePicker: true,
        },
      },
      props: { title: 'Created from', label: 'From', locale: 'en-US', modelValue: new Date(2025, 2, 4) },
    })
    const input = wrapper.get('input')
    expect(input.element.value).toBe('Mar 4, 2025')
    await input.trigger('keydown.enter')
    const picker = wrapper.getComponent({ name: 'VDatePicker' })
    expect(picker.props('title')).toBe('Created from')
    picker.vm.$emit('update:modelValue', null)
    expect(wrapper.emitted('update:modelValue')).toEqual([[undefined]])
    await wrapper.setProps({ modelValue: undefined })
    expect(input.element.value).toBe('')
    await input.trigger('keydown.space')
    expect(wrapper.getComponent({ name: 'VDatePicker' }).props('modelValue')).toBeNull()
  })

  it.each([true, false])('opens the file chooser and forwards accept (hidden=%s)', hidden => {
    const wrapper = mount(AtlasFileInput, {
      global,
      props: { hidden, ariaLabel: 'Upload' },
      attrs: { accept: '.json' },
    })
    const input = wrapper.get('input[type=file]')
    const click = vi.spyOn(input.element as HTMLInputElement, 'click').mockImplementation(() => {})
    wrapper.vm.click()
    expect(click).toHaveBeenCalledOnce()
    expect(input.attributes('accept')).toBe('.json')
    expect(input.attributes('aria-label')).toBe('Upload')
  })

  it('leaves the height of single-line titles to the theme', async () => {
    const wrapper = mount(AtlasInlineField, { props: { kind: 'title' } })
    const input = wrapper.get('input')
    await input.setValue('New title')
    expect(input.element.style.height).toBe('')
  })

  it('resizes a multiline field after external edits and preserves native events', async () => {
    const onInput = vi.fn()
    const wrapper = mount(AtlasInlineField, {
      props: { kind: 'subtitle', multiline: true, value: 'A' },
      attrs: { onInput },
    })
    const input = wrapper.get('textarea')
    Object.defineProperty(input.element, 'scrollHeight', { value: 70 })
    await wrapper.setProps({ value: 'Longer' })
    expect(input.element.style.height).toBe('70px')
    await input.setValue('Updated')
    expect(onInput).toHaveBeenCalledOnce()
    await wrapper.setProps({ multiline: false, kind: 'heading', solid: true })
    expect(wrapper.get('input').classes()).toContain('atlas-inline--solid')
  })

  it('keeps standalone controls accessible and emits a boolean for table selection', async () => {
    const radio = mount(AtlasRadio, { props: { value: 'a', standalone: true, ariaLabel: 'Source' } })
    expect(radio.get('input').attributes('aria-label')).toBe('Source')
    const checkbox = mount(AtlasCheckbox, { global, props: { standalone: true, indeterminate: true } })
    expect(checkbox.get('input').attributes('aria-checked')).toBe('mixed')
    await checkbox.get('input').setValue(true)
    expect(checkbox.emitted('update:modelValue')).toEqual([[true]])
  })

  it('applies the requested appearance to fields and switches', () => {
    const text = mount(AtlasTextField, { global, props: { chrome: 'search' } })
    expect(text.classes()).toContain('atlas-field-search')
    const select = mount(AtlasSelect, { global, props: { chrome: 'dense', items: [] } })
    expect(select.classes()).toContain('atlas-field-dense')
    const toggle = mount(AtlasSwitch, { global, props: { chrome: 'contrast' } })
    expect(toggle.classes()).toContain('atlas-switch-contrast')
  })

  it.each([
    ['VBtnGroup', AtlasButtonGroup],
    ['VBtnToggle', AtlasButtonToggle],
    ['VChipGroup', AtlasChipGroup],
  ] as const)('preserves group content and attributes for %s', (name, control) => {
    const wrapper = mount(control, { global, attrs: { 'aria-label': 'Actions' }, slots: { default: 'Choice' } })
    expect(wrapper.getComponent({ name }).text()).toContain('Choice')
    expect(wrapper.attributes('aria-label')).toBe('Actions')
  })

  it.each([
    ['VBtnToggle', AtlasButtonToggle],
    ['VChipGroup', AtlasChipGroup],
    ['VSlider', AtlasSlider],
  ] as const)('renders unscoped content in %s slots', (name, control) => {
    const unscoped = defineComponent({
      name,
      setup(_, { slots }) {
        return () => h('div', slots.default?.())
      },
    })
    const wrapper = mount(control, {
      global: { stubs: { [name]: unscoped } },
      slots: { default: 'Plain label' },
    })
    expect(wrapper.text()).toBe('Plain label')
  })

  it.each([
    ['VSlider', AtlasSlider, 25],
    ['VCombobox', AtlasCombobox, 'Other'],
    ['VColorPicker', AtlasColorPicker, '#ffffff'],
  ] as const)('forwards %s changes without coercion', (name, control, value) => {
    const update = vi.fn()
    const wrapper = mount(control, {
      global: { ...global, stubs: { [name]: { name, template: '<div />' } } },
      attrs: { 'onUpdate:modelValue': update },
    })
    wrapper.getComponent({ name }).vm.$emit('update:modelValue', value)
    expect(update).toHaveBeenCalledWith(value)
  })
})
