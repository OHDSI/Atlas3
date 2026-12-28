/**
 * Unit tests for role service
 * T088: Test role CRUD operations, permission/user assignments, export/import
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { logger } from '@/utils/logger'
import * as roleService from '@/services/role.service'
import type { Role, RoleCreate, RoleUpdate, Permission, User } from '@/models/role.types'

// Mock dependencies
vi.mock('@/services/http-client', () => ({
  httpGet: vi.fn(),
  httpPost: vi.fn(),
  httpPut: vi.fn(),
  httpDelete: vi.fn(),
}))
vi.mock('@/utils/logger', () => ({
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}))

describe('role.service', () => {
  let httpGet: typeof import('@/services/http-client').httpGet
  let httpPost: typeof import('@/services/http-client').httpPost
  let httpPut: typeof import('@/services/http-client').httpPut
  let httpDelete: typeof import('@/services/http-client').httpDelete

  const mockRole: Role = {
    id: 1,
    name: 'Admin',
    createdDate: '2024-01-01T10:00:00Z',
    modifiedDate: '2024-01-01T10:00:00Z',
  }

  const mockRoles: Role[] = [
    mockRole,
    {
      id: 2,
      name: 'User',
      createdDate: '2024-01-02T10:00:00Z',
      modifiedDate: '2024-01-02T10:00:00Z',
    },
  ]

  const mockPermissions: Permission[] = [
    {
      id: 1,
      permission: 'user:*:read',
      description: 'Read users',
      category: 'Users',
    },
    {
      id: 2,
      permission: 'role:*:read',
      description: 'Read roles',
      category: 'Roles',
    },
  ]

  const mockUsers: User[] = [
    {
      id: 1,
      login: 'admin',
      name: 'Admin User',
      email: 'admin@example.com',
    },
    {
      id: 2,
      login: 'user',
      name: 'Regular User',
      email: 'user@example.com',
    },
  ]

  beforeEach(async () => {
    vi.clearAllMocks()
    const httpClient = await import('@/services/http-client')
    httpGet = httpClient.httpGet
    httpPost = httpClient.httpPost
    httpPut = httpClient.httpPut
    httpDelete = httpClient.httpDelete
  })

  describe('fetchRoles', () => {
    it('should fetch roles successfully', async () => {
      vi.mocked(httpGet).mockResolvedValue(mockRoles)

      const result = await roleService.fetchRoles()

      expect(httpGet).toHaveBeenCalledWith('/role/')
      if (result.success) {
        expect(result.data).toEqual(mockRoles)
      } else {
        expect.fail(`expected success but got error: ${result.error.message}`)
      }
    })

    it('should handle validation error', async () => {
      vi.mocked(httpGet).mockResolvedValue({ invalid: 'data' })

      const result = await roleService.fetchRoles()

      if (!result.success) {
        expect(result.error.message).toBe('Invalid roles response format')
      } else {
        expect.fail(`expected failure but got success with data: ${JSON.stringify(result.data)}`)
      }
    })

    it('should handle fetch error', async () => {
      vi.mocked(httpGet).mockRejectedValue(new Error('Network error'))

      const result = await roleService.fetchRoles()

      if (!result.success) {
        expect(result.error.message).toBe('Network error')
      } else {
        expect.fail(`expected failure but got success with data: ${JSON.stringify(result.data)}`)
      }
    })
  })

  describe('fetchRoleById', () => {
    it('should fetch single role successfully', async () => {
      vi.mocked(httpGet).mockResolvedValue(mockRole)

      const result = await roleService.fetchRoleById(1)

      expect(httpGet).toHaveBeenCalledWith('/role/1')
      if (result.success) {
        expect(result.data).toEqual(mockRole)
      } else {
        expect.fail(`expected success but got error: ${result.error.message}`)
      }
    })

    it('should handle validation error', async () => {
      vi.mocked(httpGet).mockResolvedValue({ invalid: 'data' })

      const result = await roleService.fetchRoleById(1)

      if (!result.success) {
        expect(result.error.message).toBe('Invalid role response format')
      } else {
        expect.fail(`expected failure but got success with data: ${JSON.stringify(result.data)}`)
      }
    })

    it('should handle fetch error', async () => {
      vi.mocked(httpGet).mockRejectedValue(new Error('Role not found'))

      const result = await roleService.fetchRoleById(999)

      if (!result.success) {
        expect(result.error.message).toBe('Role not found')
      } else {
        expect.fail(`expected failure but got success with data: ${JSON.stringify(result.data)}`)
      }
    })
  })

  describe('createRole', () => {
    it('should create role successfully', async () => {
      const createPayload: RoleCreate = {
        name: 'Editor',
      }

      const createdRole: Role = {
        id: 3,
        name: 'Editor',
        createdDate: '2024-01-03T10:00:00Z',
        modifiedDate: '2024-01-03T10:00:00Z',
      }

      vi.mocked(httpPost).mockResolvedValue(createdRole)

      const result = await roleService.createRole(createPayload)

      expect(httpPost).toHaveBeenCalledWith('/role/', createPayload)
      if (result.success) {
        expect(result.data).toEqual(createdRole)
      } else {
        expect.fail(`expected success but got error: ${result.error.message}`)
      }
    })

    it('should handle validation error', async () => {
      const createPayload: RoleCreate = {
        name: 'Editor',
      }

      vi.mocked(httpPost).mockResolvedValue({ invalid: 'data' })

      const result = await roleService.createRole(createPayload)

      if (!result.success) {
        expect(result.error.message).toBe('Invalid role response format')
      } else {
        expect.fail(`expected failure but got success with data: ${JSON.stringify(result.data)}`)
      }
    })

    it('should handle creation error', async () => {
      const createPayload: RoleCreate = {
        name: 'Editor',
      }

      vi.mocked(httpPost).mockRejectedValue(new Error('Duplicate role name'))

      const result = await roleService.createRole(createPayload)

      if (!result.success) {
        expect(result.error.message).toBe('Duplicate role name')
      } else {
        expect.fail(`expected failure but got success with data: ${JSON.stringify(result.data)}`)
      }
    })
  })

  describe('updateRole', () => {
    it('should update role successfully', async () => {
      const updatePayload: RoleUpdate = {
        name: 'Admin Updated',
      }

      const updatedRole: Role = {
        ...mockRole,
        name: 'Admin Updated',
      }

      vi.mocked(httpPut).mockResolvedValue(updatedRole)

      const result = await roleService.updateRole(1, updatePayload)

      expect(httpPut).toHaveBeenCalledWith('/role/1', updatePayload)
      if (result.success) {
        expect(result.data).toEqual(updatedRole)
      } else {
        expect.fail(`expected success but got error: ${result.error.message}`)
      }
    })

    it('should handle validation error', async () => {
      const updatePayload: RoleUpdate = {
        name: 'Admin Updated',
      }

      vi.mocked(httpPut).mockResolvedValue({ invalid: 'data' })

      const result = await roleService.updateRole(1, updatePayload)

      if (!result.success) {
        expect(result.error.message).toBe('Invalid role response format')
      } else {
        expect.fail(`expected failure but got success with data: ${JSON.stringify(result.data)}`)
      }
    })

    it('should handle update error', async () => {
      const updatePayload: RoleUpdate = {
        name: 'Admin Updated',
      }

      vi.mocked(httpPut).mockRejectedValue(new Error('Update failed'))

      const result = await roleService.updateRole(1, updatePayload)

      if (!result.success) {
        expect(result.error.message).toBe('Update failed')
      } else {
        expect.fail(`expected failure but got success with data: ${JSON.stringify(result.data)}`)
      }
    })
  })

  describe('deleteRole', () => {
    it('should delete role successfully', async () => {
      vi.mocked(httpDelete).mockResolvedValue(undefined)

      const result = await roleService.deleteRole(1)

      expect(httpDelete).toHaveBeenCalledWith('/role/1')
      expect(result.success).toBe(true)
    })

    it('should handle delete error', async () => {
      vi.mocked(httpDelete).mockRejectedValue(new Error('Delete failed'))

      const result = await roleService.deleteRole(1)

      if (!result.success) {
        expect(result.error.message).toBe('Delete failed')
      } else {
        expect.fail(`expected failure but got success with data: ${JSON.stringify(result.data)}`)
      }
    })
  })

  describe('getRolePermissions', () => {
    it('should get role permissions successfully', async () => {
      vi.mocked(httpGet).mockResolvedValue(mockPermissions)

      const result = await roleService.getRolePermissions(1)

      expect(httpGet).toHaveBeenCalledWith('/role/1/permissions')
      if (result.success) {
        expect(result.data).toEqual(mockPermissions)
      } else {
        expect.fail(`expected success but got error: ${result.error.message}`)
      }
    })

    it('should handle validation error', async () => {
      vi.mocked(httpGet).mockResolvedValue({ invalid: 'data' })

      const result = await roleService.getRolePermissions(1)

      if (!result.success) {
        expect(result.error.message).toBe('Invalid permissions response format')
      } else {
        expect.fail(`expected failure but got success with data: ${JSON.stringify(result.data)}`)
      }
    })

    it('should handle Error rejection by exposing the error message', async () => {
      vi.mocked(httpGet).mockRejectedValue(new Error('Permissions fetch failed'))

      const result = await roleService.getRolePermissions(1)

      if (!result.success) {
        expect(result.error.message).toBe('Permissions fetch failed')
      } else {
        expect.fail(`expected failure but got success with data: ${JSON.stringify(result.data)}`)
      }
    })
  })

  describe('assignPermissionToRole', () => {
    it('should assign permission successfully', async () => {
      vi.mocked(httpPut).mockResolvedValue(undefined)

      const result = await roleService.assignPermissionToRole(1, 2)

      expect(httpPut).toHaveBeenCalledWith('/role/1/permissions/2')
      expect(result.success).toBe(true)
    })

    it('should handle assignment error', async () => {
      vi.mocked(httpPut).mockRejectedValue(new Error('Assignment failed'))

      const result = await roleService.assignPermissionToRole(1, 2)

      if (!result.success) {
        expect(result.error.message).toBe('Assignment failed')
      } else {
        expect.fail(`expected failure but got success with data: ${JSON.stringify(result.data)}`)
      }
    })
  })

  describe('removePermissionFromRole', () => {
    it('should remove permission successfully', async () => {
      vi.mocked(httpDelete).mockResolvedValue(undefined)

      const result = await roleService.removePermissionFromRole(1, 2)

      expect(httpDelete).toHaveBeenCalledWith('/role/1/permissions/2')
      expect(result.success).toBe(true)
    })

    it('should handle removal error', async () => {
      vi.mocked(httpDelete).mockRejectedValue(new Error('Removal failed'))

      const result = await roleService.removePermissionFromRole(1, 2)

      if (!result.success) {
        expect(result.error.message).toBe('Removal failed')
      } else {
        expect.fail(`expected failure but got success with data: ${JSON.stringify(result.data)}`)
      }
    })
  })

  describe('getRoleUsers', () => {
    it('should get role users successfully', async () => {
      vi.mocked(httpGet).mockResolvedValue(mockUsers)

      const result = await roleService.getRoleUsers(1)

      expect(httpGet).toHaveBeenCalledWith('/role/1/users')
      if (result.success) {
        expect(result.data).toEqual(mockUsers)
      } else {
        expect.fail(`expected success but got error: ${result.error.message}`)
      }
    })

    it('should handle validation error', async () => {
      vi.mocked(httpGet).mockResolvedValue({ invalid: 'data' })

      const result = await roleService.getRoleUsers(1)

      if (!result.success) {
        expect(result.error.message).toBe('Invalid users response format')
      } else {
        expect.fail(`expected failure but got success with data: ${JSON.stringify(result.data)}`)
      }
    })

    it('should handle Error rejection by exposing the error message', async () => {
      vi.mocked(httpGet).mockRejectedValue(new Error('Users fetch failed'))

      const result = await roleService.getRoleUsers(1)

      if (!result.success) {
        expect(result.error.message).toBe('Users fetch failed')
      } else {
        expect.fail(`expected failure but got success with data: ${JSON.stringify(result.data)}`)
      }
    })
  })

  describe('assignUserToRole', () => {
    it('should assign user successfully', async () => {
      vi.mocked(httpPut).mockResolvedValue(undefined)

      const result = await roleService.assignUserToRole(1, 2)

      expect(httpPut).toHaveBeenCalledWith('/role/1/users/2')
      expect(result.success).toBe(true)
    })

    it('should handle assignment error', async () => {
      vi.mocked(httpPut).mockRejectedValue(new Error('Assignment failed'))

      const result = await roleService.assignUserToRole(1, 2)

      if (!result.success) {
        expect(result.error.message).toBe('Assignment failed')
      } else {
        expect.fail(`expected failure but got success with data: ${JSON.stringify(result.data)}`)
      }
    })
  })

  describe('removeUserFromRole', () => {
    it('should remove user successfully', async () => {
      vi.mocked(httpDelete).mockResolvedValue(undefined)

      const result = await roleService.removeUserFromRole(1, 2)

      expect(httpDelete).toHaveBeenCalledWith('/role/1/users/2')
      expect(result.success).toBe(true)
    })

    it('should handle removal error', async () => {
      vi.mocked(httpDelete).mockRejectedValue(new Error('Removal failed'))

      const result = await roleService.removeUserFromRole(1, 2)

      if (!result.success) {
        expect(result.error.message).toBe('Removal failed')
      } else {
        expect.fail(`expected failure but got success with data: ${JSON.stringify(result.data)}`)
      }
    })
  })

  describe('exportRole', () => {
    it('should export role successfully', async () => {
      vi.mocked(httpGet)
        .mockResolvedValueOnce(mockRole) // fetchRoleById
        .mockResolvedValueOnce(mockPermissions) // getRolePermissions
        .mockResolvedValueOnce(mockUsers) // getRoleUsers

      const result = await roleService.exportRole(1)

      if (result.success) {
        const exportData = JSON.parse(result.data)
        expect(exportData.role.name).toBe('Admin')
        expect(exportData.role.permissions).toHaveLength(2)
        expect(exportData.role.users).toHaveLength(2)
      } else {
        expect.fail(`expected success but got error: ${result.error.message}`)
      }
    })

    it('should handle export error when role fetch fails', async () => {
      vi.mocked(httpGet).mockRejectedValue(new Error('Role not found'))

      const result = await roleService.exportRole(999)

      if (!result.success) {
        expect(result.error.message).toBe('Role not found')
      } else {
        expect.fail(`expected failure but got success with data: ${JSON.stringify(result.data)}`)
      }
    })
  })

  describe('importRole', () => {
    it('should import role successfully', async () => {
      const importData = JSON.stringify({
        role: {
          name: 'Imported Role',
          description: 'Imported description',
          permissions: [{ id: 1 }, { id: 2 }],
          users: [{ id: 1 }],
        },
      })

      const createdRole: Role = {
        id: 10,
        name: 'Imported Role',
        createdDate: '2024-01-10T10:00:00Z',
        modifiedDate: '2024-01-10T10:00:00Z',
      }

      vi.mocked(httpPost).mockResolvedValueOnce(createdRole) // createRole
      vi.mocked(httpPut)
        .mockResolvedValueOnce(undefined) // assignPermissionToRole (1)
        .mockResolvedValueOnce(undefined) // assignPermissionToRole (2)
        .mockResolvedValueOnce(undefined) // assignUserToRole (1)

      const result = await roleService.importRole(importData)

      if (result.success) {
        expect(result.data.name).toBe('Imported Role')
      } else {
        expect.fail(`expected success but got error: ${result.error.message}`)
      }
      expect(httpPost).toHaveBeenCalledTimes(1)
      // WebAPI stores no role description, so a description in the file is not sent
      expect(httpPost).toHaveBeenCalledWith('/role/', { name: 'Imported Role' })
      expect(httpPut).toHaveBeenCalledTimes(3)
    })

    it('rolls back the role and stops assigning users after a permission failure', async () => {
      vi.mocked(httpPost).mockResolvedValueOnce(mockRole)
      vi.mocked(httpPut).mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('denied'))
      vi.mocked(httpDelete).mockResolvedValueOnce(undefined)

      const result = await roleService.importRole(JSON.stringify({
        role: { name: mockRole.name, permissions: [{ id: 7 }, { id: 8 }], users: [{ id: 9 }] },
      }))

      expect(httpPut).toHaveBeenCalledTimes(2)
      expect(httpPut).toHaveBeenLastCalledWith('/role/1/permissions/8')
      expect(httpDelete).toHaveBeenCalledWith('/role/1')
      expect(result).toMatchObject({
        success: false,
        error: { message: expect.stringMatching(/Failed to assign permission 8: .*removed .*1 permission.*0 user/) },
      })
      expect(logger.error).toHaveBeenCalledWith(expect.any(String), expect.stringContaining('Role import failed'),
        expect.objectContaining({ operation: 'IMPORT', rolledBack: true, permissionsAssigned: 1, usersAssigned: 0 }))
    })

    it('identifies the partially configured role when user assignment and rollback fail', async () => {
      vi.mocked(httpPost).mockResolvedValueOnce(mockRole)
      vi.mocked(httpPut)
        .mockResolvedValueOnce(undefined)
        .mockResolvedValueOnce(undefined)
        .mockRejectedValueOnce(new Error('user missing'))
      vi.mocked(httpDelete).mockRejectedValueOnce(new Error('cannot remove role'))

      const result = await roleService.importRole(JSON.stringify({
        role: { name: mockRole.name, permissions: [{ id: 7 }], users: [{ id: 8 }, { id: 9 }] },
      }))

      expect(httpPut).toHaveBeenLastCalledWith('/role/1/users/9')
      expect(httpDelete).toHaveBeenCalledWith('/role/1')
      expect(result).toMatchObject({
        success: false,
        error: { message: expect.stringMatching(/Failed to assign user 9: .*Admin.*ID: 1.*half-configured/) },
      })
      expect(logger.error).toHaveBeenCalledWith(expect.any(String), expect.stringContaining('Role import failed'),
        expect.objectContaining({ roleId: 1, rolledBack: false, permissionsAssigned: 1, usersAssigned: 1 }))
    })

    it('should handle invalid JSON', async () => {
      const invalidJSON = 'not valid json'

      const result = await roleService.importRole(invalidJSON)

      expect(result.success).toBe(false)
    })

    it('should handle missing role name', async () => {
      const invalidData = JSON.stringify({
        role: {
          description: 'Missing name',
        },
      })

      const result = await roleService.importRole(invalidData)

      if (!result.success) {
        expect(result.error.message).toBe('Invalid role import format: missing role name')
      } else {
        expect.fail(`expected failure but got success with data: ${JSON.stringify(result.data)}`)
      }
    })

    it('should handle role creation failure', async () => {
      const importData = JSON.stringify({
        role: {
          name: 'Imported Role',
          description: 'Imported description',
        },
      })

      vi.mocked(httpPost).mockRejectedValue(new Error('Role already exists'))

      const result = await roleService.importRole(importData)

      if (!result.success) {
        expect(result.error.message).toBe('Role already exists')
      } else {
        expect.fail(`expected failure but got success with data: ${JSON.stringify(result.data)}`)
      }
    })
  })

  // =================================================================
  // Branch coverage extension
  // =================================================================
  describe('Branch coverage - non-Error rejection paths', () => {
    it('fetchRoles stringifies a non-Error rejection', async () => {
      vi.mocked(httpGet).mockRejectedValue('boom')
      const result = await roleService.fetchRoles()
      if (!result.success) {
        expect(result.error.message).toBe('boom')
      } else {
        expect.fail(`expected failure but got success with data: ${JSON.stringify(result.data)}`)
      }
    })

    it('fetchRoleById stringifies a non-Error rejection', async () => {
      vi.mocked(httpGet).mockRejectedValue({ code: 500 })
      const result = await roleService.fetchRoleById(1)
      if (!result.success) {
        expect(result.error.message).toBe('[object Object]')
      } else {
        expect.fail(`expected failure but got success with data: ${JSON.stringify(result.data)}`)
      }
    })

    it('createRole stringifies a non-Error rejection', async () => {
      vi.mocked(httpPost).mockRejectedValue('failure')
      const result = await roleService.createRole({ name: 'X' })
      if (!result.success) {
        expect(result.error.message).toBe('failure')
      } else {
        expect.fail(`expected failure but got success with data: ${JSON.stringify(result.data)}`)
      }
    })

    it('updateRole stringifies a non-Error rejection', async () => {
      vi.mocked(httpPut).mockRejectedValue('failure')
      const result = await roleService.updateRole(1, { name: 'X' })
      if (!result.success) {
        expect(result.error.message).toBe('failure')
      } else {
        expect.fail(`expected failure but got success with data: ${JSON.stringify(result.data)}`)
      }
    })

    it('deleteRole stringifies a non-Error rejection', async () => {
      vi.mocked(httpDelete).mockRejectedValue('failure')
      const result = await roleService.deleteRole(1)
      if (!result.success) {
        expect(result.error.message).toBe('failure')
      } else {
        expect.fail(`expected failure but got success with data: ${JSON.stringify(result.data)}`)
      }
    })

    it('getRolePermissions stringifies a non-Error rejection', async () => {
      vi.mocked(httpGet).mockRejectedValue('failure')
      const result = await roleService.getRolePermissions(1)
      if (!result.success) {
        expect(result.error.message).toBe('failure')
      } else {
        expect.fail(`expected failure but got success with data: ${JSON.stringify(result.data)}`)
      }
    })

    it('assignPermissionToRole stringifies a non-Error rejection', async () => {
      vi.mocked(httpPut).mockRejectedValue('failure')
      const result = await roleService.assignPermissionToRole(1, 2)
      if (!result.success) {
        expect(result.error.message).toBe('failure')
      } else {
        expect.fail(`expected failure but got success with data: ${JSON.stringify(result.data)}`)
      }
    })

    it('removePermissionFromRole stringifies a non-Error rejection', async () => {
      vi.mocked(httpDelete).mockRejectedValue('failure')
      const result = await roleService.removePermissionFromRole(1, 2)
      if (!result.success) {
        expect(result.error.message).toBe('failure')
      } else {
        expect.fail(`expected failure but got success with data: ${JSON.stringify(result.data)}`)
      }
    })

    it('getRoleUsers stringifies a non-Error rejection', async () => {
      vi.mocked(httpGet).mockRejectedValue('failure')
      const result = await roleService.getRoleUsers(1)
      if (!result.success) {
        expect(result.error.message).toBe('failure')
      } else {
        expect.fail(`expected failure but got success with data: ${JSON.stringify(result.data)}`)
      }
    })

    it('assignUserToRole stringifies a non-Error rejection', async () => {
      vi.mocked(httpPut).mockRejectedValue('failure')
      const result = await roleService.assignUserToRole(1, 2)
      if (!result.success) {
        expect(result.error.message).toBe('failure')
      } else {
        expect.fail(`expected failure but got success with data: ${JSON.stringify(result.data)}`)
      }
    })

    it('removeUserFromRole stringifies a non-Error rejection', async () => {
      vi.mocked(httpDelete).mockRejectedValue('failure')
      const result = await roleService.removeUserFromRole(1, 2)
      if (!result.success) {
        expect(result.error.message).toBe('failure')
      } else {
        expect.fail(`expected failure but got success with data: ${JSON.stringify(result.data)}`)
      }
    })

    it('importRole propagates the createRole failure', async () => {
      // The non-Error rejection happens during createRole inside importRole.
      const importData = JSON.stringify({ role: { name: 'X' } })
      vi.mocked(httpPost).mockRejectedValue({ unexpected: true })
      const result = await roleService.importRole(importData)
      if (!result.success) {
        expect(result.error.message).toBe('[object Object]')
      } else {
        expect.fail(`expected failure but got success with data: ${JSON.stringify(result.data)}`)
      }
    })
  })

  describe('Branch coverage - exportRole partial failures', () => {
    it('returns failure when permissions fetch fails after role fetch succeeds', async () => {
      vi.mocked(httpGet)
        .mockResolvedValueOnce(mockRole) // fetchRoleById success
        .mockResolvedValueOnce({ malformed: true }) // getRolePermissions validation fails

      const result = await roleService.exportRole(1)
      if (!result.success) {
        expect(result.error.message).toBe('Invalid permissions response format')
      } else {
        expect.fail(`expected failure but got success with data: ${JSON.stringify(result.data)}`)
      }
    })

    it('returns failure when users fetch fails after role+permissions succeed', async () => {
      vi.mocked(httpGet)
        .mockResolvedValueOnce(mockRole) // fetchRoleById
        .mockResolvedValueOnce(mockPermissions) // getRolePermissions
        .mockResolvedValueOnce({ malformed: true }) // getRoleUsers

      const result = await roleService.exportRole(1)
      if (!result.success) {
        expect(result.error.message).toBe('Invalid users response format')
      } else {
        expect.fail(`expected failure but got success with data: ${JSON.stringify(result.data)}`)
      }
    })
  })

  describe('Branch coverage - exportRole permission.value fallback', () => {
    it('falls back to p.value when p.permission is missing', async () => {
      const permsWithValue = [
        { id: 1, value: 'user:*:read', description: 'Read users', category: 'Users' },
        { id: 2, permission: 'role:*:read', description: 'Read roles', category: 'Roles' },
      ]
      vi.mocked(httpGet)
        .mockResolvedValueOnce(mockRole)
        .mockResolvedValueOnce(permsWithValue)
        .mockResolvedValueOnce(mockUsers)

      const result = await roleService.exportRole(1)
      if (result.success) {
        const exported = JSON.parse(result.data)
        // first permission falls back to value
        expect(exported.role.permissions[0].permission).toBe('user:*:read')
        expect(exported.role.permissions[1].permission).toBe('role:*:read')
      } else {
        expect.fail(`expected success but got error: ${result.error.message}`)
      }
    })
  })

  describe('Branch coverage - importRole skip flows', () => {
    it('handles permissions and users without ids (skipped)', async () => {
      const importData = JSON.stringify({
        role: {
          name: 'Skip Role',
          description: 'Test',
          permissions: [{ description: 'no id' }, { id: null }],
          users: [{ login: 'no-id' }, { id: 0 }],
        },
      })

      const createdRole: Role = {
        id: 99,
        name: 'Skip Role',
        createdDate: '2024-01-01T00:00:00Z',
        modifiedDate: '2024-01-01T00:00:00Z',
      }

      vi.mocked(httpPost).mockResolvedValueOnce(createdRole) // only createRole called
      const result = await roleService.importRole(importData)
      expect(result.success).toBe(true)
      // No assignment calls were issued because no permission/user had a truthy id
      expect(httpPost).toHaveBeenCalledTimes(1)
      expect(httpPut).not.toHaveBeenCalled()
    })

    it('handles import without permissions or users arrays', async () => {
      const importData = JSON.stringify({
        role: {
          name: 'Plain Role',
          description: 'Just metadata',
        },
      })

      const createdRole: Role = {
        id: 100,
        name: 'Plain Role',
        createdDate: '2024-01-01T00:00:00Z',
        modifiedDate: '2024-01-01T00:00:00Z',
      }

      vi.mocked(httpPost).mockResolvedValueOnce(createdRole)
      const result = await roleService.importRole(importData)
      expect(result.success).toBe(true)
      expect(httpPost).toHaveBeenCalledTimes(1)
    })

    it('handles permissions/users that are not arrays (skipped)', async () => {
      const importData = JSON.stringify({
        role: {
          name: 'Bad Types Role',
          permissions: 'not-an-array',
          users: { not: 'an-array' },
        },
      })

      const createdRole: Role = {
        id: 101,
        name: 'Bad Types Role',
        createdDate: '2024-01-01T00:00:00Z',
        modifiedDate: '2024-01-01T00:00:00Z',
      }

      vi.mocked(httpPost).mockResolvedValueOnce(createdRole)
      const result = await roleService.importRole(importData)
      expect(result.success).toBe(true)
      expect(httpPost).toHaveBeenCalledTimes(1)
    })
  })
})
