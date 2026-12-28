# Editor actions

Use a primary button for Save, secondary for Run and ghost with danger tone
for Delete. Keep disabled controls visible and explain missing prerequisites.
Use a split button for alternatives to one command, and overflow for unrelated
commands. Supply a localized overflow-label whenever providing an overflow slot.

```vue
<AtlasActionToolbar sticky :overflow-label="moreLabel">
  <template #actions>
    <AtlasSplitButton :label="runLabel" :menu-label="optionsLabel" @click="run">
      <AtlasList><AtlasListItem @click="configure">{{ configureLabel }}</AtlasListItem></AtlasList>
    </AtlasSplitButton>
  </template>
  <template #overflow><AtlasList><AtlasListItem @click="remove">{{ deleteLabel }}</AtlasListItem></AtlasList></template>
</AtlasActionToolbar>
```

Set --atlas-toolbar-offset to clear a fixed header. The toolbar wraps on narrow
screens. AtlasTextField and AtlasSelect accept localized optional-label text.
The required marker takes precedence. Use hint for guidance and error for validation.
