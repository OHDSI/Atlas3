/**
 * Component Tests: TagManagementSection
 *
 * Tests for tag management section component
 */

import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest'
import { mount, VueWrapper, flushPromises } from '@vue/test-utils'
import { createVuetify } from 'vuetify'
import { createPinia, setActivePinia } from 'pinia'
import * as components from 'vuetify/components'
import * as directives from 'vuetify/directives'
import TagManagementSection from '@/components/config/TagManagementSection.vue'
import { useConfigStore } from '@/stores/config'
import type { Tag, TagGroup } from '@/models/config.types'

const vuetify = createVuetify({ components, directives })

vi.mock('@/composables/useI18n', async () => {
  const { mockUseI18n } = await import('../../../helpers/i18n-mock')
  return mockUseI18n
})

const mockTagGroup: TagGroup = {
  id: 1,
  name: 'Category',
  color: '#1976D2',
  icon: 'mdi-tag',
  mandatory: false,
  showGroup: true,
  multiSelection: false,
  allowCustom: false,
  description: 'Test category',
  groups: []
}

const mockTag: Tag = {
  id: 1,
  name: 'Test Tag',
  color: '#FF5722',
  icon: 'mdi-star',
  permissionProtected: false,
  description: 'Test description',
  groups: [mockTagGroup]
}

