# Navigable summaries and sections

Use the existing badge for numbering. Pair a visible label with a semantic tone
such as success or warning in either theme. Keep interactive controls outside
the summary button. Move focus to the destination when jumping within a page.

```vue
<AtlasSummaryCard :title="title" :description="summary" :status="status" @click="goToSection" />
<AtlasCollapsibleSection fixed :badge="1" :title="title" :description="instructions" :state-chip="status">
  <slot />
</AtlasCollapsibleSection>
```

Omit fixed to let users collapse the panel with Enter or Space.
