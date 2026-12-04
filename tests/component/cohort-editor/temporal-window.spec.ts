/**
 * Temporal-window behaviour, re-homed from the deleted
 * tests/component/cohort-builder/TemporalWindowEditor.spec.ts (and the
 * EndWindowEditor spec beside it) onto cohort-editor/criteria/Window.vue,
 * criteria/window-utils.ts and the window menu in criteria/CorelatedCriteria.vue.
 *
 * The preset cases started life as `it.fails` markers for thread T17 — quick
 * presets that produced windows contradicting the label the user picked. The
 * presets were repaired, so they now assert the fixed behaviour directly.
 */
import { describe, it, expect, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createVuetify } from 'vuetify'
import * as components from 'vuetify/components'
import * as directives from 'vuetify/directives'
import WindowEditor from '@/components/circe/criteria/Window.vue'
import CorelatedCriteria from '@/components/circe/criteria/CorelatedCriteria.vue'
import {
  cloneWindow,
  createDefaultWindow,
  formatWindowExpression,
  getWindowPresetOptions,
} from '@/components/circe/criteria/window-utils'
import type {
  CorelatedCriteria as CorelatedCriteriaModel,
  Window as WindowModel,
} from '@/models/circe-types'
import { InlineAtlasMenuStub } from '../../helpers/component-wrapper'
import { tr } from '../../helpers/i18n-mock'

const vuetify = createVuetify({ components, directives })

function mountWindow(window: WindowModel) {
  return mount(WindowEditor, {
    global: { plugins: [vuetify, createPinia()], stubs: { AtlasMenu: InlineAtlasMenuStub } },
    props: { window },
  })
}

// Chip order in the template: event anchor, start days, start direction,
// end days, end direction, index anchor.
const CHIP = { eventAnchor: 0, startDays: 1, startDirection: 2, endDays: 3, endDirection: 4, indexAnchor: 5 }

function chips(wrapper: ReturnType<typeof mountWindow>) {
  return wrapper.findAll('.window-editor__chip')
}

function findPreset(labelPrefix: string) {
  const preset = getWindowPresetOptions().find(option => option.label.startsWith(labelPrefix))
  expect(preset, `no window preset labelled "${labelPrefix}"`).toBeDefined()
  return preset!
}

function presetNamed(labelPrefix: string) {
  return findPreset(labelPrefix).value
}

describe('window defaults and cloning', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('opens a new window unbounded in both directions', () => {
    expect(createDefaultWindow()).toEqual({
      Start: { Days: null, Coeff: -1 },
      End: { Days: null, Coeff: 1 },
      UseIndexEnd: false,
      UseEventEnd: false,
    })
  })

  it('clones a window deeply so editing the copy leaves the original alone', () => {
    const source: WindowModel = { Start: { Days: 30, Coeff: -1 }, End: { Days: 0, Coeff: 1 }, UseIndexEnd: true, UseEventEnd: false }
    const copy = cloneWindow(source)

    copy.Start!.Days = 90
    copy.UseIndexEnd = false

    expect(source.Start!.Days).toBe(30)
    expect(source.UseIndexEnd).toBe(true)
  })

  it('fills in the missing half of a partial window with its own default direction', () => {
    expect(cloneWindow({ Start: { Days: 7, Coeff: -1 } })).toEqual({
      Start: { Days: 7, Coeff: -1 },
      End: { Days: null, Coeff: 1 },
      UseIndexEnd: false,
      UseEventEnd: false,
    })
  })
})

