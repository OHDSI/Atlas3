import { mount } from '@vue/test-utils'
import { expect, it, vi } from 'vitest'
import { useLeaveConfirmation } from '@/components/ui/useLeaveConfirmation'
import AtlasSaveStatus from '@/components/ui/AtlasSaveStatus.vue'
import AtlasUnsavedChangesDialog from '@/components/ui/AtlasUnsavedChangesDialog.vue'

it('keeps the first destination, cancels safely and removes the browser handler', async () => {
  let dirty = true
  const w = mount({ setup: () => useLeaveConfirmation(() => dirty), template: '<div />' })
  const reload = () => window.dispatchEvent(new Event('beforeunload', { cancelable: true }))
  const resume = vi.fn()
  expect(reload()).toBe(false)
  expect(w.vm.canLeave(resume)).toBe(false)
  w.vm.cancelLeave()
  await w.vm.confirmLeave()
  expect(resume).not.toHaveBeenCalled()
  w.vm.canLeave(resume)
  w.vm.canLeave(vi.fn())
  await w.vm.confirmLeave()
  await w.vm.confirmLeave()
  expect(resume).toHaveBeenCalledTimes(1)
  dirty = false
  expect(w.vm.canLeave(resume)).toBe(true)
  dirty = true
  w.unmount()
  expect(reload()).toBe(true)
})

it('announces save status with a machine-readable timestamp', () => {
  const w = mount(AtlasSaveStatus, { props: { state: 'failed', label: 'Save failed', savedAt: '2026-01-01', timestamp: 'Yesterday' }, global: { stubs: { AtlasChip: { template: '<span><slot /></span>' } } } })
  expect(w.get('[role=status]').text()).toContain('Save failed')
  expect(w.get('time').attributes('datetime')).toBe('2026-01-01')
})

it('separates stay and discard actions', async () => {
  const w = mount(AtlasUnsavedChangesDialog, { props: { modelValue: true, title: 'Leave?', stayLabel: 'Stay', discardLabel: 'Discard' }, global: { stubs: { AtlasDialog: { template: '<div><slot name="actions" /></div>' }, AtlasButton: { template: '<button><slot /></button>' } } } })
  await w.get('button:first-child').trigger('click')
  expect(w.emitted('cancel')).toHaveLength(1)
  expect(w.emitted('discard')).toBeUndefined()
  await w.get('button:last-child').trigger('click')
  expect(w.emitted('discard')).toHaveLength(1)
})
