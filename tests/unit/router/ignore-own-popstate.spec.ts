import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { createRouter, createWebHashHistory, type RouterHistory } from 'vue-router'
import { ignoreOwnPopstate } from '@/router/ignore-own-popstate'

const Blank = { render: () => null }
const settle = () => new Promise(resolve => setTimeout(resolve, 50))

// What single-spa does once started with urlRerouteOnly: a synthetic popstate,
// dispatched synchronously, whenever pushState/replaceState changes the URL.
function emulateSingleSpa() {
  const original = { pushState: history.pushState, replaceState: history.replaceState }
  for (const method of ['pushState', 'replaceState'] as const) {
    history[method] = function (this: History, ...args: Parameters<History['pushState']>) {
      const before = location.href
      original[method].apply(this, args)
      if (location.href !== before) {
        window.dispatchEvent(Object.assign(new PopStateEvent('popstate', { state: history.state }), { singleSpa: true }))
      }
    }
  }
  return () => Object.assign(history, original)
}

// The editors' leave guard: the first attempt opens the unsaved-changes
// dialog; "Discard" re-pushes the target, which the guard lets through once.
async function leaveEditorAndDiscard(routerHistory: RouterHistory) {
  const router = createRouter({
    history: routerHistory,
    routes: [
      { path: '/', component: Blank },
      { path: '/editor', component: Blank },
      { path: '/datasources', component: Blank },
    ],
  })
  let confirmed = false
  let pending: string | null = null
  router.beforeEach((to, from) => {
    if (from.path !== '/editor' || confirmed) {
      confirmed = false
      return true
    }
    pending = to.fullPath
    return false
  })
  await router.push('/editor')
  await router.push('/datasources')
  confirmed = true
  await router.push(pending!)
  await settle()
  return router
}

const histories: RouterHistory[] = []
function track(routerHistory: RouterHistory) {
  histories.push(routerHistory)
  return routerHistory
}

describe('ignoreOwnPopstate', () => {
  let restore: () => void

  beforeEach(() => {
    history.replaceState(null, '', '/')
    restore = emulateSingleSpa()
  })

  afterEach(() => {
    histories.splice(0).forEach(h => h.destroy())
    restore()
  })

  it('keeps the URL on the page a confirmed leave navigated to', async () => {
    const router = await leaveEditorAndDiscard(track(ignoreOwnPopstate(createWebHashHistory())))

    expect(router.currentRoute.value.fullPath).toBe('/datasources')
    expect(location.hash).toBe('#/datasources')
  })

  it('reproduces the stale URL without it', async () => {
    const router = await leaveEditorAndDiscard(track(createWebHashHistory()))

    expect(router.currentRoute.value.fullPath).toBe('/datasources')
    expect(location.hash).toBe('#/editor')
  })

  it('still follows real Back navigation', async () => {
    const router = createRouter({
      history: track(ignoreOwnPopstate(createWebHashHistory())),
      routes: [
        { path: '/', component: Blank },
        { path: '/a', component: Blank },
        { path: '/b', component: Blank },
      ],
    })
    await router.push('/a')
    await router.push('/b')

    router.back()
    await settle()

    expect(router.currentRoute.value.fullPath).toBe('/a')
    expect(location.hash).toBe('#/a')
  })
})
