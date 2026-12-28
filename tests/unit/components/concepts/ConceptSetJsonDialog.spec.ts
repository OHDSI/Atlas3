import { describe, expect, it, vi } from 'vitest'
import { logger } from '@/utils/logger'
import { mount } from '@vue/test-utils'
import { createVuetify } from 'vuetify'
import * as components from 'vuetify/components'
import * as directives from 'vuetify/directives'
import ConceptSetJsonDialog from '@/components/concepts/ConceptSetJsonDialog.vue'

vi.mock('@/composables/useI18n', async () => {
  const { mockUseI18n } = await import('../../../helpers/i18n-mock')
  return mockUseI18n
})

const vuetify = createVuetify({ components, directives })
const expression = JSON.stringify({
  items: [{
    concept: {
      CONCEPT_ID: 313217,
      CONCEPT_NAME: 'Atrial fibrillation',
      CONCEPT_CODE: '49436004',
      DOMAIN_ID: 'Condition',
      VOCABULARY_ID: 'SNOMED',
      CONCEPT_CLASS_ID: 'Clinical Finding',
      STANDARD_CONCEPT: 'S',
      INVALID_REASON: null,
    },
    isExcluded: false,
    includeDescendants: true,
    includeMapped: false,
  }],
}, null, 2)

function mountDialog(props: Record<string, unknown> = {}) {
  return mount(ConceptSetJsonDialog, {
    props: {
      modelValue: true,
      json: expression,
      filename: 'concept-set.json',
      ...props,
    },
    global: {
      plugins: [vuetify],
      stubs: {
        AtlasDialog: {
          name: 'AtlasDialog',
          props: ['modelValue'],
          template: '<div v-if="modelValue"><slot /><slot name="actions" /></div>',
        },
      },
    },
  })
}

describe('ConceptSetJsonDialog', () => {
  it('applies the parsed expression items only after the user confirms', async () => {
    const wrapper = mountDialog()

    await wrapper.get('[data-testid="concept-set-json-apply"]').trigger('click')

    expect(wrapper.emitted('apply')).toEqual([[[
      expect.objectContaining({
        conceptId: 313217,
        includeDescendants: true,
      }),
    ]]])
  })

  it('prevents malformed JSON from being applied', async () => {
    const wrapper = mountDialog()

    // Click before the button re-renders to verify the handler checks the latest draft.
    const apply = wrapper.getComponent('[data-testid="concept-set-json-apply"]')
    const changed = wrapper.get('textarea').setValue('{ invalid')
    await Promise.all([changed, apply.trigger('click')])
    expect(apply.props('disabled')).toBe(true)
    expect(wrapper.find('[data-testid="concept-set-json-error"]').exists()).toBe(true)
    expect(wrapper.emitted('apply')).toBeFalsy()
  })

  it('prevents changes while previewing a historical version', async () => {
    const wrapper = mountDialog({ canApply: false })

    expect(wrapper.getComponent('[data-testid="concept-set-json-apply"]').props('disabled')).toBe(true)
    await wrapper.get('[data-testid="concept-set-json-apply"]').trigger('click')
    expect(wrapper.emitted('apply')).toBeFalsy()
  })

  it('copies the edited JSON expression to the clipboard', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.assign(navigator, { clipboard: { writeText } })
    const wrapper = mountDialog()
    const edited = expression.replace('Atrial fibrillation', 'Edited expression')

    await wrapper.find('textarea').setValue(edited)
    await wrapper.get('[data-testid="concept-set-json-copy"]').trigger('click')

    expect(writeText).toHaveBeenCalledWith(edited)
  })
  it.each(['close', 'update:modelValue'])('dismisses on the dialog %s event', async event => {
    const wrapper = mountDialog()
    const dialog = wrapper.getComponent({ name: 'AtlasDialog' })
    dialog.vm.$emit(event, false)
    expect(wrapper.emitted('update:modelValue')).toEqual([[false]])
    expect(wrapper.emitted('apply')).toBeUndefined()
  })

  it('discards abandoned edits on cancel and reloads the expression on reopen', async () => {
    const wrapper = mountDialog()
    await wrapper.get('textarea').setValue(' ')
    expect(wrapper.find('[data-testid="concept-set-json-error"]').exists()).toBe(false)
    const cancel = wrapper.findAll('button').find(button => button.text() === 'Cancel')
    await cancel!.trigger('click')
    expect(wrapper.emitted('update:modelValue')).toEqual([[false]])
    expect(wrapper.emitted('apply')).toBeUndefined()
    await wrapper.setProps({ modelValue: false })
    await wrapper.setProps({ modelValue: true })
    expect(wrapper.get('textarea').element.value).toBe(expression)
  })

  it('downloads the edited draft under the supplied filename and releases the URL', async () => {
    const createObjectURL = vi.fn((_blob: Blob) => 'blob:concept-set')
    const revokeObjectURL = vi.fn()
    vi.stubGlobal('URL', class extends URL {
      static createObjectURL = createObjectURL
      static revokeObjectURL = revokeObjectURL
    })
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    try {
      const wrapper = mountDialog()
      const draft = '{"items":[]}'
      await wrapper.get('textarea').setValue(draft)
      await wrapper.get('[data-testid="concept-set-json-download"]').trigger('click')
      expect(click.mock.contexts[0]).toMatchObject({ download: 'concept-set.json', href: 'blob:concept-set' })
      const blob = createObjectURL.mock.calls[0]![0]
      expect(blob.type).toBe('application/json')
      const reader = new FileReader()
      reader.readAsText(blob)
      await vi.waitFor(() => expect(reader.result).toBe(draft))
      expect(revokeObjectURL).toHaveBeenCalledWith('blob:concept-set')
    } finally {
      click.mockRestore()
      vi.unstubAllGlobals()
    }
  })

  it('logs a clipboard rejection without showing a success label', async () => {
    const error = new Error('denied')
    Object.assign(navigator, { clipboard: { writeText: vi.fn().mockRejectedValue(error) } })
    const log = vi.spyOn(logger, 'error').mockImplementation(() => {})
    try {
      const wrapper = mountDialog()
      const copy = wrapper.get('[data-testid="concept-set-json-copy"]')
      await copy.trigger('click')
      expect(log).toHaveBeenCalledWith('ConceptSetJsonDialog', 'Clipboard copy failed', error)
      expect(copy.text()).toBe('Copy')
    } finally {
      log.mockRestore()
    }
  })

  it('restores the copy label after two seconds', async () => {
    Object.assign(navigator, { clipboard: { writeText: vi.fn().mockResolvedValue(undefined) } })
    const wrapper = mountDialog()
    await wrapper.vm.$nextTick()
    const copy = wrapper.get('[data-testid="concept-set-json-copy"]')
    const label = copy.text()
    vi.useFakeTimers()
    try {
      await copy.trigger('click')
      await vi.advanceTimersByTimeAsync(0)
      expect(copy.text()).not.toBe(label)
      await vi.advanceTimersByTimeAsync(2000)
      expect(copy.text()).toBe(label)
    } finally {
      vi.useRealTimers()
    }
  })
})
