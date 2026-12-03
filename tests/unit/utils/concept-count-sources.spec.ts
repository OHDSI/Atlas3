import { describe, it, expect, beforeEach, vi } from 'vitest'
import {
  CONCEPT_COUNT_SOURCES_KEY,
  mergeSelectionOrder,
  readSavedCountSourceKeys,
  resolveChosenSourceKeys,
  saveCountSourceKeys,
} from '@/utils/concept-count-sources'

vi.mock('@/utils/logger', () => ({ logger: { warn: vi.fn() } }))

describe('concept-count-sources', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    localStorage.clear()
  })

  it('round-trips the saved selection in order', () => {
    saveCountSourceKeys(['CCAE', 'MDCD'])
    expect(localStorage.getItem(CONCEPT_COUNT_SOURCES_KEY)).toBe('["CCAE","MDCD"]')
    expect(readSavedCountSourceKeys()).toEqual(['CCAE', 'MDCD'])
  })

  it('returns null when nothing or something malformed is saved', () => {
    expect(readSavedCountSourceKeys()).toBeNull()
    localStorage.setItem(CONCEPT_COUNT_SOURCES_KEY, '{not json')
    expect(readSavedCountSourceKeys()).toBeNull()
    localStorage.setItem(CONCEPT_COUNT_SOURCES_KEY, '"CCAE"')
    expect(readSavedCountSourceKeys()).toBeNull()
  })

  it('drops non-string entries', () => {
    localStorage.setItem(CONCEPT_COUNT_SOURCES_KEY, '["CCAE", 3, null, "MDCD"]')
    expect(readSavedCountSourceKeys()).toEqual(['CCAE', 'MDCD'])
  })

  it('survives storage that throws', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    expect(readSavedCountSourceKeys()).toBeNull()
    expect(() => saveCountSourceKeys(['CCAE'])).not.toThrow()
  })

  describe('resolveChosenSourceKeys', () => {
    const available = ['JMDC', 'CCAE', 'MDCD', 'HV']

    it('keeps saved keys in picked order and ignores stale ones', () => {
      expect(resolveChosenSourceKeys(['HV', 'GONE', 'CCAE', 'HV'], available, ['JMDC']))
        .toEqual(['HV', 'CCAE'])
    })

    it('falls back to the first available default when nothing valid is saved', () => {
      expect(resolveChosenSourceKeys(null, available, [null, 'MDCD'])).toEqual(['MDCD'])
      expect(resolveChosenSourceKeys(['GONE'], available, ['CCAE'])).toEqual(['CCAE'])
      expect(resolveChosenSourceKeys([], available, ['GONE', 'HV'])).toEqual(['HV'])
    })

    it('uses the first available source when no default exists', () => {
      expect(resolveChosenSourceKeys(null, available, [null, undefined])).toEqual(['JMDC'])
      expect(resolveChosenSourceKeys(null, [], ['JMDC'])).toEqual([])
    })
  })

  describe('mergeSelectionOrder', () => {
    it('keeps existing keys in place and appends new ones', () => {
      expect(mergeSelectionOrder(['HV', 'CCAE'], ['CCAE', 'JMDC', 'HV'])).toEqual(['HV', 'CCAE', 'JMDC'])
    })

    it('removes deselected keys', () => {
      expect(mergeSelectionOrder(['HV', 'CCAE', 'MDCD'], ['MDCD', 'HV'])).toEqual(['HV', 'MDCD'])
    })
  })
})
