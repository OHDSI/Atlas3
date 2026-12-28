/**
 * Component Tests: ConfigPanel
 *
 * Tests for configuration panel component
 */

import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest'
import { mount, VueWrapper } from '@vue/test-utils'
import { createVuetify } from 'vuetify'
import { createPinia, setActivePinia } from 'pinia'
import * as components from 'vuetify/components'
import * as directives from 'vuetify/directives'
import { computed } from 'vue'
import ConfigPanel from '@/components/config/ConfigPanel.vue'
import { useUIStore } from '@/stores/ui'
import { useAuthStore } from '@/stores/auth'
import { getAuthConfig, setAuthConfig } from '@/config/auth.config'
import { usePluginMounts } from '@/composables/usePluginMounts'

const vuetify = createVuetify({ components, directives })

vi.mock('@/composables/useI18n', async () => {
  const { mockUseI18n } = await import('../../../helpers/i18n-mock')
  return mockUseI18n
})

vi.mock('@/composables/usePluginMounts', () => ({
  usePluginMounts: vi.fn(() => ({ items: computed(() => []) })),
}))

// Helper to mount ConfigPanel with stubs for layout components
function mountConfigPanel(options: any = {}) {
  return mount(ConfigPanel, {
    global: {
      plugins: [vuetify],
      ...options.global,
      stubs: {
        VNavigationDrawer: {
          name: 'VNavigationDrawer',
          template: '<div class="v-navigation-drawer"><slot /></div>',
          props: { modelValue: Boolean, location: String, temporary: Boolean, width: Number }
        },
        ...options.global?.stubs
      }
    }
  })
}

describe('ConfigPanel drawer and section navigation', () => {
  const sections = [
    { tab: 'cache', stored: 'cache', component: 'CacheManagementSection' },
    { tab: 'sources', stored: 'vocabulary', component: 'DataSourcesSection' },
    { tab: 'tags', stored: 'tags', component: 'TagManagementSection' },
    { tab: 'permissions', stored: 'permissions', component: 'PermissionsSection' },
  ] as const
  let wrapper: ReturnType<typeof mountConfigPanel>

  beforeEach(() => {
    setActivePinia(createPinia())
    vi.mocked(usePluginMounts).mockReturnValue({ items: computed(() => []) })
    useAuthStore().setUser({
      login: 'admin',
      displayName: 'Administrator',
      permissionIdx: { admin: ['admin:cache', 'admin:tags', 'admin:security'], read: ['read:source'] },
    })
    wrapper = mountConfigPanel({
      global: { stubs: Object.fromEntries(sections.map(({ component }) => [component, true])) },
    })
  })

  afterEach(() => {
    wrapper.unmount()
    useAuthStore().setUser(null)
  })

  it('starts closed and opens as a temporary right-hand drawer', async () => {
    const drawer = wrapper.getComponent({ name: 'VNavigationDrawer' })
    expect(drawer.props('modelValue')).toBe(false)
    expect(drawer.props('location')).toBe('right')
    expect(drawer.props('temporary')).toBe(true)
    useUIStore().openConfigPanel()
    await wrapper.vm.$nextTick()
    expect(drawer.props('modelValue')).toBe(true)
    expect(wrapper.findAllComponents({ name: 'VTab' }).map(tab => tab.props('value')))
      .toEqual(sections.map(({ tab }) => tab))
  })

  it.each(sections)('selects $tab and mounts only $component', async ({ tab, stored, component }) => {
    const ui = useUIStore()
    ui.setConfigPanelSection(tab === 'cache' ? 'tags' : 'cache')
    ui.openConfigPanel()
    await wrapper.vm.$nextTick()
    const button = wrapper.findAllComponents({ name: 'VTab' }).find(item => item.props('value') === tab)!
    await button.trigger('click')
    expect(ui.configPanelState.activeSection).toBe(stored)
    const visible = sections.filter(({ component: name }) => wrapper.findComponent({ name }).exists())
    expect(visible.map(section => section.component)).toEqual([component])
    ui.closeConfigPanel()
    await wrapper.vm.$nextTick()
    ui.openConfigPanel()
    await wrapper.vm.$nextTick()
    expect(wrapper.getComponent({ name: 'VTabs' }).props('modelValue')).toBe(tab)
  })
})

