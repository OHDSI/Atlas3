import { onBeforeUnmount, onMounted, ref } from 'vue'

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

// Return false to block navigation. Resume the first blocked request only on explicit confirmation.
export function useLeaveConfirmation(isDirty: () => boolean) {
  useBeforeUnloadWarning(isDirty)
  const showDialog = ref(false)
  let pending: (() => void | Promise<void>) | undefined

  function cancelLeave() {
    pending = undefined
    showDialog.value = false
  }

  function canLeave(resume: () => void | Promise<void>) {
    if (!isDirty()) {
      cancelLeave()
      return true
    }
    pending ??= resume
    showDialog.value = true
    return false
  }

  async function confirmLeave() {
    const resume = pending
    cancelLeave()
    await resume?.()
  }

  onBeforeUnmount(cancelLeave)
  return { canLeave, showDialog, cancelLeave, confirmLeave }
}
