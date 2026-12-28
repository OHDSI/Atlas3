import type { Ref } from 'vue'
import { isNavigationFailure, onBeforeRouteLeave, useRouter } from 'vue-router'
import { useLeaveConfirmation } from '../components/ui/useLeaveConfirmation'
export { useBeforeUnloadWarning } from '../components/ui/useLeaveConfirmation'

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
  const guard = useLeaveConfirmation(isDirty)
  let confirmedPath: string | undefined

  onBeforeRouteLeave(to => {
    if (confirmedPath === to.fullPath) {
      confirmedPath = undefined
      return true
    }
    return guard.canLeave(async () => {
      confirmedPath = to.fullPath
      try {
        const failure = await router.push(to.fullPath)
        if (!isNavigationFailure(failure)) options.onDiscard?.()
      } finally {
        confirmedPath = undefined
      }
    })
  })

  return guard
}
