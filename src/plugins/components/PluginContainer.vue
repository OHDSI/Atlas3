<template>
  <div class="plugin-container">
    <div
      :id="pluginContainerId"
      :key="pluginContainerId"
      data-plugin-host
      class="plugin-mount-point"
      :class="{ 'plugin-mount-point--hidden': hasError || isLoading }"
    />
    <div
      v-if="hasError"
      class="plugin-error plugin-overlay"
    >
      <PluginErrorUI
        :error="error"
        :plugin-id="pluginId"
        @retry="handleRetry"
      />
    </div>
    <div
      v-else-if="isLoading"
      class="plugin-loading plugin-overlay"
    >
      <PluginLoadingState />
    </div>
    <AtlasDialog
      v-model="showLeaveDialog"
      :title="t('common.unsavedChanges').value"
      max-width="440"
      @close="stayOnPage"
    >
      {{ t('common.unsavedWarning').value }}
      <template #actions>
        <AtlasButton
          variant="ghost"
          data-test="plugin-leave-cancel"
          @click="stayOnPage"
        >
          {{ t('common.cancel').value }}
        </AtlasButton>
        <AtlasButton
          variant="danger"
          data-test="plugin-leave-confirm"
          @click="leavePage"
        >
          {{ t('common.discard').value }}
        </AtlasButton>
      </template>
    </AtlasDialog>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, onMounted, onUnmounted, onErrorCaptured } from 'vue'
import { triggerAppChange } from 'single-spa'
import { useRoute, useRouter, onBeforeRouteLeave, onBeforeRouteUpdate } from 'vue-router'
import type { NavigationGuardNext, RouteLocationNormalized } from 'vue-router'
import { pluginRegistry, whenPluginFrameworkReady } from '@/plugins/index'
import { AtlasButton, AtlasDialog } from '@/components/ui'
import { useI18n } from '@/composables/useI18n'
import { usePluginUnsavedChangesStore } from '@/stores/plugin-unsaved-changes'
import { logger } from '@/utils/logger'
import PluginErrorUI from './PluginErrorUI.vue'
import PluginLoadingState from './PluginLoadingState.vue'

const route = useRoute()
const router = useRouter()
const { t } = useI18n()
const unsavedChanges = usePluginUnsavedChangesStore()
const pluginId = computed(() => route.params.pluginId as string)
const pluginContainerId = computed(() => `plugin-${pluginId.value}`)

const hasError = ref(false)
const error = ref<{
  message: string
  stack?: string
  timestamp: Date
  recoverable: boolean
} | null>(null)
const isLoading = ref(true)

let stateUnsubscribe: (() => void) | null = null
let lookupId = 0

function detach() {
  lookupId++
  if (stateUnsubscribe) {
    stateUnsubscribe()
    stateUnsubscribe = null
  }
}

// Wait until the plugin is registered or the framework has finished
// registering everything, whichever comes first.
function waitForRegistration(id: string): Promise<void> {
  return new Promise(resolve => {
    const unsubscribe = pluginRegistry.onPluginChange((changeType, changedId) => {
      if (changeType === 'added' && changedId === id) done()
    })
    function done() {
      unsubscribe()
      resolve()
    }
    whenPluginFrameworkReady().then(done)
  })
}

async function attach(id: string) {
  detach()
  const currentLookup = lookupId

  hasError.value = false
  error.value = null
  isLoading.value = true

  if (!pluginRegistry.getPlugin(id)) {
    await waitForRegistration(id)
    if (currentLookup !== lookupId) return
  }

  const plugin = pluginRegistry.getPlugin(id)
  if (!plugin) {
    logger.error('PluginContainer', `Plugin ${id} not found`)
    hasError.value = true
    isLoading.value = false
    error.value = {
      message: `Plugin ${id} not found`,
      timestamp: new Date(),
      recoverable: false,
    }
    return
  }

  error.value = plugin.error ?? null
  stateUnsubscribe = pluginRegistry.onStateChange(id, state => {
    hasError.value = state === 'error'
    isLoading.value = state === 'loading' || state === 'not-loaded'

    if (state === 'error') {
      error.value = pluginRegistry.getPlugin(id)?.error ?? null
    }
  })
}