describe('TagManagementSection.vue', () => {
  let wrapper: VueWrapper
  let configStore: ReturnType<typeof useConfigStore>

  beforeEach(() => {
    setActivePinia(createPinia())
    configStore = useConfigStore()

    // Mock store methods
    configStore.fetchTagGroups = vi.fn().mockResolvedValue(undefined)
    configStore.createTagGroup = vi.fn().mockResolvedValue(undefined)
    configStore.updateTagGroup = vi.fn().mockResolvedValue(undefined)
    configStore.deleteTagGroup = vi.fn().mockResolvedValue(undefined)
    configStore.createTag = vi.fn().mockResolvedValue(undefined)
    configStore.updateTag = vi.fn().mockResolvedValue(undefined)
    configStore.deleteTag = vi.fn().mockResolvedValue(undefined)
    configStore.getTagsForGroup = vi.fn().mockReturnValue([mockTag])

    // Set initial store state
    configStore.tagGroups = [mockTagGroup]
    configStore.isLoadingTagGroups = false
  })

  afterEach(() => {
    if (wrapper) {
      wrapper.unmount()
    }
  })

  describe('Mounting and initialization', () => {
    it('should mount successfully', () => {
      wrapper = mount(TagManagementSection, {
        global: {
          plugins: [vuetify]
        }
      })

      expect(wrapper.exists()).toBe(true)
    })

    it('should load tag groups on mount', async () => {
      wrapper = mount(TagManagementSection, {
        global: {
          plugins: [vuetify]
        }
      })

      await flushPromises()

      expect(configStore.fetchTagGroups).toHaveBeenCalled()
    })

    it('should display section title', () => {
      wrapper = mount(TagManagementSection, {
        global: {
          plugins: [vuetify]
        }
      })

      expect(wrapper.text()).toContain('Tag Management')
    })
  })

  describe('Create tag group button', () => {
    it('should display create tag group button', () => {
      wrapper = mount(TagManagementSection, {
        global: {
          plugins: [vuetify]
        }
      })

      const buttons = wrapper.findAllComponents({ name: 'VBtn' })
      const createButton = buttons.find(btn => btn.text().includes('Create Tag Group'))
      expect(createButton).toBeDefined()
    })

    it('should open create dialog when button clicked', async () => {
      wrapper = mount(TagManagementSection, {
        global: {
          plugins: [vuetify]
        }
      })

      const buttons = wrapper.findAllComponents({ name: 'VBtn' })
      const createButton = buttons.find(btn => btn.text().includes('Create Tag Group'))

      await createButton!.trigger('click')
      await wrapper.vm.$nextTick()

      // Dialog should be visible
      const dialogs = wrapper.findAllComponents({ name: 'VDialog' })
      expect(dialogs.length).toBeGreaterThan(0)
    })
  })

  describe('Tag group table', () => {
    it('should render tag group table', () => {
      wrapper = mount(TagManagementSection, {
        global: {
          plugins: [vuetify]
        }
      })

      const table = wrapper.findComponent({ name: 'TagGroupTable' })
      expect(table.exists()).toBe(true)
    })

    it('should pass tag groups to table', () => {
      wrapper = mount(TagManagementSection, {
        global: {
          plugins: [vuetify]
        }
      })

      const table = wrapper.findComponent({ name: 'TagGroupTable' })
      expect(table.props('items')).toEqual([mockTagGroup])
    })

    it('should pass loading state to table', () => {
      configStore.isLoadingTagGroups = true

      wrapper = mount(TagManagementSection, {
        global: {
          plugins: [vuetify]
        }
      })

      const table = wrapper.findComponent({ name: 'TagGroupTable' })
      expect(table.props('loading')).toBe(true)
    })
  })

  describe('Tag group CRUD operations', () => {
    it('should create tag group', async () => {
      wrapper = mount(TagManagementSection, {
        global: {
          plugins: [vuetify]
        }
      })

      const buttons = wrapper.findAllComponents({ name: 'VBtn' })
      const createButton = buttons.find(btn => btn.text().includes('Create Tag Group'))
      await createButton!.trigger('click')
      await wrapper.vm.$nextTick()

      // Simulate save with a new group (no id)
      const dialog = wrapper.findComponent({ name: 'TagGroupDialog' })
      const newGroup = { ...mockTagGroup }
      delete (newGroup as { id?: number }).id
      await dialog.vm.$emit('save', newGroup)
      await flushPromises()

      expect(configStore.createTagGroup).toHaveBeenCalled()
    })

    it('should update tag group', async () => {
      wrapper = mount(TagManagementSection, {
        global: {
          plugins: [vuetify]
        }
      })

      const table = wrapper.findComponent({ name: 'TagGroupTable' })
      await table.vm.$emit('edit', mockTagGroup)
      await wrapper.vm.$nextTick()

      const dialog = wrapper.findComponent({ name: 'TagGroupDialog' })
      await dialog.vm.$emit('save', { ...mockTagGroup, id: 1 })
      await flushPromises()

      expect(configStore.updateTagGroup).toHaveBeenCalled()
    })

    it('should delete tag group', async () => {
      // Mock getTagsForGroup to return empty array (no tags in group)
      configStore.getTagsForGroup = vi.fn().mockReturnValue([])

      wrapper = mount(TagManagementSection, {
        global: {
          plugins: [vuetify]
        }
      })

      const table = wrapper.findComponent({ name: 'TagGroupTable' })
      await table.vm.$emit('delete', mockTagGroup)
      await wrapper.vm.$nextTick()

      // Find delete confirmation dialog by checking for cancel and delete buttons
      const buttons = wrapper.findAllComponents({ name: 'VBtn' })
      const deleteButton = buttons.find(btn => btn.text() === 'Delete' && btn.props('color') === 'error')
      expect(deleteButton).toBeDefined()
    })

    it('should prevent deleting tag group with tags', async () => {
      configStore.getTagsForGroup = vi.fn().mockReturnValue([mockTag])

      wrapper = mount(TagManagementSection, {
        global: {
          plugins: [vuetify]
        }
      })

      const table = wrapper.findComponent({ name: 'TagGroupTable' })
      await table.vm.$emit('delete', mockTagGroup)
      await wrapper.vm.$nextTick()

      // Confirm delete
      const buttons = wrapper.findAllComponents({ name: 'VBtn' })
      const deleteButton = buttons.find(btn => btn.text() === 'Delete' && btn.props('color') === 'error')
      await deleteButton!.trigger('click')
      await flushPromises()

      // Should not have called deleteTagGroup
      expect(configStore.deleteTagGroup).not.toHaveBeenCalled()
    })
  })

  describe('Tag display and management', () => {
    it('should show tags when show tags clicked', async () => {
      wrapper = mount(TagManagementSection, {
        global: {
          plugins: [vuetify]
        }
      })

      const table = wrapper.findComponent({ name: 'TagGroupTable' })
      await table.vm.$emit('showTags', mockTagGroup)
      await wrapper.vm.$nextTick()

      expect(wrapper.text()).toContain(`Tags in "${mockTagGroup.name}"`)
    })

    it('should display tag table when group selected', async () => {
      wrapper = mount(TagManagementSection, {
        global: {
          plugins: [vuetify]
        }
      })

      const table = wrapper.findComponent({ name: 'TagGroupTable' })
      await table.vm.$emit('showTags', mockTagGroup)
      await wrapper.vm.$nextTick()

      const tagTable = wrapper.findComponent({ name: 'TagTable' })
      expect(tagTable.exists()).toBe(true)
    })

    it('should display back button when viewing tags', async () => {
      wrapper = mount(TagManagementSection, {
        global: {
          plugins: [vuetify]
        }
      })

      const table = wrapper.findComponent({ name: 'TagGroupTable' })
      await table.vm.$emit('showTags', mockTagGroup)
      await wrapper.vm.$nextTick()

      const buttons = wrapper.findAllComponents({ name: 'VBtn' })
      const backButton = buttons.find(btn => btn.text().includes('Back to Tag Groups'))
      expect(backButton).toBeDefined()
    })

    it('should return to tag groups when back clicked', async () => {
      wrapper = mount(TagManagementSection, {
        global: {
          plugins: [vuetify]
        }
      })

      const table = wrapper.findComponent({ name: 'TagGroupTable' })
      await table.vm.$emit('showTags', mockTagGroup)
      await wrapper.vm.$nextTick()

      const buttons = wrapper.findAllComponents({ name: 'VBtn' })
      const backButton = buttons.find(btn => btn.text().includes('Back to Tag Groups'))
      await backButton!.trigger('click')
      await wrapper.vm.$nextTick()

      expect(wrapper.findComponent({ name: 'TagTable' }).exists()).toBe(false)
    })
  })

  describe('Tag CRUD operations', () => {
    beforeEach(async () => {
      wrapper = mount(TagManagementSection, {
        global: {
          plugins: [vuetify]
        }
      })

      // Navigate to tags view
      const table = wrapper.findComponent({ name: 'TagGroupTable' })
      await table.vm.$emit('showTags', { ...mockTagGroup, allowCustom: true })
      await wrapper.vm.$nextTick()
    })

    it('should display create tag button when viewing tags', () => {
      const buttons = wrapper.findAllComponents({ name: 'VBtn' })
      const createButton = buttons.find(btn => btn.text() === 'Create Tag')
      expect(createButton).toBeDefined()
    })

    it('should create tag', async () => {
      const buttons = wrapper.findAllComponents({ name: 'VBtn' })
      const createButton = buttons.find(btn => btn.text() === 'Create Tag')
      await createButton!.trigger('click')
      await wrapper.vm.$nextTick()

      const dialog = wrapper.findComponent({ name: 'TagDialog' })
      expect(dialog.props('modelValue')).toBe(true)
      expect(dialog.props('tag')).toBeNull()
      const newTag = { ...mockTag }
      delete (newTag as { id?: number }).id
      await dialog.vm.$emit('save', newTag)
      await flushPromises()

      expect(configStore.createTag).toHaveBeenCalled()
    })

    it('should update tag', async () => {
      const tagTable = wrapper.findComponent({ name: 'TagTable' })
      await tagTable.vm.$emit('edit', mockTag)
      await wrapper.vm.$nextTick()

      const dialog = wrapper.findComponent({ name: 'TagDialog' })
      await dialog.vm.$emit('save', { ...mockTag, id: 1 })
      await flushPromises()

      expect(configStore.updateTag).toHaveBeenCalled()
    })

    it('should delete tag', async () => {
      const tagTable = wrapper.findComponent({ name: 'TagTable' })
      await tagTable.vm.$emit('delete', mockTag)
      await wrapper.vm.$nextTick()

      // Check that delete confirmation is shown
      const buttons = wrapper.findAllComponents({ name: 'VBtn' })
      const deleteButton = buttons.find(btn => btn.text() === 'Delete' && btn.props('color') === 'error')
      expect(deleteButton).toBeDefined()
    })
  })

  describe('Toast notifications', () => {
    it('should show success toast on successful create', async () => {
      wrapper = mount(TagManagementSection, {
        global: {
          plugins: [vuetify]
        }
      })

      const buttons = wrapper.findAllComponents({ name: 'VBtn' })
      const createButton = buttons.find(btn => btn.text().includes('Create Tag Group'))
      await createButton!.trigger('click')
      await wrapper.vm.$nextTick()

      const dialog = wrapper.findComponent({ name: 'TagGroupDialog' })
      await dialog.vm.$emit('save', mockTagGroup)
      await flushPromises()

      const snackbars = wrapper.findAllComponents({ name: 'AtlasSnackbar' })
      const successSnackbar = snackbars.find(s => s.props('severity') === 'success')
      expect(successSnackbar?.props('modelValue')).toBe(true)
      successSnackbar!.vm.$emit('update:modelValue', false)
      await wrapper.vm.$nextTick()
      expect(successSnackbar!.props('modelValue')).toBe(false)
    })

    it('should show error toast on failure', async () => {
      configStore.fetchTagGroups = vi.fn().mockRejectedValue(new Error('Network error'))

      wrapper = mount(TagManagementSection, {
        global: {
          plugins: [vuetify]
        }
      })

      await flushPromises()

      const snackbars = wrapper.findAllComponents({ name: 'AtlasSnackbar' })
      const errorSnackbar = snackbars.find(s => s.props('severity') === 'danger')
      expect(errorSnackbar?.props('modelValue')).toBe(true)
      errorSnackbar!.vm.$emit('update:modelValue', false)
      await wrapper.vm.$nextTick()
      expect(errorSnackbar!.props('modelValue')).toBe(false)
    })
  })

  describe('Dialog visibility', () => {
    it('should show TagGroupDialog when creating/editing group', async () => {
      wrapper = mount(TagManagementSection, {
        global: {
          plugins: [vuetify]
        }
      })

      const buttons = wrapper.findAllComponents({ name: 'VBtn' })
      const createButton = buttons.find(btn => btn.text().includes('Create Tag Group'))
      await createButton!.trigger('click')
      await wrapper.vm.$nextTick()

      const dialog = wrapper.findComponent({ name: 'TagGroupDialog' })
      expect(dialog.exists()).toBe(true)
      expect(dialog.props('modelValue')).toBe(true)
      dialog.vm.$emit('update:modelValue', false)
      await wrapper.vm.$nextTick()
      expect(dialog.props('modelValue')).toBe(false)
      expect(configStore.createTagGroup).not.toHaveBeenCalled()
    })

    it('should show TagDialog only when group is selected', async () => {
      wrapper = mount(TagManagementSection, {
        global: {
          plugins: [vuetify]
        }
      })

      // Initially no TagDialog
      expect(wrapper.findComponent({ name: 'TagDialog' }).exists()).toBe(false)

      // Select a group
      const table = wrapper.findComponent({ name: 'TagGroupTable' })
      await table.vm.$emit('showTags', mockTagGroup)
      await wrapper.vm.$nextTick()

      // Now TagDialog component should exist (but not visible)
      const tagDialog = wrapper.findComponent({ name: 'TagDialog' })
      expect(tagDialog.props('modelValue')).toBe(false)
      wrapper.getComponent({ name: 'TagTable' }).vm.$emit('edit', mockTag)
      await wrapper.vm.$nextTick()
      expect(tagDialog.props('modelValue')).toBe(true)
      tagDialog.vm.$emit('update:modelValue', false)
      await wrapper.vm.$nextTick()
      expect(tagDialog.props('modelValue')).toBe(false)
      expect(configStore.updateTag).not.toHaveBeenCalled()
    })
  })

  describe.each([
    { subject: 'group', table: 'TagGroupTable', item: mockTagGroup },
    { subject: 'tag', table: 'TagTable', item: mockTag }
  ])('$subject deletion', ({ table, item }) => {
    async function requestDeletion(target: Partial<Tag | TagGroup>) {
      wrapper = mount(TagManagementSection, { global: { plugins: [vuetify] } })
      if (table === 'TagTable') {
        wrapper.getComponent({ name: 'TagGroupTable' }).vm.$emit('showTags', mockTagGroup)
        await wrapper.vm.$nextTick()
      }
      wrapper.getComponent({ name: table }).vm.$emit('delete', target)
      await wrapper.vm.$nextTick()
      const dialog = wrapper.findAllComponents({ name: 'AtlasDialog' })
        .find(candidate => candidate.props('modelValue'))
      expect(dialog).toBeDefined()
      return dialog!
    }

    it.each(['cancel', 'close'])('dismisses via %s without deleting', async action => {
      const dialog = await requestDeletion(item)
      const button = action === 'close'
        ? dialog.getComponent({ name: 'AtlasIconButton' })
        : dialog.findAllComponents({ name: 'AtlasButton' }).find(btn => btn.text() === 'Cancel')!
      await button.trigger('click')
      expect(dialog.props('modelValue')).toBe(false)
      expect(configStore.deleteTagGroup).not.toHaveBeenCalled()
      expect(configStore.deleteTag).not.toHaveBeenCalled()
    })

    it('ignores confirmation for an unsaved item without an ID', async () => {
      const dialog = await requestDeletion({})
      const button = dialog.findAllComponents({ name: 'AtlasButton' })
        .find(btn => btn.text() === 'Delete')
      await button!.trigger('click')
      expect(dialog.props('modelValue')).toBe(true)
      expect(configStore.deleteTagGroup).not.toHaveBeenCalled()
      expect(configStore.deleteTag).not.toHaveBeenCalled()
    })
  })

  it('shows no tags for a group without an ID', async () => {
    wrapper = mount(TagManagementSection, { global: { plugins: [vuetify] } })
    wrapper.getComponent({ name: 'TagGroupTable' }).vm.$emit('showTags', { ...mockTagGroup, id: undefined })
    await wrapper.vm.$nextTick()
    expect(wrapper.getComponent({ name: 'TagTable' }).props('items')).toEqual([])
    expect(configStore.getTagsForGroup).not.toHaveBeenCalled()
  })

  describe('Error and toast branches', () => {
    function mountSection() {
      return mount(TagManagementSection, {
        global: { plugins: [vuetify] }
      })
    }

    it('sets error toast when loading tag groups fails (non-Error rejection)', async () => {
      configStore.fetchTagGroups = vi.fn().mockRejectedValue('boom')

      wrapper = mountSection()
      await flushPromises()

      const vm = wrapper.vm as unknown as { showErrorToast: boolean; errorMessage: string }
      expect(vm.showErrorToast).toBe(true)
      expect(vm.errorMessage).toBeTruthy()
    })

    it('sets error toast when saving a new tag group fails (Error message)', async () => {
      configStore.createTagGroup = vi.fn().mockRejectedValue(new Error('create boom'))

      wrapper = mountSection()
      await flushPromises()

      const vm = wrapper.vm as unknown as {
        handleSaveGroup: (g: unknown) => Promise<void>
        errorMessage: string
        showErrorToast: boolean
      }
      const newGroup = { ...mockTagGroup }
      delete (newGroup as { id?: number }).id
      await vm.handleSaveGroup(newGroup)
      await flushPromises()

      expect(vm.errorMessage).toBe('create boom')
      expect(vm.showErrorToast).toBe(true)
    })

    it('sets error toast when saving a tag group fails (non-Error fallback)', async () => {
      configStore.updateTagGroup = vi.fn().mockRejectedValue('str boom')

      wrapper = mountSection()
      await flushPromises()

      const vm = wrapper.vm as unknown as {
        handleSaveGroup: (g: unknown) => Promise<void>
        errorMessage: string
        showErrorToast: boolean
      }
      await vm.handleSaveGroup({ ...mockTagGroup, id: 1 })
      await flushPromises()

      expect(vm.showErrorToast).toBe(true)
      expect(vm.errorMessage).not.toBe('str boom')
    })

    it('shows success toast when a tag group is deleted', async () => {
      configStore.getTagsForGroup = vi.fn().mockReturnValue([])
      configStore.deleteTagGroup = vi.fn().mockResolvedValue(undefined)

      wrapper = mountSection()
      await flushPromises()

      const vm = wrapper.vm as unknown as {
        selectedTagGroup: TagGroup | null
        handleDeleteGroup: () => Promise<void>
        showToast: boolean
        toastMessage: string
      }
      vm.selectedTagGroup = mockTagGroup
      await vm.handleDeleteGroup()
      await flushPromises()

      expect(configStore.deleteTagGroup).toHaveBeenCalledWith(1)
      expect(vm.showToast).toBe(true)
      expect(vm.toastMessage).toContain('Category')
    })

    it('sets deleteError when deleting a tag group fails (Error message)', async () => {
      configStore.getTagsForGroup = vi.fn().mockReturnValue([])
      configStore.deleteTagGroup = vi.fn().mockRejectedValue(new Error('del boom'))

      wrapper = mountSection()
      await flushPromises()

      const vm = wrapper.vm as unknown as {
        selectedTagGroup: TagGroup | null
        handleDeleteGroup: () => Promise<void>
        deleteError: string | null
      }
      vm.selectedTagGroup = mockTagGroup
      await vm.handleDeleteGroup()
      await flushPromises()

      expect(vm.deleteError).toBe('del boom')
    })

    it('sets deleteError when deleting a tag group fails (non-Error fallback)', async () => {
      configStore.getTagsForGroup = vi.fn().mockReturnValue([])
      configStore.deleteTagGroup = vi.fn().mockRejectedValue('str del')

      wrapper = mountSection()
      await flushPromises()

      const vm = wrapper.vm as unknown as {
        selectedTagGroup: TagGroup | null
        handleDeleteGroup: () => Promise<void>
        deleteError: string | null
      }
      vm.selectedTagGroup = mockTagGroup
      await vm.handleDeleteGroup()
      await flushPromises()

      expect(vm.deleteError).toBeTruthy()
      expect(vm.deleteError).not.toBe('str del')
    })

    it('sets error toast when saving a tag fails (Error message)', async () => {
      configStore.createTag = vi.fn().mockRejectedValue(new Error('tag boom'))

      wrapper = mountSection()
      await flushPromises()

      const vm = wrapper.vm as unknown as {
        handleSaveTag: (t: unknown) => Promise<void>
        errorMessage: string
        showErrorToast: boolean
      }
      const newTag = { ...mockTag }
      delete (newTag as { id?: number }).id
      await vm.handleSaveTag(newTag)
      await flushPromises()

      expect(vm.errorMessage).toBe('tag boom')
      expect(vm.showErrorToast).toBe(true)
    })

    it('sets error toast when saving a tag fails (non-Error fallback)', async () => {
      configStore.updateTag = vi.fn().mockRejectedValue('str tag')

      wrapper = mountSection()
      await flushPromises()

      const vm = wrapper.vm as unknown as {
        handleSaveTag: (t: unknown) => Promise<void>
        errorMessage: string
        showErrorToast: boolean
      }
      await vm.handleSaveTag({ ...mockTag, id: 1 })
      await flushPromises()

      expect(vm.showErrorToast).toBe(true)
      expect(vm.errorMessage).not.toBe('str tag')
    })

    it('shows success toast when a tag is deleted', async () => {
      configStore.deleteTag = vi.fn().mockResolvedValue(undefined)

      wrapper = mountSection()
      await flushPromises()

      const vm = wrapper.vm as unknown as {
        selectedTag: Tag | null
        handleDeleteTag: () => Promise<void>
        showToast: boolean
        toastMessage: string
      }
      vm.selectedTag = mockTag
      await vm.handleDeleteTag()
      await flushPromises()

      expect(configStore.deleteTag).toHaveBeenCalledWith(1)
      expect(vm.showToast).toBe(true)
      expect(vm.toastMessage).toContain('Test Tag')
    })

    it('sets error toast when deleting a tag fails (Error message)', async () => {
      configStore.deleteTag = vi.fn().mockRejectedValue(new Error('dtag boom'))

      wrapper = mountSection()
      await flushPromises()

      const vm = wrapper.vm as unknown as {
        selectedTag: Tag | null
        handleDeleteTag: () => Promise<void>
        errorMessage: string
        showErrorToast: boolean
      }
      vm.selectedTag = mockTag
      await vm.handleDeleteTag()
      await flushPromises()

      expect(vm.errorMessage).toBe('dtag boom')
      expect(vm.showErrorToast).toBe(true)
    })

    it('sets error toast when deleting a tag fails (non-Error fallback)', async () => {
      configStore.deleteTag = vi.fn().mockRejectedValue('str dtag')

      wrapper = mountSection()
      await flushPromises()

      const vm = wrapper.vm as unknown as {
        selectedTag: Tag | null
        handleDeleteTag: () => Promise<void>
        errorMessage: string
        showErrorToast: boolean
      }
      vm.selectedTag = mockTag
      await vm.handleDeleteTag()
      await flushPromises()

      expect(vm.showErrorToast).toBe(true)
      expect(vm.errorMessage).not.toBe('str dtag')
    })
  })
})
