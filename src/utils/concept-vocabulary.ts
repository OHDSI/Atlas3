import { getSourceKey } from '@/config/webapi'
import type { useWebAPIStore } from '@/stores/webapi'

/** An empty source list after loading is a valid result for a restricted user. */
export function conceptVocabularyKey(
  store: ReturnType<typeof useWebAPIStore>,
  fallback?: string
): string {
  return store.getValidVocabularySource() ?? (store.sourcesLoaded ? '' : getSourceKey(fallback))
}
