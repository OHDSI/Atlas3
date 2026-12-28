import { describe, it, expect, beforeEach, vi, beforeAll } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import type { TagGroup, Tag } from '@/models/config.types'

vi.mock('@/services/config-cache')
vi.mock('@/services/tag-groups')

let configCache: typeof import('@/services/config-cache')
let tagGroupsAPI: typeof import('@/services/tag-groups')
let useConfigStore: typeof import('@/stores/config').useConfigStore

beforeAll(async () => {
  vi.resetModules()
  configCache = await import('@/services/config-cache')
  tagGroupsAPI = await import('@/services/tag-groups')
  ;({ useConfigStore } = await import('@/stores/config'))
})

// The store exposes a readable message but must rethrow the original rejection.
function serviceFailures(message: string) {
  return [
    { kind: 'Error', reason: new Error(message), message },
    { kind: 'string', reason: message, message }
  ]
}

describe('Config Store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
  })

  describe('Cache Management (T093)', () => {
    it('should clear cache successfully', async () => {
      const store = useConfigStore()
      const mockClearCache = vi.mocked(configCache.clearConfigCache)
      mockClearCache.mockResolvedValueOnce(undefined)

      expect(store.isLoadingCacheOp).toBe(false)

      const promise = store.clearCache()
      expect(store.isLoadingCacheOp).toBe(true)

      await promise
      expect(mockClearCache).toHaveBeenCalled()
      expect(store.isLoadingCacheOp).toBe(false)
      expect(store.error).toBeNull()
    })

    it.each(serviceFailures('Failed to clear cache'))(
      'clears the loading flag after a cache clear failure ($kind)',
      async ({ reason, message }) => {
        const store = useConfigStore()
        const mockClearCache = vi.mocked(configCache.clearConfigCache)
        mockClearCache.mockRejectedValueOnce(reason)

        await expect(store.clearCache()).rejects.toBe(reason)
        expect(store.error).toBe(message)
        expect(store.isLoadingCacheOp).toBe(false)
      }
    )

    it('should get cache statistics', async () => {
      const store = useConfigStore()
      const mockStats = { itemCount: 10, estimatedSize: 1024 }
      const mockGetCacheStats = vi.mocked(configCache.getCacheStats)
      mockGetCacheStats.mockResolvedValueOnce(mockStats)

      const stats = await store.getCacheStats()
      expect(stats).toEqual(mockStats)
      expect(mockGetCacheStats).toHaveBeenCalled()
    })

    it.each(serviceFailures('Failed to get stats'))(
      'reports a cache statistics failure ($kind)',
      async ({ reason, message }) => {
        const store = useConfigStore()
        const mockGetCacheStats = vi.mocked(configCache.getCacheStats)
        mockGetCacheStats.mockRejectedValueOnce(reason)

        await expect(store.getCacheStats()).rejects.toBe(reason)
        expect(store.error).toBe(message)
      }
    )
  })

  describe('Vocabulary Schema (T094)', () => {
    it('should fetch vocabulary schema successfully', async () => {
      const store = useConfigStore()
      const mockSchema = 'custom_schema'
      const mockGetVocabularySchema = vi.mocked(configCache.getVocabularySchema)
      mockGetVocabularySchema.mockReturnValueOnce(mockSchema)

      expect(store.isLoadingVocabSchema).toBe(false)

      await store.fetchVocabularySchema()
      expect(store.vocabularySchema).toBe(mockSchema)
      expect(store.isLoadingVocabSchema).toBe(false)
      expect(store.error).toBeNull()
    })

    it.each(serviceFailures('Failed to fetch schema'))(
      'reports a schema read failure ($kind)',
      async ({ reason, message }) => {
        const store = useConfigStore()
        const mockGetVocabularySchema = vi.mocked(configCache.getVocabularySchema)
        mockGetVocabularySchema.mockImplementationOnce(() => {
          throw reason
        })

        await expect(store.fetchVocabularySchema()).rejects.toBe(reason)
        expect(store.error).toBe(message)
        expect(store.isLoadingVocabSchema).toBe(false)
      }
    )

    it('should update vocabulary schema with optimistic update', async () => {
      const store = useConfigStore()
      const oldSchema = 'public'
      const newSchema = 'custom_schema'
      const mockSetVocabularySchema = vi.mocked(configCache.setVocabularySchema)
      mockSetVocabularySchema.mockReturnValueOnce(undefined)

      store.vocabularySchema = oldSchema

      await store.updateVocabularySchema(newSchema)

      expect(mockSetVocabularySchema).toHaveBeenCalledWith(newSchema)
      expect(store.vocabularySchema).toBe(newSchema)
      expect(store.isLoadingVocabSchema).toBe(false)
      expect(store.error).toBeNull()
    })

    it.each(serviceFailures('Invalid schema name'))(
      'restores the previous schema on failure ($kind)',
      async ({ reason, message }) => {
        const store = useConfigStore()
        const oldSchema = 'public'
        const newSchema = 'invalid_schema'
        const mockSetVocabularySchema = vi.mocked(configCache.setVocabularySchema)
        mockSetVocabularySchema.mockImplementationOnce(() => {
          throw reason
        })

        store.vocabularySchema = oldSchema

        await expect(store.updateVocabularySchema(newSchema)).rejects.toBe(reason)

        expect(store.vocabularySchema).toBe(oldSchema)
        expect(store.error).toBe(message)
        expect(store.isLoadingVocabSchema).toBe(false)
      }
    )
  })

  describe('Tag Groups CRUD with Optimistic Updates (T095)', () => {
    const mockTagGroup: TagGroup = {
      id: 1,
      name: 'Test Group',
      color: '#FF0000',
      icon: 'mdi-tag',
      mandatory: false,
      showColumn: true,
      multiple: false,
      freeForm: false,
      description: 'Test description',
      created: '2025-01-15T10:00:00Z',
      author: 'test-user'
    }

    const mockTag: Tag = {
      id: 1,
      name: 'Test Tag',
      groups: [{ id: 1, name: 'Test Group' }]
    }

    describe('Fetch Tag Groups', () => {
      it('should fetch tag groups and tags successfully', async () => {
        const store = useConfigStore()
        const mockListTagGroups = vi.mocked(tagGroupsAPI.listTagGroups)
        const mockLoadAvailableTags = vi.mocked(tagGroupsAPI.loadAvailableTags)

        mockListTagGroups.mockResolvedValueOnce([mockTagGroup])
        mockLoadAvailableTags.mockResolvedValueOnce([mockTag])

        expect(store.isLoadingTagGroups).toBe(false)

        await store.fetchTagGroups()

        expect(store.tagGroups).toHaveLength(1)
        expect(store.tagGroups[0]).toEqual(mockTagGroup)
        expect(store.allTags).toHaveLength(1)
        expect(store.allTags[0]).toEqual(mockTag)
        expect(store.isLoadingTagGroups).toBe(false)
        expect(store.error).toBeNull()
      })

      it.each(serviceFailures('Network error'))(
        'resets the loading flag after a failed tag lookup ($kind)',
        async ({ reason, message }) => {
          const store = useConfigStore()
          const mockLoadAvailableTags = vi.mocked(tagGroupsAPI.loadAvailableTags)
          mockLoadAvailableTags.mockRejectedValueOnce(reason)

          await expect(store.fetchTagGroups()).rejects.toBe(reason)
          expect(store.error).toBe(message)
          expect(store.isLoadingTagGroups).toBe(false)
        }
      )
    })

    describe('Get Tags for Group', () => {
      it('should return tags for a specific group', () => {
        const store = useConfigStore()
        store.allTags = [
          { id: 1, name: 'Tag 1', groups: [{ id: 1, name: 'Group 1' }] },
          { id: 2, name: 'Tag 2', groups: [{ id: 2, name: 'Group 2' }] },
          { id: 3, name: 'Tag 3', groups: [{ id: 1, name: 'Group 1' }] }
        ]

        const tags = store.getTagsForGroup(1)
        expect(tags).toHaveLength(2)
        expect(tags[0].id).toBe(1)
        expect(tags[1].id).toBe(3)
      })

      it('should return empty array if no tags for group', () => {
        const store = useConfigStore()
        store.allTags = [
          { id: 1, name: 'Tag 1', groups: [{ id: 1, name: 'Group 1' }] }
        ]

        const tags = store.getTagsForGroup(999)
        expect(tags).toHaveLength(0)
      })
    })

    describe('Create Tag Group', () => {
      it('should create tag group with optimistic update', async () => {
        const store = useConfigStore()
        const newGroup: Omit<TagGroup, 'id'> = {
          name: 'New Group',
          color: '#00FF00',
          icon: 'mdi-folder',
          mandatory: true,
          showColumn: true,
          multiple: true,
          freeForm: false
        }
        const createdGroup: TagGroup = { ...newGroup, id: 2 }
        const mockCreateTagGroup = vi.mocked(tagGroupsAPI.createTagGroup)
        mockCreateTagGroup.mockResolvedValueOnce(createdGroup)

        const promise = store.createTagGroup(newGroup)

        expect(store.tagGroups).toHaveLength(1)
        expect(store.tagGroups[0].name).toBe('New Group')
        expect(store.tagGroups[0].id).toBeLessThan(0)

        await promise

        expect(store.tagGroups).toHaveLength(1)
        expect(store.tagGroups[0].id).toBe(2)
        expect(mockCreateTagGroup).toHaveBeenCalledWith(newGroup)
      })

      it.each(serviceFailures('Creation failed'))(
        'removes the temporary group on failure ($kind)',
        async ({ reason, message }) => {
          const store = useConfigStore()
          const newGroup: Omit<TagGroup, 'id'> = {
            name: 'Failed Group',
            mandatory: false,
            showColumn: true,
            multiple: false,
            freeForm: false
          }
          const mockCreateTagGroup = vi.mocked(tagGroupsAPI.createTagGroup)
          mockCreateTagGroup.mockRejectedValueOnce(reason)

          await expect(store.createTagGroup(newGroup)).rejects.toBe(reason)

          expect(store.tagGroups).toHaveLength(0)
          expect(store.error).toBe(message)
        }
      )
    })

    describe('Update Tag Group', () => {
      it('should update tag group with optimistic update', async () => {
        const store = useConfigStore()
        store.tagGroups = [{ ...mockTagGroup }]

        const updatedGroup: TagGroup = { ...mockTagGroup, name: 'Updated Group' }
        const mockUpdateTagGroup = vi.mocked(tagGroupsAPI.updateTagGroup)
        mockUpdateTagGroup.mockResolvedValueOnce(updatedGroup)

        const promise = store.updateTagGroup(updatedGroup)

        expect(store.tagGroups[0].name).toBe('Updated Group')

        await promise
        expect(mockUpdateTagGroup).toHaveBeenCalledWith(updatedGroup)
        expect(store.tagGroups[0].name).toBe('Updated Group')
      })

      it.each(serviceFailures('Update failed'))(
        'restores the original group on failure ($kind)',
        async ({ reason, message }) => {
          const store = useConfigStore()
          const original = { ...mockTagGroup, name: 'Original Name' }
          store.tagGroups = [original]

          const updatedGroup: TagGroup = { ...mockTagGroup, name: 'Failed Update' }
          const mockUpdateTagGroup = vi.mocked(tagGroupsAPI.updateTagGroup)
          mockUpdateTagGroup.mockRejectedValueOnce(reason)

          await expect(store.updateTagGroup(updatedGroup)).rejects.toBe(reason)

          expect(store.tagGroups[0].name).toBe('Original Name')
          expect(store.error).toBe(message)
        }
      )

      it('should throw error if tag group not found', async () => {
        const store = useConfigStore()
        const nonExistentGroup: TagGroup = { ...mockTagGroup, id: 999 }

        await expect(store.updateTagGroup(nonExistentGroup)).rejects.toThrow('Tag group not found')
      })
    })

    describe('Delete Tag Group', () => {
      it('keeps the group when its membership cannot be verified', async () => {
        const store = useConfigStore()
        store.tagGroups = [mockTagGroup]
        vi.mocked(tagGroupsAPI.getTagGroupTags).mockRejectedValueOnce('Lookup unavailable')

        await expect(store.deleteTagGroup(1)).rejects.toBe('Lookup unavailable')

        expect(store.error).toBe('Lookup unavailable')
        expect(store.tagGroups).toEqual([mockTagGroup])
        expect(tagGroupsAPI.deleteTagGroup).not.toHaveBeenCalled()
      })

      it('should delete empty tag group with optimistic update', async () => {
        const store = useConfigStore()
        store.tagGroups = [{ ...mockTagGroup }]

        const mockGetTagGroupTags = vi.mocked(tagGroupsAPI.getTagGroupTags)
        const mockDeleteTagGroup = vi.mocked(tagGroupsAPI.deleteTagGroup)
        mockGetTagGroupTags.mockResolvedValueOnce([])
        mockDeleteTagGroup.mockResolvedValueOnce(undefined)

        const promise = store.deleteTagGroup(1)

        await promise

        expect(mockGetTagGroupTags).toHaveBeenCalledWith(1)
        expect(mockDeleteTagGroup).toHaveBeenCalledWith(1)
        expect(store.tagGroups).toHaveLength(0)
      })

      it('should prevent deleting non-empty tag group', async () => {
        const store = useConfigStore()
        store.tagGroups = [{ ...mockTagGroup }]

        const mockGetTagGroupTags = vi.mocked(tagGroupsAPI.getTagGroupTags)
        mockGetTagGroupTags.mockResolvedValueOnce([mockTag])

        await expect(store.deleteTagGroup(1)).rejects.toThrow('Cannot delete tag group: the group contains tags')

        expect(store.tagGroups).toHaveLength(1)
        expect(store.error).toContain('contains tags')
      })

      it.each(serviceFailures('Delete failed'))(
        'restores the deleted group on failure ($kind)',
        async ({ reason, message }) => {
          const store = useConfigStore()
          store.tagGroups = [{ ...mockTagGroup }]

          const mockGetTagGroupTags = vi.mocked(tagGroupsAPI.getTagGroupTags)
          const mockDeleteTagGroup = vi.mocked(tagGroupsAPI.deleteTagGroup)
          mockGetTagGroupTags.mockResolvedValueOnce([])
          mockDeleteTagGroup.mockRejectedValueOnce(reason)

          await expect(store.deleteTagGroup(1)).rejects.toBe(reason)

          expect(store.tagGroups).toHaveLength(1)
          expect(store.tagGroups[0].id).toBe(1)
          expect(store.error).toBe(message)
        }
      )

      it('should throw error if tag group not found', async () => {
        const store = useConfigStore()

        await expect(store.deleteTagGroup(999)).rejects.toThrow('Tag group not found')
      })
    })

    describe('Individual Tag Operations', () => {
      it('rejects edits and deletions of missing tags without affecting other tags', async () => {
        const store = useConfigStore()
        store.allTags = [mockTag]

        await expect(store.updateTag({ ...mockTag, id: 999 })).rejects.toThrow('Tag not found')
        await expect(store.deleteTag(999)).rejects.toThrow('Tag not found')

        expect(store.allTags).toEqual([mockTag])
        expect(tagGroupsAPI.updateTag).not.toHaveBeenCalled()
        expect(tagGroupsAPI.deleteTag).not.toHaveBeenCalled()
      })

      it('should create tag', async () => {
        const store = useConfigStore()
        const newTag: Omit<Tag, 'id'> = {
          name: 'New Tag',
          groups: [{ id: 1, name: 'Group 1' }]
        }
        const createdTag: Tag = { ...newTag, id: 2 }
        const mockCreateTag = vi.mocked(tagGroupsAPI.createTag)
        mockCreateTag.mockResolvedValueOnce(createdTag)

        const result = await store.createTag(newTag)

        expect(result).toEqual(createdTag)
        expect(store.allTags).toHaveLength(1)
        expect(store.allTags[0]).toEqual(createdTag)
        expect(mockCreateTag).toHaveBeenCalledWith(newTag)
      })

      it('should update tag with optimistic update', async () => {
        const store = useConfigStore()
        store.allTags = [{ ...mockTag }]

        const updatedTag: Tag = { ...mockTag, name: 'Updated Tag' }
        const mockUpdateTag = vi.mocked(tagGroupsAPI.updateTag)
        mockUpdateTag.mockResolvedValueOnce(updatedTag)

        const result = await store.updateTag(updatedTag)

        expect(result).toEqual(updatedTag)
        expect(store.allTags[0].name).toBe('Updated Tag')
      })

      it.each(serviceFailures('Update failed'))(
        'restores the original tag on failure ($kind)',
        async ({ reason, message }) => {
          const store = useConfigStore()
          const original = { ...mockTag, name: 'Original Tag' }
          store.allTags = [original]

          const updatedTag: Tag = { ...mockTag, name: 'Failed Tag' }
          const mockUpdateTag = vi.mocked(tagGroupsAPI.updateTag)
          mockUpdateTag.mockRejectedValueOnce(reason)

          await expect(store.updateTag(updatedTag)).rejects.toBe(reason)
          expect(store.allTags[0].name).toBe('Original Tag')
          expect(store.error).toBe(message)
        }
      )

      it('should delete tag with optimistic update', async () => {
        const store = useConfigStore()
        store.allTags = [{ ...mockTag }]

        const mockDeleteTag = vi.mocked(tagGroupsAPI.deleteTag)
        mockDeleteTag.mockResolvedValueOnce(undefined)

        await store.deleteTag(1)

        expect(store.allTags).toHaveLength(0)
        expect(mockDeleteTag).toHaveBeenCalledWith(1)
      })

      it.each(serviceFailures('Delete failed'))(
        'restores the deleted tag on failure ($kind)',
        async ({ reason, message }) => {
          const store = useConfigStore()
          store.allTags = [{ ...mockTag }]

          const mockDeleteTag = vi.mocked(tagGroupsAPI.deleteTag)
          mockDeleteTag.mockRejectedValueOnce(reason)

          await expect(store.deleteTag(1)).rejects.toBe(reason)
          expect(store.allTags).toHaveLength(1)
          expect(store.error).toBe(message)
        }
      )
    })
  })
})
