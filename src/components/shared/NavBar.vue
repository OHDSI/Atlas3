<template>
  <header class="nav-bar">
    <div class="nav-bar__container">
      <!-- Debug: Show what's being rendered -->
      <!-- Custom logo (when configured) -->
      <button
        v-if="customLogoUrl"
        type="button"
        class="nav-bar__logo nav-bar__logo--custom"
        @click="handleLogoClick"
      >
        <img
          :src="customLogoUrl"
          alt="OHDSI ATLAS Home"
          class="nav-bar__custom-logo"
          @error="handleLogoError"
          @load="handleLogoLoad"
        >
      </button>

      <!-- Default logos (OHDSI + ATLAS) -->
      <template v-else>
        <img
          :src="logoOhdsiOnlySrc"
          alt="OHDSI"
          class="nav-bar__ohdsi-logo"
        >
        <button
          type="button"
          class="nav-bar__logo"
          :aria-label="logoAriaLabel"
          @click="handleLogoClick"
        >
          <img
            :src="logoSrc"
            alt="ATLAS"
            height="20"
          >
        </button>
      </template>
      <nav
        class="nav-bar__nav-wrapper"
        :aria-label="t('components.navBar.mainNavigation').value"
      >
        <!-- Full menu for larger screens -->
        <ul class="nav-bar__nav nav-bar__nav-list d-none d-md-flex">
          <template
            v-for="item in navigationItems"
            :key="item.id"
          >
            <li
              v-if="item.visible"
              class="nav-bar__nav-item"
              :class="{ 'nav-bar__nav-item--active': item.active }"
            >
              <a
                href="#"
                class="nav-bar__nav-link"
                :aria-current="item.active ? 'page' : undefined"
                @click.prevent="handleNavClick(item)"
              >
                {{ getNavTitle(item.titleKey) }}
              </a>
            </li>
          </template>
        </ul>

        <!-- Dropdown menu for smaller screens -->
        <div class="nav-bar__nav-dropdown d-md-none">
          <AtlasMenu>
            <template #activator="{ props: menuProps }">
              <AtlasButton
                v-bind="menuProps"
                variant="ghost"
                icon="mdi-menu-down"
                icon-position="end"
              >
                <AtlasIcon start>
                  mdi-menu
                </AtlasIcon>
                {{ t('common.menu') }}
              </AtlasButton>
            </template>
            <AtlasList>
              <template
                v-for="item in navigationItems"
                :key="item.id"
              >
                <AtlasListItem
                  v-if="item.visible"
                  :active="item.active"
                  :aria-current="item.active ? 'page' : undefined"
                  @click="handleNavClick(item)"
                >
                  <v-list-item-title>
                    {{ getNavTitle(item.titleKey) }}
                  </v-list-item-title>
                </AtlasListItem>
              </template>
            </AtlasList>
          </AtlasMenu>
        </div>
      </nav>
      <div class="nav-bar__right">
        <!-- Feedback Button -->
        <AtlasButton
          v-if="showFeedbackButton"
          tone="warning"
          size="sm"
          rounded
          :href="feedbackUrl"
          target="_blank"
          class="mr-4"
        >
          {{ t('navigation.feedback').value }}
        </AtlasButton>

        <AtlasButton
          v-if="showIssueButton"
          tone="warning"
          variant="secondary"
          size="sm"
          rounded
          icon="mdi-bug-outline"
          :href="issueUrl"
          target="_blank"
          rel="noopener noreferrer"
          class="mr-4"
          data-testid="nav-report-issue"
        >
          {{ t('navigation.reportIssue').value }}
        </AtlasButton>

        <!-- Language Selector -->
        <LanguageSelector v-if="showLanguageSelector" />

        <!-- Theme (light / dark / system): opt-in per deployment -->
        <ThemeToggle
          v-if="showThemeToggle"
          data-testid="nav-theme"
        />

        <!-- Docs (user manual) -->
        <AtlasTooltip
          :text="t('navigation.docs').value"
          location="bottom"
        >
          <template #activator="{ props: tooltipProps }">
            <AtlasIconButton
              v-bind="tooltipProps"
              icon="mdi-book-open-page-variant-outline"
              :aria-label="t('navigation.docs').value"
              variant="text"
              size="sm"
              data-testid="nav-docs"
              @click="handleDocsClick"
            />
          </template>
        </AtlasTooltip>

        <!-- Notifications bell + inbox -->
        <NotificationInbox />

        <!-- Jobs Panel Icon: separate side drawer, sits left of the cog. -->
        <AtlasTooltip
          :text="t('jobs.openPanel').value"
          location="bottom"
        >
          <template #activator="{ props: tooltipProps }">
            <AtlasIconButton
              v-bind="tooltipProps"
              icon="mdi-briefcase-clock-outline"
              :aria-label="t('jobs.openPanel').value"
              variant="text"
              size="sm"
              data-testid="nav-jobs"
              @click="handleJobsClick"
            />
          </template>
        </AtlasTooltip>

        <!-- Configuration panel -->
        <AtlasTooltip
          v-if="showConfigButton && canOpenConfigPanel"
          :text="t('config.accessibility.openPanel').value"
          location="bottom"
        >
          <template #activator="{ props: tooltipProps }">
            <AtlasIconButton
              v-bind="tooltipProps"
              icon="mdi-cog"
              :aria-label="t('config.accessibility.openPanel').value"
              variant="text"
              size="sm"
              data-testid="nav-config"
              @click="handleConfigClick"
            />
          </template>
        </AtlasTooltip>

        <!-- Authentication UI -->
        <div
          v-if="!auth.isAuthenticated.value"
          class="nav-bar__auth"
        >
          <AtlasButton
            variant="ghost"
            icon="mdi-login"
            @click="auth.openLoginModal()"
          >
            {{ signInLabel }}
          </AtlasButton>
        </div>
        <div
          v-else-if="showUserMenu"
          class="nav-bar__user"
        >
          <AtlasMenu>
            <template #activator="{ props }">
              <AtlasButton
                variant="ghost"
                v-bind="props"
                icon="mdi-menu-down"
                icon-position="end"
              >
                <AtlasIcon left>
                  mdi-account-circle
                </AtlasIcon>
                {{ auth.userDisplayName.value }}
              </AtlasButton>
            </template>
            <AtlasList>
              <AtlasListItem
                v-for="item in accountMenuItems"
                :key="item.key"
                :data-testid="`account-menu-${item.key}`"
                @click="handleAccountItemClick(item)"
              >
                <template #prepend>
                  <AtlasIcon>{{ item.icon ?? 'mdi-puzzle-outline' }}</AtlasIcon>
                </template>
                <v-list-item-title>
                  {{ item.name }}
                </v-list-item-title>
              </AtlasListItem>
              <AtlasDivider v-if="accountMenuItems.length" />
              <AtlasListItem
                data-testid="account-menu-api-keys"
                @click="handleApiKeysClick"
              >
                <template #prepend>
                  <AtlasIcon>mdi-key-variant</AtlasIcon>
                </template>
                <v-list-item-title>
                  {{ apiKeysLabel }}
                </v-list-item-title>
              </AtlasListItem>
              <AtlasListItem
                v-if="canRunAs"
                data-testid="account-menu-run-as"
                @click="runAsDialogOpen = true"
              >
                <template #prepend>
                  <AtlasIcon>mdi-account-switch</AtlasIcon>
                </template>
                <v-list-item-title>
                  {{ runAsLabel }}
                </v-list-item-title>
              </AtlasListItem>
              <AtlasListItem
                v-if="auth.isRunningAs.value"
                data-testid="account-menu-end-run-as"
                :disabled="isEndingRunAs"
                @click="handleEndRunAs"
              >
                <template #prepend>
                  <AtlasIcon>mdi-account-arrow-left</AtlasIcon>
                </template>
                <v-list-item-title>
                  {{ endRunAsLabel }}
                </v-list-item-title>
              </AtlasListItem>
              <AtlasListItem @click="handleLogout">
                <template #prepend>
                  <AtlasIcon>mdi-logout</AtlasIcon>
                </template>
                <v-list-item-title>
                  {{ signOutLabel }}
                </v-list-item-title>
              </AtlasListItem>
            </AtlasList>
          </AtlasMenu>
        </div>
      </div>
    </div>

    <!-- Login Modal -->
    <LoginModal />
    <AtlasDialog
      v-model="runAsDialogOpen"
      :max-width="440"
    >
      <RunAsPanel @completed="runAsDialogOpen = false" />
    </AtlasDialog>
  </header>
