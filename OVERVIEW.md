# Interactive Views

Lightweight, schema-validated inline interactive UI for Paseo agents.

Agents emit plain JSON inside ```` ```iview ```` fences (or sandboxed HTML inside ```` ```iview-html ```` fences). Views render natively across desktop, web, and mobile using Paseo's theme tokens, and interactive cards can either send structured replies directly or drop them into the composer for editing.

## Included views

- `choices` — quick decision buttons with optional multi-select and free-form "Other" input
- `form` — multi-question forms (single choice, multi-select, toggle, text)
- `review` — approve/skip/comment on plans, findings, or checklists item-by-item
- `gallery` — inline viewer & optional picker for local images (PNG, JPG, WebP, GIF, SVG) with click-to-zoom
- `table` — horizontally scrollable tables with status badges and optional row picking
- `tabs` — progressive disclosure mixing native Markdown and nested views
- `draft` — approvable/copyable text with edit toggle
- `secret` — blind secret submission: masked inputs sent straight to the daemon via env/stdin for a user-approved command, with redacted output (secrets never touch chat or LLM context)
- `metrics`, `kv`, `callout`, `markdown`, `card` — composable display primitives
- ```` ```iview-html ```` — sandboxed HTML/SVG/Canvas frames via Paseo's `HtmlFrame`

Run `/iview-demo` in any agent chat to render a live showcase.
