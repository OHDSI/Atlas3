/**
 * Component Tests: EntityAccessDialog
 */

import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { defineComponent } from 'vue'
import EntityAccessDialog from '@/components/access/EntityAccessDialog.vue'
import { ApiError } from '@/services/api-error'
import { failure, success } from '@/types/api'

vi.mock('@/composables/useI18n', async () => {
  const { mockUseI18n } = await import('../../../helpers/i18n-mock')
  return mockUseI18n
})

const mockFetchEntityAccessRoles = vi.fn()
const mockLoadRoleSuggestions = vi.fn()
const mockGrantEntityAccess = vi.fn()
const mockRevokeEntityAccess = vi.fn()

vi.mock('@/services/access.service', () => ({
  fetchEntityAccessRoles: (...args: unknown[]) => mockFetchEntityAccessRoles(...args),
  loadRoleSuggestions: (...args: unknown[]) => mockLoadRoleSuggestions(...args),
  grantEntityAccess: (...args: unknown[]) => mockGrantEntityAccess(...args),
  revokeEntityAccess: (...args: unknown[]) => mockRevokeEntityAccess(...args),
}))

const AtlasDialogStub = defineComponent({
  name: 'AtlasDialog',
  props: {
    modelValue: { type: Boolean, required: true },
    maxWidth: { type: [Number, String], required: false, default: 1120 },
    persistent: { type: Boolean, default: false },
    chromeless: { type: Boolean, default: false },
  },
  emits: ['update:modelValue', 'close'],
  template: '<div data-testid="atlas-dialog-stub"><slot /></div>',
})

const AtlasIconButtonStub = defineComponent({
  name: 'AtlasIconButton',
  props: {
    icon: { type: String, required: true },
    ariaLabel: { type: String, required: true },
    variant: { type: String, default: 'tonal' },
    size: { type: String, default: 'md' },
    tone: { type: String, default: 'neutral' },
    loading: { type: Boolean, default: false },
    disabled: { type: Boolean, default: false },
  },
  emits: ['click'],
  template: '<button :aria-label="ariaLabel" @click="$emit(\'click\', $event)" />',
})

const AtlasButtonStub = defineComponent({
  name: 'AtlasButton',
  props: {
    variant: { type: String, default: 'primary' },
    loading: { type: Boolean, default: false },
    disabled: { type: Boolean, default: false },
  },
  emits: ['click'],
  template: '<button :disabled="disabled" @click="$emit(\'click\', $event)"><slot /></button>',
})

const AtlasAlertStub = defineComponent({
  name: 'AtlasAlert',
  props: {
    severity: { type: String, default: 'info' },
    closable: { type: Boolean, default: false },
  },
  emits: ['close'],
  template: '<div><slot /></div>',
})

const AtlasChipStub = defineComponent({
  name: 'AtlasChip',
  template: '<span><slot /></span>',
})

const AtlasAutocompleteStub = defineComponent({
  name: 'AtlasAutocomplete',
  props: {
    modelValue: { type: [String, Number], default: null },
    items: { type: Array, default: () => [] },
    label: { type: String, default: '' },
    placeholder: { type: String, default: '' },
  },
  emits: ['update:modelValue', 'update:search'],
  template:
    '<input '
    + 'data-testid="autocomplete-stub" '
    + '@input="$emit(\'update:search\', $event.target.value)" '
    + ' />',
})

const AtlasDataTableStub = defineComponent({
  name: 'AtlasDataTable',
  props: {
    headers: { type: Array, default: () => [] },
    items: { type: Array, default: () => [] },
  },
  template:
    '<div data-testid="data-table-stub">' +
    '  <div v-for="item in items" :key="item.id">' +
    '    <slot name="item.description" :item="item" />' +
    '    <slot name="item.actions" :item="item" />' +
    '  </div>' +
    '</div>',
})

const AtlasProgressLinearStub = defineComponent({
  name: 'AtlasProgressLinear',
  template: '<div data-testid="progress-stub"></div>',
})

function mountComponent(props = {}) {
  return mount(EntityAccessDialog, {
    props: {
      modelValue: true,
      entityType: 'SOURCE',
      entityId: 42,
      title: 'Configure access',
      subtitle: 'OHDSI CDM V5 Database [OHDSI-CDMV5]',
      ...props,
    },
    global: {
      stubs: {
        AtlasDialog: AtlasDialogStub,
        AtlasIconButton: AtlasIconButtonStub,
        AtlasButton: AtlasButtonStub,
        AtlasAlert: AtlasAlertStub,
        AtlasChip: AtlasChipStub,
        AtlasAutocomplete: AtlasAutocompleteStub,
        AtlasDataTable: AtlasDataTableStub,
        AtlasProgressLinear: AtlasProgressLinearStub,
        'v-card': { template: '<div><slot /></div>' },
        'v-divider': { template: '<hr />' },
      },
    },
  })
}

