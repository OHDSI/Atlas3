# Editor save status

Use AtlasSaveStatus with a localized label and one of saved, saving, unsaved or failed.
Pass the ISO savedAt and formatted timestamp together. Clear dirty state only after persistence succeeds.

```ts
const { canLeave, showDialog, confirmLeave, cancelLeave } = useLeaveConfirmation(isDirty)
function back() {
  if (canLeave(openList)) openList()
}
```

Bind showDialog to AtlasUnsavedChangesDialog model-value, discard to confirmLeave
and cancel to cancelLeave. Pass translated title, stay-label, discard-label and body.
The callback must resume navigation directly. The host must intercept its own links.
For Vue Router see useUnsavedChangesGuard. All variants use the native browser reload warning.
