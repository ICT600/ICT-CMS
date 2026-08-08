# Architecture

How the pieces of this CMS fit together, and why.

> Sections marked **(planned)** are not built yet. They are documented here
> because earlier decisions were made to accommodate them.

---

## The central idea

A page is **structured data**, not HTML.

```
PostgreSQL
    ↓  Page.content (JSON)
Structured page tree
    ↓
Component renderer
    ↓
React components
    ↓
Editor canvas  +  Public website
```

Everything else follows from this. Because a page is data:

- The **visual editor** can select and modify one component without touching
  the rest of the page.
- The **AI** can be given a component's current props and asked to return new
  ones, which we validate before saving.
- The **renderer** is shared, so the editor preview and the live site cannot
  drift apart.

If pages were stored as HTML, the only thing AI could do is replace the whole
blob, and we would have no way to check what it changed.

### Page JSON shape

```json
{
  "type": "page",
  "children": [
    {
      "id": "hero-1",
      "type": "hero",
      "props": {
        "heading": "AI-Powered Logistics",
        "description": "Modern logistics automation.",
        "buttonText": "Get Started",
        "buttonUrl": "/contact"
      }
    }
  ]
}
```

Every component has a stable `id`. That is what makes "update component
`hero-1`" a meaningful, checkable instruction.

---

## Stack

| Layer     | Choice                     | Why                                                       |
| --------- | -------------------------- | --------------------------------------------------------- |
| Framework | Next.js 16 (App Router)    | Server Components read the database with no API layer      |
| UI        | React 19 + Tailwind CSS 4  | Component model matches the page-tree model                |
| Language  | TypeScript                 | Page/component schemas are checked at compile time         |
| Database  | PostgreSQL 18              | Native `jsonb` column for page trees                       |
| ORM       | Prisma 7                   | One schema file generates both tables and TypeScript types |

---

## Directory layout

```
prisma/
  schema.prisma        Database schema — single source of truth
  migrations/          Generated SQL history

scripts/
  test-db.ts           Connection verification
  seed.ts              Demo project

src/
  app/
    layout.tsx         Root layout (fonts, metadata)
    page.tsx           Public home (placeholder)
    admin/
      layout.tsx       Admin shell — sidebar + topbar
      error.tsx        Admin error boundary
      page.tsx         Dashboard
      pages/  media/  ai/  settings/
  components/
    admin/             Shell pieces (sidebar, topbar, nav config)
    ui/                Shared primitives (Card, StatCard, Icon…)
  lib/
    db.ts              Shared Prisma client — SERVER ONLY
    project.ts         Project lookup + dashboard stats
  generated/prisma/    Prisma's generated client (git-ignored)
```

---

## Backend

### Database access

`src/lib/db.ts` exports a single shared `PrismaClient`. Two things matter:

**Driver adapter.** Prisma 7 removed the bundled query engine. The client is
constructed with `PrismaPg`, a real PostgreSQL driver. Constructing
`new PrismaClient()` without one throws at startup.

**Singleton.** Each client opens its own connection pool. Next.js re-evaluates
modules on every hot reload in development, so a new client per reload would
exhaust PostgreSQL's connection limit. The instance is cached on `globalThis`,
which survives reloads.

Always `import { db } from "@/lib/db"`. Never construct a client elsewhere.

### Data models

| Model     | Purpose                                                        |
| --------- | -------------------------------------------------------------- |
| `User`    | Authentication (minimal for the MVP)                            |
| `Project` | The website being managed. One per installation.                |
| `Page`    | Title, slug, status, and the structured `content` JSON          |
| `Media`   | Metadata for uploaded files; the files live in `public/uploads` |

`Page` is unique on `(projectId, slug)` — two pages in a project cannot share a
URL. Deleting a project cascades to its pages and media.

---

## Frontend

### Server and Client Components

App Router components are **Server Components** by default. They can be `async`
and await the database directly:

```tsx
export default async function AdminDashboardPage() {
  const project = await getCurrentProject();
  // ...
}
```

No API route, no `fetch`, no loading state. The server runs the query and sends
finished HTML. This is why importing `db` in a page is safe — that code never
reaches the browser.

A component only opts into `"use client"` when it needs browser APIs: state,
effects, event handlers, or hooks like `usePathname`. Today the sidebar is the
only one, because it highlights the active link.

The rule that keeps this safe: **never import `src/lib/db.ts` from a file with
`"use client"`.** That would pull database credentials into the browser bundle.

### Dynamic rendering

`src/app/admin/layout.tsx` exports `dynamic = "force-dynamic"`, which applies to
every route beneath it.

Without it, Next.js would render admin pages once at build time and serve that
snapshot forever — the dashboard would show whatever the database held during
`npm run build`. Admin screens must always read live data.

