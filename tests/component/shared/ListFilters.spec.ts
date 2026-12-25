import { afterEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { createVuetify } from 'vuetify'
import * as components from 'vuetify/components'
import * as directives from 'vuetify/directives'
import CohortFilters from '@/components/cohort/CohortFilters.vue'
import ConceptSetFilters from '@/components/concepts/ConceptSetFilters.vue'
import { tr } from '../../helpers/i18n-mock'

vi.mock('@/composables/useI18n', async () => {
  const { mockUseI18n } = await import('../../helpers/i18n-mock')
  return mockUseI18n
})

enableAutoUnmount(afterEach)
const vuetify = createVuetify({ components, directives })

// Keep overlays inline and exercise the same v-model events as the real controls.
const stubs = {
  AtlasMenu: {
    props: ['modelValue'],
    emits: ['update:modelValue'],
    template: `<div>
      <slot name="activator" :props="{ onClick: () => $emit('update:modelValue', !modelValue) }" />
      <slot v-if="modelValue" />
    </div>`,
  },
  AtlasDialog: {
    props: ['modelValue'],
    emits: ['update:modelValue'],
    template: `<div v-if="modelValue">
      <slot />
      <button class="dismiss-picker" @click="$emit('update:modelValue', false)">Cancel</button>
    </div>`,
  },
  VDatePicker: true,
}

const dates = [
  ['createdDateRange', 'from', 'common.createdFrom', 0],
  ['createdDateRange', 'to', 'common.createdTo', 1],
  ['modifiedDateRange', 'from', 'common.modifiedFrom', 2],
  ['modifiedDateRange', 'to', 'common.modifiedTo', 3],
] as const

describe.each([
  ['cohort', CohortFilters],
  ['concept-set', ConceptSetFilters],
] as const)('%s list filters', (name, component) => {
  const selector = (part: string) => `.${name}-filters__${part}`

  async function openFilters() {
    const wrapper = mount(component, {
      global: { plugins: [vuetify], stubs },
      props: {
        filters: {
          searchQuery: 'diabetes',
          author: '',
          selectedTags: ['Active'],
          createdDateRange: {},
          modifiedDateRange: {},
        },
        availableAuthors: ['Alice'],
        availableTags: ['Active', 'Reviewed'],
        activeFilterCount: 1,
      },
      slots: { actions: '<button>Export</button>' },
    })
    await wrapper.get(selector('menu-btn')).trigger('click')
    return wrapper
  }

  it.each(dates)(
    'sets and clears %s.%s from the picker, field and chip',
    async (range, end, label, index) => {
      const wrapper = await openFilters()
      const field = wrapper
        .findAllComponents({ name: 'VTextField' })
        .filter(f => f.props('readonly'))[index]
      const selected = new Date(2025, 3, 14)
      const active = wrapper.get(selector('active'))
      const chooseDate = async () => {
        await field.get('input').trigger('click')
        const picker = wrapper.getComponent({ name: 'VDatePicker' })
        expect(picker.props('title')).toBe(tr(label))
        picker.vm.$emit('update:modelValue', selected)
        await nextTick()
        expect(wrapper.findComponent({ name: 'VDatePicker' }).exists()).toBe(false)
        expect(active.text()).toContain(tr(label))
        expect(wrapper.props('filters')[range]).toEqual({})
        expect(wrapper.emitted('update:filters')?.at(-1)?.[0]).toMatchObject({
          [range]: { [end]: selected },
          searchQuery: 'diabetes',
          selectedTags: ['Active'],
        })
      }

      await field.get('input').trigger('click')
      await wrapper.get('.dismiss-picker').trigger('click')
      expect(wrapper.findComponent({ name: 'VDatePicker' }).exists()).toBe(false)
      expect(wrapper.emitted('update:filters')).toBeUndefined()

      await chooseDate()
      field.vm.$emit('click:clear')
      await nextTick()
      expect(active.text()).not.toContain(tr(label))
      expect(wrapper.emitted('update:filters')?.at(-1)?.[0]).toMatchObject({
        [range]: { [end]: undefined },
      })

      await chooseDate()
      const chip = active.findAll('.v-chip').find(item => item.text().includes(tr(label)))!
      await chip.get('.v-chip__close').trigger('click')
      expect(active.text()).not.toContain(tr(label))
      expect(wrapper.emitted('update:filters')?.at(-1)?.[0]).toMatchObject({
        [range]: { [end]: undefined },
        selectedTags: ['Active'],
      })
    }
  )

  it('removes a tag without changing parent state after a filter refresh', async () => {
    const wrapper = await openFilters()
    const filters = { ...wrapper.props('filters'), selectedTags: ['Reviewed'] }
    await wrapper.setProps({ filters })
    await nextTick()
    expect(wrapper.emitted('update:filters')).toBeUndefined()
    await wrapper.get(selector('active')).get('.v-chip__close').trigger('click')
    expect(filters.selectedTags).toEqual(['Reviewed'])
    expect(wrapper.emitted('update:filters')?.at(-1)?.[0]).toMatchObject({ selectedTags: [] })
    expect(wrapper.find(selector('active')).exists()).toBe(false)
  })

  it('emits search text without losing active tags', async () => {
    const wrapper = await openFilters()
    await wrapper.get(selector('search')).get('input').setValue('asthma')
    expect(wrapper.emitted('update:filters')?.at(-1)?.[0]).toMatchObject({
      searchQuery: 'asthma',
      selectedTags: ['Active'],
    })
  })

  it('keeps the search and remaining tags when removing individual filters', async () => {
    const wrapper = await openFilters()
    const selects = wrapper.findAllComponents({ name: 'AtlasAutocomplete' })
    selects
      .find(s => s.props('label') === tr('columns.author'))!
      .vm.$emit('update:modelValue', 'Alice')
    selects
      .find(s => s.props('label') === tr('common.tags'))!
      .vm.$emit('update:modelValue', ['Active', 'Reviewed'])
    await nextTick()

    const active = wrapper.get(selector('active'))
    const close = (text: string) =>
      active
        .findAll('.v-chip')
        .find(c => c.text().includes(text))!
        .get('.v-chip__close')
        .trigger('click')
    await close('Active')
    expect(wrapper.emitted('update:filters')?.at(-1)?.[0]).toMatchObject({
      selectedTags: ['Reviewed'],
      author: 'Alice',
      searchQuery: 'diabetes',
    })
    await close('Alice')
    expect(wrapper.emitted('update:filters')?.at(-1)?.[0]).toMatchObject({
      selectedTags: ['Reviewed'],
      author: '',
      searchQuery: 'diabetes',
    })
  })

  it('keeps custom actions available and forwards Clear all from the menu', async () => {
    const wrapper = await openFilters()
    expect(wrapper.get(selector('actions')).text()).toContain('Export')
    await wrapper.get(selector('menu-header')).get('button').trigger('click')
    expect(wrapper.emitted('clear')).toHaveLength(1)
  })
})
