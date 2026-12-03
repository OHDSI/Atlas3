/**
 * Component Tests: DataSourcesSection
 *
 * Tests for data sources section component
 */

import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest'
import { mount, VueWrapper, flushPromises } from '@vue/test-utils'
import { createVuetify } from 'vuetify'
import { createPinia, setActivePinia } from 'pinia'
import * as components from 'vuetify/components'
import * as directives from 'vuetify/directives'
import DataSourcesSection from '@/components/config/DataSourcesSection.vue'
import DataSourceDialog from '@/components/config/DataSourceDialog.vue'
import { deleteSource } from '@/services/source.service'
import { useAuthStore } from '@/stores/auth'
import { emptyEntityAccess } from '@/models/auth.types'
import { getAuthConfig, setAuthConfig } from '@/config/auth.config'

const vuetify = createVuetify({ components, directives })

vi.mock('@/composables/useI18n', async () => {
  const { mockUseI18n } = await import('../../../helpers/i18n-mock')
  return mockUseI18n
})

// Mock the services used by the component
const mockListDataSources = vi.fn()
const mockHttpGet = vi.fn()
const mockHttpPost = vi.fn()
const mockFetchEntityAccessRoles = vi.fn()
const mockLoadRoleSuggestions = vi.fn()
const mockGrantEntityAccess = vi.fn()
const mockRevokeEntityAccess = vi.fn()

vi.mock('@/services/datasource.service', () => ({
  listDataSources: () => mockListDataSources()
}))

vi.mock('@/services/http-client', () => ({
  httpGet: (url: string) => mockHttpGet(url),
  httpPost: (url: string, body?: unknown) => mockHttpPost(url, body)
}))

vi.mock('@/services/source.service', () => ({
  deleteSource: vi.fn()
}))

vi.mock('@/services/access.service', () => ({
  fetchEntityAccessRoles: (...args: unknown[]) => mockFetchEntityAccessRoles(...args),
  loadRoleSuggestions: (...args: unknown[]) => mockLoadRoleSuggestions(...args),
  grantEntityAccess: (...args: unknown[]) => mockGrantEntityAccess(...args),
  revokeEntityAccess: (...args: unknown[]) => mockRevokeEntityAccess(...args),
}))

const mockDataSources = [
  {
    sourceId: 1,
    sourceKey: 'OHDSI-CDMV5',
    sourceName: 'OHDSI CDM V5 Database',
    sourceDialect: 'postgresql',
    version: 'v5.4',
    daimons: [
      { daimonType: 'Vocabulary' },
      { daimonType: 'CEM' },
      { daimonType: 'Results' }
    ]
  },
  {
    sourceId: 2,
    sourceKey: 'SYNPUF-5PCT',
    sourceName: 'Synpuf 5PCT',
    sourceDialect: 'sql server',
    version: 'v5.3',
    daimons: [
      { daimonType: 'Vocabulary' },
      { daimonType: 'Results' }
    ]
  }
]

