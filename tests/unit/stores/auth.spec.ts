/**
 * Auth Store Tests
 * Tests for authentication state management
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { useAuthStore } from '@/stores/auth'
import type { UserInfo } from '@/models/auth.types'

// Mock dependencies
vi.mock('@/services/auth/storageManager', () => ({
  storageManager: {
    saveToken: vi.fn(),
    getToken: vi.fn(),
    getRunAsTokenStack: vi.fn(() => []),
    hasRunAsSession: vi.fn(() => false),
    clearRunAsTokenStack: vi.fn(),
    clearAll: vi.fn(),
    saveAuthClient: vi.fn(),
    clearAuthClient: vi.fn(),
    getAuthClient: vi.fn(),
  },
}))

vi.mock('@/services/auth/tokenManager', () => ({
  tokenManager: {
    parseToken: vi.fn(),
    isTokenExpired: vi.fn(),
  },
}))

vi.mock('@/services/auth/refreshManager', () => ({
  refreshManager: {
    scheduleRefresh: vi.fn(),
  },
}))

vi.mock('@/config/auth.config', () => ({
  getAuthConfig: () => ({
    userAuthenticationEnabled: true,
    refreshTokenThreshold: 300000,
  }),
}))

vi.mock('@/utils/logger', () => ({
  logger: {
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  },
}))

vi.mock('@/services/auth/permissions', () => ({
  permissionService: {
    clearCache: vi.fn(),
  },
}))

vi.mock('@/services/auth/authService', () => ({
  authService: {
    refreshToken: vi.fn(),
    fetchUserInfo: vi.fn(),
  },
}))

vi.mock('@/services/auth/tokenRefresh', () => ({
  tokenRefreshService: {
    refreshToken: vi.fn(),
  },
}))

import { logger } from '@/utils/logger'
import { storageManager } from '@/services/auth/storageManager'
import { tokenManager } from '@/services/auth/tokenManager'
import { refreshManager } from '@/services/auth/refreshManager'
import { permissionService } from '@/services/auth/permissions'
import { authService } from '@/services/auth/authService'

describe('Auth Store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
  })

  afterEach(() => {
    useAuthStore().dispose()
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  describe('Initial State', () => {
    it('should have null token initially', () => {
      const store = useAuthStore()
      expect(store.token).toBeNull()
    })

    it('should not be authenticated initially', () => {
      const store = useAuthStore()
      expect(store.isAuthenticated).toBe(false)
    })

    it('should have empty permissions initially', () => {
      const store = useAuthStore()
      expect(store.permissions).toEqual({})
    })

    it('should not have session expiry modal open initially', () => {
      const store = useAuthStore()
      expect(store.sessionExpiryModalOpen).toBe(false)
    })

    it('should not be running as another user initially', () => {
      const store = useAuthStore()
      expect(store.isRunningAs).toBe(false)
    })
  })

  describe('Getters', () => {
    it('isLoggedIn should return false when no token', () => {
      const store = useAuthStore()
      expect(store.isLoggedIn).toBe(false)
    })

    it('isLoggedIn should return true when authenticated with token', () => {
      const store = useAuthStore()
      store.token = 'test-token'
      store.isAuthenticated = true
      expect(store.isLoggedIn).toBe(true)
    })

    it('userDisplayName should return display name when available', () => {
      const store = useAuthStore()
      store.user = { displayName: 'John Doe', login: 'jdoe' } as UserInfo
      expect(store.userDisplayName).toBe('John Doe')
    })

    it('userDisplayName should return login when no display name', () => {
      const store = useAuthStore()
      store.user = { login: 'jdoe' } as UserInfo
      expect(store.userDisplayName).toBe('jdoe')
    })

    it('userDisplayName should return Guest when no user', () => {
      const store = useAuthStore()
      expect(store.userDisplayName).toBe('Guest')
    })

    it('hasToken should return false when no token', () => {
      const store = useAuthStore()
      expect(store.hasToken).toBe(false)
    })

    it('hasToken should return true when token exists', () => {
      const store = useAuthStore()
      store.token = 'test-token'
      expect(store.hasToken).toBe(true)
    })

    it('isTokenValid should return false when no token', () => {
      const store = useAuthStore()
      expect(store.isTokenValid).toBe(false)
    })

    it('isTokenValid should check token expiration', () => {
      const store = useAuthStore()
      store.token = 'test-token'
      vi.mocked(tokenManager.isTokenExpired).mockReturnValue(false)
      expect(store.isTokenValid).toBe(true)
    })

    it('isTokenValid should return false for expired token', () => {
      const store = useAuthStore()
      store.token = 'expired-token'
      vi.mocked(tokenManager.isTokenExpired).mockReturnValue(true)
      expect(store.isTokenValid).toBe(false)
    })
  })

  describe('setToken Action', () => {
    it('should clear auth when token is null', () => {
      const store = useAuthStore()
      store.token = 'existing-token'
      store.isAuthenticated = true

      store.setToken(null)

      expect(store.token).toBeNull()
      expect(store.isAuthenticated).toBe(false)
    })

    it('should clear auth when token is invalid', () => {
      const store = useAuthStore()
      vi.mocked(tokenManager.parseToken).mockReturnValue(null)

      store.setToken('invalid-token')

      expect(store.token).toBeNull()
    })

    it('should set token when valid', () => {
      const store = useAuthStore()
      const expirationDate = new Date(Date.now() + 3600000)
      vi.mocked(tokenManager.parseToken).mockReturnValue({
        expirationDate,
        isExpired: false,
        payload: {},
      })
      vi.mocked(refreshManager.scheduleRefresh).mockReturnValue(123)

      store.setToken('valid-token')

      expect(store.token).toBe('valid-token')
      expect(store.tokenExpirationDate).toBe(expirationDate)
      expect(store.isAuthenticated).toBe(true)
      expect(storageManager.saveToken).toHaveBeenCalledWith('valid-token')
    })

    it('should mark as not authenticated when token is expired', () => {
      const store = useAuthStore()
      vi.mocked(tokenManager.parseToken).mockReturnValue({
        expirationDate: new Date(Date.now() - 1000),
        isExpired: true,
        payload: {},
      })

      store.setToken('expired-token')

      expect(store.tokenExpired).toBe(true)
      expect(store.isAuthenticated).toBe(false)
    })

    it('should schedule token refresh', () => {
      const store = useAuthStore()
      vi.mocked(tokenManager.parseToken).mockReturnValue({
        expirationDate: new Date(Date.now() + 3600000),
        isExpired: false,
        payload: {},
      })
      vi.mocked(refreshManager.scheduleRefresh).mockReturnValue(456)

      store.setToken('valid-token')

      expect(refreshManager.scheduleRefresh).toHaveBeenCalled()
      expect(store.refreshTimeoutId).toBe(456)
    })
  })

  describe('setUser Action', () => {
    it('should set user and permissions', () => {
      const store = useAuthStore()
      const user: UserInfo = {
        id: 1,
        login: 'jdoe',
        displayName: 'John Doe',
        permissionIdx: { 'cohort:read': true },
      } as UserInfo

      store.setUser(user)

      expect(store.user).toEqual(user)
      expect(store.permissions).toEqual({ 'cohort:read': true })
    })

    it('should clear permissions when user is null', () => {
      const store = useAuthStore()
      store.permissions = { 'cohort:read': true }

      store.setUser(null)

      expect(store.user).toBeNull()
      expect(store.permissions).toEqual({})
    })
  })

  describe('refreshUser Action', () => {
    it('should fetch user info and update the store', async () => {
      const store = useAuthStore()
      const user: UserInfo = {
        login: 'jdoe',
        displayName: 'John Doe',
        permissionIdx: { cohort: ['cohort:read'] },
      } as UserInfo

      vi.mocked(authService.fetchUserInfo).mockResolvedValue(user)

      const result = await store.refreshUser()

      expect(authService.fetchUserInfo).toHaveBeenCalled()
      expect(result).toEqual(user)
      expect(store.user).toEqual(user)
      expect(permissionService.clearCache).toHaveBeenCalled()
    })

    it('should share the in-flight refresh promise', async () => {
      const store = useAuthStore()
      const user: UserInfo = {
        login: 'jdoe',
        displayName: 'John Doe',
        permissionIdx: {},
      } as UserInfo

      vi.mocked(authService.fetchUserInfo).mockResolvedValue(user)

      const first = store.refreshUser()
      const second = store.refreshUser()

      await expect(first).resolves.toEqual(user)
      await expect(second).resolves.toEqual(user)
      expect(authService.fetchUserInfo).toHaveBeenCalledTimes(1)
    })
  })

  describe('executeWithUserRefresh Action', () => {
    it('should run the operation then refresh the user', async () => {
      const store = useAuthStore()
      const user: UserInfo = {
        login: 'jdoe',
        displayName: 'John Doe',
        permissionIdx: {},
      } as UserInfo

      vi.mocked(authService.fetchUserInfo).mockResolvedValue(user)

      const operation = vi.fn().mockResolvedValue('saved')

      const result = await store.executeWithUserRefresh(operation)

      expect(operation).toHaveBeenCalled()
      expect(result).toBe('saved')
      expect(authService.fetchUserInfo).toHaveBeenCalled()
    })
  })

  describe('permission refresh polling', () => {
    it('should refresh permissions on the polling interval', async () => {
      vi.useFakeTimers()

      const store = useAuthStore()
      const user: UserInfo = {
        login: 'jdoe',
        displayName: 'John Doe',
        permissionIdx: {},
      } as UserInfo

      vi.mocked(authService.fetchUserInfo).mockResolvedValue(user)

      store.startPermissionRefreshPolling()

      await vi.advanceTimersByTimeAsync(60_000)

      expect(authService.fetchUserInfo).toHaveBeenCalled()

      store.stopPermissionRefreshPolling()
      vi.useRealTimers()
    })
  })

  describe('setAuthProvider Action', () => {
    it('should set auth provider', () => {
      const store = useAuthStore()
      store.setAuthProvider('oauth')
      expect(store.authProvider).toBe('oauth')
    })

    it('should allow null provider', () => {
      const store = useAuthStore()
      store.authProvider = 'oauth'
      store.setAuthProvider(null)
      expect(store.authProvider).toBeNull()
    })
  })

  describe('setAuthClient Action', () => {
    it('should set auth client and save to storage', () => {
      const store = useAuthStore()
      store.setAuthClient('test-client')
      expect(store.authClient).toBe('test-client')
      expect(storageManager.saveAuthClient).toHaveBeenCalledWith('test-client')
    })

    it('should clear auth client from storage when null', () => {
      const store = useAuthStore()
      store.setAuthClient(null)
      expect(store.authClient).toBeNull()
      expect(storageManager.clearAuthClient).toHaveBeenCalled()
    })
  })

  describe('clearAuth Action', () => {
    it('should clear all auth state', () => {
      const store = useAuthStore()
      store.token = 'test-token'
      store.user = { login: 'jdoe' } as UserInfo
      store.permissions = { 'cohort:read': true }
      store.isAuthenticated = true
      store.isRunningAs = true

      store.clearAuth()

      expect(store.token).toBeNull()
      expect(store.user).toBeNull()
      expect(store.permissions).toEqual({})
      expect(store.isAuthenticated).toBe(false)
      expect(store.isRunningAs).toBe(false)
      expect(storageManager.clearAll).toHaveBeenCalled()
    })
  })

  describe('Run-As State', () => {
    it('derives nested Run-As state from the session stack', () => {
      vi.mocked(storageManager.getRunAsTokenStack).mockReturnValue(['admin-token', 'user-a-token', 'user-b-token'])
      const store = useAuthStore()

      store.syncRunAsState()

      expect(store.isRunningAs).toBe(true)
      expect(store.runAsDepth).toBe(2)
    })
  })

  describe('Error and Status Actions', () => {
    it('setError should set error message', () => {
      const store = useAuthStore()
      store.setError('Test error')
      expect(store.errorMessage).toBe('Test error')
    })

    it('setAuthenticating should set authenticating status', () => {
      const store = useAuthStore()
      store.setAuthenticating(true)
      expect(store.isAuthenticating).toBe(true)
    })

    it('setRefreshing should set refreshing status', () => {
      const store = useAuthStore()
      store.setRefreshing(true)
      expect(store.isRefreshing).toBe(true)
    })
  })

  describe('Login Modal Actions', () => {
    it('openLoginModal should set loginModalOpen to true', () => {
      const store = useAuthStore()
      // Reset debounce timer by calling closeLoginModal first
      store.closeLoginModal()
      store.openLoginModal()
      expect(store.loginModalOpen).toBe(true)
    })

    it('closeLoginModal should set loginModalOpen to false and clear error', () => {
      const store = useAuthStore()
      store.loginModalOpen = true
      store.errorMessage = 'Some error'

      store.closeLoginModal()

      expect(store.loginModalOpen).toBe(false)
      expect(store.errorMessage).toBeNull()
    })

    it('openLoginModal should not open if already open', () => {
      const store = useAuthStore()
      store.loginModalOpen = true

      // Directly set loginModalOpen to true to simulate already open
      store.openLoginModal()

      expect(store.loginModalOpen).toBe(true)
    })

    it('openLoginModal should debounce rapid consecutive calls', async () => {
      const store = useAuthStore()

      // First call should succeed
      store.openLoginModal()
      expect(store.loginModalOpen).toBe(true)

      // Close the modal
      store.closeLoginModal()
      expect(store.loginModalOpen).toBe(false)

      // Immediate reopen should succeed because closeLoginModal resets debounce
      store.openLoginModal()
      expect(store.loginModalOpen).toBe(true)
    })

    it('openLoginModal debounce should prevent rapid reopens without close', async () => {
      const store = useAuthStore()

      // Reset debounce timer first
      store.closeLoginModal()

      // First call should succeed
      store.openLoginModal()
      expect(store.loginModalOpen).toBe(true)

      // Manually set to false without calling closeLoginModal (simulating external close)
      store.loginModalOpen = false

      // Rapid reopen should be debounced (within 500ms)
      store.openLoginModal()
      expect(store.loginModalOpen).toBe(false)
    })
  })

  describe('Token Refresh Actions', () => {
    it('scheduleTokenRefresh should do nothing without token', () => {
      const store = useAuthStore()
      store.scheduleTokenRefresh()
      expect(refreshManager.scheduleRefresh).not.toHaveBeenCalled()
    })

    it('cancelRefreshTimer should clear timeout', () => {
      const store = useAuthStore()
      store.refreshTimeoutId = 123
      vi.spyOn(global, 'clearTimeout')

      store.cancelRefreshTimer()

      expect(clearTimeout).toHaveBeenCalledWith(123)
      expect(store.refreshTimeoutId).toBeNull()
    })

    it('performTokenRefresh should handle successful refresh', async () => {
      const store = useAuthStore()
      const { authService } = await import('@/services/auth/authService')
      vi.mocked(authService.refreshToken).mockResolvedValue(true)

      const result = await store.performTokenRefresh()

      expect(result).toBe(true)
    })

    it('performTokenRefresh should handle failed refresh', async () => {
      const store = useAuthStore()
      // Reset debounce timer to ensure openLoginModal works
      store.closeLoginModal()
      const { authService } = await import('@/services/auth/authService')
      vi.mocked(authService.refreshToken).mockResolvedValue(false)

      const result = await store.performTokenRefresh()

      expect(result).toBe(false)
      expect(store.loginModalOpen).toBe(true)
    })

    it('performTokenRefresh should handle error', async () => {
      const store = useAuthStore()
      // Reset debounce timer to ensure openLoginModal works
      store.closeLoginModal()
      const { authService } = await import('@/services/auth/authService')
      vi.mocked(authService.refreshToken).mockRejectedValue(new Error('Network error'))

      const result = await store.performTokenRefresh()

      expect(result).toBe(false)
      expect(store.loginModalOpen).toBe(true)
    })
  })

  describe('Session Expiry Modal Actions', () => {
    it('showSessionExpiryModal should open modal with expiry time', () => {
      const store = useAuthStore()
      const expiresAt = new Date()

      store.showSessionExpiryModal(expiresAt)

      expect(store.sessionExpiryModalOpen).toBe(true)
      expect(store.sessionExpiresAt).toBe(expiresAt)
    })

    it('hideSessionExpiryModal should close modal', () => {
      const store = useAuthStore()
      store.sessionExpiryModalOpen = true

      store.hideSessionExpiryModal()

      expect(store.sessionExpiryModalOpen).toBe(false)
    })

    it('extendSession should refresh token and hide modal', async () => {
      const store = useAuthStore()
      store.sessionExpiryModalOpen = true
      const { tokenRefreshService } = await import('@/services/auth/tokenRefresh')
      vi.mocked(tokenRefreshService.refreshToken).mockResolvedValue(undefined)

      await store.extendSession()

      expect(tokenRefreshService.refreshToken).toHaveBeenCalled()
      expect(store.sessionExpiryModalOpen).toBe(false)
    })

    it('extendSession should throw error on failure', async () => {
      const store = useAuthStore()
      const { tokenRefreshService } = await import('@/services/auth/tokenRefresh')
      vi.mocked(tokenRefreshService.refreshToken).mockRejectedValue(new Error('Failed'))

      await expect(store.extendSession()).rejects.toThrow('Failed')
    })
  })

  describe('session synchronization', () => {
    beforeEach(() => {
      vi.useFakeTimers()
      vi.mocked(storageManager.getRunAsTokenStack).mockReturnValue([])
      vi.mocked(tokenManager.parseToken).mockReturnValue({
        expirationDate: new Date(Date.now() + 3600000),
        isExpired: false,
        payload: {},
      })
      vi.mocked(tokenManager.isTokenExpired).mockReturnValue(false)
      vi.mocked(refreshManager.scheduleRefresh).mockReturnValue(null)
    })

    function notify(newValue: string | null, storageArea = localStorage, key = 'bearerToken') {
      window.dispatchEvent(new StorageEvent('storage', { key, newValue, storageArea }))
    }

    it('debounces local token changes and clears the session when another tab logs out', async () => {
      const store = useAuthStore()
      const user = { login: 'reader', displayName: 'Reader', permissionIdx: {} }
      vi.mocked(authService.fetchUserInfo).mockResolvedValueOnce(user)
      store.setupCrossTabSync()
      notify('first')
      await vi.advanceTimersByTimeAsync(50)
      notify('second')
      await vi.advanceTimersByTimeAsync(99)
      expect(store.token).toBeNull()
      await vi.advanceTimersByTimeAsync(1)
      expect(store.token).toBe('second')
      expect(store.user).toEqual(user)

      notify('second')
      await vi.advanceTimersByTimeAsync(100)
      expect(authService.fetchUserInfo).toHaveBeenCalledTimes(1)
      notify(null)
      await vi.advanceTimersByTimeAsync(100)
      expect(store.user).toBeNull()
      expect(store.token).toBeNull()
      expect(storageManager.clearAll).toHaveBeenCalledTimes(1)
    })

    it('ignores unrelated storage events and isolates Run-As from shared token updates', async () => {
      const store = useAuthStore()
      store.setupCrossTabSync()
      notify('unrelated', localStorage, 'other')
      notify('private', sessionStorage)
      await vi.advanceTimersByTimeAsync(100)
      expect(store.token).toBeNull()

      vi.mocked(storageManager.getRunAsTokenStack).mockReturnValueOnce(['parent', 'isolated'])
      vi.mocked(storageManager.hasRunAsSession).mockReturnValueOnce(true)
      vi.mocked(storageManager.getToken).mockReturnValueOnce('isolated')
      store.hydrateAuth()
      expect(store.isRunningAs).toBe(true)
      notify('new')
      await vi.advanceTimersByTimeAsync(100)
      expect(store.token).toBe('isolated')
      expect(authService.fetchUserInfo).not.toHaveBeenCalled()
      expect(storageManager.saveToken).not.toHaveBeenCalled()
    })

    it('skips expired tokens and reports failed user resolution on tab sync', async () => {
      const store = useAuthStore()
      store.setupCrossTabSync()
      vi.mocked(tokenManager.isTokenExpired).mockReturnValueOnce(true)
      notify('expired')
      await vi.advanceTimersByTimeAsync(100)
      expect(authService.fetchUserInfo).not.toHaveBeenCalled()

      const failure = new Error('unavailable')
      vi.mocked(authService.fetchUserInfo).mockRejectedValueOnce(failure)
      notify('fresh')
      await vi.advanceTimersByTimeAsync(100)
      expect(logger.error).toHaveBeenCalledWith('Auth', 'Failed to fetch user info on tab sync', failure)
      expect(store.isRefreshingUser).toBe(false)
    })

    it('continues permission polling after a transient failure', async () => {
      const store = useAuthStore()
      const failure = new Error('offline')
      vi.mocked(authService.fetchUserInfo)
        .mockRejectedValueOnce(failure)
        .mockResolvedValueOnce({ login: 'reader', displayName: 'Reader', permissionIdx: {} })
      store.startPermissionRefreshPolling()
      store.startPermissionRefreshPolling()
      await vi.advanceTimersByTimeAsync(60000)
      expect(logger.warn).toHaveBeenCalledWith('Auth', 'Periodic permission refresh failed', failure)
      await vi.advanceTimersByTimeAsync(60000)
      expect(store.user?.login).toBe('reader')
      expect(authService.fetchUserInfo).toHaveBeenCalledTimes(2)
    })

    it('drops expired credentials before resolving an anonymous user', async () => {
      const store = useAuthStore()
      store.setToken('expired', 'memory')
      vi.mocked(tokenManager.isTokenExpired).mockReturnValueOnce(true)
      vi.mocked(authService.fetchUserInfo).mockResolvedValueOnce({
        login: 'anonymous', displayName: 'Guest', permissionIdx: {},
      })
      await store.initializeFromStorage()
      expect(store.token).toBeNull()
      expect(store.user?.login).toBe('anonymous')
      expect(storageManager.clearAll).toHaveBeenCalled()
    })

    it('runs the scheduled refresh and lets login supersede the expiry warning', async () => {
      const store = useAuthStore()
      vi.mocked(authService.refreshToken).mockResolvedValueOnce(true)
      store.setToken('valid')
      const refresh = vi.mocked(refreshManager.scheduleRefresh).mock.calls[0][2]
      await expect(refresh()).resolves.toBe(true)
      expect(authService.refreshToken).toHaveBeenCalledTimes(1)
      store.closeLoginModal()
      store.showSessionExpiryModal(new Date(Date.now() + 1000))
      expect(store.sessionExpiryModalOpen).toBe(true)
      store.openLoginModal()
      store.showSessionExpiryModal(new Date(Date.now() + 2000))
      expect(store.sessionExpiryModalOpen).toBe(false)
      expect(store.loginModalOpen).toBe(true)
      store.closeLoginModal()
    })
  })

  describe('initializeFromStorage Action', () => {
    it('should restore token from storage', async () => {
      const store = useAuthStore()
      vi.mocked(storageManager.getToken).mockReturnValue('stored-token')
      vi.mocked(storageManager.getAuthClient).mockReturnValue('stored-client')
      vi.mocked(tokenManager.parseToken).mockReturnValue({
        expirationDate: new Date(Date.now() + 3600000),
        isExpired: false,
        payload: {},
      })
      vi.mocked(tokenManager.isTokenExpired).mockReturnValue(false)
      const { authService } = await import('@/services/auth/authService')
      vi.mocked(authService.fetchUserInfo).mockResolvedValue({ login: 'jdoe' } as UserInfo)

      await store.initializeFromStorage()

      expect(store.token).toBe('stored-token')
      expect(store.authClient).toBe('stored-client')
    })

    it('should clear auth if user fetch fails', async () => {
      const store = useAuthStore()
      vi.mocked(storageManager.getToken).mockReturnValue('stored-token')
      vi.mocked(tokenManager.parseToken).mockReturnValue({
        expirationDate: new Date(Date.now() + 3600000),
        isExpired: false,
        payload: {},
      })
      vi.mocked(tokenManager.isTokenExpired).mockReturnValue(false)
      const { authService } = await import('@/services/auth/authService')
      vi.mocked(authService.fetchUserInfo).mockRejectedValue(new Error('Network error'))

      await store.initializeFromStorage()

      expect(store.token).toBeNull()
    })

    it('should open login modal when stored token is rejected by server', async () => {
      const store = useAuthStore()
      // Reset debounce timer to ensure openLoginModal works
      store.closeLoginModal()
      vi.mocked(storageManager.getToken).mockReturnValue('stale-token')
      vi.mocked(tokenManager.parseToken).mockReturnValue({
        expirationDate: new Date(Date.now() + 3600000),
        isExpired: false,
        payload: {},
      })
      vi.mocked(tokenManager.isTokenExpired).mockReturnValue(false)
      const { authService } = await import('@/services/auth/authService')
      vi.mocked(authService.fetchUserInfo).mockRejectedValue(new Error('401'))

      await store.initializeFromStorage()

      expect(store.token).toBeNull()
      expect(store.loginModalOpen).toBe(true)
    })

    it('resolves anonymous permissions without a token and does not prompt', async () => {
      const store = useAuthStore()
      store.closeLoginModal()
      vi.mocked(storageManager.getToken).mockReturnValue(null)
      vi.mocked(storageManager.getAuthClient).mockReturnValue(null)
      const { authService } = await import('@/services/auth/authService')
      vi.mocked(authService.fetchUserInfo).mockResolvedValue({
        login: 'anonymous',
        permissionIdx: { 'read:cohort-definition': ['read:cohort-definition'] },
      } as unknown as UserInfo)

      await store.initializeFromStorage()

      expect(store.user?.login).toBe('anonymous')
      expect(store.userResolved).toBe(true)
      expect(store.loginModalOpen).toBe(false)
    })

    it('marks the subject resolved without prompting when anonymous access is denied', async () => {
      const store = useAuthStore()
      store.closeLoginModal()
      vi.mocked(storageManager.getToken).mockReturnValue(null)
      const { authService } = await import('@/services/auth/authService')
      vi.mocked(authService.fetchUserInfo).mockRejectedValue(new Error('Failed to fetch user info (401)'))

      await store.initializeFromStorage()

      expect(store.user).toBeNull()
      expect(store.userResolved).toBe(true)
      // The store leaves the prompt to the route guard so anonymous-denied
      // users can still browse public (requiresAuth:false) routes.
      expect(store.loginModalOpen).toBe(false)
    })
  })

  describe('hydrateAuth', () => {
    it('restores token from storage when present', () => {
      const store = useAuthStore()
      vi.mocked(storageManager.getToken).mockReturnValue('hydrated-token')
      vi.mocked(storageManager.getAuthClient).mockReturnValue(null)
      vi.mocked(tokenManager.parseToken).mockReturnValue({
        expirationDate: new Date(Date.now() + 3600000),
        isExpired: false,
        payload: {},
      })
      store.hydrateAuth()
      expect(store.token).toBe('hydrated-token')
    })

    it('does nothing when no token in storage', () => {
      const store = useAuthStore()
      vi.mocked(storageManager.getToken).mockReturnValue(null)
      vi.mocked(storageManager.getAuthClient).mockReturnValue(null)
      store.hydrateAuth()
      expect(store.token).toBeNull()
    })
  })

  describe('dispose', () => {
    it('does not throw', () => {
      const store = useAuthStore()
      expect(() => store.dispose()).not.toThrow()
    })
  })
})
