import { getCurrentScope, ref } from 'vue'
import { useRouter } from 'vue-router'
import { usePathwayStore } from '@/stores/pathway'
import { createPathway, savePathway } from '@/services/pathway.service'
import type { Pathway } from '@/models/pathway.types'

export interface PathwayBuilderFeedback {
  message: string
  color: 'success' | 'error' | 'info'
}

/**
 * usePathwayBuilder
 *
 * Wraps the pathway store with editor-level save orchestration.
 * Exposes a `feedback` ref that components can watch to show snackbars
 * (Atlas3 uses local v-snackbar per component, so the composable does not
 * call into a global UI store).
 */
export function usePathwayBuilder() {
  const store = usePathwayStore()
  const router = useRouter()
  const scope = getCurrentScope()
  const saving = ref(false)
  const feedback = ref<PathwayBuilderFeedback | null>(null)

  function notify(message: string, color: PathwayBuilderFeedback['color']) {
    feedback.value = { message, color }
  }

  async function save(): Promise<Pathway | null> {
    const pathway = store.currentPathway
    if (!pathway || saving.value || store.isPreviewMode) return null
    saving.value = true
    try {
      return await persist(pathway)
    } finally {
      saving.value = false
    }
  }

  // A new pathway with edits made during creation needs its id immediately,
  // but navigating would reload the server copy and discard those edits.
  let awaitingNavigation: Pathway | null = null

  async function persist(pathway: Pathway): Promise<Pathway | null> {
    const isCurrent = () => store.currentPathway === pathway && scope?.active !== false
    await store.validatePathway()
    if (!isCurrent()) return null
    if (store.hasErrors) {
      const messages = store.validationErrors
        .filter(e => e.severity === 'error')
        .map(e => e.message)
        .join(' · ')
      notify(
        messages ? `Cannot save: ${messages}` : 'Cannot save — fix validation errors first',
        'error'
      )
      return null
    }
    // The HTTP client awaits authentication before serializing the body.
    // Take a detached snapshot so even nested edits cannot change the request.
    const sent: Pathway = JSON.parse(JSON.stringify(pathway))
    const { id } = sent
    const result = id ? await savePathway(id, sent) : await createPathway(sent)
    if (!isCurrent()) return null
    if (!result.success) {
      notify(`Save failed: ${result.error.message}`, 'error')
      return null
    }
    const saved = result.data
    if (!saved.id || (id && saved.id !== id)) {
      notify('Save failed: invalid pathway id in the response', 'error')
      return null
    }

    // Keep server metadata and reapply only fields edited after submission.
    const changes = Object.keys(pathway).filter(
      key => JSON.stringify(pathway[key]) !== JSON.stringify(sent[key])
    )
    if (!id) awaitingNavigation = pathway
    if (changes.length) {
      const edits = Object.fromEntries(changes.map(key => [key, pathway[key]]))
      Object.assign(pathway, saved, edits)
      store.markDirty()
      store.saveToDraft()
      notify('Pathway saved. Newer edits are still unsaved.', 'info')
      return saved
    }

    store.setPathway(saved)
    store.clearDraft()
    notify('Pathway saved', 'success')
    if (awaitingNavigation === pathway) {
      awaitingNavigation = null
      router.push(`/pathways/${saved.id}`)
    }
    return result.data
  }

  return { save, feedback, saving }
}
