import type { ConceptSetItem } from '@/models/concept-set.types'

export type OptimizeOutcome = 'smaller' | 'notSmaller' | 'unchanged'

type ItemIdentity = Pick<
  ConceptSetItem,
  'conceptId' | 'isExcluded' | 'includeDescendants' | 'includeMapped'
>

function identityKey(item: ItemIdentity): string {
  return [
    item.conceptId,
    item.isExcluded ? 1 : 0,
    item.includeDescendants ? 1 : 0,
    item.includeMapped ? 1 : 0,
  ].join(':')
}

export function compareOptimizedExpression(
  current: readonly ItemIdentity[],
  optimized: readonly ItemIdentity[]
): OptimizeOutcome {
  if (optimized.length < current.length) return 'smaller'
  if (optimized.length === current.length) {
    const currentKeys = new Set(current.map(identityKey))
    const optimizedKeys = new Set(optimized.map(identityKey))
    if (
      currentKeys.size === optimizedKeys.size &&
      optimizedKeys.size === optimized.length &&
      [...optimizedKeys].every(key => currentKeys.has(key))
    ) {
      return 'unchanged'
    }
  }
  return 'notSmaller'
}