</template>

<script setup lang="ts">
import { AtlasButton, AtlasDialog, AtlasDivider, AtlasIcon, AtlasIconButton, AtlasList, AtlasListItem, AtlasMenu, AtlasTooltip } from '@/components/ui'
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useAuth } from '@/composables/useAuth'
import { useI18n } from '@/composables/useI18n'
import { useSourceAccessFor } from '@/composables/useEntityAccess'
import { usePermissions } from '@/composables/usePermissions'
import { useUIStore } from '@/stores/ui'
import { usePluginMounts } from '@/composables/usePluginMounts'
import { getAuthConfig } from '@/config/auth.config'
import {
  generatePluginMenuItems,
  interleaveMenuItems,
} from '@/plugins/navigation/PluginMenuIntegration.ts'
import { pluginRegistry } from '@/plugins/core/PluginRegistry'
import { pluginConfigService } from '@/services/PluginConfigService'
import { logger } from '@/utils/logger'
import LoginModal from '@/components/auth/LoginModal.vue'
import RunAsPanel from '@/components/auth/RunAsPanel.vue'
import LanguageSelector from '@/components/LanguageSelector.vue'
import NotificationInbox from '@/components/shared/NotificationInbox.vue'
import ThemeToggle from './ThemeToggle.vue'
import logoSvg from '@/assets/icons/atlas-text.svg'
import logoDarkSvg from '@/assets/icons/atlas-text-dark.svg'
import logoOhdsiOnlyPng from '@/assets/icons/OHDSI logo only - colored.png'
import { useThemeStore } from '@/stores/theme'

