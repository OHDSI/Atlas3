import { mount } from '@vue/test-utils'
import { expect, it } from 'vitest'
import AtlasEmptyState from '@/components/ui/AtlasEmptyState.vue'

it.each(['light', 'dark'])('inherits %s colors and exposes a named action', theme => {
  const w = mount(AtlasEmptyState, {
    attrs: { class: 'v-theme--' + theme },
    props: { title: 'No cohorts', hint: 'Choose a cohort', inline: true },
    slots: { actions: '<button>Add cohort</button>', icon: '＋' },
  })
  expect(w.get('h3').text()).toBe('No cohorts')
  expect(w.get('p').text()).toBe('Choose a cohort')
  expect(w.get('button').text()).toBe('Add cohort')
  expect(w.get('[aria-hidden]').text()).toBe('＋')
  expect(w.classes()).toContain('atlas-empty--inline')
})

it('omits optional details for a standalone message', () => {
  const w = mount(AtlasEmptyState, { props: { title: 'No data' } })
  expect(w.find('p, button').exists()).toBe(false)
  expect(w.classes()).not.toContain('atlas-empty--inline')
})
