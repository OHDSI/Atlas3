import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setupAuthInterceptor } from '@/services/auth/authInterceptor'
import { getBaseUrl, httpClient, httpGet, httpPost } from '@/services/http-client'

const auth = vi.hoisted(() => ({
  token: 'session',
  user: null as { login: string } | null,
  available: true,
  isAuthenticating: false,
  isRefreshing: false,
  clearAuth: vi.fn(),
  openLoginModal: vi.fn(),
}))
const config = vi.hoisted(() => ({ userAuthenticationEnabled: true }))

vi.mock('@/config/auth.config', () => ({ getAuthConfig: () => config }))
vi.mock('@/stores/auth', () => ({
  useAuthStore() {
    if (!auth.available) throw new Error('Store unavailable')
    return auth
  },
}))

describe('HTTP client responses', () => {
  const request = vi.fn<typeof fetch>()

  beforeEach(() => {
    vi.stubGlobal('fetch', request)
    setupAuthInterceptor()
    vi.clearAllMocks()
    auth.user = null
    auth.available = true
    auth.isAuthenticating = false
    auth.isRefreshing = false
    config.userAuthenticationEnabled = true
  })

  afterEach(() => vi.unstubAllGlobals())

  it.each([true, false])('clears an expired session with login enabled = %s', async enabled => {
    config.userAuthenticationEnabled = enabled
    request.mockResolvedValueOnce(new Response('', { status: 401 }))
    await expect(httpGet('/reports')).rejects.toMatchObject({ status: 401 })
    expect(auth.clearAuth).toHaveBeenCalledOnce()
    expect(auth.openLoginModal).toHaveBeenCalledTimes(enabled ? 1 : 0)
  })

  it.each(['/user/login', '/user/refresh', '/user/me'])(
    'propagates a 401 from %s without starting another login',
    async endpoint => {
      request.mockResolvedValueOnce(new Response('', { status: 401 }))
      await expect(httpGet(endpoint)).rejects.toMatchObject({ status: 401 })
      expect(auth.clearAuth).not.toHaveBeenCalled()
      expect(auth.openLoginModal).not.toHaveBeenCalled()
    },
  )

  it.each(['isAuthenticating', 'isRefreshing'] as const)('preserves the session during %s', async flag => {
    auth[flag] = true
    request.mockResolvedValueOnce(new Response('', { status: 401 }))
    await expect(httpGet('/reports')).rejects.toMatchObject({ status: 401 })
    expect(auth.clearAuth).not.toHaveBeenCalled()
    expect(auth.openLoginModal).not.toHaveBeenCalled()
  })

  it('still reports the response when the auth store is unavailable at startup', async () => {
    auth.available = false
    request.mockResolvedValueOnce(new Response('Missing', { status: 401 }))
    await expect(httpGet('/reports')).rejects.toMatchObject({ status: 401 })
    const [url, init] = request.mock.calls[0]!
    expect(url).toBe(getBaseUrl() + '/reports')
    expect(new Headers(init?.headers).has('Authorization')).toBe(false)
  })

  it('propagates non-Error rejections without replaying a write', async () => {
    request.mockRejectedValueOnce('Disconnected')
    await expect(httpPost('/reports', {})).rejects.toBe('Disconnected')
    expect(request).toHaveBeenCalledOnce()
  })

  it.each([null, { login: 'reader' }])('keeps a 403 distinct from an expired session for %j', async user => {
    auth.user = user
    request.mockResolvedValueOnce(new Response('Restricted', { status: 403 }))
    await expect(httpGet('/reports')).rejects.toMatchObject({ status: 403, body: 'Restricted' })
    expect(auth.clearAuth).not.toHaveBeenCalled()
    expect(auth.openLoginModal).not.toHaveBeenCalled()
  })

  it('keeps the original error text when the message is structured', async () => {
    const body = JSON.stringify({ message: { field: 'name', reason: 'Required' } })
    request.mockResolvedValueOnce(new Response(body, { status: 400 }))
    await expect(httpPost('/reports', {})).rejects.toMatchObject({
      message: 'HTTP 400: ' + body, status: 400, body,
    })
  })

  it('limits toast text without truncating the diagnostic body', async () => {
    const message = 'x'.repeat(301)
    request.mockResolvedValueOnce(new Response(JSON.stringify({ message }), { status: 400 }))
    await expect(httpPost('/reports')).rejects.toMatchObject({
      message: 'HTTP 400: ' + message.slice(0, 300) + '…', body: message,
    })
  })

  it('sends plain text unchanged with caller headers and handles an empty response', async () => {
    request.mockResolvedValueOnce(new Response(null, { status: 204 }))
    await expect(httpPost('/reports', 'raw', { headers: { 'Content-Type': 'text/plain' } }))
      .resolves.toBeUndefined()
    const init = request.mock.calls[0]![1]!
    expect(init.body).toBe('raw')
    const headers = new Headers(init.headers)
    expect(headers.get('Content-Type')).toBe('text/plain')
    expect(headers.get('Authorization')).toBe('Bearer session')
  })

  it('does not retry malformed JSON returned with a successful status', async () => {
    request.mockResolvedValueOnce(new Response('not json'))
    await expect(httpGet('/reports')).rejects.toThrow('Invalid response format')
    expect(request).toHaveBeenCalledOnce()
  })

  it('does not send a request with a zero attempt budget', async () => {
    await expect(httpClient('/reports', { maxRetries: 0 })).rejects.toThrow('Request failed')
    expect(request).not.toHaveBeenCalled()
  })
})
