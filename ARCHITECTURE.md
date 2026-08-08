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

## Renderer (planned)

One renderer will map page JSON to React components, used by both the editor
canvas and the public site. Component definitions carry their prop schema, so
the same definition drives the editor's properties panel, the AI's knowledge of
what it may set, and the rendered output.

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
| Prisma 7 over pinning to 6                  | Current release; the driver-adapter migration would be unavoidable later      |