interface NavigationItem {
  id: string
  titleKey: string
  route: string
  visible: boolean
  active: boolean
}

const router = useRouter()
const auth = useAuth()
const { t } = useI18n()
const { hasPermission, hasAnyPermission } = usePermissions()
const { canReadAny: canReadAnySource } = useSourceAccessFor()
const uiStore = useUIStore()

const { items: adminTabMounts } = usePluginMounts('admin-tabs')
const { items: accountMenuItems } = usePluginMounts('account-menu')

// Source readers can choose session defaults in Data Sources without admin permissions.
const canOpenConfigPanel = computed(
  () =>
    hasAnyPermission(['admin:cache', 'admin:source', 'admin:tags', 'admin:security', 'admin:apikeys']) ||
    canReadAnySource() ||
    adminTabMounts.value.length > 0
)

// The brand navy logo measures 1.70:1 on the dark surface — effectively invisible.
const themeStore = useThemeStore()
const logoSrc = computed(() => (themeStore.resolved === 'dark' ? logoDarkSvg : logoSvg))
const logoOhdsiOnlySrc = logoOhdsiOnlyPng
const customLogoUrl = ref<string | null>(null)

const showFeedbackButton = ref(true)
const showLanguageSelector = ref(true)
const showConfigButton = ref(true)
const showUserMenu = ref(true)
const showThemeToggle = ref(true)
const feedbackUrl = ref('https://forms.office.com/r/2JzrYy1yDP')
const showIssueButton = ref(true)
const issueUrl = ref('https://github.com/OHDSI/Atlas3/issues')
const logoNavigateTo = ref('/')

const signInLabel = t('components.userBar.signin')
const signOutLabel = t('components.userBar.signout')
const apiKeysLabel = t('components.userBar.apiKeys')
const runAsLabel = t('components.welcome.runas')
const endRunAsLabel = t('auth.endRunAs')
const logoAriaLabel = computed(() => t('a11y.logoHome').value)
const runAsDialogOpen = ref(false)
const isEndingRunAs = ref(false)
const canRunAs = computed(() => auth.isAuthenticated.value && hasPermission('admin:run-as'))

// Core navigation items (will be filtered based on plugin configuration)
const coreNavigationItems: NavigationItem[] = [
  {
    id: 'datasources',
    titleKey: 'navigation.datasources',
    route: '/datasources',
    visible: true,
    active: false,
  },
  {
    id: 'concepts',
    titleKey: 'navigation.conceptsets',
    route: '/concepts',
    visible: true,
    active: false,
  },
  {
    id: 'cohorts',
    titleKey: 'navigation.cohortdefinitions',
    route: '/cohorts',
    visible: true,
    active: true,
  },
  {
    id: 'reusables',
    titleKey: 'navigation.reusables',
    route: '/reusables',
    visible: true,
    active: false,
  },
  {
    id: 'analysis',
    titleKey: 'navigation.analysis',
    route: '/analysis',
    visible: true,
    active: false,
  },
]

const navigationItems = ref<NavigationItem[]>(getFilteredCoreNavigationItems())

function getFilteredCoreNavigationItems(): NavigationItem[] {
  return coreNavigationItems.filter(item =>
    pluginConfigService.isCoreNavigationItemEnabled(item.id)
  )
}

