# Empty results and lists

Use AtlasEmptyState for an empty results panel. Add inline for a compact list.
Supply translated copy and explain any missing prerequisites in the hint.
Omit actions when the user cannot proceed. Icons are decorative.

```vue
<AtlasEmptyState inline :title="title" :hint="hint">
  <template #actions>
    <AtlasButton @click="add">{{ addLabel }}</AtlasButton>
  </template>
</AtlasEmptyState>
```
