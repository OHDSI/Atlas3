/**
 * Component test for RoleList.vue
 * T092: Verify search filter, pagination, row click
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, VueWrapper } from '@vue/test-utils'
import { createVuetify } from 'vuetify'
import * as components from 'vuetify/components'
import * as directives from 'vuetify/directives'
import { createPinia, setActivePinia } from 'pinia'
import RoleList from '@/components/config/permissions/RoleList.vue'
import type { Role } from '@/models/role.types'
import { nextTick } from 'vue'

const vuetify = createVuetify({
  components,
  directives,
})

// Mock ResizeObserver
global.ResizeObserver = vi.fn().mockImplementation(function () {
  return {
    observe: vi.fn(),
    unobserve: vi.fn(),
    disconnect: vi.fn(),
  }
})

// Mock router
const mockRouter = {
  push: vi.fn(),
}

vi.mock('vue-router', () => ({
  useRouter: () => mockRouter,
}))

// Create mock refs
import { ref } from 'vue'

const mockRoles = ref<Role[]>([])
const mockIsLoadingRoles = ref(false)
const mockRolesError = ref<string | null>(null)
const mockRoleUsers = ref<any[]>([])
const mockFetchRoles = vi.fn().mockResolvedValue(true)
const mockFetchRoleUsers = vi.fn().mockResolvedValue(true)

// Mock useRoles composable
vi.mock('@/composables/useRoles', () => ({
  useRoles: () => ({
    roles: mockRoles,
    isLoadingRoles: mockIsLoadingRoles,
    rolesError: mockRolesError,
    roleUsers: mockRoleUsers,
    fetchRoles: mockFetchRoles,
    fetchRoleUsers: mockFetchRoleUsers,
  }),
}))

// Mock services
vi.mock('@/services/role.service')
vi.mock('@/services/permission.service')
vi.mock('@/services/user.service')
vi.mock('@/utils/logger')

describe('RoleList.vue', () => {
  let wrapper: VueWrapper

  const testRoles: Role[] = [
    {
      id: 1,
      name: 'Admin',
      createdDate: '2024-01-01T10:00:00Z',
      modifiedDate: '2024-01-01T10:00:00Z',
    },
    {
      id: 2,
      name: 'User',
      createdDate: '2024-01-02T10:00:00Z',
      modifiedDate: '2024-01-02T10:00:00Z',
    },
    {
      id: 3,
      name: 'Editor',
      createdDate: '2024-01-03T10:00:00Z',
      modifiedDate: '2024-01-03T10:00:00Z',
    },
  ]

  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()

    // Reset mock data
    mockRoles.value = []
    mockIsLoadingRoles.value = false
    mockRolesError.value = null
    mockRoleUsers.value = []

    wrapper = mount(RoleList, {
      global: {
        plugins: [vuetify, createPinia()],
        stubs: {
          RoleCreateDialog: true,
          RoleDeleteDialog: true,
        },
      },
    })
  })

  afterEach(() => {
    wrapper.unmount()
    vi.useRealTimers()
  })

  describe('rendering', () => {
    it('should render the component', () => {
      expect(wrapper.exists()).toBe(true)
      expect(wrapper.find('.role-list').exists()).toBe(true)
    })

    it('should display header with title', () => {
      expect(wrapper.text()).toContain('Roles')
    })

    it('should show loading state when loading', async () => {
      mockIsLoadingRoles.value = true
      await nextTick()

      const progressBar = wrapper.find('.v-progress-linear')
      expect(progressBar.exists()).toBe(true)
    })

    it('should show empty state when no roles', async () => {
      // Re-mount with empty roles
      wrapper.unmount()
      mockRoles.value = []
      mockIsLoadingRoles.value = false

      wrapper = mount(RoleList, {
        global: {
          plugins: [vuetify, createPinia()],
          stubs: {
            RoleCreateDialog: true,
            RoleDeleteDialog: true,
          },
        },
      })

      await nextTick()

      const emptyState = wrapper.find('.role-list__empty')
      expect(emptyState.exists()).toBe(true)
      expect(emptyState.text()).toContain('No roles found')
    })
  })

  describe('search functionality', () => {
    it('filters only after the last keystroke and restores all roles when cleared', async () => {
      mockRoles.value = testRoles
      await nextTick()
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
      const search = wrapper.get('.role-list__search input')
      const names = () => wrapper.findAll('.role-list__name').map(row => row.text())

      await search.setValue('adm')
      await vi.advanceTimersByTimeAsync(200)
      await search.setValue('EDIT')
      await vi.advanceTimersByTimeAsync(299)
      expect(names()).toEqual(['Admin', 'User', 'Editor'])

      await vi.advanceTimersByTimeAsync(1)
      expect(names()).toEqual(['Editor'])
      expect(wrapper.get('.role-list__footer').text()).toContain('1 of 3 roles')

      await search.setValue('')
      await vi.advanceTimersByTimeAsync(300)
      expect(names()).toEqual(['Admin', 'User', 'Editor'])
    })
  })

  describe('role actions', () => {
    it('dismisses an error without reloading roles', async () => {
      mockRolesError.value = 'Cannot load roles'
      await nextTick()
      const alert = wrapper.getComponent({ name: 'AtlasAlert' })
      expect(alert.text()).toContain('Cannot load roles')
      alert.vm.$emit('close')
      await nextTick()
      expect(mockRolesError.value).toBeNull()
      expect(wrapper.text()).not.toContain('Cannot load roles')
      expect(mockFetchRoles).toHaveBeenCalledTimes(1)
    })

    it('opens the selected role for editing and refreshes the list after save', async () => {
      mockRoles.value = testRoles
      await nextTick()
      await wrapper.get('[aria-label="Edit Role"]').trigger('click')

      const dialog = wrapper.getComponent({ name: 'RoleCreateDialog' })
      expect(dialog.props('modelValue')).toBe(true)
      expect(dialog.props('role')).toEqual(testRoles[0])
      expect(mockRouter.push).not.toHaveBeenCalled()
      expect(mockFetchRoles).toHaveBeenCalledTimes(1)

      dialog.vm.$emit('success', testRoles[0])
      dialog.vm.$emit('update:modelValue', false)
      await nextTick()
      expect(dialog.props('modelValue')).toBe(false)
      expect(mockFetchRoles).toHaveBeenCalledTimes(2)
    })

    it('should call handleCreate and open dialog', async () => {
      const vm = wrapper.vm as any
      vm.handleCreate()
      await nextTick()

      expect(vm.createDialogOpen).toBe(true)
      expect(vm.selectedRole).toBeNull()
    })

    it('should navigate to role details on row click', async () => {
      const vm = wrapper.vm as any
      const mockEvent = {} as Event
      const row = { item: testRoles[0] }

      vm.handleRowClick(mockEvent, row)

      expect(mockRouter.push).toHaveBeenCalledWith({
        name: 'role-details',
        params: { id: 1 },
      })
    })

    it('shows the assigned user count and clears the selection after deletion', async () => {
      mockRoles.value = testRoles
      mockRoleUsers.value = [{ id: 10 }, { id: 20 }]
      await nextTick()
      await wrapper.get('[aria-label="Delete Role"]').trigger('click')
      await nextTick()
      expect(mockFetchRoleUsers).toHaveBeenCalledWith(1)
      expect(mockRouter.push).not.toHaveBeenCalled()

      const dialog = wrapper.getComponent({ name: 'RoleDeleteDialog' })
      expect(dialog.props('modelValue')).toBe(true)
      expect(dialog.props('role')).toEqual(testRoles[0])
      expect(dialog.props('userCount')).toBe(2)

      dialog.vm.$emit('success')
      dialog.vm.$emit('update:modelValue', false)
      await nextTick()
      expect(dialog.props('modelValue')).toBe(false)
      expect(dialog.props('role')).toBeNull()
      expect(dialog.props('userCount')).toBe(0)
      expect(mockFetchRoles).toHaveBeenCalledTimes(1)
    })
  })

  describe('data formatting', () => {
    it('should format dates correctly', () => {
      const vm = wrapper.vm as any
      const formatted = vm.formatDate('2024-01-01T10:00:00Z')

      expect(formatted).toMatch(/Jan/)
      expect(formatted).toMatch(/2024/)
    })

    it('should handle invalid dates', () => {
      const vm = wrapper.vm as any
      const formatted = vm.formatDate('invalid')

      expect(formatted).toBe('—')
    })

    it('should handle missing dates', () => {
      const vm = wrapper.vm as any
      const formatted = vm.formatDate(undefined)

      expect(formatted).toBe('—')
    })
  })

  describe('lifecycle', () => {
    it('should call fetchRoles on mount', () => {
      expect(mockFetchRoles).toHaveBeenCalled()
    })
  })
})
