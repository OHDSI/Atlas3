/**
 * Issue #300. The wrapper span is the point of this component: a disabled
 * button swallows pointer events, so a tooltip bound straight to it never
 * opens. Wrapping the button is what makes the explanation reachable.
 */
import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createVuetify } from 'vuetify'
import * as components from 'vuetify/components'
import * as directives from 'vuetify/directives'

import DisabledReasonTooltip from '@/components/shared/DisabledReasonTooltip.vue'

const vuetify = createVuetify({ components, directives })

global.ResizeObserver = vi.fn().mockImplementation(function () {
  return {
    observe: vi.fn(), unobserve: vi.fn(), disconnect: vi.fn(),
  }
})

function mountWith(reason: string, action = '') {
  return mount(DisabledReasonTooltip, {
    global: { plugins: [vuetify] },
    props: { reason, action },
    slots: { default: '<button data-testid="inner" disabled>Save</button>' },
  })
}

describe('DisabledReasonTooltip', () => {
  it('renders the slot content whether or not there is a reason', () => {
    expect(mountWith('').find('[data-testid="inner"]').exists()).toBe(true)
    expect(mountWith('No access').find('[data-testid="inner"]').exists()).toBe(true)
  })

  it('wraps the slot so a disabled control can still surface the tooltip', () => {
    const wrapper = mountWith('No access')
    const wrap = wrapper.find('[data-testid="disabled-reason-wrap"]')

    expect(wrap.exists()).toBe(true)
    expect(wrap.find('[data-testid="inner"]').exists()).toBe(true)
  })

  it('adds no wrapper when there is nothing to explain', () => {
    const wrapper = mountWith('')
    expect(wrapper.find('[data-testid="disabled-reason-wrap"]').exists()).toBe(false)
  })

  it('carries the reason as the accessible title too, not only the hover tooltip', () => {
    // A Vuetify tooltip renders into an overlay on hover, so the reason would
    // otherwise be unreachable to anyone not using a mouse.
    const wrap = mountWith('You do not own this cohort').find('[data-testid="disabled-reason-wrap"]')
    expect(wrap.attributes('title')).toBe('You do not own this cohort')
  })

  describe('action (issue #643)', () => {
    it('wraps an enabled icon button so its action shows on hover and focus', () => {
      const wrapper = mountWith('', 'Delete')
      const wrap = wrapper.find('[data-testid="action-tooltip-wrap"]')
      expect(wrap.exists()).toBe(true)
      expect(wrap.find('[data-testid="inner"]').exists()).toBe(true)
      // No native title while enabled: it would show a second, browser-styled tooltip.
      expect(wrap.attributes('title')).toBeUndefined()
    })

    it('opens on keyboard focus of the button inside, since focus does not bubble to the wrapper', async () => {
      const wrapper = mount(DisabledReasonTooltip, {
        global: { plugins: [vuetify] },
        props: { action: 'Delete' },
        slots: { default: '<button data-testid="inner">x</button>' },
        attachTo: document.body,
      })
      const tooltip = wrapper.findComponent({ name: 'VTooltip' })
      expect(tooltip.props('modelValue')).toBeFalsy()
      await wrapper.find('[data-testid="inner"]').trigger('focusin')
      await new Promise(r => setTimeout(r, 50))
      expect(tooltip.emitted('update:modelValue')?.at(-1)).toEqual([true])
      wrapper.unmount()
    })

    it('names the action alongside the reason while disabled', () => {
      const wrap = mountWith('You do not have permission for this action', 'Delete')
        .find('[data-testid="disabled-reason-wrap"]')
      expect(wrap.attributes('title')).toBe('Delete: You do not have permission for this action')
    })
  })
})