// Load plugin menu items
function loadPluginMenuItems() {
  try {
    const pluginMenuItems = generatePluginMenuItems()
    navigationItems.value = interleaveMenuItems(
      getFilteredCoreNavigationItems(),
      pluginMenuItems.filter((item) => item.visible),
      (item) => ({
        id: item.id,
        titleKey: item.name,
        route: item.route,
        visible: true,
        active: false,
      })
    )
    logger.debug('NavBar', 'Loaded plugin menu items', pluginMenuItems.length)
  } catch (error) {
    logger.error('NavBar', 'Failed to load plugin menu items', error)
  }
}

function getNavTitle(key: string): string {
  // If key starts with a capital letter, it's likely a direct title (from plugin)
  if (key && key.length > 0 && key[0] && key[0] === key[0].toUpperCase()) {
    return key
  }
  return t(key).value
}

const handleLogoClick = async () => {
  await router.isReady()
  router.push(logoNavigateTo.value)
}

const handleLogoError = (event: Event) => {
  logger.error('NavBar', 'Custom logo failed to load', { url: customLogoUrl.value, event })
}

const handleLogoLoad = () => {
  logger.debug('NavBar', 'Custom logo loaded successfully', customLogoUrl.value)
}

const handleNavClick = async (item: NavigationItem) => {
  await router.isReady()
  navigationItems.value.forEach(navItem => {
    navItem.active = navItem.id === item.id
  })
  router.push(item.route)
}

function handleAccountItemClick(item: { pluginId: string; path?: string }) {
  const suffix = item.path ?? ''
  router.push(`/plugins/${item.pluginId}/${suffix}`.replace(/\/+$/, ''))
}

async function handleApiKeysClick() {
  await router.isReady()
  router.push('/profile/api-keys')
}

async function handleLogout() {
  try {
    await auth.logout()
  } catch (error) {
    logger.error('NavBar', 'Logout failed', error)
  }
}

async function handleEndRunAs() {
  isEndingRunAs.value = true
  try {
    await auth.endRunAs()
  } catch (error) {
    logger.error('NavBar', 'Failed to end Run-As session', error)
  } finally {
    isEndingRunAs.value = false
  }
}

function handleConfigClick() {
  // Toggle the config panel state
  if (uiStore.configPanelState.isOpen) {
    uiStore.closeConfigPanel()
  } else {
    uiStore.openConfigPanel()
  }
}

function handleJobsClick() {
  if (uiStore.jobsPanelOpen) {
    uiStore.closeJobsPanel()
  } else {
    uiStore.openJobsPanel()
  }
}

async function handleDocsClick() {
  await router.isReady()
  router.push('/docs')
}

const updateActiveNavFromRoute = () => {
  const currentPath = router.currentRoute.value.path

  navigationItems.value.forEach(item => {
    item.active = currentPath.startsWith(item.route)
  })
}

onMounted(() => {
  customLogoUrl.value = pluginConfigService.getLogoUrl()
  showFeedbackButton.value = pluginConfigService.showFeedbackButton()
  showLanguageSelector.value = pluginConfigService.showLanguageSelector()
  showConfigButton.value = pluginConfigService.showConfigButton()
  showUserMenu.value = pluginConfigService.showUserMenu()
  showThemeToggle.value = pluginConfigService.showThemeToggle()
  feedbackUrl.value = pluginConfigService.getFeedbackUrl()
  showIssueButton.value = pluginConfigService.showIssueButton()
  issueUrl.value = pluginConfigService.getIssueUrl()
  logoNavigateTo.value = pluginConfigService.getLogoNavigateTo()

  pluginConfigService.onChange(() => {
    customLogoUrl.value = pluginConfigService.getLogoUrl()
    showFeedbackButton.value = pluginConfigService.showFeedbackButton()
    showLanguageSelector.value = pluginConfigService.showLanguageSelector()
    showConfigButton.value = pluginConfigService.showConfigButton()
    showUserMenu.value = pluginConfigService.showUserMenu()
    showThemeToggle.value = pluginConfigService.showThemeToggle()
    feedbackUrl.value = pluginConfigService.getFeedbackUrl()
    showIssueButton.value = pluginConfigService.showIssueButton()
    issueUrl.value = pluginConfigService.getIssueUrl()
    logoNavigateTo.value = pluginConfigService.getLogoNavigateTo()
  })

  // Load plugin menu items initially (will be empty if plugins haven't loaded yet)
  loadPluginMenuItems()

  // Set up plugin state watchers
  const watchedPlugins = new Set<string>()

  const setupPluginWatchers = () => {
    const plugins = pluginRegistry.getAllPlugins()
    plugins.forEach(plugin => {
      if (!watchedPlugins.has(plugin.registration.id)) {
        watchedPlugins.add(plugin.registration.id)
        pluginRegistry.onStateChange(plugin.registration.id, state => {
          if (state === 'loaded') {
            logger.debug('NavBar', `Plugin ${plugin.registration.id} loaded, reloading menu items`)
            loadPluginMenuItems()
          }
        })
      }
    })
  }

  // Initial setup
  setupPluginWatchers()

  // Check periodically for new plugins (for 5 seconds)
  let checkCount = 0
  const maxChecks = 10 // Check every 500ms for 5 seconds
  const intervalId = setInterval(() => {
    setupPluginWatchers()
    checkCount++
    if (checkCount >= maxChecks) {
      clearInterval(intervalId)
      logger.debug('NavBar', 'Stopped checking for new plugins')
    }
  }, 500)

  updateActiveNavFromRoute()
  router.afterEach(() => {
    updateActiveNavFromRoute()
  })

  if (
    getAuthConfig().userAuthenticationEnabled &&
    getAuthConfig().enableSkipLogin &&
    !auth.isAuthenticated.value
  ) {
    auth.openLoginModal()
  }
})
</script>

