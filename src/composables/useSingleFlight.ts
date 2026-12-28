import { ref } from 'vue'

/**
 * Runs one call of an async action at a time and drops calls made meanwhile,
 * so a double click cannot repeat an action that creates something.
 */
export function useSingleFlight<Args extends unknown[]>(action: (...args: Args) => Promise<void>) {
  const pending = ref(false)

  async function run(...args: Args): Promise<void> {
    if (pending.value) return
    pending.value = true
    try {
      await action(...args)
    } finally {
      pending.value = false
    }
  }

  return { run, pending }
}
