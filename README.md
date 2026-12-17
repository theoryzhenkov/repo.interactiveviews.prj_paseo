# Interactive Views (`interactiveviews`)

Lightweight, schema-validated inline interactive UI plugin for [Paseo](https://paseo.sh) (`>=0.21.5`).

Agents emit strict JSON inside ```` ```iview ```` fences (or sandboxed HTML inside ```` ```iview-html ```` fences). Views render natively across desktop, web, and mobile using Paseo's theme tokens, and interactive cards can either **Send** structured replies directly or drop them **To composer** for editing.

## Included Views

- **`choices`** — single/multi option cards with recommended badges + inline "Other" box
- **`form`** — multi-question forms (choice pills, multi-select, toggles, text inputs)
- **`review`** — unified approve / skip / per-item comment workflow for plans, findings, and checklists
- **`gallery`** — inline viewer & optional picker for local images (PNG, JPG, WebP, GIF, SVG) with click-to-zoom modal
- **`table`** — horizontally scrollable tables with status badges and optional row selection
- **`tabs`** — progressive disclosure mixing native Markdown and nested views
- **`draft`** — previewable, editable, copyable, approvable text blocks
- **`secret`** — blind secret submission: masked fields sent directly to the local daemon via `env`/`stdin` for a user-approved command, with redacted output (secrets never enter chat or LLM context)
- **`metrics`**, **`kv`**, **`callout`**, **`markdown`**, **`card`** — composable display blocks
- **```` ```iview-html ````** — sandboxed HTML/SVG/Canvas frames via Paseo's `HtmlFrame` with `postMessage` bridge (`{ type: "send" | "draft", text }`)

## Install & Develop

```bash
# Install locally from this checkout
npm install
paseo plugin install /path/to/repo.interactiveviews.prj_paseo

# After edits
npm run typecheck
paseo plugin reload interactiveviews
```

Run `/iview-demo` inside any Paseo agent chat to insert a live showcase.
