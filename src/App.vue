<template>
  <v-app :style="{ '--atlas-nav-height': showNavBar ? '60px' : '0px' }">
    <a
      href="#main"
      class="skip-link"
      @click.prevent="focusMainContent()"
    >
      {{ t('a11y.skipToMain') }}
    </a>

    <NavBar v-if="showNavBar" />

    <v-main
      id="main"
      tabindex="-1"
    >
      <!-- Configuration validation warnings -->
      <ConfigurationWarningBanner />

      <router-view />
    </v-main>

    <!-- License Agreement Dialog -->
    <LicenseAgreementDialog
      v-model="showLicenseDialog"
      @accept="handleAcceptLicense"
      @reject="handleRejectLicense"
    />

    <!-- Session Expiry Modal -->
    <SessionExpiryModal
      :model-value="authStore.sessionExpiryModalOpen"
      :expires-at="authStore.sessionExpiresAt || new Date()"
      :remaining-seconds="remainingSeconds"
      :is-extending="authStore.isRefreshing"
      :extension-error="extensionError"
      @extend="handleExtendSession"
      @logout="handleLogout"
      @update:model-value="handleDismissModal"
      @expired="handleExpired"
    />

    <!-- Configuration Panel -->
    <ConfigPanel />

    <!-- Jobs Panel (separate side drawer, sibling of ConfigPanel) -->
    <JobsPanel />

    <!-- Global notification toast stack -->
    <AtlasNotificationHost />

    <!-- Concept Detail Drawer (opens from concept tables and search results) -->
    <ConceptDetailDrawer />

    <!-- Concept set chooser opened by plugins over the host message bus -->
    <PluginConceptSetChooserHost />

    <!-- Concept set editor drawer opened by plugins over the host message bus -->
    <PluginConceptSetEditorHost />

    <!-- Pythia (Atlas3 cohort design advisor) — global FAB + overlay,
         gated on auth + feature flag. -->
    <template v-if="pythiaEnabled && authStore.isAuthenticated">
      <PluginFab mount-id="pythia.fab" />
      <PluginOverlayHost />
    </template>
  </v-app>
</template>

<script setup lang="ts">
import { AtlasNotificationHost } from '@/components/ui'
import { computed, ref, onMounted } from 'vue'
import NavBar from '@/components/shared/NavBar.vue'
import SessionExpiryModal from '@/components/auth/SessionExpiryModal.vue'
import ConfigurationWarningBanner from '@/components/ConfigurationWarningBanner.vue'
import LicenseAgreementDialog from '@/components/shared/LicenseAgreementDialog.vue'
import ConfigPanel from '@/components/config/ConfigPanel.vue'
import JobsPanel from '@/components/jobs/JobsPanel.vue'
import { useTrexSQLCache } from '@/composables/useTrexSQLCache'
import ConceptDetailDrawer from '@/components/concepts/detail/ConceptDetailDrawer.vue'
import PluginConceptSetChooserHost from '@/components/plugins/PluginConceptSetChooserHost.vue'
import PluginConceptSetEditorHost from '@/components/plugins/PluginConceptSetEditorHost.vue'
import PluginFab from '@/components/plugins/PluginFab.vue'
import PluginOverlayHost from '@/components/plugins/PluginOverlayHost.vue'
import { useAuthStore } from '@/stores/auth'
import { useI18n } from '@/composables/useI18n'
import { useLicenseAgreement } from '@/composables/useLicenseAgreement'
import { pluginConfigService } from '@/services/PluginConfigService'
import { getAppConfig } from '@/config/app-config.loader'
import { logger } from '@/utils/logger'
import { focusMainContent } from '@/utils/mainContentFocus'

const authStore = useAuthStore()
const { t } = useI18n()
const { showLicenseDialog, acceptLicense, rejectLicense, checkLicenseStatus } =
  useLicenseAgreement()

const showNavBar = ref(true)

const pythiaEnabled = getAppConfig().enablePythia

pluginConfigService.onChange(() => {
  showNavBar.value = pluginConfigService.showNavBar()
})

// Session expiry modal state
const extensionError = ref<string | null>(null)
const remainingSeconds = computed(() => {
  if (!authStore.sessionExpiresAt) return 0
  const now = Date.now()
  const remaining = Math.max(0, Math.floor((authStore.sessionExpiresAt.getTime() - now) / 1000))
  return remaining
})

// Handle "Extend Session" button
async function handleExtendSession() {
  try {
    extensionError.value = null
    await authStore.extendSession()
  } catch (error) {
    logger.error('App', 'Failed to extend session', error)
    extensionError.value = 'Failed to extend session. Please try again.'
  }
}

// Handle "Logout" button
function handleLogout() {
  authStore.clearAuth()
  authStore.openLoginModal()
}

// Handle modal dismissal
async function handleDismissModal() {
  // Treat dismissal as implicit "Extend Session"
  await handleExtendSession()
}

// Handle session expired
function handleExpired() {
  authStore.clearAuth()
  authStore.openLoginModal()
}

// License agreement handlers
function handleAcceptLicense() {
  acceptLicense()
}

function handleRejectLicense() {
  rejectLicense()
}

onMounted(() => {
  checkLicenseStatus()
  showNavBar.value = pluginConfigService.showNavBar()
  // Kick off the WebAPI /info fetch (TrexSQL enabled flag) + dataSources
  // cache-status fetch once, at app boot. This populates the shared
  // module-level state so any page sees `isTrexSQLEnabled` and `dataSources`
  // without each component re-running it.
  void useTrexSQLCache().initialize()
})
</script>

<style scoped>
/* #main takes focus by script only (tabindex="-1"); a ring around the whole
   content area would mark nothing the user can act on. */
#main:focus {
  outline: none;
}

.skip-link {
  position: absolute;
  left: -9999px;
  top: auto;
  width: 1px;
  height: 1px;
  overflow: hidden;
  z-index: 10000;
}

.skip-link:focus {
  left: 1rem;
  top: 1rem;
  width: auto;
  height: auto;
  padding: 0.5rem 1rem;
  background-color: rgb(var(--v-theme-surface));
  color: rgb(var(--v-theme-primary));
  border: 2px solid rgb(var(--v-theme-primary));
  border-radius: 4px;
  text-decoration: none;
  font-weight: 500;
  outline: none;
}
</style>