describe('ConfigPanel responsive drawer width', () => {
  let wrapper: VueWrapper
  const originalWidth = window.innerWidth

  beforeEach(() => {
    setActivePinia(createPinia())
    vi.mocked(usePluginMounts).mockReturnValue({ items: computed(() => []) })
    vi.spyOn(console, 'warn').mockImplementation(() => {})
  })

  afterEach(() => {
    if (wrapper) wrapper.unmount()
    global.innerWidth = originalWidth
    vi.restoreAllMocks()
  })

  function widthAt(viewport: number) {
    global.innerWidth = viewport
    wrapper = mountConfigPanel({
      global: {
        stubs: {
          CacheManagementSection: true,
          DataSourcesSection: true,
          TagManagementSection: true,
        },
      },
    })
    return wrapper.findComponent({ name: 'VNavigationDrawer' }).props('width')
  }

  it('caps the drawer width at 1400px on a wide desktop viewport', () => {
    expect(widthAt(1920)).toBe(1400)
  })

  it('uses 85% of the viewport between the floor and the cap', () => {
    expect(widthAt(1000)).toBe(850)
  })

  it('leaves a 12px gutter on each side on a mobile viewport', () => {
    expect(widthAt(375)).toBe(351)
  })

  it('never drops below the 300px floor on a very narrow viewport', () => {
    expect(widthAt(280)).toBe(300)
  })

  it('recalculates the width when the window is resized', async () => {
    expect(widthAt(1920)).toBe(1400)

    global.innerWidth = 1000
    window.dispatchEvent(new Event('resize'))
    await wrapper.vm.$nextTick()

    expect(wrapper.findComponent({ name: 'VNavigationDrawer' }).props('width')).toBe(850)
  })
})

