import { describe, it, expect } from 'vitest'
import { entityAuthor, userDisplayName } from '@/utils/user-display'

describe('userDisplayName (#269)', () => {
  it('prefers the display name on the object shape', () => {
    expect(userDisplayName({ id: 1, login: 'jdoe', name: 'Jane Doe' })).toBe('Jane Doe')
  })

  it('falls back to the login when there is no name', () => {
    expect(userDisplayName({ id: 1, login: 'jdoe' })).toBe('jdoe')
    expect(userDisplayName({ id: 1, login: 'jdoe', name: '  ' })).toBe('jdoe')
  })

  it('accepts the bare string shape older records use', () => {
    expect(userDisplayName('jdoe')).toBe('jdoe')
  })

  it('reports nothing when there is no usable name', () => {
    expect(userDisplayName(null)).toBeNull()
    expect(userDisplayName(undefined)).toBeNull()
    expect(userDisplayName('')).toBeNull()
    expect(userDisplayName({})).toBeNull()
  })
})

describe('entityAuthor (#509)', () => {
  it('names the modifier from the WebAPI user object a version preview carries', () => {
    expect(
      entityAuthor({
        createdBy: { id: 1, login: 'creator', name: 'Creator' },
        modifiedBy: { id: 7, login: 'ada', name: 'Ada Lovelace' },
      })
    ).toEqual({ id: 7, name: 'Ada Lovelace' })
  })

  it('falls back to the login when the user object has no name', () => {
    expect(entityAuthor({ modifiedBy: { id: 7, login: 'ada', name: null } })).toEqual({
      id: 7,
      name: 'ada',
    })
  })

  it('accepts the bare login string', () => {
    expect(entityAuthor({ modifiedBy: 'ada' })).toEqual({ id: 0, name: 'ada' })
  })

  it('falls back to the creator when nobody modified the entity', () => {
    expect(entityAuthor({ createdBy: { id: 3, login: 'bob', name: 'Bob' }, modifiedBy: null })).toEqual({
      id: 3,
      name: 'Bob',
    })
  })

  it('reports an unknown author when neither is usable', () => {
    expect(entityAuthor({})).toEqual({ id: 0, name: 'Unknown' })
  })
})
