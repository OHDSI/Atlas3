/**
 * WebAPI returns a user on an entity as either a `{ id, login, name }` object
 * or, on older records, a bare login string. Both shapes reach the UI, so a
 * caller that reads `.name` directly renders nothing for half of them.
 */
export function userDisplayName(user: unknown): string | null {
  if (!user) return null
  if (typeof user === 'string') return user.trim() || null
  const candidate = user as { name?: string | null; login?: string | null }
  return candidate.name?.trim() || candidate.login?.trim() || null
}

/**
 * The author of an entity as the versions table shows it: whoever last
 * modified it, else whoever created it, in either WebAPI user shape.
 */
export function entityAuthor(entity: { modifiedBy?: unknown; createdBy?: unknown }): {
  id: number
  name: string
} {
  const user = userDisplayName(entity.modifiedBy) ? entity.modifiedBy : entity.createdBy
  const id = typeof user === 'object' && user !== null ? (user as { id?: unknown }).id : undefined
  return {
    id: typeof id === 'number' ? id : 0,
    name: userDisplayName(user) ?? 'Unknown',
  }
}
