/**
 * LicenseAgreementDialog Component Tests
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, VueWrapper } from '@vue/test-utils'
import { createVuetify } from 'vuetify'
import * as components from 'vuetify/components'
import * as directives from 'vuetify/directives'
import { nextTick } from 'vue'
import LicenseAgreementDialog from '@/components/shared/LicenseAgreementDialog.vue'
import { tr } from '../../../helpers/i18n-mock'

// Mock useI18n composable
vi.mock('@/composables/useI18n', async () => {
  const { mockUseI18n } = await import('../../../helpers/i18n-mock')
  return mockUseI18n
})

const vuetify = createVuetify({ components, directives })

let wrapper: VueWrapper | null = null

function mountComponent(options = {}) {
  wrapper = mount(LicenseAgreementDialog, {
    global: {
      plugins: [vuetify]
    },
    attachTo: document.body,
    ...options
  })
  return wrapper
}

describe('LicenseAgreementDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(() => {
    if (wrapper) {
      wrapper.unmount()
      wrapper = null
    }
  })

  describe('Component Rendering', () => {
    it('should render AtlasDialog component', () => {
      const wrapper = mountComponent({
        props: {
          modelValue: true
        }
      })

      expect(wrapper.findComponent({ name: 'AtlasDialog' }).exists()).toBe(true)
    })

    it('should not display dialog when modelValue is false', () => {
      const wrapper = mountComponent({
        props: {
          modelValue: false
        }
      })

      const dialog = wrapper.findComponent({ name: 'AtlasDialog' })
      expect(dialog.props('modelValue')).toBe(false)
    })

    it('should display dialog when modelValue is true', () => {
      const wrapper = mountComponent({
        props: {
          modelValue: true
        }
      })

      const dialog = wrapper.findComponent({ name: 'AtlasDialog' })
      expect(dialog.props('modelValue')).toBe(true)
    })

    it('should render dialog with correct max-width', () => {
      const wrapper = mountComponent({
        props: {
          modelValue: true
        }
      })

      const dialog = wrapper.findComponent({ name: 'AtlasDialog' })
      expect(dialog.props('maxWidth')).toBe('900')
    })

    it('should not render a close button', async () => {
      mountComponent({
        props: {
          modelValue: true
        }
      })

      await nextTick()
      expect(document.body.querySelector('.atlas-dialog__header button')).toBeNull()
    })

    it('should render dialog as persistent', () => {
      const wrapper = mountComponent({
        props: {
          modelValue: true
        }
      })

      const dialog = wrapper.findComponent({ name: 'AtlasDialog' })
      expect(dialog.props('persistent')).toBe(true)
    })
  })

  describe('Content Rendering', () => {
    it('should render card with title', async () => {
      const _wrapper = mountComponent({
        props: {
          modelValue: true
        }
      })

      await nextTick()
      const html = document.body.innerHTML
      expect(html).toContain(tr('licenseAgreement.title'))
    })

    it('should render SNOMED license section in HTML', async () => {
      const _wrapper = mountComponent({
        props: {
          modelValue: true
        }
      })

      await nextTick()
      const html = document.body.innerHTML
      expect(html).toContain('SNOMED INTERNATIONAL SNOMED CT LICENSE AGREEMENT')
      expect(html).toContain(tr('licenseAgreement.description'))
    })

    it('should render HemOnc license section in HTML', async () => {
      const _wrapper = mountComponent({
        props: {
          modelValue: true
        }
      })

      await nextTick()
      const html = document.body.innerHTML
      expect(html).toContain('HemOnc license agreement')
      expect(html).toContain('HemOnc.org LLC')
    })

    it('should render external links in SNOMED section', async () => {
      const _wrapper = mountComponent({
        props: {
          modelValue: true
        }
      })

      await nextTick()
      const html = document.body.innerHTML
      expect(html).toContain('href="http://www.snomed.org"')
      expect(html).toContain('target="_blank"')
      expect(html).toContain('rel="noopener noreferrer"')
    })

    it('should render external links in HemOnc section', async () => {
      const _wrapper = mountComponent({
        props: {
          modelValue: true
        }
      })

      await nextTick()
      const html = document.body.innerHTML
      expect(html).toContain('href="mailto:licensing@hemonc.org"')
    })

    it('should render Accept button', () => {
      const wrapper = mountComponent({
        props: {
          modelValue: true
        }
      })

      const buttons = wrapper.findAllComponents({ name: 'AtlasButton' })
      const acceptButton = buttons.find(btn => btn.text().includes(tr('licenseAgreement.accept')))
      expect(acceptButton).toBeDefined()
    })

    it('should render Reject button', () => {
      const wrapper = mountComponent({
        props: {
          modelValue: true
        }
      })

      const buttons = wrapper.findAllComponents({ name: 'AtlasButton' })
      const rejectButton = buttons.find(btn => btn.text().includes(tr('licenseAgreement.reject')))
      expect(rejectButton).toBeDefined()
      expect(rejectButton?.props('variant')).toBe('ghost')
    })
  })

  describe('User Interactions', () => {
    it('should emit accept event when Accept button is clicked', async () => {
      const wrapper = mountComponent({
        props: {
          modelValue: true
        }
      })

      const buttons = wrapper.findAllComponents({ name: 'AtlasButton' })
      const acceptButton = buttons.find(btn => btn.text().includes(tr('licenseAgreement.accept')))

      await acceptButton?.trigger('click')

      expect(wrapper.emitted('accept')).toBeTruthy()
      expect(wrapper.emitted('accept')?.[0]).toEqual([])
    })

    it('should emit update:modelValue with false when Accept button is clicked', async () => {
      const wrapper = mountComponent({
        props: {
          modelValue: true
        }
      })

      const buttons = wrapper.findAllComponents({ name: 'AtlasButton' })
      const acceptButton = buttons.find(btn => btn.text().includes(tr('licenseAgreement.accept')))

      await acceptButton?.trigger('click')

      expect(wrapper.emitted('update:modelValue')).toBeTruthy()
      expect(wrapper.emitted('update:modelValue')?.[0]).toEqual([false])
    })

    it('should emit reject event when Reject button is clicked', async () => {
      const wrapper = mountComponent({
        props: {
          modelValue: true
        }
      })

      const buttons = wrapper.findAllComponents({ name: 'AtlasButton' })
      const rejectButton = buttons.find(btn => btn.text().includes(tr('licenseAgreement.reject')))

      await rejectButton?.trigger('click')

      expect(wrapper.emitted('reject')).toBeTruthy()
      expect(wrapper.emitted('reject')?.[0]).toEqual([])
    })

    it('should not emit update:modelValue when Reject button is clicked', async () => {
      const wrapper = mountComponent({
        props: {
          modelValue: true
        }
      })

      const buttons = wrapper.findAllComponents({ name: 'AtlasButton' })
      const rejectButton = buttons.find(btn => btn.text().includes(tr('licenseAgreement.reject')))

      await rejectButton?.trigger('click')

      // Only reject should be emitted, not update:modelValue
      expect(wrapper.emitted('reject')).toBeTruthy()
      expect(wrapper.emitted('update:modelValue')).toBeFalsy()
    })
  })

  describe('Props and Computed Properties', () => {
    it('should update showDialog computed property when modelValue changes', async () => {
      const wrapper = mountComponent({
        props: {
          modelValue: false
        }
      })

      expect(wrapper.findComponent({ name: 'AtlasDialog' }).props('modelValue')).toBe(false)

      await wrapper.setProps({ modelValue: true })

      expect(wrapper.findComponent({ name: 'AtlasDialog' }).props('modelValue')).toBe(true)
    })

    it('should emit update:modelValue when dialog is closed via v-model', async () => {
      const wrapper = mountComponent({
        props: {
          modelValue: true
        }
      })

      const dialog = wrapper.findComponent({ name: 'AtlasDialog' })
      await dialog.vm.$emit('update:modelValue', false)

      expect(wrapper.emitted('update:modelValue')).toBeTruthy()
      expect(wrapper.emitted('update:modelValue')?.[0]).toEqual([false])
    })
  })

  describe('Accessibility', () => {
    it('should have proper heading hierarchy', async () => {
      const _wrapper = mountComponent({
        props: {
          modelValue: true
        }
      })

      await nextTick()
      const html = document.body.innerHTML
      expect(html).toContain('<h2')
      expect(html).toContain('SNOMED')
    })

    it('should have descriptive button text', async () => {
      const _wrapper = mountComponent({
        props: {
          modelValue: true
        }
      })

      await nextTick()
      const html = document.body.innerHTML
      expect(html).toContain(tr('licenseAgreement.accept'))
      expect(html).toContain(tr('licenseAgreement.reject'))
    })

    it('should have proper link attributes for security', async () => {
      const _wrapper = mountComponent({
        props: {
          modelValue: true
        }
      })

      await nextTick()
      const html = document.body.innerHTML
      const hasSecureLinks = html.includes('target="_blank"') && html.includes('rel="noopener noreferrer"')
      expect(hasSecureLinks).toBe(true)
    })
  })
})
