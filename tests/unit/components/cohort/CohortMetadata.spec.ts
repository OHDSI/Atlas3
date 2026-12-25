/**
 * CohortMetadata Component Tests
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { createVuetify } from 'vuetify'
import * as components from 'vuetify/components'
import * as directives from 'vuetify/directives'
import CohortMetadata from '@/components/cohort/CohortMetadata.vue'
import type { Tag } from '@/models/cohort.types'
import { InlineAtlasMenuStub } from '../../../helpers/component-wrapper'
import { tr } from '../../../helpers/i18n-mock'

// Mock dependencies
vi.mock('@/composables/useI18n', async () => {
  const { mockUseI18n } = await import('../../../helpers/i18n-mock')
  return mockUseI18n
})

const vuetify = createVuetify({ components, directives })

function mountComponent(props = {}, stubs = {}) {
  return mount(CohortMetadata, {
    props: {
      name: 'Test Cohort',
      description: 'Test description',
      tags: [],
      ...props
    },
    global: {
      plugins: [vuetify],
      stubs: {
        ...stubs,
        VTooltip: {
          template: '<div><slot name="activator" :props="{}" /><slot /></div>'
        }
      }
    }
  })
}

describe('CohortMetadata', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('Rendering', () => {
    it('should render card', () => {
      const wrapper = mountComponent()

      expect(wrapper.findComponent({ name: 'VCard' }).exists()).toBe(true)
    })

    it('should display card title', () => {
      const wrapper = mountComponent()

      const cardTitle = wrapper.findComponent({ name: 'VCardTitle' })
      expect(cardTitle.exists()).toBe(true)
      expect(cardTitle.text()).toContain(tr('cohortDefinitions.cohort.modals.cohortDefinition.title'))
    })

    it('should render name field', () => {
      const wrapper = mountComponent()

      const textField = wrapper.findComponent({ name: 'VTextField' })
      expect(textField.exists()).toBe(true)
      expect(textField.props('modelValue')).toBe('Test Cohort')
    })

    it('should render description field', () => {
      const wrapper = mountComponent()

      const textarea = wrapper.findComponent({ name: 'VTextarea' })
      expect(textarea.exists()).toBe(true)
      expect(textarea.props('modelValue')).toBe('Test description')
    })

    it('should render tags section', () => {
      const wrapper = mountComponent()

      const tagsLabel = wrapper.find('.metadata-tags__label')
      expect(tagsLabel.exists()).toBe(true)
      expect(tagsLabel.text()).toBe(tr('common.tags'))
    })
  })

  describe('Name Field', () => {
    it('should display name prop value', () => {
      const wrapper = mountComponent({ name: 'My Cohort Name' })

      const textField = wrapper.findComponent({ name: 'VTextField' })
      expect(textField.props('modelValue')).toBe('My Cohort Name')
    })

    it('should have name label', () => {
      const wrapper = mountComponent()

      const textField = wrapper.findComponent({ name: 'VTextField' })
      expect(textField.props('label')).toBe(tr('columns.name'))
    })

    it('should have name placeholder', () => {
      const wrapper = mountComponent()

      const textField = wrapper.findComponent({ name: 'VTextField' })
      expect(textField.props('placeholder')).toBe(tr('components.atlasCohortEditor.enterCohortNamePlaceholder'))
    })

    it('should emit update:name when name changes', async () => {
      const wrapper = mountComponent()

      const textField = wrapper.findComponent({ name: 'VTextField' })
      await textField.vm.$emit('update:modelValue', 'New Name')

      expect(wrapper.emitted('update:name')).toBeTruthy()
      expect(wrapper.emitted('update:name')![0]).toEqual(['New Name'])
    })

    it('should update local name when prop changes', async () => {
      const wrapper = mountComponent({ name: 'Old Name' })

      await wrapper.setProps({ name: 'Updated Name' })
      await wrapper.vm.$nextTick()

      const textField = wrapper.findComponent({ name: 'VTextField' })
      expect(textField.props('modelValue')).toBe('Updated Name')
    })

    it('should have required validation rule', () => {
      const wrapper = mountComponent()

      const textField = wrapper.findComponent({ name: 'VTextField' })
      expect(textField.props('rules')).toBeDefined()
      const [required] = textField.props('rules') as Array<(value: string) => true | string>
      expect(required('')).toBe(tr('common.requiredField'))
      expect(required('My cohort')).toBe(true)
    })
  })

  describe('Description Field', () => {
    it('should display description prop value', () => {
      const wrapper = mountComponent({ description: 'My description' })

      const textarea = wrapper.findComponent({ name: 'VTextarea' })
      expect(textarea.props('modelValue')).toBe('My description')
    })

    it('should handle undefined description', () => {
      const wrapper = mountComponent({ description: undefined })

      const textarea = wrapper.findComponent({ name: 'VTextarea' })
      expect(textarea.props('modelValue')).toBe('')
    })

    it('should have description label', () => {
      const wrapper = mountComponent()

      const textarea = wrapper.findComponent({ name: 'VTextarea' })
      expect(textarea.props('label')).toBe(tr('columns.description'))
    })

    it('should have description placeholder', () => {
      const wrapper = mountComponent()

      const textarea = wrapper.findComponent({ name: 'VTextarea' })
      expect(textarea.props('placeholder')).toBe(tr('common.enterCohortDescription'))
    })

    it('should emit update:description when description changes', async () => {
      const wrapper = mountComponent()

      const textarea = wrapper.findComponent({ name: 'VTextarea' })
      await textarea.vm.$emit('update:modelValue', 'New Description')

      expect(wrapper.emitted('update:description')).toBeTruthy()
      expect(wrapper.emitted('update:description')![0]).toEqual(['New Description'])
    })

    it('should update local description when prop changes', async () => {
      const wrapper = mountComponent({ description: 'Old Description' })

      await wrapper.setProps({ description: 'Updated Description' })
      await wrapper.vm.$nextTick()

      const textarea = wrapper.findComponent({ name: 'VTextarea' })
      expect(textarea.props('modelValue')).toBe('Updated Description')
    })
  })

  describe('Tags Display', () => {
    const mockTags: Tag[] = [
      { name: 'Diabetes', color: '#ff5252' },
      { name: 'Heart Disease', color: '#2196f3' }
    ]

    it('should display existing tags', () => {
      const wrapper = mountComponent({ tags: mockTags })

      const chips = wrapper.findAllComponents({ name: 'VChip' })
      expect(chips.length).toBeGreaterThanOrEqual(2)
      expect(wrapper.text()).toContain('Diabetes')
      expect(wrapper.text()).toContain('Heart Disease')
    })

    it('should show tags with colors', () => {
      const wrapper = mountComponent({ tags: mockTags })

      const chips = wrapper.findAllComponents({ name: 'VChip' })
      const diabetesChip = chips.find(chip => chip.text() === 'Diabetes')
      expect(diabetesChip?.props('color')).toBe('#ff5252')
    })

    it('should use default color when tag has no color', () => {
      const tagsNoColor: Tag[] = [{ name: 'Test Tag' }]
      const wrapper = mountComponent({ tags: tagsNoColor })

      const chips = wrapper.findAllComponents({ name: 'VChip' })
      const testChip = chips.find(chip => chip.text() === 'Test Tag')
      expect(testChip?.props('color')).toBe('var(--atlas-color-primary)')
    })

    it('should not show tags list when no tags', () => {
      const wrapper = mountComponent({ tags: [] })

      const tagsList = wrapper.find('.metadata-tags__list')
      expect(tagsList.exists()).toBe(false)
    })

    it('should make tags closable', () => {
      const wrapper = mountComponent({ tags: mockTags })

      const chips = wrapper.findAllComponents({ name: 'VChip' })
      const diabetesChip = chips.find(chip => chip.text() === 'Diabetes')
      expect(diabetesChip?.props('closable')).toBe(true)
    })
  })

  describe('Tag Addition', () => {
    it('ignores blank and duplicate tags and trims new names on Enter', async () => {
      const wrapper = mountComponent({ tags: undefined })
      const input = wrapper.get('.metadata-tags__input input')
      await input.setValue('   ')
      await input.trigger('keyup.enter')
      expect(wrapper.emitted('update:tags')).toBeUndefined()

      await input.setValue('  Diabetes  ')
      await input.trigger('keyup.enter')
      expect(wrapper.emitted('update:tags')).toEqual([[[{ name: 'Diabetes', color: undefined }]]])
      await input.setValue('Diabetes ')
      await input.trigger('keyup.enter')
      expect(wrapper.emitted('update:tags')).toHaveLength(1)
      expect(wrapper.findAll('.metadata-tags__chip')).toHaveLength(1)
      expect(wrapper.getComponent('.metadata-tags__input').props('modelValue')).toBe('')
    })

    it('uses the chosen color once and resets the picker after adding a tag', async () => {
      const wrapper = mountComponent({}, { AtlasMenu: InlineAtlasMenuStub, VColorPicker: true })
      const menu = wrapper.getComponent({ name: 'AtlasMenu' })
      menu.vm.$emit('update:modelValue', true)
      await wrapper.vm.$nextTick()
      expect(menu.props('modelValue')).toBe(true)
      const picker = wrapper.getComponent({ name: 'VColorPicker' })
      picker.vm.$emit('update:modelValue', '#2196f3')
      const input = wrapper.get('.metadata-tags__input input')
      await input.setValue('Study')
      await wrapper.get('.mdi-plus').trigger('click')
      expect(wrapper.emitted('update:tags')).toEqual([[[{ name: 'Study', color: '#2196f3' }]]])
      expect(menu.props('modelValue')).toBe(false)
      expect(picker.props('modelValue')).toBe('#1f425a')
      await input.setValue('New')
      await input.trigger('keyup.enter')
      expect(wrapper.props('tags')).toEqual([])
      expect(wrapper.emitted('update:tags')?.[0]).toEqual([[{ name: 'Study', color: '#2196f3' }]])
      expect(wrapper.emitted('update:tags')?.[1]).toEqual([[
        { name: 'Study', color: '#2196f3' },
        { name: 'New', color: undefined },
      ]])
    })

    it('should render tag input field', () => {
      const wrapper = mountComponent()

      const inputs = wrapper.findAllComponents({ name: 'VTextField' })
      const tagInput = inputs.find(input => input.props('label') === tr('common.addTag'))
      expect(tagInput).toBeDefined()
    })

    it('should have color picker button', () => {
      const wrapper = mountComponent()

      const menu = wrapper.findComponent({ name: 'VMenu' })
      expect(menu.exists()).toBe(true)
    })

    it('should have tag addition UI components', () => {
      const wrapper = mountComponent()

      // Check for tags add section
      const tagsSection = wrapper.find('.metadata-tags__add')
      expect(tagsSection.exists()).toBe(true)
    })
  })

  describe('Tag Removal', () => {
    const mockTags: Tag[] = [
      { name: 'Tag 1', color: '#ff5252' },
      { name: 'Tag 2', color: '#2196f3' }
    ]

    it('removes only the chosen chip and emits the remaining tags', async () => {
      const wrapper = mountComponent({ tags: mockTags })

      const chips = wrapper.findAllComponents({ name: 'VChip' })
      expect(chips.length).toBeGreaterThanOrEqual(2)

      // Tags should be closable
      const tag1Chip = chips.find(chip => chip.text() === 'Tag 1')
      expect(tag1Chip?.props('closable')).toBe(true)
      await tag1Chip!.get('.v-chip__close').trigger('click')
      expect(wrapper.emitted('update:tags')).toEqual([[[mockTags[1]]]])
      expect(wrapper.get('.metadata-tags__list').text()).toBe('Tag 2')
      expect(mockTags.map(tag => tag.name)).toEqual(['Tag 1', 'Tag 2'])
    })
  })

  describe('Props Synchronization', () => {
    it('should sync tags when props change', async () => {
      const wrapper = mountComponent({ tags: [] })

      const newTags: Tag[] = [{ name: 'New Tag', color: '#ff5252' }]
      await wrapper.setProps({ tags: newTags })
      await wrapper.vm.$nextTick()

      expect(wrapper.text()).toContain('New Tag')
      await wrapper.setProps({ tags: undefined, description: undefined })
      expect(wrapper.find('.metadata-tags__list').exists()).toBe(false)
      expect(wrapper.getComponent({ name: 'VTextarea' }).props('modelValue')).toBe('')
      expect(wrapper.emitted('update:tags')).toBeUndefined()
    })
  })
})
