import DOMPurify from 'dompurify'

// Kept apart from ./html so that code shipped in @ohdsi/atlas-ui, which only
// needs escapeHtml, does not pull DOMPurify into the library bundle.

/**
 * Sanitize an HTML fragment before it is bound with `v-html`.
 *
 * Server-rendered HTML such as WebAPI's cohort print-friendly output embeds
 * user-authored text (cohort / concept set names, descriptions) and is not
 * guaranteed to be escaped, so it must not be trusted as markup. Scripts,
 * event handlers, `javascript:` URLs and similar are stripped; ordinary
 * formatting (headings, lists, tables, links) is kept.
 */
export function sanitizeHtml(html: string): string {
  return DOMPurify.sanitize(html, { USE_PROFILES: { html: true } })
}
