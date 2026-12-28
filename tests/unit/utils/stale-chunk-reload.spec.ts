import { describe, it, expect, vi } from 'vitest'
import { isChunkLoadError, reloadForStaleChunk } from '@/utils/stale-chunk-reload'

function fakeLocation() {
  return { assign: vi.fn(), reload: vi.fn() }
}

function fakeStorage(initial: Record<string, string> = {}) {
  const data = { ...initial }
  return {
    data,
    getItem: (key: string) => data[key] ?? null,
    setItem: (key: string, value: string) => {
      data[key] = value
    },
  }
}

describe('isChunkLoadError', () => {
  it.each([
    'Failed to fetch dynamically imported module: https://host/atlas/assets/CohortsView-Dvg3F4h-.js',
    'error loading dynamically imported module: https://host/atlas/assets/CohortsView-Dvg3F4h-.js',
    'Importing a module script failed.',
    'Unable to preload CSS for /atlas/assets/CohortsView-Dvg3F4h-.css',
  ])('recognises %s', message => {
    expect(isChunkLoadError(new TypeError(message))).toBe(true)
  })

  it.each([new Error('Navigation cancelled'), new TypeError('x is undefined'), null, undefined])(
    'ignores other errors (%s)',
    error => {
      expect(isChunkLoadError(error)).toBe(false)
    }
  )
})

describe('reloadForStaleChunk', () => {
  it('reloads at the requested route', () => {
    const location = fakeLocation()
    const storage = fakeStorage()

    expect(reloadForStaleChunk('https://host/atlas/#/cohorts', location, storage, 50_000)).toBe(true)

    expect(location.assign).toHaveBeenCalledWith('https://host/atlas/#/cohorts')
    expect(location.reload).toHaveBeenCalledTimes(1)
    expect(storage.data['atlas:stale-chunk-reload']).toBe('50000')
  })

  it('does not reload again right after a reload, so a broken build cannot loop', () => {
    const location = fakeLocation()
    const storage = fakeStorage({ 'atlas:stale-chunk-reload': '45000' })

    expect(reloadForStaleChunk('https://host/atlas/#/cohorts', location, storage, 50_000)).toBe(false)

    expect(location.assign).not.toHaveBeenCalled()
    expect(location.reload).not.toHaveBeenCalled()
  })

  it('reloads again once the guard window has passed', () => {
    const location = fakeLocation()
    const storage = fakeStorage({ 'atlas:stale-chunk-reload': '30000' })

    expect(reloadForStaleChunk('https://host/atlas/#/cohorts', location, storage, 50_000)).toBe(true)
    expect(location.reload).toHaveBeenCalledTimes(1)
  })

  it('still reloads when session storage is unavailable', () => {
    const location = fakeLocation()

    expect(reloadForStaleChunk('https://host/atlas/#/cohorts', location, undefined, 50_000)).toBe(true)
    expect(location.reload).toHaveBeenCalledTimes(1)
  })

  it('uses session storage by default', () => {
    sessionStorage.clear()
    const location = fakeLocation()

    expect(reloadForStaleChunk('https://host/atlas/#/cohorts', location, undefined, 50_000)).toBe(true)
    expect(reloadForStaleChunk('https://host/atlas/#/cohorts', location)).toBe(true)
    expect(sessionStorage.getItem('atlas:stale-chunk-reload')).not.toBeNull()
    expect(reloadForStaleChunk('https://host/atlas/#/cohorts', location)).toBe(false)
    sessionStorage.clear()
  })

  it('reloads when reading session storage throws', () => {
    const spy = vi.spyOn(window, 'sessionStorage', 'get').mockImplementation(() => {
      throw new DOMException('denied', 'SecurityError')
    })
    const location = fakeLocation()

    expect(reloadForStaleChunk('https://host/atlas/#/cohorts', location)).toBe(true)
    expect(location.reload).toHaveBeenCalledTimes(1)
    spy.mockRestore()
  })
})