const showLeaveDialog = ref(false)
let pendingLeavePath: string | null = null

function askToLeave(path: string) {
  pendingLeavePath = path
  showLeaveDialog.value = true
}

function stayOnPage() {
  showLeaveDialog.value = false
  pendingLeavePath = null
}

function leavePage() {
  showLeaveDialog.value = false
  const path = pendingLeavePath
  pendingLeavePath = null
  unsavedChanges.setDirty(pluginId.value, false)
  if (path !== null) void router.push(path)
}

function guardLeave(
  leavingPluginId: string,
  to: RouteLocationNormalized,
  next: NavigationGuardNext
) {
  if (!unsavedChanges.isDirty(leavingPluginId)) {
    next()
    return
  }
  askToLeave(to.fullPath)
  next(false)
}

onBeforeRouteLeave((to, from, next) => guardLeave(String(from.params.pluginId), to, next))

onBeforeRouteUpdate((to, from, next) => {
  if (to.params.pluginId === from.params.pluginId) {
    next()
    return
  }
  guardLeave(String(from.params.pluginId), to, next)
})

interface SingleSpaRoutingDetail {
  newUrl: string
  appsByNewStatus?: { NOT_MOUNTED?: string[] }
  cancelNavigation?: () => void
}

// Back, Forward and a typed URL change the location before the router sees it,
// and single-spa unmounts the plugin before it hands the event on to the
// router, so the route guards above would run too late. Cancelling here makes
// single-spa restore the old URL and keep the plugin mounted.
function onSingleSpaBeforeRouting(event: Event) {
  const detail = (event as CustomEvent<SingleSpaRoutingDetail>).detail
  const id = pluginId.value
  if (!detail?.cancelNavigation || !unsavedChanges.isDirty(id)) return
  if (!detail.appsByNewStatus?.NOT_MOUNTED?.includes(id)) return
  detail.cancelNavigation()
  askToLeave(new URL(detail.newUrl).hash.slice(1) || '/')
}

function onBeforeUnload(event: BeforeUnloadEvent) {
  if (!unsavedChanges.isDirty(pluginId.value)) return
  event.preventDefault()
  event.returnValue = ''
}

// Re-evaluate single-spa only once the corresponding DOM change is visible.
function syncPluginHost() {
  void triggerAppChange().catch(err => logger.error('PluginContainer', 'Plugin routing failed', err))
}

onMounted(() => {
  if (pluginId.value) attach(pluginId.value)
  window.addEventListener('single-spa:before-routing-event', onSingleSpaBeforeRouting)
  window.addEventListener('beforeunload', onBeforeUnload)
  syncPluginHost()
})

// The route has already moved on by the time the container unmounts, so the
// id to clear is kept from before it changed.
let lastPluginId = pluginId.value

watch(pluginId, (id, previousId) => {
  if (id && id !== previousId) {
    if (previousId) unsavedChanges.setDirty(previousId, false)
    lastPluginId = id
    attach(id)
  }
  syncPluginHost()
}, { flush: 'post' })

onUnmounted(() => {
  detach()
  window.removeEventListener('single-spa:before-routing-event', onSingleSpaBeforeRouting)
  window.removeEventListener('beforeunload', onBeforeUnload)
  if (lastPluginId) unsavedChanges.setDirty(lastPluginId, false)
  syncPluginHost()
})

onErrorCaptured(err => {
  logger.error('PluginContainer', `Error captured for plugin ${pluginId.value}`, err)
  hasError.value = true
  error.value = {
    message: err.message,
    stack: err.stack,
    timestamp: new Date(),
    recoverable: true,
  }
  return false // Prevent error propagation
})

function handleRetry() {
  hasError.value = false
  error.value = null

  if (window.__pluginLoader) {
    window.__pluginLoader.retryPlugin(pluginId.value)
  }
}
</script>

<style scoped>
.plugin-container {
  width: 100%;
  height: 100%;
  position: relative;
}

.plugin-mount-point {
  width: 100%;
  height: 100%;
}

.plugin-mount-point--hidden {
  visibility: hidden;
  position: absolute;
  top: 0;
  left: 0;
}

.plugin-overlay {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 400px;
  background: var(--background-color, var(--atlas-color-surface));
  z-index: 10;
}
</style>
