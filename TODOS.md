# TODOS

## Branded buyer course sheet (fast-follow to the PDF export)

- **What:** Add optional branding (partner/company logo, brand colors, footer/letterhead) to
  the buyer-facing course sheet PDF.
- **Why:** v1 ships a plain, correct sheet (premise 3: content correctness before polish). A
  branded sheet is what makes the artifact feel on-brand when a rep emails it to a corporate
  buyer.
- **Pros:** Higher-quality customer-facing artifact; likely the first thing sales/marketing
  asks for once the plain version is in use.
- **Cons:** Needs brand assets and probably an approval cycle; pure polish, no new capability.
- **Context:** v1 uses a client-side print-view (`courses/:pkid/sheet` + `@media print` CSS)
  rendered via `window.print()` — see the design doc at
  `~/.gstack/projects/cms/Admin-nogit-design-20260716-114132.md`. Because the sheet is HTML/CSS,
  branding is a stylesheet + a logo asset, not a code rewrite. Start in the print stylesheet and
  the `course-sheet` component.
- **Depends on / blocked by:** v1 PDF export shipped first.

## Batch / catalog course export

- **What:** Select multiple courses and export one multi-page catalog PDF.
- **Why:** Marketing (a different user than the per-course sales rep) may want to assemble a
  catalog rather than export courses one at a time.
- **Pros:** Serves a real second use case; reuses the per-course sheet layout.
- **Cons:** Meaningfully bigger build (selection UI, multi-course assembly, pagination across
  courses); different user and workflow than v1.
- **Context:** This is a distinct feature, not an extension of the per-course button. It likely
  wants the server-side rendering path (Approach B headless Chromium, or C QuestPDF — see the
  design doc's "Approaches Considered") rather than per-course browser print, since batch is
  awkward through `window.print()`. Shape it fresh in its own /office-hours if it comes up.
- **Depends on / blocked by:** v1 PDF export; ideally validated demand from marketing first.