describe('window summaries', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('says so when there is no window at all', () => {
    expect(formatWindowExpression(undefined)).toBe(tr('common.noWindow'))
  })

  it('reads a bounded window back in the order the user set it', () => {
    const summary = formatWindowExpression({
      Start: { Days: 30, Coeff: -1 },
      End: { Days: 1, Coeff: 1 },
      UseIndexEnd: false,
      UseEventEnd: false,
    })

    expect(summary).toBe('event starts between 30 days before and 1 day after index start')
  })

  it('reads an unset day count as all days rather than as zero', () => {
    const summary = formatWindowExpression(createDefaultWindow())

    expect(summary).toBe('event starts between all days before and all days after index start')
  })

  it('names the anchors the window is actually measured from', () => {
    const summary = formatWindowExpression({
      Start: { Days: 0, Coeff: 1 },
      End: { Days: 0, Coeff: 1 },
      UseIndexEnd: true,
      UseEventEnd: true,
    })

    expect(summary).toBe('event ends between 0 days after and 0 days after index end')
  })
})

describe('window presets', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it.each([
    [tr('components.temporalWindowEditor.shortTermBaseline'), 30, -1, 0, 1],
    [tr('components.temporalWindowEditor.mediumTermBaseline'), 180, -1, 0, 1],
    [tr('components.temporalWindowEditor.longTermBaseline'), 365, -1, 0, 1],
  ] as const)('%s looks back the number of days its label promises', (label, startDays, startCoeff, endDays, endCoeff) => {
    const { startWindow, endWindow } = presetNamed(label)

    expect(startWindow.Start).toEqual({ Days: startDays, Coeff: startCoeff })
    expect(startWindow.End).toEqual({ Days: endDays, Coeff: endCoeff })
    expect(endWindow).toBeUndefined()
  })

  it('leaves the look-back unbounded for all time prior to index', () => {
    const { startWindow } = presetNamed(tr('components.temporalWindowEditor.allTimePriorToIndex'))

    expect(startWindow.Start).toEqual({ Days: null, Coeff: -1 })
    expect(startWindow.End).toEqual({ Days: 0, Coeff: 1 })
  })

  // Zero days either side of index, following the same Coeff convention as
  // createDefaultWindow (Start -1, End +1) rather than pinning both ends to the
  // same sign. At Days: 0 the two are equivalent for generation, so the
  // convention is what is asserted here.
  it('pins both ends to the index date for the on-index-date preset', () => {
    const { startWindow, endWindow } = presetNamed(tr('components.temporalWindowEditor.onIndexDate'))

    expect(startWindow.Start).toEqual({ Days: 0, Coeff: -1 })
    expect(startWindow.End).toEqual({ Days: 0, Coeff: 1 })
    expect(endWindow).toBeUndefined()
  })

  it('acute follow-up reaches the 30 days its label promises', () => {
    const { startWindow } = presetNamed(tr('components.temporalWindowEditor.acuteFollowUp'))

    expect(startWindow.Start).toEqual({ Days: 0, Coeff: 1 })
    expect(startWindow.End).toEqual({ Days: 30, Coeff: 1 })
  })

  it('all time after index is unbounded going forward', () => {
    const { startWindow } = presetNamed(tr('components.temporalWindowEditor.allTimeAfterIndex'))

    expect(startWindow.Start).toEqual({ Days: 0, Coeff: 1 })
    expect(startWindow.End).toEqual({ Days: null, Coeff: 1 })
  })

  // Guards the defect the three presets above shared: they were all built as
  // createWindow(0, 'after', 0, 'after'), so the choice the user made was not
  // recoverable from the saved cohort.
  it('differently-labelled presets produce different windows', () => {
    const onIndex = JSON.stringify(presetNamed(tr('components.temporalWindowEditor.onIndexDate')).startWindow)
    const acute = JSON.stringify(presetNamed(tr('components.temporalWindowEditor.acuteFollowUp')).startWindow)
    const allAfter = JSON.stringify(presetNamed(tr('components.temporalWindowEditor.allTimeAfterIndex')).startWindow)

    expect(new Set([onIndex, acute, allAfter]).size).toBe(3)
  })

  it('hands out a fresh window each time so two criteria never share one', () => {
    const first = getWindowPresetOptions()[0]!.value.startWindow
    const second = getWindowPresetOptions()[0]!.value.startWindow

    expect(first).not.toBe(second)
    expect(first.Start).not.toBe(second.Start)
  })
})

