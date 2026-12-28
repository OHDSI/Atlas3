<template>
  <PathwayBuilder />
</template>

<script setup lang="ts">
import { onMounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useNotifications } from '@/stores/notifications'
import { usePathwayStore } from '@/stores/pathway'
import { useI18n } from '@/composables/useI18n'
import PathwayBuilder from '@/components/pathway/PathwayBuilder.vue'

const route = useRoute()
const router = useRouter()
const store = usePathwayStore()
const notify = useNotifications()
const { tv } = useI18n()

async function loadFromRoute() {
  const id = Number(route.params.id)
  const version = route.params.version as string | undefined
  if (Number.isFinite(id) && id > 0) {
    if (version && version !== 'current') {
      // The route's beforeEnter already loaded this preview - don't fetch twice.
      if (
        store.isPreviewMode &&
        store.currentPathway?.id === id &&
        store.previewVersion?.version === Number(version)
      ) {
        return
      }
      const loaded = await store.loadVersionPreview(id, Number(version))
      if (!loaded && route.params.version === version && Number(route.params.id) === id) {
        notify.warning(tv('versions.unavailable', { version }), {
          message: tv('versions.showingCurrent'),
        })
        await router.replace({ name: 'pathway-edit', params: { id: String(id) } })
      }
    } else {
      await store.loadPathway(id)
    }
  } else {
    if (!store.restoreFromDraft()) store.createNewPathway()
  }
}

onMounted(loadFromRoute)
// Two separate sources, not one getter returning a fresh array: the array
// form re-fires on every route.params object replacement even when both
// values are unchanged.
watch([() => route.params.id, () => route.params.version], loadFromRoute)
</script>
