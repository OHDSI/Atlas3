/**
 * Unit Tests: Token Refresh Service
 * 
 * Tests for automatic token refresh with retry logic
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { tokenRefreshService } from '@/services/auth/tokenRefresh';

// Mock dependencies
vi.mock('@/services/auth/authService', () => ({
  authService: {
    refreshToken: vi.fn()
  }
}));

vi.mock('@/stores/auth', () => ({
  useAuthStore: vi.fn(() => ({
    clearAuth: vi.fn(),
    openLoginModal: vi.fn()
  }))
}));

describe('TokenRefreshService', () => {
  beforeEach(() => {
    tokenRefreshService.resetState();
    vi.clearAllMocks();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('Successful token refresh', () => {
    it('should refresh token successfully', async () => {
      const { authService } = await import('@/services/auth/authService');
      vi.mocked(authService.refreshToken).mockResolvedValue(true);

      const result = await tokenRefreshService.refreshToken();

      expect(result).toBe(true);
      expect(authService.refreshToken).toHaveBeenCalledTimes(1);
      
      const state = tokenRefreshService.getState();
      expect(state.isRefreshing).toBe(false);
      expect(state.lastRefreshTime).toBeInstanceOf(Date);
      expect(state.lastError).toBeNull();
      expect(state.retryCount).toBe(0);
    });

    it('should update state correctly on success', async () => {
      const { authService } = await import('@/services/auth/authService');
      vi.mocked(authService.refreshToken).mockResolvedValue(true);

      await tokenRefreshService.refreshToken();

      const state = tokenRefreshService.getState();
      expect(state.lastRefreshTime).not.toBeNull();
      expect(state.lastError).toBeNull();
    });
  });

  describe('Refresh attempts', () => {
    it('waits 1s, 2s and 4s before retrying, then releases the shared request', async () => {
      const { authService } = await import('@/services/auth/authService')
      const refresh = vi.mocked(authService.refreshToken).mockRejectedValue(new Error('Offline'))
      const pending = tokenRefreshService.refreshToken()
      await vi.dynamicImportSettled()
      const concurrent = tokenRefreshService.refreshToken()

      for (const [attempt, delay] of [1000, 2000, 4000].entries()) {
        await vi.advanceTimersByTimeAsync(delay - 1)
        expect(refresh).toHaveBeenCalledTimes(attempt + 1)
        await vi.advanceTimersByTimeAsync(1)
        await vi.dynamicImportSettled()
        expect(refresh).toHaveBeenCalledTimes(attempt + 2)
      }

      expect(await Promise.all([pending, concurrent])).toEqual([false, false])
      expect(tokenRefreshService.getState()).toMatchObject({
        isRefreshing: false, refreshPromise: null, retryCount: 3,
        lastError: new Error('Offline'), lastFailureTime: expect.any(Date),
      })
      refresh.mockResolvedValue(true)
      expect(await tokenRefreshService.refreshToken()).toBe(true)
      expect(refresh).toHaveBeenCalledTimes(5)
    })

    it('shares recovery after a missing token with callers arriving during backoff', async () => {
      const { authService } = await import('@/services/auth/authService')
      const refresh = vi.mocked(authService.refreshToken).mockResolvedValueOnce(false).mockResolvedValue(true)
      const first = tokenRefreshService.refreshToken()
      await vi.dynamicImportSettled()
      expect(tokenRefreshService.getState().lastError?.message).toBe('No token in refresh response')
      const second = tokenRefreshService.refreshToken()
      await vi.advanceTimersByTimeAsync(1000)
      await vi.dynamicImportSettled()
      expect(refresh).toHaveBeenCalledTimes(2)
      expect(await Promise.all([first, second])).toEqual([true, true])
      expect(tokenRefreshService.getState()).toMatchObject({
        lastError: null, retryCount: 0, isRefreshing: false, refreshPromise: null,
      })
    })

    it('does not start a request if reset while loading the auth service', async () => {
      const { authService } = await import('@/services/auth/authService')
      const pending = tokenRefreshService.refreshToken()
      tokenRefreshService.resetState()
      expect(await pending).toBe(false)
      expect(authService.refreshToken).not.toHaveBeenCalled()
    })

    it('does not retry a previous session after a reset', async () => {
      const { authService } = await import('@/services/auth/authService')
      const refresh = vi.mocked(authService.refreshToken).mockResolvedValueOnce(false).mockResolvedValue(true)
      const pending = tokenRefreshService.refreshToken()
      await vi.dynamicImportSettled()
      tokenRefreshService.resetState()
      await vi.advanceTimersByTimeAsync(1000)
      await vi.dynamicImportSettled()
      expect(refresh).toHaveBeenCalledOnce()
      expect(await pending).toBe(false)
      expect(tokenRefreshService.getState().lastRefreshTime).toBeNull()
    })

    it.each(['success', 'failure'])('discards a late %s after reset', async outcome => {
      const { authService } = await import('@/services/auth/authService')
      let finish!: () => void
      vi.mocked(authService.refreshToken).mockReturnValueOnce(new Promise((resolve, reject) => {
        finish = () => outcome === 'success' ? resolve(true) : reject(new Error('Old request'))
      }))
      const pending = tokenRefreshService.refreshToken()
      await vi.dynamicImportSettled()
      tokenRefreshService.resetState()
      finish()
      expect(await pending).toBe(false)
      expect(tokenRefreshService.getState()).toMatchObject({
        lastRefreshTime: null, lastError: null, lastFailureTime: null, isRefreshing: false,
      })
    })

    it('coalesces concurrent refresh calls into a single in-flight promise', async () => {
      vi.useRealTimers()
      tokenRefreshService.resetState()
      const { authService } = await import('@/services/auth/authService')
      // Resolve the next tick so both callers attach to the same in-flight call.
      vi.mocked(authService.refreshToken).mockImplementation(
        () => new Promise<boolean>((resolve) => setTimeout(() => resolve(true), 10))
      )

      const p1 = tokenRefreshService.refreshToken()
      // Yield so refreshToken's sync prelude runs and state.refreshPromise is set.
      await Promise.resolve()
      const p2 = tokenRefreshService.refreshToken()

      const [r1, r2] = await Promise.all([p1, p2])

      expect(r1).toBe(true)
      expect(r2).toBe(true)
      // Only one underlying refresh call should have been made.
      expect(authService.refreshToken).toHaveBeenCalledTimes(1)
    })

    it('skips refresh when last refresh was recent (MIN_REFRESH_INTERVAL_MS)', async () => {
      vi.useRealTimers()
      tokenRefreshService.resetState()
      const { authService } = await import('@/services/auth/authService')
      vi.mocked(authService.refreshToken).mockResolvedValue(true)
      await tokenRefreshService.refreshToken()

      // Immediately re-request — should be skipped (returns true without calling authService).
      vi.mocked(authService.refreshToken).mockClear()
      const result = await tokenRefreshService.refreshToken()
      expect(result).toBe(true)
      expect(authService.refreshToken).not.toHaveBeenCalled()
    })
  })

  describe('resetState', () => {
    it('clears all state fields back to their defaults', async () => {
      vi.useRealTimers()
      const { authService } = await import('@/services/auth/authService')
      vi.mocked(authService.refreshToken).mockResolvedValue(true)
      tokenRefreshService.resetState()
      await tokenRefreshService.refreshToken()

      tokenRefreshService.resetState()
      const state = tokenRefreshService.getState()
      expect(state.isRefreshing).toBe(false)
      expect(state.refreshPromise).toBeNull()
      expect(state.retryCount).toBe(0)
      expect(state.lastRefreshTime).toBeNull()
      expect(state.lastFailureTime).toBeNull()
      expect(state.lastError).toBeNull()
    })
  })

  describe('State management', () => {
    it('should provide state snapshot via getState()', async () => {
      const state = tokenRefreshService.getState();

      expect(state).toHaveProperty('isRefreshing');
      expect(state).toHaveProperty('refreshPromise');
      expect(state).toHaveProperty('retryCount');
      expect(state).toHaveProperty('lastRefreshTime');
      expect(state).toHaveProperty('lastFailureTime');
      expect(state).toHaveProperty('lastError');
    });

    it('should not allow direct state mutation', async () => {
      const state = tokenRefreshService.getState();
      state.isRefreshing = true;
      state.retryCount = 9;
      expect(tokenRefreshService.getState()).toMatchObject({ isRefreshing: false, retryCount: 0 });
    });
  });
});