The public site will do the opposite: cache aggressively, and invalidate when a
page is saved.

### Mutations: Server Actions

Writes go through **Server Actions** — functions marked `"use server"` that run
on the server even when called from browser code. React handles the network
call, so there is no API route to write and no `fetch` to hand-roll.

```
<form action={createPageAction}>
        ↓  React POSTs the form data
Server Action runs on the server
        ↓
Validate  →  Prisma  →  revalidatePath  →  redirect
```

`src/app/admin/pages/actions.ts` holds the page mutations. Three rules apply to
every action in the project:

**Validate every input.** Actions are reachable by any POST request, not only
through our own forms. Nothing from `FormData` is trusted.

**Bind identifiers server-side.** The edit form uses
`updatePageAction.bind(null, page.id)` rather than a hidden `id` input, so the
target record cannot be swapped by editing the DOM.

**Return errors, don't throw them.** Actions return a `PageFormState` describing
what failed and echo back what the user typed. `useActionState` in the form
renders it inline. Throwing would trip the error boundary and lose their work.

`redirect()` throws a control-flow signal that Next.js catches, so it must be
called *outside* any `try/catch` around the database call — otherwise our own
`catch` swallows it and the redirect silently never happens.

### Error handling

`src/app/admin/error.tsx` is the admin error boundary. If any admin page throws
— most often because PostgreSQL is unreachable — the user gets an actionable
card with the failing message and the commands to diagnose it, rather than a
blank screen.

---

## AI (planned)

AI will operate the CMS through **controlled tools**, never raw database access
and never raw HTML.

```
User prompt
    ↓
Server-side AI client        ← API key lives here, and only here
    ↓
Structured tool request      e.g. { action: "update_component", ... }
    ↓
Validation                   Does this component exist? Are the props legal?
    ↓
Application logic
    ↓
Database
```

Planned tools: `createPage`, `updatePage`, `addComponent`, `updateComponent`,
`deleteComponent`, `moveComponent`, `generateContent`.

Three rules that will not be relaxed:

1. **The API key never reaches the browser.** No `NEXT_PUBLIC_` prefix. The
   browser calls our API route; our server calls the provider.
2. **Every AI response is validated before it is applied.** A malformed or
   hostile response is rejected, not stored.
3. **AI never executes arbitrary code or SQL.** It requests named operations
   with typed arguments; our code decides whether to carry them out.

Context sent to the model is scoped deliberately — project name and
description, the current page structure, and the selected component. Not the
whole database.

---

## Components and the renderer

### One definition, three consumers

`src/lib/blocks/schema.ts` is pure data — no React, no database. Each component
declares its fields and its defaults once, and three very different consumers
read from it:

| Consumer | Uses the definition to… |
| -------- | ----------------------- |
| Renderer | know what props a component takes |
| Editor   | build the properties panel automatically (Phase 6) |
| AI       | know what it is allowed to produce (Phase 7) |

Adding a component means adding a definition plus a React component. The editor
and the AI pick it up with no further work — and because the definitions are
the *only* thing accepted, the AI cannot invent props that were never declared.

Definitions are deliberately kept in a React-free file so server-side AI
validation can import them without pulling in the component tree.

### The block library

`hero`, `heading`, `text`, `button`, `image`, `features`, `stats`,
`testimonials`, `cta` — nine section-level blocks, each rendering its own
`<section>`.

Every block shares three style props: `background` (white / neutral / dark /
accent), `paddingY`, and `align`. `src/components/blocks/section.tsx` maps those
tokens to classes and inverts button colours on dark backgrounds.

> **Container and Section as insertable, nestable blocks are deferred.** The
> page tree is flat for now. `ComponentNode.children` and the renderer already
> handle nesting, so adding them later will not require reshaping stored pages.

Tailwind scans source files for complete class names, so style tokens map to
full literal class strings in lookup tables. Interpolating — `` `py-${size}` ``
— compiles to nothing, because the class never appears literally in the source.

### Repair, never throw

`src/lib/blocks/document.ts` treats every input as untrusted `unknown`. The
stored JSON may have been written by an older version of this app, hand-edited,
or — from Phase 7 — produced by a language model.

```
Stored JSON / AI output
        ↓
parsePageDocument      unknown types dropped, duplicate ids re-issued
        ↓
normalizeProps         per field: coerce, or fall back to the default
        ↓                          undeclared keys discarded
PageRenderer
```

One malformed component must never blank a whole page. `npm run test:blocks`
covers this: wrong types, invented component types, junk array entries,
oversized item lists, duplicate ids, and structurally invalid documents.

`normalizeProps` is the single choke point where dynamic data becomes typed
props. It is what makes AI-generated pages safe to render in Phase 7.