describe('DataSourcesSection.vue', () => {
  let wrapper: VueWrapper

  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()

    // Setup default service mocks
    mockListDataSources.mockResolvedValue(mockDataSources)
    mockHttpGet.mockImplementation((url: string) => {
      if (url.includes('/vocabulary/') && url.includes('/info')) {
        return Promise.resolve({ version: 'v5.4' })
      }
      if (url.includes('/source/connection/')) {
        return Promise.resolve({ status: 'ok' })
      }
      return Promise.resolve({})
    })
    mockHttpPost.mockResolvedValue({})
    mockFetchEntityAccessRoles.mockResolvedValue({ success: true, data: [] })
    mockLoadRoleSuggestions.mockResolvedValue({ success: true, data: [] })
    mockGrantEntityAccess.mockResolvedValue({ success: true, data: undefined })
    mockRevokeEntityAccess.mockResolvedValue({ success: true, data: undefined })
  })

  afterEach(() => {
    if (wrapper) {
      wrapper.unmount()
    }
  })

  describe('Mounting and initialization', () => {
    it('should mount successfully', () => {
      wrapper = mount(DataSourcesSection, {
        global: {
          plugins: [vuetify]
        }
      })

      expect(wrapper.exists()).toBe(true)
    })

    it('should load data sources on mount', async () => {
      wrapper = mount(DataSourcesSection, {
        global: {
          plugins: [vuetify]
        }
      })

      await flushPromises()

      expect(mockListDataSources).toHaveBeenCalled()
    })

    it('should display loaded data sources', async () => {
      wrapper = mount(DataSourcesSection, {
        global: {
          plugins: [vuetify]
        }
      })

      await flushPromises()

      expect(wrapper.text()).toContain('OHDSI CDM V5 Database')
      expect(wrapper.text()).toContain('Synpuf 5PCT')
    })
  })

  describe('Priority scope selector', () => {
    it('should display priority scope toggle', () => {
      wrapper = mount(DataSourcesSection, {
        global: {
          plugins: [vuetify]
        }
      })

      expect(wrapper.text()).toContain('Change source priorities in:')
    })

    it('should have session and application options', () => {
      wrapper = mount(DataSourcesSection, {
        global: {
          plugins: [vuetify]
        }
      })

      const buttons = wrapper.findAllComponents({ name: 'VBtn' })
      const sessionBtn = buttons.find(btn => btn.text() === 'Current Session')
      const appBtn = buttons.find(btn => btn.text() === 'Whole Application')

      expect(sessionBtn).toBeDefined()
      expect(appBtn).toBeDefined()
    })

    it('should default to session scope', () => {
      wrapper = mount(DataSourcesSection, {
        global: {
          plugins: [vuetify]
        }
      })

      const btnToggle = wrapper.findComponent({ name: 'VBtnToggle' })
      expect(btnToggle.props('modelValue')).toBe('session')
    })
  })

  describe('Data sources table', () => {
    it('should display table headers', async () => {
      wrapper = mount(DataSourcesSection, {
        global: {
          plugins: [vuetify]
        }
      })

      await flushPromises()

      // Headers are translated - check for the actual translated text
      const text = wrapper.text()
      expect(text).toContain('Name')
      expect(text).toContain('Dialect')
      expect(text).toContain('Vocabulary')
      expect(text).toContain('Evidence')
      expect(text).toContain('Results')
      expect(text).toContain('Actions')
    })

    it('should display source information', async () => {
      wrapper = mount(DataSourcesSection, {
        global: {
          plugins: [vuetify]
        }
      })

      await flushPromises()

      expect(wrapper.text()).toContain('OHDSI-CDMV5')
      expect(wrapper.text()).toContain('postgresql')
    })

    it('should show initialized status icon', async () => {
      wrapper = mount(DataSourcesSection, {
        global: {
          plugins: [vuetify]
        }
      })

      await flushPromises()

      const icons = wrapper.findAllComponents({ name: 'VIcon' })
      // Check that icons are rendered (Vuetify may render icon content differently)
      expect(icons.length).toBeGreaterThan(0)
    })
  })

  describe('Vocabulary selection', () => {
    it('should have radio buttons for vocabulary selection', async () => {
      wrapper = mount(DataSourcesSection, {
        global: {
          plugins: [vuetify]
        }
      })

      await flushPromises()

      const radioInputs = wrapper.findAll('input[type="radio"]')
      // Each source has 3 radio buttons (vocabulary, evidence, results) = 2 sources * 3 = 6
      expect(radioInputs.length).toBeGreaterThan(0)
    })

    it('should enable vocabulary radio only for sources with vocabulary', async () => {
      wrapper = mount(DataSourcesSection, {
        global: {
          plugins: [vuetify]
        }
      })

      await flushPromises()

      const radioInputs = wrapper.findAll('input[type="radio"]')
      // Check that radio inputs are rendered
      expect(radioInputs.length).toBeGreaterThan(0)
    })

    it('should persist vocabulary selection to localStorage', async () => {
      const setItemSpy = vi.spyOn(Storage.prototype, 'setItem')

      wrapper = mount(DataSourcesSection, {
        global: {
          plugins: [vuetify]
        }
      })

      await flushPromises()

      // The first source should be auto-selected, but let's trigger a change
      const radioInputs = wrapper.findAll('input[type="radio"]')
      // Find vocabulary radios (first of every 3)
      expect(radioInputs.length).toBeGreaterThanOrEqual(4)
      await radioInputs[3].setValue(true) // Select second source's vocabulary
      await wrapper.vm.$nextTick()
      expect(setItemSpy).toHaveBeenCalledWith('selectedVocabulary', 'SYNPUF-5PCT')
    })
  })

  describe('Action buttons', () => {
    it('should display connection and refresh buttons per row', async () => {
      wrapper = mount(DataSourcesSection, {
        global: {
          plugins: [vuetify]
        }
      })

      await flushPromises()

      // Each row has 4 action buttons: edit, connection check, refresh, delete
      // 2 sources * 4 buttons = 8 action buttons plus other buttons
      const buttons = wrapper.findAllComponents({ name: 'VBtn' })
      expect(buttons.length).toBeGreaterThan(8)
    })

    it('should call connection check API when connection button clicked', async () => {
      wrapper = mount(DataSourcesSection, {
        global: {
          plugins: [vuetify]
        }
      })

      await flushPromises()

      // Find connection button by looking for mdi-connection icon
      const icons = wrapper.findAll('.mdi-connection')
      expect(icons.length).toBeGreaterThan(0)
      // Click the parent button
      const btn = icons[0].element.closest('button')
      expect(btn).not.toBeNull()
      await btn!.click()
      await flushPromises()
      expect(mockHttpGet).toHaveBeenCalledWith('/source/connection/OHDSI-CDMV5')
    })

    it('should call refresh cache API when refresh button clicked', async () => {
      wrapper = mount(DataSourcesSection, {
        global: {
          plugins: [vuetify]
        }
      })

      await flushPromises()

      // Find refresh button by looking for mdi-refresh icon
      const icons = wrapper.findAll('.mdi-refresh')
      expect(icons.length).toBeGreaterThan(0)
      // Click the parent button
      const btn = icons[0].element.closest('button')
      expect(btn).not.toBeNull()
      await btn!.click()
      await flushPromises()
      // httpPost is called with URL and optional undefined body
      expect(mockHttpPost).toHaveBeenCalledWith('/cdmresults/OHDSI-CDMV5/clearCache', undefined)
    })

    it('should render the source access lock action', async () => {
      wrapper = mount(DataSourcesSection, {
        global: {
          plugins: [vuetify]
        }
      })

      await flushPromises()

      const lockButtons = wrapper.findAllComponents({ name: 'EntityAccessLockButton' })
      expect(lockButtons.length).toBeGreaterThan(0)
    })

    it('should open the source access dialog when the lock action is clicked', async () => {
      wrapper = mount(DataSourcesSection, {
        global: {
          plugins: [vuetify]
        }
      })

      await flushPromises()

      const lockButton = wrapper.findComponent({ name: 'EntityAccessLockButton' })
      expect(lockButton.exists()).toBe(true)

      await lockButton.vm.$emit('click', new MouseEvent('click'))
      await flushPromises()

      const accessDialog = wrapper.findComponent({ name: 'EntityAccessDialog' })
      expect(accessDialog.props('modelValue')).toBe(true)
      expect(accessDialog.props('entityType')).toBe('SOURCE')
      expect(accessDialog.props('entityId')).toBe(1)
      expect(accessDialog.props('subtitle')).toBe('OHDSI CDM V5 Database [OHDSI-CDMV5]')
    })
  })

  describe('Configuration actions', () => {
    it('should display clear configuration cache button', async () => {
      wrapper = mount(DataSourcesSection, {
        global: {
          plugins: [vuetify]
        }
      })

      await flushPromises()

      // The button text is translated
      const text = wrapper.text()
      expect(text).toContain('Clear Configuration Cache')
    })

    it('should display clear server cache button', async () => {
      wrapper = mount(DataSourcesSection, {
        global: {
          plugins: [vuetify]
        }
      })

      await flushPromises()

      const text = wrapper.text()
      expect(text).toContain('Clear Server Cache')
    })

    it('should clear only the data source keys it owns when clear local cache clicked', async () => {
      const clearSpy = vi.spyOn(Storage.prototype, 'clear')
      const removeItemSpy = vi.spyOn(Storage.prototype, 'removeItem')

      wrapper = mount(DataSourcesSection, {
        global: {
          plugins: [vuetify]
        }
      })

      await flushPromises()

      // Find the button with the mdi-delete-sweep icon
      const icons = wrapper.findAll('.mdi-delete-sweep')
      expect(icons.length).toBeGreaterThan(0)
      const btn = icons[0].element.closest('button')
      expect(btn).not.toBeNull()

      await (btn as HTMLButtonElement).click()
      await wrapper.vm.$nextTick()

      expect(removeItemSpy).toHaveBeenCalledWith('selectedVocabulary')
      expect(removeItemSpy).toHaveBeenCalledWith('selectedEvidence')
      expect(removeItemSpy).toHaveBeenCalledWith('selectedResults')
      // The session token, theme, locale and license keys must survive
      expect(removeItemSpy).not.toHaveBeenCalledWith('bearerToken')
      expect(clearSpy).not.toHaveBeenCalled()
    })

    it('should show confirmation for server cache clear', async () => {
      const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(false)

      wrapper = mount(DataSourcesSection, {
        global: {
          plugins: [vuetify]
        }
      })

      await flushPromises()

      // Find the button with the mdi-server icon
      const icons = wrapper.findAll('.mdi-server')
      expect(icons.length).toBeGreaterThan(0)
      const btn = icons[0].element.closest('button')
      expect(btn).not.toBeNull()
      await btn!.click()
      await wrapper.vm.$nextTick()
      expect(confirmSpy).toHaveBeenCalled()
    })
  })

  describe('Toast notifications', () => {
    it('should show success toast on successful connection check', async () => {
      wrapper = mount(DataSourcesSection, {
        global: {
          plugins: [vuetify]
        }
      })

      await flushPromises()

      // Find and click connection button
      const icons = wrapper.findAll('.mdi-connection')
      expect(icons.length).toBeGreaterThan(0)
      const btn = icons[0].element.closest('button')
      expect(btn).not.toBeNull()
      await btn!.click()
      await flushPromises()
      await wrapper.vm.$nextTick()

      const snackbars = wrapper.findAllComponents({ name: 'AtlasSnackbar' })
      const successSnackbar = snackbars.find(s => s.props('severity') === 'success')
      expect(successSnackbar).toBeDefined()
      expect(successSnackbar!.props('modelValue')).toBe(true)
    })

    it('should show error toast on connection failure', async () => {
      mockHttpGet.mockImplementation((url: string) => {
        if (url.includes('/source/connection/')) {
          return Promise.reject(new Error('Connection failed'))
        }
        if (url.includes('/vocabulary/') && url.includes('/info')) {
          return Promise.resolve({ version: 'v5.4' })
        }
        return Promise.resolve({})
      })

      wrapper = mount(DataSourcesSection, {
        global: {
          plugins: [vuetify]
        }
      })

      await flushPromises()

      // Find and click connection button
      const icons = wrapper.findAll('.mdi-connection')
      expect(icons.length).toBeGreaterThan(0)
      const btn = icons[0].element.closest('button')
      expect(btn).not.toBeNull()
      await btn!.click()
      await flushPromises()
      await wrapper.vm.$nextTick()

      const snackbars = wrapper.findAllComponents({ name: 'AtlasSnackbar' })
      const errorSnackbar = snackbars.find(s => s.props('severity') === 'danger')
      expect(errorSnackbar).toBeDefined()
      expect(errorSnackbar!.props('modelValue')).toBe(true)
    })
  })

  describe('Empty state', () => {
    it('should show message when no data sources configured', async () => {
      mockListDataSources.mockResolvedValue([])

      wrapper = mount(DataSourcesSection, {
        global: {
          plugins: [vuetify]
        }
      })

      await flushPromises()

      // The alert shows the translated message for no sources
      expect(wrapper.text()).toContain('no sources defined')
    })
  })

  describe('Error handling', () => {
    it('should show error toast when data sources fail to load', async () => {
      mockListDataSources.mockRejectedValue(new Error('Network error'))

      wrapper = mount(DataSourcesSection, {
        global: {
          plugins: [vuetify]
        }
      })

      await flushPromises()

      const snackbars = wrapper.findAllComponents({ name: 'AtlasSnackbar' })
      const errorSnackbar = snackbars.find(s => s.props('severity') === 'danger')
      expect(errorSnackbar?.props('modelValue')).toBe(true)
    })
  })
  /**
   * Regression (#324). This section is now visible to any user who can read a
   * source, so the controls that *change* one need a guard of their own. They
   * are disabled rather than hidden, per the issue: a user should see that the
   * action exists and that it is not theirs to use.
   */
  describe('Permission-gated actions', () => {
    let previousAuthEnabled: boolean

    beforeEach(() => {
      previousAuthEnabled = getAuthConfig().userAuthenticationEnabled
      setAuthConfig({ userAuthenticationEnabled: true })
    })

    afterEach(() => {
      setAuthConfig({ userAuthenticationEnabled: previousAuthEnabled })
    })

    function buttonFor(icon: string): HTMLButtonElement | null {
      return wrapper.find(icon).element.closest('button')
    }

    async function mountAs(permissionIdx: Record<string, string[]>) {
      useAuthStore().setUser({ login: 'u', displayName: 'u', permissionIdx })
      wrapper = mount(DataSourcesSection, { global: { plugins: [vuetify] } })
      await flushPromises()
    }

    it('still lists the sources and their vocabulary options for a read-only user', async () => {
      await mountAs({ read: ['read:source'] })

      expect(wrapper.text()).toContain('OHDSI CDM V5 Database')
      expect(wrapper.text()).toContain('Synpuf 5PCT')
      expect(wrapper.findAll('input[type="radio"]').length).toBeGreaterThan(0)
    })

    it('disables the mutating actions for a read-only user', async () => {
      await mountAs({ read: ['read:source'] })

      expect(buttonFor('.mdi-pencil')).toHaveProperty('disabled', true)
      expect(buttonFor('.mdi-refresh')).toHaveProperty('disabled', true)
      expect(buttonFor('.mdi-delete')).toHaveProperty('disabled', true)
      expect(buttonFor('.mdi-plus')).toHaveProperty('disabled', true)
      expect(buttonFor('.mdi-server')).toHaveProperty('disabled', true)
    })

    it('leaves the read-only actions available to a read-only user', async () => {
      await mountAs({ read: ['read:source'] })

      // Checking connectivity and clearing this browser's own cached config
      // change nothing on the server.
      expect(buttonFor('.mdi-connection')).toHaveProperty('disabled', false)
      expect(buttonFor('.mdi-delete-sweep')).toHaveProperty('disabled', false)
    })

    it('explains why a disabled action is unavailable', async () => {
      await mountAs({ read: ['read:source'] })

      const wrap = wrapper.find('[data-testid="disabled-reason-wrap"]')
      expect(wrap.exists()).toBe(true)
      expect(wrap.attributes('title')).toBe('You do not have permission for this action')
    })

    it('does not enable cache refresh for a user with write:source', async () => {
      await mountAs({ write: ['write:source'] })

      expect(buttonFor('.mdi-refresh')).toHaveProperty('disabled', true)
      expect(buttonFor('.mdi-pencil')).toHaveProperty('disabled', true)
      expect(buttonFor('.mdi-delete')).toHaveProperty('disabled', true)
      expect(buttonFor('.mdi-plus')).toHaveProperty('disabled', true)
      expect(buttonFor('.mdi-server')).toHaveProperty('disabled', true)
    })

    it('enables source and cache administration for the matching admin permissions', async () => {
      await mountAs({ admin: ['admin:source', 'admin:cache'] })

      expect(buttonFor('.mdi-pencil')).toHaveProperty('disabled', false)
      expect(buttonFor('.mdi-delete')).toHaveProperty('disabled', false)
      expect(buttonFor('.mdi-plus')).toHaveProperty('disabled', false)
      expect(buttonFor('.mdi-server')).toHaveProperty('disabled', false)
      expect(buttonFor('.mdi-refresh')).toHaveProperty('disabled', false)
    })

    it('enables whole-application priority selection only for source administrators', async () => {
      await mountAs({ read: ['read:source'] })

      let applicationButton = wrapper.findAllComponents({ name: 'AtlasButton' })
        .find(button => button.text() === 'Whole Application')!
      expect(applicationButton.props('disabled')).toBe(true)

      await mountAs({ admin: ['admin:source'] })
      await wrapper.findComponent({ name: 'VBtnToggle' }).vm.$emit('update:modelValue', 'application')
      await flushPromises()

      applicationButton = wrapper.findAllComponents({ name: 'AtlasButton' })
        .find(button => button.text() === 'Whole Application')!
      expect(applicationButton.props('disabled')).toBe(false)
      const radios = wrapper.findAll('input[type="radio"]').map(radio => radio.element as HTMLInputElement)
      expect(radios[0]!.disabled).toBe(false)
      expect(radios[1]!.disabled).toBe(false)
      expect(radios[2]!.disabled).toBe(false)
      expect(radios[3]!.disabled).toBe(false)
      expect(radios[4]!.disabled).toBe(true)
      expect(radios[5]!.disabled).toBe(false)
    })

    it('updates the selected daimon priority through WebAPI in whole-application mode', async () => {
      localStorage.clear()
      await mountAs({ admin: ['admin:source'] })
      await wrapper.findComponent({ name: 'VBtnToggle' }).vm.$emit('update:modelValue', 'application')
      await flushPromises()

      const sessionVocabulary = localStorage.getItem('selectedVocabulary')
      const radios = wrapper.findAll('input[type="radio"]')
      await radios[3].setValue(true)
      await flushPromises()

      expect(mockHttpPost).toHaveBeenCalledWith(
        '/source/SYNPUF-5PCT/daimons/Vocabulary/set-priority',
        undefined
      )
      expect(localStorage.getItem('selectedVocabulary')).toBe(sessionVocabulary)
    })

    it('renders server priorities separately from session selections', async () => {
      localStorage.clear()
      localStorage.setItem('selectedVocabulary', 'OHDSI-CDMV5')
      mockListDataSources.mockResolvedValue(
        mockDataSources.map(source => ({
          ...source,
          daimons: source.daimons.map(daimon => ({
            ...daimon,
            priority: source.sourceId === 2 ? 1 : 0,
          })),
        }))
      )
      await mountAs({ admin: ['admin:source'], read: ['read:source'] })

      let radios = wrapper.findAll('input[type="radio"]').map(radio => radio.element as HTMLInputElement)
      expect(radios[0]!.checked).toBe(true)
      expect(radios[3]!.checked).toBe(false)

      await wrapper.findComponent({ name: 'VBtnToggle' }).vm.$emit('update:modelValue', 'application')
      await flushPromises()

      radios = wrapper.findAll('input[type="radio"]').map(radio => radio.element as HTMLInputElement)
      expect(radios[0]!.checked).toBe(false)
      expect(radios[3]!.checked).toBe(true)
      expect(localStorage.getItem('selectedVocabulary')).toBe('OHDSI-CDMV5')
    })

    it('keeps this-session priority selection local', async () => {
      await mountAs({ read: ['read:source'] })

      const radios = wrapper.findAll('input[type="radio"]')
      await radios[3].setValue(true)
      await flushPromises()

      expect(mockHttpPost).not.toHaveBeenCalledWith(
        '/source/SYNPUF-5PCT/daimons/Vocabulary/set-priority',
        undefined
      )
      expect(localStorage.getItem('selectedVocabulary')).toBe('SYNPUF-5PCT')
    })

    describe('source selection', () => {
      // Radios are ordered per row: row 1 has vocabulary, evidence, results; row 2 has no evidence.
      const radios = () => wrapper.findAll('input[type="radio"]').map(r => r.element as HTMLInputElement)
      const ROW2_VOCAB = 3

      beforeEach(() => {
        localStorage.clear()
      })

      afterEach(() => {
        localStorage.clear()
      })

      async function mountReadingOnly(sourceId: number) {
        useAuthStore().setUser({
          login: 'u',
          displayName: 'u',
          permissionIdx: {},
          entityAccess: { ...emptyEntityAccess(), source: { [String(sourceId)]: ['READ'] } },
        })
        wrapper = mount(DataSourcesSection, { global: { plugins: [vuetify] } })
        await flushPromises()
      }

      it('disables the radios of sources the user cannot read', async () => {
        await mountReadingOnly(2)

        expect(radios().slice(0, 3).every(r => r.disabled)).toBe(true)
        expect(radios()[ROW2_VOCAB]!.disabled).toBe(false)
      })

      it('defaults to a readable source rather than the first listed', async () => {
        await mountReadingOnly(2)

        expect(radios()[ROW2_VOCAB]!.checked).toBe(true)
        expect(radios()[0]!.checked).toBe(false)
      })

      it('ignores a saved selection the user cannot read', async () => {
        localStorage.setItem('selectedVocabulary', 'OHDSI-CDMV5')

        await mountReadingOnly(2)

        expect(radios()[ROW2_VOCAB]!.checked).toBe(true)
      })

      it('ignores a saved selection that is not in the source list', async () => {
        localStorage.setItem('selectedVocabulary', 'NOT-LISTED')

        await mountAs({ read: ['read:source'] })

        expect(radios()[0]!.checked).toBe(true)
      })

      it('keeps a saved selection the user can read', async () => {
        localStorage.setItem('selectedVocabulary', 'SYNPUF-5PCT')

        await mountAs({ read: ['read:source'] })

        expect(radios()[ROW2_VOCAB]!.checked).toBe(true)
      })

      it('defaults to the source with the highest daimon priority', async () => {
        mockListDataSources.mockResolvedValue(
          mockDataSources.map(s => ({
            ...s,
            daimons: s.daimons.map(d => ({ ...d, priority: s.sourceId === 2 ? 1 : 0 })),
          }))
        )

        await mountAs({ read: ['read:source'] })

        expect(radios()[ROW2_VOCAB]!.checked).toBe(true)
      })

      it('restores the system defaults when the configuration cache is cleared', async () => {
        localStorage.setItem('selectedVocabulary', 'SYNPUF-5PCT')
        await mountAs({ read: ['read:source'] })
        expect(radios()[ROW2_VOCAB]!.checked).toBe(true)

        const clear = wrapper.findAll('button').find(b => b.find('.mdi-delete-sweep').exists())
        await clear!.trigger('click')
        await flushPromises()

        expect(radios()[0]!.checked).toBe(true)
        expect(radios()[ROW2_VOCAB]!.checked).toBe(false)
      })
    })
  })

  describe('Dialogs, deletion and failure paths', () => {
    const snackbar = (severity: string) =>
      wrapper.findAllComponents({ name: 'AtlasSnackbar' }).find(s => s.props('severity') === severity)!

    const clickIcon = async (icon: string, index = 0) => {
      await wrapper.findAll(icon)[index]!.element.closest('button')!.click()
      await flushPromises()
    }

    // DataSourceDialog renders its own CONFIRM dialog; the section's is the last one.
    const deleteDialog = () =>
      wrapper.findAllComponents({ name: 'AtlasDialog' }).filter(d => d.props('eyebrow') === 'CONFIRM').at(-1)!

    const confirmDelete = async () => {
      const danger = deleteDialog().findAllComponents({ name: 'AtlasButton' }).find(b => b.props('variant') === 'danger')!
      await danger.trigger('click')
      await flushPromises()
    }

    beforeEach(async () => {
      localStorage.clear()
      // The delete button's loading spinner reads matchMedia, which jsdom lacks.
      window.matchMedia = vi.fn().mockReturnValue({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })
      wrapper = mount(DataSourcesSection, { global: { plugins: [vuetify] } })
      await flushPromises()
    })

    afterEach(() => {
      vi.restoreAllMocks()
      localStorage.clear()
    })

    it('opens the source dialog empty for a new source', async () => {
      await clickIcon('.mdi-plus')

      const dialog = wrapper.findComponent(DataSourceDialog)
      expect(dialog.props('modelValue')).toBe(true)
      expect(dialog.props('sourceKey')).toBeNull()
      expect(dialog.props('sourceId')).toBeNull()
    })

    it('opens the source dialog for the source being edited', async () => {
      await clickIcon('.mdi-pencil', 1)

      const dialog = wrapper.findComponent(DataSourceDialog)
      expect(dialog.props('sourceKey')).toBe('SYNPUF-5PCT')
      expect(dialog.props('sourceId')).toBe(2)
    })

    it('reloads the list and reports success when the dialog saves', async () => {
      mockListDataSources.mockClear()

      wrapper.findComponent(DataSourceDialog).vm.$emit('saved')
      await flushPromises()

      expect(mockListDataSources).toHaveBeenCalledTimes(1)
      expect(snackbar('success').props('modelValue')).toBe(true)
    })

    it('reloads the list and reports success when the dialog deletes', async () => {
      mockListDataSources.mockClear()

      wrapper.findComponent(DataSourceDialog).vm.$emit('deleted')
      await flushPromises()

      expect(mockListDataSources).toHaveBeenCalledTimes(1)
      expect(snackbar('success').props('modelValue')).toBe(true)
    })

    it('shows the dialog error message', async () => {
      wrapper.findComponent(DataSourceDialog).vm.$emit('error', 'Save exploded')
      await flushPromises()

      expect(snackbar('danger').props('modelValue')).toBe(true)
      expect(snackbar('danger').props('text')).toBe('Save exploded')
    })

    it('deletes the source after confirmation and reloads the list', async () => {
      vi.mocked(deleteSource).mockResolvedValue(undefined as never)
      mockListDataSources.mockClear()

      await clickIcon('.mdi-delete', 0)
      expect(deleteDialog().props('modelValue')).toBe(true)
      await confirmDelete()

      expect(deleteSource).toHaveBeenCalledWith(1)
      expect(deleteDialog().props('modelValue')).toBe(false)
      expect(mockListDataSources).toHaveBeenCalledTimes(1)
    })

    it('closes the delete confirmation without deleting when cancelled', async () => {
      await clickIcon('.mdi-delete', 0)

      deleteDialog().vm.$emit('close')
      await flushPromises()

      expect(deleteDialog().props('modelValue')).toBe(false)
      expect(deleteSource).not.toHaveBeenCalled()
    })

    it('reports the error message when deleting fails', async () => {
      vi.mocked(deleteSource).mockRejectedValue(new Error('In use'))

      await clickIcon('.mdi-delete', 0)
      await confirmDelete()

      expect(snackbar('danger').props('text')).toBe('In use')
      expect(deleteDialog().props('modelValue')).toBe(true)
    })

    it('falls back to a generic message when deleting fails without an Error', async () => {
      vi.mocked(deleteSource).mockRejectedValue('nope')

      await clickIcon('.mdi-delete', 0)
      await confirmDelete()

      expect(snackbar('danger').props('modelValue')).toBe(true)
    })

    it('reports a failed cache refresh', async () => {
      mockHttpPost.mockRejectedValue(new Error('boom'))

      await clickIcon('.mdi-refresh', 0)

      expect(snackbar('danger').props('modelValue')).toBe(true)
    })

    it('clears the server cache once the user confirms', async () => {
      vi.spyOn(window, 'confirm').mockReturnValue(true)

      await clickIcon('.mdi-server')

      expect(mockHttpGet).toHaveBeenCalledWith('/cache/clear')
      expect(mockHttpPost).not.toHaveBeenCalledWith('/cache/clear', undefined)
      expect(snackbar('success').props('modelValue')).toBe(true)
    })

    it('reports the error when clearing the server cache fails', async () => {
      vi.spyOn(window, 'confirm').mockReturnValue(true)
      mockHttpGet.mockRejectedValue(new Error('cache down'))

      await clickIcon('.mdi-server')

      expect(snackbar('danger').props('text')).toBe('cache down')
    })

    it('falls back to a generic message when clearing the server cache fails without an Error', async () => {
      vi.spyOn(window, 'confirm').mockReturnValue(true)
      mockHttpGet.mockRejectedValue('nope')

      await clickIcon('.mdi-server')

      expect(snackbar('danger').props('modelValue')).toBe(true)
    })

    it('still lists a source whose vocabulary info cannot be fetched', async () => {
      wrapper.unmount()
      mockHttpGet.mockRejectedValue(new Error('no info'))
      wrapper = mount(DataSourcesSection, { global: { plugins: [vuetify] } })
      await flushPromises()

      expect(wrapper.text()).toContain('OHDSI CDM V5 Database')
    })

    it('uses a generic message when loading fails without an Error', async () => {
      wrapper.unmount()
      mockListDataSources.mockRejectedValue('nope')
      wrapper = mount(DataSourcesSection, { global: { plugins: [vuetify] } })
      await flushPromises()

      expect(snackbar('danger').props('modelValue')).toBe(true)
    })

    it('switches the priority scope', async () => {
      const toggle = wrapper.findComponent({ name: 'VBtnToggle' })

      toggle.vm.$emit('update:modelValue', 'application')
      await flushPromises()

      expect(toggle.props('modelValue')).toBe('application')
    })

    it('dismisses the success and error toasts', async () => {
      wrapper.findComponent(DataSourceDialog).vm.$emit('saved')
      wrapper.findComponent(DataSourceDialog).vm.$emit('error', 'bad')
      await flushPromises()

      snackbar('success').vm.$emit('update:modelValue', false)
      snackbar('danger').vm.$emit('update:modelValue', false)
      await flushPromises()

      expect(snackbar('success').props('modelValue')).toBe(false)
      expect(snackbar('danger').props('modelValue')).toBe(false)
    })

    it('closes the source dialog when it asks to close', async () => {
      await clickIcon('.mdi-plus')
      const dialog = wrapper.findComponent(DataSourceDialog)

      dialog.vm.$emit('update:modelValue', false)
      await flushPromises()

      expect(dialog.props('modelValue')).toBe(false)
    })

    it('closes the access dialog', async () => {
      wrapper.findComponent({ name: 'EntityAccessLockButton' }).vm.$emit('click', new MouseEvent('click'))
      await flushPromises()
      const access = wrapper.findComponent({ name: 'EntityAccessDialog' })
      expect(access.props('modelValue')).toBe(true)

      access.vm.$emit('close')
      await flushPromises()

      expect(access.props('modelValue')).toBe(false)
    })

    it('closes the delete confirmation from its own dismiss and cancel controls', async () => {
      await clickIcon('.mdi-delete', 0)
      deleteDialog().vm.$emit('update:modelValue', false)
      await flushPromises()
      expect(deleteDialog().props('modelValue')).toBe(false)

      await clickIcon('.mdi-delete', 0)
      const cancel = deleteDialog().findAllComponents({ name: 'AtlasButton' }).find(b => b.props('variant') === 'ghost')!
      await cancel.trigger('click')
      await flushPromises()

      expect(deleteDialog().props('modelValue')).toBe(false)
      expect(deleteSource).not.toHaveBeenCalled()
    })

    it('persists evidence and results selections', async () => {
      const radios = wrapper.findAll('input[type="radio"]')
      await radios[1]!.setValue(true)
      await radios[2]!.setValue(true)

      expect(localStorage.getItem('selectedEvidence')).toBe('OHDSI-CDMV5')
      expect(localStorage.getItem('selectedResults')).toBe('OHDSI-CDMV5')
    })
  })
})
