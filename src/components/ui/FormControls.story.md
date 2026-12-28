# Form controls

Import controls from `@/components/ui` in Atlas or `@ohdsi/atlas-ui` in a plugin. Keep the data, permissions, validation rules and placement in the screen. Define reusable appearances in the UI library.

## Choosing a control

| Control | Use |
| --- | --- |
| `AtlasForm` | Bind validity with `v-model`. A template ref exposes `validate()`, `reset()` and `resetValidation()`. Await validation before saving. |
| `AtlasInlineField` | Edit a title, heading or subtitle using `:value` and the native `input` event. Supply an accessible name. Use `solid` for a solid underline and `multiline` to grow with the content. |
| `AtlasDatePicker` | Bind a `Date` or `undefined`. Set `label` for the field, `title` for the calendar and `locale` for display. Enter or Space opens the picker. Clearing emits `undefined`. |
| `AtlasFileInput` | Use `v-model` for a visible file field. For a separate import button, set `hidden`, call `click()` on the template ref and handle the native `change` event. |
| `AtlasCombobox` | Offer suggestions while allowing new values. Convert numeric text to a domain value in the caller. |
| `AtlasSlider` | Set the range with `min`, `max` and `step`. Use the thumb label slot for custom formatting. |
| `AtlasColorPicker` | Bind the color and optionally provide a palette through `swatches`. |
| `AtlasButtonToggle` | Group selectable buttons with `v-model`. The optional `chrome` values are `pill`, `tonal` and `subtle`. |
| `AtlasButtonGroup` | Group adjacent actions such as Copy and Export. |
| `AtlasChipGroup` | Group selectable chips with `v-model`. |

## Shared styling

Use the field's `chrome` prop for a single control. For a container with multiple nested controls, apply one shared class to the container.

| Class | Appearance |
| --- | --- |
| `atlas-form-rail` | Compact labels and inputs in a design panel |
| `atlas-form-inspector` | Smaller field and selection labels |
| `atlas-form-compact` | Compact inputs in criteria rows |
| `atlas-form-flags` | Single-line checkbox labels in horizontal groups |
