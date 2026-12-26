import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { setActivePinia, createPinia } from 'pinia'
import { vuetify } from './_test-helpers'
import NotificationInbox from '@/components/shared/NotificationInbox.vue'
import AtlasIconButton from '@/components/ui/AtlasIconButton.vue'
import { useNotifications } from '@/stores/notifications'

beforeEach(() => { setActivePinia(createPinia()) })
afterEach(() => { document.body.innerHTML = '' })

function mountInbox() {
  return mount(NotificationInbox, { global: { plugins: [vuetify] }, attachTo: document.body })
}

describe('NotificationInbox', () => {
  it('shows the unread count on the bell', async () => {
    const n = useNotifications()
    n.info('a'); n.danger('b')
    const w = mountInbox()
    await w.vm.$nextTick()
    expect(w.find('[data-testid="notification-bell"]').text()).toContain('2')
  })

  it('lists items and clears them', async () => {
    const n = useNotifications()
    n.success('Saved cohort')
    const w = mountInbox()
    await w.findComponent(AtlasIconButton).find('button').trigger('click')
    await w.vm.$nextTick()
    expect(document.body.textContent).toContain('Saved cohort')
    const clear = document.body.querySelector('[data-testid="notification-clear"]') as HTMLElement
    clear.click()
    await w.vm.$nextTick()
    expect(n.items).toHaveLength(0)
  })

  it('marks all read when opened', async () => {
    const n = useNotifications()
    n.info('a')
    const w = mountInbox()
    await w.findComponent(AtlasIconButton).find('button').trigger('click')
    await w.vm.$nextTick()
    expect(n.unreadCount).toBe(0)
  })

  it('marks new arrivals read and removes only the newest entry', async () => {
    const store = useNotifications()
    store.info('First')
    const wrapper = mountInbox()
    store.openInbox()
    await wrapper.vm.$nextTick()
    store.info('Second')
    await wrapper.vm.$nextTick()
    expect(store.unreadCount).toBe(1)
    document.querySelector<HTMLButtonElement>('[data-testid=notification-mark-read]')!.click()
    expect(store.unreadCount).toBe(0)
    document.querySelector<HTMLButtonElement>('.notification-inbox__list [data-testid=atlas-feedback-close]')!.click()
    expect(store.items.map(item => item.title)).toEqual(['First'])
    wrapper.unmount()
  })
})
