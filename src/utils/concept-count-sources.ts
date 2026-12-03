import { logger } from '@/utils/logger'

export const CONCEPT_COUNT_SOURCES_KEY = 'conceptCountSources'

export function readSavedCountSourceKeys(): string[] | null {
  try {
    const raw = localStorage.getItem(CONCEPT_COUNT_SOURCES_KEY)
    if (raw == null) return null
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return null
    return parsed.filter((key): key is string => typeof key === 'string')
  } catch (error) {
    logger.warn('ConceptCountSources', 'Failed to read saved count sources', error)
    return null
  }
}

export function saveCountSourceKeys(keys: string[]): void {
  try {
    localStorage.setItem(CONCEPT_COUNT_SOURCES_KEY, JSON.stringify(keys))
  } catch (error) {
    logger.warn('ConceptCountSources', 'Failed to save count sources', error)
  }
}

export function resolveChosenSourceKeys(
  saved: string[] | null,
  availableKeys: string[],
  defaultKeys: Array<string | null | undefined>
): string[] {
  const available = new Set(availableKeys)
  const chosen = [...new Set(saved ?? [])].filter((key) => available.has(key))
  if (chosen.length > 0) return chosen
  const fallback = defaultKeys.find((key): key is string => !!key && available.has(key))
  if (fallback) return [fallback]
  return availableKeys.slice(0, 1)
}

// Chips must stay in pick order even if the select reports items in list order.
export function mergeSelectionOrder(previous: string[], next: string[]): string[] {
  const nextSet = new Set(next)
  const kept = previous.filter((key) => nextSet.has(key))
  const keptSet = new Set(kept)
  return [...kept, ...next.filter((key) => !keptSet.has(key))]
}
