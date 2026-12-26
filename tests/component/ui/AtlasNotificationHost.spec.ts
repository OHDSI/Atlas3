import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { setActivePinia, createPinia } from 'pinia'
import { vuetify } from './_test-helpers'
import AtlasNotificationHost from '@/components/ui/AtlasNotificationHost.vue'
import { useNotifications } from '@/stores/notifications'

beforeEach(() => { setActivePinia(createPinia()); vi.useFakeTimers() })
afterEach(() => { vi.useRealTimers() })

function mountHost() {
  return mount(AtlasNotificationHost, { global: { plugins: [vuetify] } })
}

describe('AtlasNotificationHost', () => {
  it('renders a toast for a live notification', async () => {
    const n = useNotifications()
    const w = mountHost()
    n.success('Saved', { message: 'done' })
    await w.vm.$nextTick()
    expect(w.findAll('[data-testid="atlas-feedback"]')).toHaveLength(1)
    expect(w.text()).toContain('Saved')
  })

  it('shows at most 3 toasts and a +N more control', async () => {
    const n = useNotifications()
    const w = mountHost()
    for (let i = 0; i < 5; i++) n.warning(`w${i}`)
    await w.vm.$nextTick()
    expect(w.findAll('[data-testid="atlas-feedback"]')).toHaveLength(3)
    const more = w.get('[data-testid=notification-more]')
    expect(more.text()).toContain('2')
    await more.trigger('click')
    expect(n.inboxOpen).toBe(true)
  })

  it('auto-dismisses a 5000ms notification but keeps it in history', async () => {
    const n = useNotifications()
    const w = mountHost()
    n.success('bye')
    await w.vm.$nextTick()
    vi.advanceTimersByTime(5000)
    await w.vm.$nextTick()
    expect(w.findAll('[data-testid="atlas-feedback"]')).toHaveLength(0)
    expect(n.items).toHaveLength(1)
  })

  it('does not auto-dismiss a persistent (-1) notification', async () => {
    const n = useNotifications()
    const w = mountHost()
    n.danger('stay')
    await w.vm.$nextTick()
    vi.advanceTimersByTime(60000)
    await w.vm.$nextTick()
    expect(w.findAll('[data-testid="atlas-feedback"]')).toHaveLength(1)
  })

  it('renders danger item with role="alert" and non-danger with role="status"', async () => {
    const n = useNotifications()
    const w = mountHost()
    // liveItems is reversed (newest first), so push success first, danger second
    n.success('all good')
    n.danger('critical error')
    await w.vm.$nextTick()
    const items = w.findAll('.atlas-notification-host__item')
    expect(items).toHaveLength(2)
    // danger was pushed last → appears first after reverse
    expect(items[0].attributes('role')).toBe('alert')
    expect(items[0].attributes('aria-live')).toBe('assertive')
    expect(items[1].attributes('role')).toBe('status')
    expect(items[1].attributes('aria-live')).toBe('polite')
  })

  it.each([['mouseenter', 'mouseleave'], ['focusin', 'focusout']])(
    'pauses timed dismissal on %s and restarts on %s',
    async (pause, resume) => {
      const store = useNotifications()
      store.info('Review', { timeout: 1000 })
      const wrapper = mountHost()
      const toast = wrapper.get('[role=status]')
      await toast.trigger(pause)
      await vi.advanceTimersByTimeAsync(2000)
      expect(store.liveItems).toHaveLength(1)
      await toast.trigger(resume)
      await vi.advanceTimersByTimeAsync(999)
      expect(store.liveItems).toHaveLength(1)
      await vi.advanceTimersByTimeAsync(1)
      expect(store.liveItems).toHaveLength(0)
      wrapper.unmount()
    }
  )

  it('runs the chosen action and dismisses only its notification', async () => {
    const store = useNotifications()
    const handler = vi.fn()
    store.warning('Review')
    store.danger('Failed', { actions: [{ label: 'Retry', handler }] })
    const wrapper = mountHost()
    const retry = wrapper.get('[role=alert]').findAll('button').find(btn => btn.text() === 'Retry')!
    await retry.trigger('click')
    expect(handler).toHaveBeenCalledOnce()
    expect(store.liveItems.map(item => item.title)).toEqual(['Review'])
    await wrapper.get('[data-testid=atlas-feedback-close]').trigger('click')
    expect(store.liveItems).toHaveLength(0)
    expect(store.items).toHaveLength(2)
    wrapper.unmount()
  })

  it('clears pending timers when the host is removed', async () => {
    const store = useNotifications()
    store.info('Retained')
    const wrapper = mountHost()
    wrapper.unmount()
    await vi.advanceTimersByTimeAsync(6000)
    expect(store.liveItems).toHaveLength(1)
  })
})