<style scoped>
.nav-bar {
  position: sticky;
  top: 0;
  z-index: 10;
  width: 100%;
  height: 60px;
  background-color: rgb(var(--v-theme-surface));
  border-bottom: 1px solid rgb(var(--v-theme-outline-variant));
}

.nav-bar__container {
  display: flex;
  align-items: center;
  height: 100%;
}

.nav-bar__ohdsi-logo {
  display: block;
  height: 48px;
  margin-left: 1rem;
  margin-right: 0.25rem;
}

.nav-bar__logo {
  display: flex;
  align-items: center;
  padding: 0.5rem 0;
  margin-left: 0.25rem;
  cursor: pointer;
  background: none;
  border: none;
  color: inherit;
  font: inherit;
}

.nav-bar__logo:focus-visible {
  outline: 2px solid rgb(var(--v-theme-primary));
  outline-offset: 2px;
  border-radius: 2px;
}

.nav-bar__logo img {
  display: block;
}

.nav-bar__logo--custom {
  display: flex;
  align-items: center;
  padding: 0.5rem 0;
  margin-left: 1rem;
  cursor: pointer;
  background: none;
  border: none;
  color: inherit;
  font: inherit;
}

.nav-bar__custom-logo {
  display: block;
  height: 48px;
  width: auto;
  object-fit: contain;
}

.nav-bar__right {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  padding-right: 0.5rem;
  margin-left: auto;
}

.nav-bar__right img {
  padding: 0.5rem 0;
  cursor: pointer;
}

.nav-bar__auth,
.nav-bar__user {
  margin-right: 0;
}

.nav-bar__nav-wrapper {
  display: flex;
  align-items: center;
  /* Space between the logo and the first menu item (does not affect the gap
     between menu items, which is controlled by .nav-bar__nav-list `gap`). */
  margin-left: 1rem;
}

.nav-bar__nav {
  padding-left: 1rem;
}

.nav-bar__nav-dropdown {
  padding-left: 1rem;
}

.nav-bar__nav-list {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  list-style: none;
  margin: 0;
  padding: 0;
}

.nav-bar__nav-item {
  position: relative;
  margin-bottom: 0;
}

.nav-bar__nav-link {
  display: inline-block;
  padding: 20px 12px;
  color: rgb(var(--v-theme-primary));
  font-weight: 500;
  text-decoration: none;
  transition: color 0.15s ease-in-out;
  font-size: 14px;
}

.nav-bar__nav-link:hover {
  color: rgb(var(--v-theme-primary));
}

@media (min-width: 960px) and (max-width: 1279px) {
  .nav-bar__nav-link {
    font-size: 13px;
    padding: 20px 8px;
  }
}

.nav-bar__nav-item--active .nav-bar__nav-link {
  color: rgb(var(--v-theme-primary));
  /* Faux-bold: keep font-weight 500 so the glyph metrics (and therefore the item
     width) do not change on selection — avoids shifting the rest of the menu.
     The text-shadow thickens the strokes to read as bold. */
  text-shadow: 0.4px 0 0 currentColor, -0.4px 0 0 currentColor;
}

.nav-bar__nav-item--active::after {
  content: '';
  position: absolute;
  bottom: -1px;
  left: 8px;
  right: 8px;
  height: 2px;
  background-color: rgb(var(--v-theme-orange));
  border-radius: 2px;
}
</style>
