import { mount } from '@vue/test-utils'
import { it, expect, vi } from 'vitest'
import { createVuetify } from 'vuetify'
import * as components from 'vuetify/components'
import * as directives from 'vuetify/directives'
import AtlasSplitButton from '@/components/ui/AtlasSplitButton.vue'
import AtlasSelect from '@/components/ui/AtlasSelect.vue'
import AtlasTextField from '@/components/ui/AtlasTextField.vue'

vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
const global = { plugins: [createVuetify({ components, directives })] }

it('keeps the menu distinct from the primary action and blocks both while disabled', async () => {
  const w = mount(AtlasSplitButton, { global, props: { label: 'Run', menuLabel: 'Run options' } })
  const [run, menu] = w.findAll('button')
  expect(menu.attributes('aria-label')).toBe('Run options')
  await run.trigger('click')
  expect(w.emitted('click')).toHaveLength(1)
  await w.setProps({ disabled: true })
  expect(menu.attributes('disabled')).toBeDefined()
  expect(run.attributes('disabled')).toBeDefined()
  w.unmount()
})

it.each([AtlasSelect, AtlasTextField])('prefers the required marker over optional copy', async component => {
  const w = mount(component, { global, props: { label: 'Name', optionalLabel: 'optional', items: [] } })
  expect(w.text()).toContain('Name (optional)')
  await w.setProps({ required: true })
  expect(w.text()).toContain('Name *')
  expect(w.text()).not.toContain('optional')
  w.unmount()
})