describe('ConfigPanel plugin admin tabs', () => {
  let previousAuthEnabled: boolean

  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
    // vi.clearAllMocks() clears call history but not a prior
    // mockReturnValue(), so restore the no-plugin-tabs default explicitly to
    // keep tests order-independent.
    vi.mocked(usePluginMounts).mockReturnValue({ items: computed(() => []) })
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    // These tests assert tab visibility for specific permission grants, which
    // only means anything with authentication on. With it off — the test and
    // open-deployment default — every read-gated tab, Data Sources included,
    // is visible to everyone regardless of what the user was granted.
    previousAuthEnabled = getAuthConfig().userAuthenticationEnabled
    setAuthConfig({ userAuthenticationEnabled: true })
    useAuthStore().setUser({ login: 'reader', displayName: 'reader', permissionIdx: {} })
  })

  afterEach(() => {
    useAuthStore().setUser(null)
    setAuthConfig({ userAuthenticationEnabled: previousAuthEnabled })
  })

  function withPluginTab(icon?: string) {
    vi.mocked(usePluginMounts).mockReturnValue({
      items: computed(() => [
        {
          key: 'plugin:p1:audit',
          pluginId: 'p1',
          itemId: 'audit',
          surface: 'admin-tabs' as const,
          name: 'Audit',
          icon,
          order: 10,
          visible: true,
        },
      ]),
    })
  }

  it('renders a plugin admin tab', () => {
    withPluginTab('mdi-shield')

    const wrapper = mountConfigPanel({
      global: { stubs: { PluginParcelOutlet: true } },
    })

    expect(wrapper.find('[data-testid="config-tab-plugin:p1:audit"]').exists()).toBe(true)
  })

  it('suppresses the no-access alert when a plugin supplies the only visible tab', () => {
    withPluginTab()

    const wrapper = mountConfigPanel({
      global: { stubs: { PluginParcelOutlet: true } },
    })

    expect(wrapper.text()).not.toContain("You don't have access to any administrative settings.")
  })

  it('shows the no-access alert when there are no core and no plugin tabs', () => {
    const wrapper = mountConfigPanel({
      global: { stubs: { PluginParcelOutlet: true } },
    })

    expect(wrapper.text()).toContain("You don't have access to any administrative settings.")
  })

  // Regression (#324): Data Sources used to require admin:source just to see
  // the tab, so an ordinary Atlas user could not reach the source list and had
  // no way to pick their session vocabulary. Read access to sources is now
  // enough; the mutating controls inside the section carry their own write
  // guard (see DataSourcesSection.spec.ts).
  it('shows the Data Sources tab to a user with read:source but no admin permission', () => {
    useAuthStore().setUser({
      login: 'reader',
      displayName: 'reader',
      permissionIdx: { read: ['read:source'] },
    })

    const wrapper = mountConfigPanel({
      global: {
        stubs: {
          PluginParcelOutlet: true,
          CacheManagementSection: true,
          DataSourcesSection: true,
          TagManagementSection: true,
          PermissionsSection: true,
        },
      },
    })

    expect(wrapper.text()).toContain('Data Sources')
    expect(wrapper.text()).not.toContain("You don't have access to any administrative settings.")
  })

  it('shows the Data Sources tab to a user granted access to one specific source', () => {
    useAuthStore().setUser({
      login: 'reader',
      displayName: 'reader',
      permissionIdx: {},
      entityAccess: { source: { '3': ['READ'] } },
    })

    const wrapper = mountConfigPanel({
      global: {
        stubs: {
          PluginParcelOutlet: true,
          CacheManagementSection: true,
          DataSourcesSection: true,
          TagManagementSection: true,
          PermissionsSection: true,
        },
      },
    })

    expect(wrapper.text()).toContain('Data Sources')
  })

  it('still hides the Data Sources tab from a user with no source access at all', () => {
    const wrapper = mountConfigPanel({
      global: {
        stubs: {
          PluginParcelOutlet: true,
          CacheManagementSection: true,
          DataSourcesSection: true,
          TagManagementSection: true,
          PermissionsSection: true,
        },
      },
    })

    expect(wrapper.text()).not.toContain('Data Sources')
    expect(wrapper.text()).toContain("You don't have access to any administrative settings.")
  })

  it('shows the API Keys tab only to users with admin:apikeys', () => {
    const stubs = {
      PluginParcelOutlet: true,
      CacheManagementSection: true,
      DataSourcesSection: true,
      TagManagementSection: true,
      PermissionsSection: true,
      ApiKeysAdminSection: true,
    }
    const hidden = mountConfigPanel({ global: { stubs } })
    expect(hidden.find('[data-testid="config-tab-apikeys"]').exists()).toBe(false)
    hidden.unmount()

    useAuthStore().setUser({
      login: 'keyadmin',
      displayName: 'keyadmin',
      permissionIdx: { admin: ['admin:apikeys'] },
    })
    useUIStore().setConfigPanelSection('apikeys')
    const shown = mountConfigPanel({ global: { stubs } })

    expect(shown.find('[data-testid="config-tab-apikeys"]').exists()).toBe(true)
    expect(shown.findComponent({ name: 'ApiKeysAdminSection' }).exists()).toBe(true)
    expect(shown.text()).not.toContain("You don't have access to any administrative settings.")
    shown.unmount()
  })

  it('keeps drawer visibility and scroll position in sync with the UI store', async () => {
    const ui = useUIStore()
    const wrapper = mountConfigPanel()
    const drawer = wrapper.getComponent({ name: 'VNavigationDrawer' })
    drawer.vm.$emit('update:modelValue', true)
    await wrapper.vm.$nextTick()
    expect(ui.configPanelState.isOpen).toBe(true)

    const sections = wrapper.get('.config-panel__sections')
    sections.element.scrollTop = 85
    await sections.trigger('scroll')
    expect(ui.configPanelState.scrollPosition).toBe(85)

    drawer.vm.$emit('update:modelValue', false)
    await wrapper.vm.$nextTick()
    expect(ui.configPanelState.isOpen).toBe(false)
    sections.element.scrollTop = 0
    ui.openConfigPanel()
    await wrapper.vm.$nextTick()
    await wrapper.vm.$nextTick()
    expect(sections.element.scrollTop).toBe(85)

    await wrapper.get('[aria-label="Close configuration panel"]').trigger('click')
    expect(drawer.props('modelValue')).toBe(false)
    wrapper.unmount()
  })

  it.each([
    { admin: ['admin:cache', 'admin:security'], read: ['read:source'], section: 'CacheManagementSection' },
    { admin: ['admin:tags'], read: ['read:source'], section: 'DataSourcesSection' },
    { admin: ['admin:security'], read: [], section: 'PermissionsSection' },
  ])('prefers $section over a plugin when a saved tab disappears', ({ admin, read, section }) => {
    withPluginTab()
    useAuthStore().setUser({
      login: 'tester',
      displayName: 'tester',
      permissionIdx: { admin, read },
    })
    useUIStore().setConfigPanelSection('plugin:removed:reports')
    const wrapper = mountConfigPanel({
      global: {
        stubs: {
          PluginParcelOutlet: true,
          CacheManagementSection: true,
          DataSourcesSection: true,
          TagManagementSection: true,
          PermissionsSection: true,
        },
      },
    })
    expect(wrapper.findComponent({ name: section }).exists()).toBe(true)
    expect(wrapper.findComponent({ name: 'PluginParcelOutlet' }).exists()).toBe(false)
    wrapper.unmount()
  })

  it('selects a remaining plugin when the saved tab disappears and no core section is accessible', () => {
    withPluginTab()
    useUIStore().setConfigPanelSection('plugin:removed:reports')
    const wrapper = mountConfigPanel({ global: { stubs: { PluginParcelOutlet: true } } })
    expect(wrapper.getComponent({ name: 'PluginParcelOutlet' }).props()).toMatchObject({
      pluginId: 'p1', itemId: 'audit', surface: 'admin-tabs',
    })
    wrapper.unmount()
  })

  it('shows the no-access message when the last accessible plugin disappears', () => {
    useUIStore().setConfigPanelSection('plugin:removed:reports')
    const wrapper = mountConfigPanel()
    expect(wrapper.text()).toContain("You don't have access to any administrative settings.")
    expect(wrapper.findComponent({ name: 'CacheManagementSection' }).exists()).toBe(false)
    wrapper.unmount()
  })

  it('falls back to a visible section when the stored section belongs to a since-removed plugin tab', () => {
    withPluginTab()
    useAuthStore().setUser({
      login: 'tester',
      displayName: 'tester',
      permissionIdx: { admin: ['admin:tags'] },
    })

    const wrapper = mountConfigPanel({
      global: {
        stubs: {
          PluginParcelOutlet: true,
          CacheManagementSection: true,
          DataSourcesSection: true,
          TagManagementSection: true,
          PermissionsSection: true,
        },
      },
    })
    useUIStore().setConfigPanelSection('plugin:p1:audit')
    wrapper.unmount()

    // Simulate the plugin having been unregistered while the drawer was
    // closed: the store still holds the stale `plugin:p1:audit` key, but
    // usePluginMounts no longer resolves it to a tab.
    vi.mocked(usePluginMounts).mockReturnValue({ items: computed(() => []) })

    const reopened = mountConfigPanel({
      global: {
        stubs: {
          PluginParcelOutlet: true,
          CacheManagementSection: true,
          DataSourcesSection: true,
          TagManagementSection: true,
          PermissionsSection: true,
        },
      },
    })

    expect(reopened.text()).not.toContain("You don't have access to any administrative settings.")
    expect(reopened.findComponent({ name: 'TagManagementSection' }).exists()).toBe(true)
  })
})
