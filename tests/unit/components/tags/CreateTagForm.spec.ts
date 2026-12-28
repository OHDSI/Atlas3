/**
 * Component Tests: CreateTagForm
 *
 * Drives handleSubmit through each of its outcomes: missing group, schema
 * validation failure, successful create, and a failed create.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { flushPromises, mount, VueWrapper } from '@vue/test-utils'
import { createVuetify } from 'vuetify'
import * as components from 'vuetify/components'
import * as directives from 'vuetify/directives'
import type { TagGroup } from '@/models/config.types'
import { tr } from '../../../helpers/i18n-mock'

const { createTagMock } = vi.hoisted(() => ({ createTagMock: vi.fn() }))

vi.mock('@/composables/useI18n', async () => {
  const { mockUseI18n } = await import('../../../helpers/i18n-mock')
  return mockUseI18n
})

vi.mock('@/stores/config', () => ({
  useConfigStore: () => ({ createTag: createTagMock }),
}))

vi.mock('@/utils/logger', () => ({
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn(), debug: vi.fn() },
}))

import CreateTagForm from '@/components/tags/CreateTagForm.vue'

const vuetify = createVuetify({ components, directives })

const group: TagGroup = {
  id: 7,
  name: 'Status',
  color: '#1976D2',
  icon: 'mdi-tag',
  mandatory: false,
  showGroup: true,
  multiSelection: false,
  allowCustom: false,
  description: '',
  groups: [],
}

function textField(w: VueWrapper, labelKey: string) {
  return w.findAllComponents({ name: 'AtlasTextField' }).find(field => field.props('label') === tr(labelKey))!
}

async function fill(w: VueWrapper, values: { group?: TagGroup; name?: string; color?: string }) {
  if (values.group) {
    await w.findComponent({ name: 'AtlasSelect' }).vm.$emit('update:modelValue', values.group)
  }
  if (values.name !== undefined) {
    await textField(w, 'components.tags.tagNameLabel').vm.$emit('update:modelValue', values.name)
  }
  if (values.color !== undefined) {
    await textField(w, 'components.tags.colorOptional').vm.$emit('update:modelValue', values.color)
  }
}

async function submit(w: VueWrapper) {
  await w.find('form').trigger('submit')
  await flushPromises()
}

function alertText(w: VueWrapper) {
  return w.findAllComponents({ name: 'AtlasAlert' }).map(alert => alert.text())
}

describe('CreateTagForm.vue', () => {
  let wrapper: VueWrapper

  beforeEach(() => {
    createTagMock.mockReset()
    wrapper = mount(CreateTagForm, {
      props: { tagGroups: [group] },
      global: { plugins: [vuetify] },
    })
  })

  afterEach(() => {
    wrapper.unmount()
    vi.useRealTimers()
  })

  it('requires a tag group before validating anything else', async () => {
    await fill(wrapper, { name: 'Draft' })

    await submit(wrapper)

    expect(wrapper.findComponent({ name: 'AtlasSelect' }).props('error')).toBe(tr('components.tags.tagGroupRequired'))
    expect(createTagMock).not.toHaveBeenCalled()
  })

  it('maps each schema issue to its field and does not create the tag', async () => {
    await fill(wrapper, { group, name: '', color: 'red' })

    await submit(wrapper)

    expect(textField(wrapper, 'components.tags.tagNameLabel').props('error')).toBe(tr('commonErrors.nameRequired'))
    expect(
      textField(wrapper, 'components.tags.colorOptional').findComponent({ name: 'VTextField' }).props('errorMessages')
    ).toBe(tr('config.tags.validation.invalidColor'))
    expect(wrapper.findComponent({ name: 'AtlasSelect' }).props('error')).toBeUndefined()
    expect(createTagMock).not.toHaveBeenCalled()
  })

  it('creates the tag with the group color, emits it and resets after the success message', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] })
    createTagMock.mockResolvedValue({ id: 42, name: 'Active', color: '#1976D2', groups: [group] })
    await fill(wrapper, { group, name: 'Active' })

    await submit(wrapper)

    expect(createTagMock).toHaveBeenCalledTimes(1)
    expect(createTagMock.mock.calls[0][0]).toMatchObject({ name: 'Active', color: '#1976D2', groups: [group] })
    expect(wrapper.emitted('created')).toEqual([[{
      id: 42,
      name: 'Active',
      color: '#1976D2',
      groups: [{ id: group.id, name: group.name, color: group.color }],
    }]])
    expect(alertText(wrapper)).toEqual([tr('components.tags.tagCreatedSuccess', { name: 'Active' })])

    vi.advanceTimersByTime(2000)
    await flushPromises()

    expect(alertText(wrapper)).toEqual([])
    expect(textField(wrapper, 'components.tags.tagNameLabel').props('modelValue')).toBe('')
  })

  it('shows the error message when the store rejects with an Error', async () => {
    createTagMock.mockRejectedValue(new Error('Tag name already exists'))
    await fill(wrapper, { group, name: 'Active' })

    await submit(wrapper)

    expect(alertText(wrapper)).toEqual(['Tag name already exists'])
    expect(wrapper.emitted('created')).toBeUndefined()
  })

  it('falls back to the generic error when the store rejects with a non-Error', async () => {
    createTagMock.mockRejectedValue('network down')
    await fill(wrapper, { group, name: 'Active' })

    await submit(wrapper)

    expect(alertText(wrapper)).toEqual([tr('components.tags.createTagError')])
  })

  it('resets the form and emits cancel', async () => {
    await fill(wrapper, { group, name: 'Draft' })

    await wrapper.findAllComponents({ name: 'AtlasButton' })[0].trigger('click')

    expect(wrapper.emitted('cancel')).toEqual([[]])
    expect(textField(wrapper, 'components.tags.tagNameLabel').props('modelValue')).toBe('')
    expect(wrapper.findComponent({ name: 'AtlasSelect' }).props('modelValue')).toBeNull()
  })
})