describe('Window editor', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('shows an unset day count as all days', () => {
    const wrapper = mountWindow(createDefaultWindow())

    expect(chips(wrapper)[CHIP.startDays]!.text()).toBe(tr('common.allDays'))
    expect(chips(wrapper)[CHIP.endDays]!.text()).toBe(tr('common.allDays'))
  })

  it('singularises a one-day bound', () => {
    const wrapper = mountWindow({ Start: { Days: 1, Coeff: -1 }, End: { Days: 30, Coeff: 1 } })

    expect(chips(wrapper)[CHIP.startDays]!.text()).toBe(`1 ${tr('common.day')}`)
    expect(chips(wrapper)[CHIP.endDays]!.text()).toBe(`30 ${tr('common.days')}`)
  })

  it.each([
    [CHIP.startDirection, -1, tr('options.before')],
    [CHIP.endDirection, 1, tr('options.after')],
  ] as const)('labels the direction from the coefficient', (index, coeff, expected) => {
    const wrapper = mountWindow({ Start: { Days: 0, Coeff: coeff }, End: { Days: 0, Coeff: coeff } })

    expect(chips(wrapper)[index]!.text()).toBe(expected)
  })

  it('flips the start direction between the two coefficients', async () => {
    const window: WindowModel = { Start: { Days: 30, Coeff: 1 }, End: { Days: 0, Coeff: 1 } }
    const wrapper = mountWindow(window)

    await chips(wrapper)[CHIP.startDirection]!.trigger('click')
    expect(window.Start!.Coeff).toBe(-1)

    await chips(wrapper)[CHIP.startDirection]!.trigger('click')
    expect(window.Start!.Coeff).toBe(1)
  })

  it('flips the end direction independently of the start', async () => {
    const window: WindowModel = { Start: { Days: 30, Coeff: -1 }, End: { Days: 0, Coeff: 1 } }
    const wrapper = mountWindow(window)

    await chips(wrapper)[CHIP.endDirection]!.trigger('click')

    expect(window.End!.Coeff).toBe(-1)
    expect(window.Start!.Coeff).toBe(-1)
  })

  it('toggles the event and index anchors onto the window', async () => {
    const window: WindowModel = createDefaultWindow()
    const wrapper = mountWindow(window)

    await chips(wrapper)[CHIP.eventAnchor]!.trigger('click')
    expect(window.UseEventEnd).toBe(true)
    expect(chips(wrapper)[CHIP.eventAnchor]!.text()).toBe(tr('common.eventEnds'))

    await chips(wrapper)[CHIP.indexAnchor]!.trigger('click')
    expect(window.UseIndexEnd).toBe(true)
    expect(chips(wrapper)[CHIP.indexAnchor]!.text()).toBe(tr('common.indexEnds'))
  })

  it('writes a typed day count into the window as a number', async () => {
    const window: WindowModel = createDefaultWindow()
    const wrapper = mountWindow(window)
    const inputs = wrapper.findAll('input[type="number"]')

    await inputs[0]!.setValue('45')
    await inputs[1]!.setValue('90')

    expect(window.Start!.Days).toBe(45)
    expect(window.End!.Days).toBe(90)
  })

  it('clears a day count back to all time rather than to zero', async () => {
    const window: WindowModel = { Start: { Days: 30, Coeff: -1 }, End: { Days: 30, Coeff: 1 } }
    const wrapper = mountWindow(window)

    await wrapper.findAll('input[type="number"]')[0]!.setValue('')

    expect(window.Start!.Days).toBeNull()
    expect(chips(wrapper)[CHIP.startDays]!.text()).toBe(tr('common.allDays'))
  })

  it('clears a day count by clicking the chip\'s clear icon', async () => {
    const window: WindowModel = { Start: { Days: 30, Coeff: -1 }, End: { Days: 30, Coeff: 1 } }
    const wrapper = mountWindow(window)

    await wrapper.findAll('.window-editor__clear-icon')[0]!.trigger('click')

    expect(window.Start!.Days).toBeNull()
  })

  it('offers no clear affordance when there is nothing to clear', () => {
    const wrapper = mountWindow(createDefaultWindow())

    expect(wrapper.findAll('.window-editor__clear-icon')).toHaveLength(0)
  })

  // `windowDirection` reads a missing endpoint as "after" (any Coeff that is not
  // -1 is treated as 1) while `ensureEndpoint` materialises a missing Start with
  // Coeff -1. A window that arrives with no Start therefore shows "After" on the
  // chip but records "before" the moment the user types a day count into it.
  // Not one of the numbered review threads; surfaced by this port.
  it.fails('agrees with itself about the direction of an endpoint it had to create', async () => {
    const window: WindowModel = {}
    const wrapper = mountWindow(window)

    expect(chips(wrapper)[CHIP.startDirection]!.text()).toBe(tr('options.after'))

    await wrapper.findAll('input[type="number"]')[0]!.setValue('45')

    expect(window.Start).toEqual({ Days: 45, Coeff: 1 })
  })
})

