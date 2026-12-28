import { globSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// ESLint checks templates. Also protect scoped CSS and PascalCase aliases.
const screens = globSync('src/**/*.vue', {
  exclude: ['src/components/ui/**', 'src/**/*.story.vue'],
})

describe('Atlas form controls', () => {
  it('keeps Vuetify form internals inside the UI library', () => {
    const violations: string[] = []
    for (const path of screens) {
      const source = readFileSync(path, 'utf8')
      const styles = source.match(/<style\b[^>]*>[\s\S]*?<\/style>/g) ?? []
      for (const style of styles) {
        if (/\.v-(?:field|input|text-field|select|selection-control|switch|checkbox|autocomplete|combobox|date-picker|color-picker|file-input|slider|btn-toggle|btn-group|chip-group)\b|\.v-(?:field|input|select|switch|selection-control)__/.test(style)) {
          violations.push(path)
        }
      }
      if (/<V(?:Form|TextField|Textarea|Select|Autocomplete|Radio|RadioGroup|Switch|Checkbox|CheckboxBtn|Combobox|DatePicker|ColorPicker|FileInput|Slider|BtnToggle|BtnGroup|ChipGroup)\b/.test(source)) {
        violations.push(path)
      }
    }
    expect(violations).toEqual([])
  })
})
