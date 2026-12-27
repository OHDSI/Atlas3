import { describe, it, expect } from 'vitest'
import { isNameTooLong, withNameSuffix } from '@/utils/asset-name'

describe('isNameTooLong', () => {
  it('accepts up to 255 characters', () => {
    expect(isNameTooLong('x'.repeat(255))).toBe(false)
    expect(isNameTooLong('x'.repeat(256))).toBe(true)
  })

  it('leaves a missing name to the required check', () => {
    expect(isNameTooLong(undefined)).toBe(false)
    expect(isNameTooLong(null)).toBe(false)
  })
})

describe('withNameSuffix', () => {
  it('appends the suffix to a name that fits', () => {
    expect(withNameSuffix('Diabetes', ' (copy)')).toBe('Diabetes (copy)')
  })

  it('shortens the name rather than the suffix', () => {
    const name = withNameSuffix('x'.repeat(255), ' (copy 2)')
    expect(name).toHaveLength(255)
    expect(name.endsWith('x (copy 2)')).toBe(true)
  })
})