describe('CorelatedCriteria window menu', () => {
  beforeEach(() => setActivePinia(createPinia()))

  const RendererStub = { name: 'CriteriaRendererStub', template: '<div />' }

  function mountCriteria(criteria: CorelatedCriteriaModel) {
    return mount(CorelatedCriteria, {
      global: {
        plugins: [vuetify, createPinia()],
        stubs: { AtlasMenu: InlineAtlasMenuStub, CriteriaRenderer: RendererStub },
      },
      props: { criteria, conceptSets: [] },
    })
  }

  it('gives a criteria with no window an unbounded default one', () => {
    const criteria: CorelatedCriteriaModel = { Criteria: { ConditionOccurrence: {} } }
    mountCriteria(criteria)

    expect(criteria.StartWindow).toEqual(createDefaultWindow())
    expect(criteria.EndWindow).toBeUndefined()
  })

  it('summarises the start window on the chip', () => {
    const criteria: CorelatedCriteriaModel = {
      Criteria: { ConditionOccurrence: {} },
      StartWindow: { Start: { Days: 30, Coeff: -1 }, End: { Days: 0, Coeff: 1 } },
    }
    const wrapper = mountCriteria(criteria)

    expect(wrapper.find('.corelated-criteria-editor__window-chip').text())
      .toBe('event starts between 30 days before and 0 days after index start')
  })

  it('summarises both windows on the chip once there are two', () => {
    const criteria: CorelatedCriteriaModel = {
      Criteria: { ConditionOccurrence: {} },
      StartWindow: { Start: { Days: 30, Coeff: -1 }, End: { Days: 0, Coeff: 1 } },
      EndWindow: { Start: { Days: 0, Coeff: 1 }, End: { Days: 90, Coeff: 1 } },
    }
    const wrapper = mountCriteria(criteria)

    expect(wrapper.find('.corelated-criteria-editor__window-chip').text()).toBe(
      'event starts between 30 days before and 0 days after index start '
      + 'and event starts between 0 days after and 90 days after index start'
    )
  })

  it('adds and then removes the second window without touching the first', async () => {
    const startWindow: WindowModel = { Start: { Days: 30, Coeff: -1 }, End: { Days: 0, Coeff: 1 } }
    const criteria: CorelatedCriteriaModel = { Criteria: { ConditionOccurrence: {} }, StartWindow: startWindow }
    const wrapper = mountCriteria(criteria)

    const addWindow = wrapper.findAll('button').find(button => button.text() === tr('components.eventCard.addTemporalWindow'))
    expect(addWindow).toBeDefined()
    await addWindow!.trigger('click')

    expect(criteria.EndWindow).toEqual(createDefaultWindow())
    expect(wrapper.findAllComponents(WindowEditor)).toHaveLength(2)

    const removeWindow = wrapper.findAllComponents(WindowEditor)[1]!.find('button')
    await removeWindow.trigger('click')

    expect(criteria.EndWindow).toBeUndefined()
    expect(criteria.StartWindow).toBe(startWindow)
  })

  it('replaces the start window when a preset is picked', async () => {
    const criteria: CorelatedCriteriaModel = {
      Criteria: { ConditionOccurrence: {} },
      StartWindow: createDefaultWindow(),
    }
    const wrapper = mountCriteria(criteria)

    wrapper.findAllComponents({ name: 'AtlasSelect' })[0]!.vm.$emit('update:modelValue', findPreset(tr('components.temporalWindowEditor.longTermBaseline')).value)
    await wrapper.vm.$nextTick()

    expect(criteria.StartWindow).toEqual({
      Start: { Days: 365, Coeff: -1 },
      End: { Days: 0, Coeff: 1 },
      UseIndexEnd: false,
      UseEventEnd: false,
    })
  })

  it('drops a stale end window when the chosen preset does not have one', async () => {
    const criteria: CorelatedCriteriaModel = {
      Criteria: { ConditionOccurrence: {} },
      StartWindow: createDefaultWindow(),
      EndWindow: createDefaultWindow(),
    }
    const wrapper = mountCriteria(criteria)

    wrapper.findAllComponents({ name: 'AtlasSelect' })[0]!.vm.$emit('update:modelValue', findPreset(tr('components.temporalWindowEditor.shortTermBaseline')).value)
    await wrapper.vm.$nextTick()

    expect(criteria.EndWindow).toBeUndefined()
  })

  it('brings an end window with it when the chosen preset has one', async () => {
    const criteria: CorelatedCriteriaModel = {
      Criteria: { ConditionOccurrence: {} },
      StartWindow: createDefaultWindow(),
    }
    const wrapper = mountCriteria(criteria)

    wrapper.findAllComponents({ name: 'AtlasSelect' })[0]!.vm.$emit('update:modelValue', findPreset(tr('components.temporalWindowEditor.eventOverlapsIndexPeriod')).value)
    await wrapper.vm.$nextTick()

    expect(criteria.EndWindow).toEqual({
      Start: { Days: null, Coeff: -1 },
      End: { Days: 0, Coeff: 1 },
      UseIndexEnd: true,
      UseEventEnd: false,
    })
  })

  it('sets both windows around the index start date for the overlaps index date preset', async () => {
    const criteria: CorelatedCriteriaModel = {
      Criteria: { ConditionOccurrence: {} },
      StartWindow: createDefaultWindow(),
    }
    const wrapper = mountCriteria(criteria)

    wrapper.findAllComponents({ name: 'AtlasSelect' })[0]!.vm.$emit('update:modelValue', findPreset(tr('components.temporalWindowEditor.eventOverlapsIndexDate')).value)
    await wrapper.vm.$nextTick()

    expect(criteria.StartWindow).toEqual({
      Start: { Days: null, Coeff: -1 },
      End: { Days: 0, Coeff: -1 },
      UseIndexEnd: false,
      UseEventEnd: false,
    })
    expect(criteria.EndWindow).toEqual({
      Start: { Days: 0, Coeff: 1 },
      End: { Days: null, Coeff: 1 },
      UseIndexEnd: false,
      UseEventEnd: true,
    })
  })

  it('ignores a cleared preset selection instead of wiping the window', async () => {
    const startWindow = { Start: { Days: 30, Coeff: -1 }, End: { Days: 0, Coeff: 1 }, UseIndexEnd: false, UseEventEnd: false }
    const criteria: CorelatedCriteriaModel = { Criteria: { ConditionOccurrence: {} }, StartWindow: startWindow }
    const wrapper = mountCriteria(criteria)

    wrapper.findAllComponents({ name: 'AtlasSelect' })[0]!.vm.$emit('update:modelValue', null)
    await wrapper.vm.$nextTick()

    expect(criteria.StartWindow).toEqual(startWindow)
  })
})