### One renderer, two surfaces

`src/components/renderer.tsx` maps a `PageDocument` to React. The same renderer
serves the preview and will serve the public site — two renderers would
eventually disagree, and the preview would stop matching what visitors see.

Blocks are plain presentational components with no hooks or state, so they
render on the server for the public site and in the browser for the editor
canvas without modification.

The renderer's unknown-type fallback guards a real failure mode: a definition
added to `schema.ts` without a matching entry in `registry.tsx`. It renders a
visible placeholder rather than crashing.

### Preview

`/preview/[id]` sits outside `/admin` so no sidebar or topbar is in the layout —
what you see is the page itself. Phase 9 turns its slim top bar into the
desktop/tablet/mobile switcher.

---

## The visual editor

`/editor/[id]`, also outside `/admin` — the editor wants the full window, and
the admin sidebar, topbar and page padding would all fight it. Same reason
WordPress opens its block editor as a separate full-screen view.

### One state, one path for every change

```
        ┌──────────── PageEditor (client) ────────────┐
        │            document: PageDocument           │
        └───┬──────────────┬───────────────────┬──────┘
            │              │                   │
       Palette          Canvas            Properties
       onAdd()      onSelect/onMove       onChange()
            │              │                   │
            └──────────────┴───────────────────┘
                           ↓
              lib/blocks/operations.ts (pure)
                           ↓
                  new document → setState
```

Every panel is a controlled child of one `document` object. Nothing has private
state that could drift. Every mutation goes through a pure function in
`operations.ts` — which is deliberately the *same* set the AI gets as tools in
Phases 7–8 (`addComponent`, `updateComponent`, `deleteComponent`,
`moveComponent`). A change the AI makes cannot be shaped differently from one
you make by hand.

`updateComponentProps` re-runs `normalizeProps` on every edit, so an invalid
value is repaired at the moment it is made rather than at save time.

### The panels build themselves

Neither the palette nor the properties panel knows what a Hero is. The palette
maps over `BLOCK_DEFINITIONS`; the properties panel walks
`definition.fields` and asks `FieldInput` to draw each one by *field type*.

Adding a component to `schema.ts` therefore gives it a full editing UI for free
— and will give the AI access to it for free too.

### The canvas is the real renderer

Each block on the canvas is drawn by the same `NodeRenderer` used by the
preview and the public site, wrapped in a selection frame. Block components are
unchanged for editing — which is what keeps "what you edit" identical to "what
visitors see".

The wrapper sets `pointer-events-none` on the block's contents so a click on
the hero's button selects the hero instead of navigating away.

### Saving is not trusted

The client posts its in-memory document, but `savePageContentAction` runs it
back through `parsePageDocument` and stores the *parsed* result. Server Actions
are reachable by any POST request, and even our own editor could hold a stale
document after a schema change.

The action returns the parsed document, and the editor replaces its state with
it — so the editor always shows what is actually in the database, including any
repairs the server made.

---

## Decision log

| Decision                                    | Reason                                                                       |
| ------------------------------------------- | ---------------------------------------------------------------------------- |
| Structured JSON instead of HTML             | Lets AI and the editor modify one component safely                            |
| `jsonb` column instead of component tables  | Page trees are read and written whole; a relational tree adds joins, no gain  |
| One shared renderer                         | Prevents editor preview and live site from drifting apart                     |
| Single secrets file (`.env.local`)          | Two env files that must stay in sync is a reliable source of bugs             |
| Light-only admin UI                         | A dark theme doubles the styling surface before the CMS itself works          |
| Inline SVG icons                            | Five icons do not justify a dependency                                        |
| `force-dynamic` on `/admin`                 | Admin screens must never serve build-time data                                |
| Hand-written validation, no schema library  | Three fields do not justify one; revisit for AI responses (Phase 7)           |
| Bound action arguments, not hidden inputs   | A record id sitting in the DOM can be swapped by the client                   |
| Definitions in a React-free file            | Server-side AI validation imports them without the component tree             |
| Flat page tree; nesting deferred            | Containers complicate drag-and-drop; the node shape already allows it later   |
| Repair malformed input instead of throwing  | One bad component must not blank an entire page                               |
| Editor at `/editor/[id]`, outside `/admin`  | It needs the full window; the admin layout would fight it                     |
| Editor operations as pure functions         | The AI reuses the exact same code path in Phases 7–8                          |
| Re-parse the document on save               | The client's copy may be stale or tampered with                               |
| Reorder by buttons, not drag-and-drop       | Buttons are reliable and accessible; DnD is a later refinement                |
| Prisma 7 over pinning to 6                  | Current release; the driver-adapter migration would be unavoidable later      |
