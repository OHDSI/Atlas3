import { mount } from '@vue/test-utils'
import { expect, it, vi } from 'vitest'
import AtlasSummaryCard from '@/components/ui/AtlasSummaryCard.vue'
import AtlasCollapsibleSection from '@/components/ui/AtlasCollapsibleSection.vue'

const global = { stubs: { AtlasIcon: true, AtlasSpacer: true, AtlasChip: { template: '<span><slot /></span>' } } }

it('keeps fixed sections visible without a toggle and restores the previous state', async () => {
  const w = mount(AtlasCollapsibleSection, { props: { fixed: true, title: 'Setup', description: 'Enter a name', badge: 1, defaultExpanded: false }, global })
  const header = w.get('.cs__header')
  expect(header.attributes('role')).toBeUndefined()
  await header.trigger('click')
  expect(w.get('p').isVisible()).toBe(true)
  await w.setProps({ fixed: false })
  expect(header.attributes('aria-expanded')).toBe('false')
  await header.trigger('keydown', { key: 'Enter' })
  expect(header.attributes('aria-expanded')).toBe('true')
})

it('does not toggle when using a keyboard action', async () => {
  const w = mount(AtlasCollapsibleSection, { props: { title: 'Setup' }, slots: { actions: '<button>Reset</button>' }, global })
  await w.get('button').trigger('keydown', { key: ' ' })
  expect(w.get('.cs__header').attributes('aria-expanded')).toBe('true')
})

it('uses a native non-submit button with visible status', async () => {
  const onClick = vi.fn()
  const w = mount(AtlasSummaryCard, { global, attrs: { onClick }, props: { title: 'Setup', status: { label: 'Ready', tone: 'success' } } })
  expect(w.get('button').attributes('type')).toBe('button')
  expect(w.text()).toContain('Ready')
  await w.trigger('click')
  expect(onClick).toHaveBeenCalledOnce()
})
