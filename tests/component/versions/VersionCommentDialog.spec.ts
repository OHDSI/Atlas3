import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createVuetify } from 'vuetify'
import * as components from 'vuetify/components'
import * as directives from 'vuetify/directives'
import VersionCommentDialog from '@/components/versions/VersionCommentDialog.vue'
import type { Version, VersionsConfig } from '@/components/versions/types'
import { tr } from '../../helpers/i18n-mock'

vi.mock('@/composables/useI18n', async () => (await import('../../helpers/i18n-mock')).mockUseI18n)
vi.mock('@/utils/logger', () => ({ logger: { error: vi.fn() } }))

const updates = vi.hoisted(() => ({
  cohortdefinition: vi.fn(),
  conceptset: vi.fn(),
  'pathway-analysis': vi.fn(),
  ir: vi.fn(),
  characterization: vi.fn(),
}))

vi.mock('@/services/cohort-definition-versions.service', () => ({
  updateVersion: updates.cohortdefinition,
}))
vi.mock('@/services/concept-set-versions.service', () => ({ updateVersion: updates.conceptset }))
vi.mock('@/services/pathway-versions.service', () => ({
  updatePathwayVersion: updates['pathway-analysis'],
}))
vi.mock('@/services/incidence-rate-versions.service', () => ({
  updateIncidenceRateVersion: updates.ir,
}))
vi.mock('@/services/characterization-versions.service', () => ({
  updateVersion: updates.characterization,
}))

const vuetify = createVuetify({ components, directives })
const version: Version = {
  version: 3,
  assetId: 42,
  createdDate: '2025-01-01T00:00:00Z',
  archived: false,
  comment: 'Original',
}

function openDialog(assetType: VersionsConfig['assetType'] = 'conceptset') {
  const wrapper = mount(VersionCommentDialog, {
    props: { assetType, assetId: 42, version, modelValue: true },
    global: {
      plugins: [vuetify],
      // Keep the real form, validation and controls inline without a teleport.
      stubs: { VDialog: { template: '<div><slot /></div>' } },
    },
  })
  const field = wrapper.get<HTMLTextAreaElement>('textarea:not([readonly])')
  const save = wrapper.get('.atlas-dialog__actions button:last-child')
  return { wrapper, field, save }
}

enableAutoUnmount(afterEach)
beforeEach(() => vi.clearAllMocks())

describe('VersionCommentDialog', () => {
  it.each(Object.keys(updates) as (keyof typeof updates)[])(
    'saves a %s comment through its own service',
    async assetType => {
      const saved = { ...version, comment: 'Server response' }
      updates[assetType].mockResolvedValueOnce(saved)
      const { wrapper, field, save } = openDialog(assetType)
      expect(save.attributes('disabled')).toBeDefined()
      await field.setValue('Updated')
      await save.trigger('click')
      await flushPromises()

      expect(updates[assetType]).toHaveBeenCalledWith(42, 3, {
        comment: 'Updated',
        archived: false,
      })
      expect(Object.values(updates).flatMap(service => service.mock.calls)).toHaveLength(1)
      expect(wrapper.emitted('saved')).toEqual([[saved]])
      expect(wrapper.emitted('update:modelValue')).toEqual([[false]])
    }
  )

  it('rejects 501 characters and accepts exactly 500', async () => {
    const { wrapper, field, save } = openDialog()
    const limit = 'a'.repeat(500)
    await field.setValue(limit + 'b')
    await save.trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain(tr('components.versions.commentMaxLength'))
    expect(updates.conceptset).not.toHaveBeenCalled()
    expect(wrapper.emitted('update:modelValue')).toBeUndefined()

    updates.conceptset.mockResolvedValueOnce({ ...version, comment: limit })
    await field.setValue(limit)
    await save.trigger('click')
    await flushPromises()
    expect(updates.conceptset).toHaveBeenCalledWith(42, 3, { comment: limit, archived: false })
  })

  it('allows removing an existing comment', async () => {
    const { field, save } = openDialog()
    updates.conceptset.mockResolvedValueOnce({ ...version, comment: null })
    await field.setValue('')
    await save.trigger('click')
    await flushPromises()
    expect(updates.conceptset).toHaveBeenCalledWith(42, 3, { comment: '', archived: false })
  })

  it('closes once and discards the draft when dismissed from the header', async () => {
    const { wrapper, field } = openDialog()
    await field.setValue('Unsaved')
    await wrapper.get('.atlas-dialog__header button').trigger('click')
    expect(wrapper.emitted('update:modelValue')).toEqual([[false]])
    expect(field.element.value).toBe('Original')
    expect(updates.conceptset).not.toHaveBeenCalled()
  })

  it('discards a draft on cancel and loads the next version without a comment', async () => {
    const { wrapper, field, save } = openDialog()
    await field.setValue('Unsaved')
    await wrapper.get('.atlas-dialog__actions button:first-child').trigger('click')
    expect(wrapper.emitted('update:modelValue')).toEqual([[false]])
    expect(field.element.value).toBe('Original')
    await wrapper.setProps({ version: { ...version, version: 4, comment: null } })
    expect(field.element.value).toBe('')
    expect(save.attributes('disabled')).toBeDefined()
    expect(updates.conceptset).not.toHaveBeenCalled()
  })

  it.each([
    [new Error('Write denied'), 'Write denied'],
    ['offline', tr('components.versions.saveCommentError')],
  ] as const)('keeps the draft available for retry after %s', async (reason, message) => {
    const { wrapper, field, save } = openDialog()
    updates.conceptset
      .mockRejectedValueOnce(reason)
      .mockResolvedValueOnce({ ...version, comment: 'Retry' })
    await field.setValue('Retry')
    await save.trigger('click')
    await flushPromises()
    const alert = wrapper.getComponent({ name: 'AtlasAlert' })
    expect(alert.text()).toContain(message)
    expect(field.element.value).toBe('Retry')
    expect(wrapper.emitted('saved')).toBeUndefined()
    expect(wrapper.emitted('update:modelValue')).toBeUndefined()
    alert.vm.$emit('close')
    await flushPromises()
    expect(wrapper.findComponent({ name: 'AtlasAlert' }).exists()).toBe(false)
    await save.trigger('click')
    await flushPromises()
    expect(wrapper.emitted('saved')).toEqual([[{ ...version, comment: 'Retry' }]])
  })

  it('does not submit if the selected version disappears', async () => {
    const { wrapper, field, save } = openDialog()
    await field.setValue('Draft')
    await wrapper.setProps({ version: null })
    await save.trigger('click')
    await flushPromises()
    expect(updates.conceptset).not.toHaveBeenCalled()
    expect(wrapper.emitted('saved')).toBeUndefined()
  })
})
