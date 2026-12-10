import { defineStore } from 'pinia'
import { reactive } from 'vue'

/**
 * Which plugins have told the host, through `navigation:setDirty`, that they
 * hold unsaved work. The plugin container reads it to warn before a route
 * change unmounts the plugin.
 */
export const usePluginUnsavedChangesStore = defineStore('plugin-unsaved-changes', () => {
  const dirtyPlugins = reactive(new Set<string>())

  function setDirty(pluginId: string, dirty: boolean) {
    if (dirty) dirtyPlugins.add(pluginId)
    else dirtyPlugins.delete(pluginId)
  }

  function isDirty(pluginId: string): boolean {
    return dirtyPlugins.has(pluginId)
  }

  return { dirtyPlugins, setDirty, isDirty }
})
