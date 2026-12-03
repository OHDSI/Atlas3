/**
 * Recovery from a stale build after a deploy.
 *
 * A tab opened before the deploy, or a browser that kept an old index.html,
 * still asks for the previous build's hashed chunks. They are gone, so the
 * lazy route never loads and the navigation silently does nothing. Reloading
 * at the route the user asked for picks up the new build.
 */

const RELOAD_KEY = 'atlas:stale-chunk-reload'
// A second failure this soon after a reload means the new build is broken too;
// reloading again would loop.
const RELOAD_GUARD_MS = 10_000

// Chrome, Firefox and Safari word a failed dynamic import differently; Vite
// adds its own message when a chunk's CSS cannot be preloaded.
const CHUNK_LOAD_ERROR =
  /Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed|Unable to preload CSS/i

export function isChunkLoadError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error ?? '')
  return CHUNK_LOAD_ERROR.test(message)
}

interface ReloadTarget {
  assign(url: string): void
  reload(): void
}

/**
 * Reload the page at `targetHref`, unless a reload for the same reason
 * happened within the last few seconds. Returns whether it reloaded.
 */
export function reloadForStaleChunk(
  targetHref: string,
  location: ReloadTarget = window.location,
  storage: Pick<Storage, 'getItem' | 'setItem'> | undefined = safeSessionStorage(),
  now: number = Date.now()
): boolean {
  const last = Number(storage?.getItem(RELOAD_KEY) ?? 0)
  if (now - last < RELOAD_GUARD_MS) return false
  storage?.setItem(RELOAD_KEY, String(now))
  // With hash routing, assign() alone only changes the hash; reload() then
  // fetches the new index.html at that route.
  location.assign(targetHref)
  location.reload()
  return true
}

function safeSessionStorage(): Storage | undefined {
  try {
    return window.sessionStorage
  } catch {
    return undefined
  }
}
