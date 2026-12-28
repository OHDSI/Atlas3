import { describe, it, expect } from 'vitest'
import { compareOptimizedExpression } from '@/utils/concept-set-optimize'

const item = (
  conceptId: number,
  flags: Partial<{ isExcluded: boolean; includeDescendants: boolean; includeMapped: boolean }> = {}
) => ({
  conceptId,
  isExcluded: false,
  includeDescendants: false,
  includeMapped: false,
  ...flags,
})

describe('compareOptimizedExpression', () => {
  it('reports a smaller result when the optimized set has fewer items', () => {
    const parent = item(1, { includeDescendants: true })
    expect(compareOptimizedExpression([parent, item(2)], [parent])).toBe('smaller')
  })

  it('reports an unchanged result for the same items in a different order', () => {
    const current = [item(1, { includeDescendants: true }), item(2, { isExcluded: true })]
    expect(compareOptimizedExpression(current, [current[1], current[0]])).toBe('unchanged')
  })

  it('reports an empty expression as unchanged', () => {
    expect(compareOptimizedExpression([], [])).toBe('unchanged')
  })

  it('reports a larger result as not smaller', () => {
    const current = [item(1, { includeDescendants: true }), item(2, { isExcluded: true })]
    expect(compareOptimizedExpression(current, [item(3), item(4), item(5)])).toBe('notSmaller')
  })

  it.each([
    ['isExcluded', { isExcluded: true }],
    ['includeDescendants', { includeDescendants: true }],
    ['includeMapped', { includeMapped: true }],
  ])('treats a changed %s flag as a different item', (_flag, flags) => {
    expect(compareOptimizedExpression([item(1), item(2)], [item(1), item(2, flags)])).toBe(
      'notSmaller'
    )
  })

  it('treats a different concept of the same size as not smaller', () => {
    expect(compareOptimizedExpression([item(1), item(2)], [item(1), item(3)])).toBe('notSmaller')
  })

  it('does not treat duplicated items as the same set', () => {
    expect(compareOptimizedExpression([item(1), item(1)], [item(1), item(2)])).toBe('notSmaller')
    expect(compareOptimizedExpression([item(1), item(2)], [item(1), item(1)])).toBe('notSmaller')
  })
})
