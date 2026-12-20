import { onBeforeUnmount, onMounted, ref, type Ref } from 'vue'
import { isNavigationFailure, onBeforeRouteLeave, useRouter } from 'vue-router'

/**
 * Asks the browser to warn before the tab is closed, refreshed or sent to a
 * typed URL while `isDirty()` is true. Browsers show their own wording; the
 * text cannot be customised.
 */
export function useBeforeUnloadWarning(isDirty: () => boolean): void {
  const onBeforeUnload = (event: BeforeUnloadEvent) => {
    if (!isDirty()) return
    event.preventDefault()
    // Older browsers only prompt when returnValue is set.
    event.returnValue = ''
  }
  onMounted(() => window.addEventListener('beforeunload', onBeforeUnload))
  onBeforeUnmount(() => window.removeEventListener('beforeunload', onBeforeUnload))
}

export interface UnsavedChangesGuard {
  /** True while the in-app "unsaved changes" dialog should be shown. */
  showDialog: Ref<boolean>
  /** Discard the changes and continue to the route the user asked for. */
  confirmLeave: () => Promise<void>
  /** Stay on the page. */
  cancelLeave: () => void
}

/**
 * Stops in-app navigation (navbar, links, Back/Forward) while `isDirty()` is
 * true and asks for confirmation through `showDialog`, and warns on tab close
 * or refresh through `beforeunload`.
 *
 * `next(false)` aborts the original navigation for good, so the target is
 * remembered and pushed again once the user confirms. `onDiscard` runs after
 * that navigation succeeds, for state that outlives the component (a store).
 */
export function useUnsavedChangesGuard(
  isDirty: () => boolean,
  options: { onDiscard?: () => void } = {}
): UnsavedChangesGuard {
  const router = useRouter()
  const showDialog = ref(false)
  let pendingPath: string | null = null
  let leaveConfirmed = false

  onBeforeRouteLeave(to => {
    if (leaveConfirmed || !isDirty()) {
      leaveConfirmed = false
      return true
    }
    if (!showDialog.value) {
      pendingPath = to.fullPath
      showDialog.value = true
    }
    return false
  })

  useBeforeUnloadWarning(isDirty)

  async function confirmLeave() {
    showDialog.value = false
    const path = pendingPath
    pendingPath = null
    if (path === null) return
    leaveConfirmed = true
    const failure = await router.push(path)
    if (isNavigationFailure(failure)) {
      leaveConfirmed = false
      return
    }
    options.onDiscard?.()
  }

  function cancelLeave() {
    showDialog.value = false
    pendingPath = null
  }

  return { showDialog, confirmLeave, cancelLeave }
}
