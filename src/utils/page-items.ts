/** Slice a sorted list using the one-based page and Vuetify's All option. */
export function pageItems<T>(items: T[], page: number, size: number): T[] {
  if (size === -1) return items
  const start = (page - 1) * size
  return items.slice(start, start + size)
}