describe('EntityAccessDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockFetchEntityAccessRoles.mockResolvedValue(success([]))
    mockLoadRoleSuggestions.mockResolvedValue(success([]))
    mockGrantEntityAccess.mockResolvedValue(success(undefined))
    mockRevokeEntityAccess.mockResolvedValue(success(undefined))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('uses the default title and forwards a close request from the dialog shell', async () => {
    const wrapper = mountComponent({ title: '', subtitle: '' })
    await flushPromises()
    expect(wrapper.get('h2').text()).toBe('Configure access')
    const shell = wrapper.getComponent(AtlasDialogStub)
    shell.vm.$emit('update:modelValue', false)
    shell.vm.$emit('close')
    expect(wrapper.emitted('update:modelValue')).toEqual([[false]])
    expect(wrapper.emitted('close')).toHaveLength(1)
  })

  it('debounces the read and write role searches independently', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const wrapper = mountComponent()
    await flushPromises()
    mockLoadRoleSuggestions.mockClear()
    const [read, write] = wrapper.findAll('input')
    await read.setValue('rea')
    await write.setValue('wri')
    await vi.advanceTimersByTimeAsync(100)
    await read.setValue('reader')
    await write.setValue('writer')
    await vi.advanceTimersByTimeAsync(249)
    expect(mockLoadRoleSuggestions).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(mockLoadRoleSuggestions.mock.calls).toEqual([['reader'], ['writer']])
  })

  it('surfaces non-Error lookup failures and restores controls on dismissal', async () => {
    mockFetchEntityAccessRoles.mockRejectedValueOnce('Read lookup denied')
    const wrapper = mountComponent()
    await flushPromises()
    const alert = wrapper.getComponent(AtlasAlertStub)
    expect(alert.text()).toBe('Read lookup denied')
    alert.vm.$emit('close')
    await wrapper.vm.$nextTick()
    expect(wrapper.findAllComponents(AtlasAutocompleteStub)).toHaveLength(2)

    mockFetchEntityAccessRoles.mockResolvedValueOnce(success([])).mockRejectedValueOnce('Write lookup denied')
    await wrapper.setProps({ entityId: 55 })
    await flushPromises()
    expect(wrapper.getComponent(AtlasAlertStub).text()).toBe('Write lookup denied')
  })

  it('shows a failed write-access lookup returned by the service', async () => {
    mockFetchEntityAccessRoles.mockResolvedValueOnce(success([]))
      .mockResolvedValueOnce(failure(new ApiError('Write lookup failed', 500, null)))
    const wrapper = mountComponent()
    await flushPromises()
    expect(wrapper.getComponent(AtlasAlertStub).text()).toBe('Write lookup failed')
  })

  it.each(['reader', 'writer'])('reports failed %s suggestions without granting a role', async search => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const wrapper = mountComponent()
    await flushPromises()
    mockLoadRoleSuggestions.mockResolvedValueOnce(failure(new ApiError('Search unavailable', 503, null)))
    await wrapper.findAll('input')[search === 'reader' ? 0 : 1].setValue(search)
    await vi.advanceTimersByTimeAsync(250)
    expect(mockLoadRoleSuggestions).toHaveBeenLastCalledWith(search)
    expect(wrapper.getComponent(AtlasAlertStub).text()).toBe('Search unavailable')
    expect(mockGrantEntityAccess).not.toHaveBeenCalled()
  })

  it('ignores pending add actions when selections are cleared before the buttons update', async () => {
    const wrapper = mountComponent()
    await flushPromises()
    const inputs = wrapper.findAllComponents(AtlasAutocompleteStub)
    const buttons = wrapper.findAllComponents(AtlasButtonStub)
    expect(buttons).toHaveLength(2)
    inputs.forEach(input => input.vm.$emit('update:modelValue', 7))
    await wrapper.vm.$nextTick()
    expect(buttons.map(button => button.props('disabled'))).toEqual([false, false])
    inputs.forEach(input => input.vm.$emit('update:modelValue', null))
    buttons.forEach(button => button.vm.$emit('click'))
    await flushPromises()
    expect(mockGrantEntityAccess).not.toHaveBeenCalled()
  })

  it('ignores stale grant and revoke actions when the entity is removed on close', async () => {
    mockFetchEntityAccessRoles.mockResolvedValueOnce(success([{ id: 9, name: 'Reader' }]))
    const wrapper = mountComponent()
    await flushPromises()
    wrapper.getComponent(AtlasAutocompleteStub).vm.$emit('update:modelValue', 12)
    const add = wrapper.getComponent(AtlasButtonStub)
    const revoke = wrapper.findAllComponents(AtlasIconButtonStub).find(btn => btn.props('ariaLabel') === 'Revoke')!
    await wrapper.setProps({ modelValue: false, entityId: null })
    add.vm.$emit('click')
    revoke.vm.$emit('click')
    await flushPromises()
    expect(mockGrantEntityAccess).not.toHaveBeenCalled()
    expect(mockRevokeEntityAccess).not.toHaveBeenCalled()
  })

  it('reports a rejected grant without refreshing the access list', async () => {
    mockGrantEntityAccess.mockResolvedValueOnce(failure(new ApiError('Cannot grant', 403, null)))
    const wrapper = mountComponent()
    await flushPromises()
    wrapper.getComponent(AtlasAutocompleteStub).vm.$emit('update:modelValue', 12)
    await wrapper.vm.$nextTick()
    await wrapper.getComponent(AtlasButtonStub).trigger('click')
    await flushPromises()
    expect(mockGrantEntityAccess).toHaveBeenCalledWith('SOURCE', 42, 12, 'READ')
    expect(wrapper.getComponent(AtlasAlertStub).text()).toBe('Cannot grant')
    expect(mockFetchEntityAccessRoles).toHaveBeenCalledTimes(2)
  })

  it('keeps the write role after a failed revocation', async () => {
    mockFetchEntityAccessRoles.mockResolvedValueOnce(success([]))
      .mockResolvedValueOnce(success([{ id: 9, name: 'Writer', description: 'Assigned writer' }]))
    mockRevokeEntityAccess.mockResolvedValueOnce(failure(new ApiError('Cannot revoke', 403, null)))
    const wrapper = mountComponent()
    await flushPromises()
    await wrapper.get('button[aria-label="Revoke"]').trigger('click')
    await flushPromises()
    expect(mockRevokeEntityAccess).toHaveBeenCalledWith('SOURCE', 42, 9, 'WRITE')
    const alert = wrapper.getComponent(AtlasAlertStub)
    expect(alert.text()).toBe('Cannot revoke')
    alert.vm.$emit('close')
    await wrapper.vm.$nextTick()
    expect(wrapper.text()).toContain('Assigned writer')
  })

  it('renders the sticky header and scrollable content containers', async () => {
    const wrapper = mountComponent()

    await flushPromises()

    expect(wrapper.find('.entity-access-dialog__header').exists()).toBe(true)
    expect(wrapper.find('.entity-access-dialog__scroll').exists()).toBe(true)
    expect(wrapper.text()).toContain('Configure access')
    expect(wrapper.text()).toContain('OHDSI CDM V5 Database [OHDSI-CDMV5]')
  })

  it('loads source access data when opened', async () => {
    const wrapper = mountComponent()

    await flushPromises()

    expect(mockFetchEntityAccessRoles).toHaveBeenCalledWith('SOURCE', 42, 'READ')
    expect(mockFetchEntityAccessRoles).toHaveBeenCalledWith('SOURCE', 42, 'WRITE')
    expect(mockLoadRoleSuggestions).toHaveBeenCalledWith('')

    const dataTable = wrapper.findComponent({ name: 'AtlasDataTable' })
    expect(dataTable.exists()).toBe(true)
    expect(dataTable.props('items')).toEqual([])
  })

  it('shows the entity-missing warning when no entity id is available', async () => {
    const wrapper = mountComponent({ entityId: null })

    await flushPromises()

    expect(wrapper.text()).toContain('Save the asset before assigning permissions.')
    expect(mockFetchEntityAccessRoles).not.toHaveBeenCalledWith('SOURCE', null, 'READ')
  })

  it('surfaces load errors from access lookups', async () => {
    mockFetchEntityAccessRoles.mockResolvedValueOnce(
      failure(new ApiError('Access lookup failed', 500, null))
    )

    const wrapper = mountComponent()

    await flushPromises()

    expect(wrapper.text()).toContain('Access lookup failed')
  })

  it('loads new suggestions and grants read/write access from the autocomplete inputs', async () => {
    vi.useFakeTimers()
    mockLoadRoleSuggestions.mockResolvedValue(
      success([
        { id: 1, name: 'Reader', description: null },
        { id: 2, name: 'Writer', description: null },
      ])
    )
    mockFetchEntityAccessRoles.mockResolvedValue(
      success([
        { id: 1, name: 'Reader', description: null },
        { id: 2, name: 'Writer', description: null },
      ])
    )

    const wrapper = mountComponent()
    await flushPromises()

    const autocompletes = wrapper.findAllComponents({ name: 'AtlasAutocomplete' })
    expect(autocompletes).toHaveLength(2)

    await autocompletes[0].vm.$emit('update:modelValue', 1)
    await autocompletes[1].vm.$emit('update:modelValue', 2)
    await vi.runAllTimersAsync()
    await flushPromises()

    const addButtons = wrapper.findAll('button').filter(button => button.text() === 'Add')
    expect(addButtons).toHaveLength(2)

    await addButtons[0].trigger('click')
    await addButtons[1].trigger('click')
    await flushPromises()

    expect(mockGrantEntityAccess).toHaveBeenCalledWith('SOURCE', 42, 1, 'READ')
    expect(mockGrantEntityAccess).toHaveBeenCalledWith('SOURCE', 42, 2, 'WRITE')
    vi.useRealTimers()
  })

  it('disables the Add button until a role is selected from the suggestions', async () => {
    mockLoadRoleSuggestions.mockResolvedValue(success([{ id: 1, name: 'Reader', description: null }]))

    const wrapper = mountComponent()
    await flushPromises()

    const addButton = wrapper.findAll('button').find(button => button.text() === 'Add')
    expect(addButton).toBeTruthy()
    expect(addButton!.attributes('disabled')).toBeDefined()

    // Typing without selecting a suggestion must not enable the button.
    const input = wrapper.find('[data-testid="autocomplete-stub"]')
    await input.setValue('Read')
    await flushPromises()
    expect(addButton!.attributes('disabled')).toBeDefined()

    const autocomplete = wrapper.findComponent({ name: 'AtlasAutocomplete' })
    await autocomplete.vm.$emit('update:modelValue', 1)
    await flushPromises()
    expect(addButton!.attributes('disabled')).toBeUndefined()

    await addButton!.trigger('click')
    await flushPromises()

    expect(mockGrantEntityAccess).toHaveBeenCalledWith('SOURCE', 42, 1, 'READ')
  })

  it('retries and revokes access entries from the table actions', async () => {
    mockFetchEntityAccessRoles
      .mockResolvedValueOnce(success([{ id: 11, name: 'Reader', description: 'desc' }]))
      .mockResolvedValueOnce(success([{ id: 22, name: 'Writer', description: 'desc' }]))
      .mockResolvedValueOnce(success([]))
      .mockResolvedValueOnce(success([]))
    mockLoadRoleSuggestions.mockResolvedValue(success([]))

    const wrapper = mountComponent()
    await flushPromises()

    const revokeButtons = wrapper
      .findAll('button')
      .filter(button => button.attributes('aria-label') === 'Revoke')

    expect(revokeButtons.length).toBeGreaterThan(0)
    await revokeButtons[0].trigger('click')
    await flushPromises()

    expect(mockRevokeEntityAccess).toHaveBeenCalledWith('SOURCE', 42, 11, 'READ')
  })

  it('hides revoke buttons when canRevokeRole returns false', async () => {
    mockFetchEntityAccessRoles.mockResolvedValue(
      success([{ id: 11, name: 'Reader', description: 'desc' }])
    )

    const wrapper = mountComponent({ canRevokeRole: () => false })
    await flushPromises()

    expect(wrapper.text()).toContain('—')
  })

  it('emits update:modelValue when the close button is clicked', async () => {
    const wrapper = mountComponent()

    await flushPromises()

    const closeButton = wrapper.findComponent({ name: 'AtlasIconButton' })
    expect(closeButton.exists()).toBe(true)

    await closeButton.vm.$emit('click', new MouseEvent('click'))

    expect(wrapper.emitted('update:modelValue')).toBeTruthy()
    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual([false])
  })

  it('still closes after the role search is cleared to null by the autocomplete', async () => {
    // Vuetify's VAutocomplete emits null (not '') when a single-select field is cleared.
    const wrapper = mountComponent()
    await flushPromises()

    const autocomplete = wrapper.findComponent({ name: 'AtlasAutocomplete' })
    await autocomplete.vm.$emit('update:modelValue', null)
    await flushPromises()

    const closeButton = wrapper.findComponent({ name: 'AtlasIconButton' })
    await closeButton.vm.$emit('click', new MouseEvent('click'))

    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual([false])
  })
})