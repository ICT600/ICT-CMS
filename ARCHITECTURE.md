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

| Model       | Purpose                                                        |
| ----------- | -------------------------------------------------------------- |
| `User`      | Authentication (minimal for the MVP)                            |
| `Project`   | The website being managed. One per installation. Name, description and `siteUrl` are edited in Settings |
| `Page`      | Title, slug, status, and the structured `content` JSON          |
| `Media`     | Metadata for uploaded files; the files live in `public/uploads` |
| `AiSetting` | Provider, model and API key. Single row.                        |
| `PageRevision` | What a page looked like *before* a save replaced it             |
| `Installation` | That this deployment is set up, when, and with which version    |

`Page` is unique on `(projectId, slug)` — two pages in a project cannot share a
URL. Deleting a project cascades to its pages and media.

`Project.siteUrl` is nullable on purpose: a site being built has no domain yet,
and the CMS has to work before one exists. When it is set, the public site uses
it as `metadataBase` so pages carry an absolute canonical URL. When it is not,
**no canonical link is emitted at all** — inventing one would tell search
engines the real page lives somewhere else, which is worse than saying nothing.

The value is normalised before storage (scheme forced to `http`/`https`, bare
domains given `https://`, trailing slash, query and fragment removed) so two
people typing the same address store the same string. `generateMetadata` still
re-parses it defensively, because a row can be edited outside the app.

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

## AI

### The schema is the contract

The central idea: **the AI does not return JSON we then validate — it is
constrained to a schema it cannot violate.**

`src/lib/ai/schema.ts` generates a JSON Schema from `BLOCK_DEFINITIONS`, the
same pure-data file that drives the renderer and the properties panel. The
provider enforces that schema *during* generation, so a malformed page is not a
failure case we recover from; it is a state the model cannot reach.

```
BLOCK_DEFINITIONS  ──┬──▶  renderer          (how to draw it)
                     ├──▶  properties panel  (how to edit it)
                     └──▶  AI JSON Schema    (what may be produced)
```

Adding a component to `schema.ts` therefore teaches the AI about it with no
further work — and the AI cannot invent props that were never declared.

Two schema-generation details that matter:

- **Every object sets `additionalProperties: false`.** Structured outputs
  reject a schema that misses this at any nesting level, so `test:blocks` walks
  the entire generated tree rather than spot-checking the root.
- **Component `id`s are not in the schema.** Asking a model to invent unique
  identifiers reliably produces duplicates, and it has no reason to care what
  they are. Ids are assigned server-side by `parsePageDocument`.

### The pipeline

```
User prompt + project/page context (assembled server-side)
    ↓
Provider call, constrained by the generated JSON Schema   ← shape guaranteed
    ↓
parsePageDocument + normalizeProps                        ← values re-checked
    ↓
Editor state — NOT the database
    ↓
The person reviews, edits, and presses Save
```

The result goes to the editor, never straight to storage. An AI that silently
overwrites your page is a worse tool than one that proposes and waits.

The generated document still goes through the same repair layer the editor and
database use. A guarantee from someone else's service is not the same as a
check of our own.

### Where the key lives

`src/lib/ai/provider.ts` starts with `import "server-only"`. Any `"use client"`
file that imports it — directly or transitively — becomes a **build error**.
That turns "don't leak the API key" from a rule someone has to remember into
something the compiler enforces.

The settings page reads the full settings on the server and hands the client
`PublicAiSettings`: provider, model, whether a key exists, and a masked form
(`sk-ant-…0000`). The key itself stops at the server boundary.

| Source | Precedence | Notes |
| ------ | ---------- | ----- |
| `AI_API_KEY` env var | Wins | Lets you run without ever writing a key to the database |
| `AiSetting` table | Fallback | Plain text. Self-hosted — anyone with database access can read it. |

`AiSetting` is its own table rather than columns on `Project` for a reason:
every admin page loads the project on render, and a key stored there would be
pulled into memory on every request that has nothing to do with AI.

The client is constructed per request rather than cached, so a key changed in
Settings takes effect immediately instead of after a restart.

### Prompts carry judgement, not syntax

`src/lib/ai/prompts.ts` contains no instructions about JSON, no reminders to
close brackets, no threats about output format — the schema handles all of
that. The prompt's job is the part a schema cannot express: section ordering,
background rhythm, writing real copy instead of placeholders, and not
fabricating statistics or customer names.

### Editing one component

The assistant lives at the bottom of the properties panel, not in a separate
dialog — so "change this by hand" and "ask AI to change this" sit side by side
on the same thing, and the assistant needs no separate notion of what is
selected.

```
Selected component + instruction
    ↓
buildComponentPropsJsonSchema(type)     ← only that type's props exist
    ↓
normalizeProps  (before sending)
    ↓
Provider call, constrained by the schema
    ↓
normalizeProps  (after receiving)
    ↓
updateComponentProps                    ← the same function a hand edit uses
```

Three properties fall out of this:

**The AI cannot make a change you could not make by hand.** Both paths end at
`updateComponentProps`, which re-normalises against the component definition.
There is no AI-only route into the document.

**Context is scoped deliberately.** The model sees the project name and
description, the page title and slug, and the one component's current props.
Not the rest of the page, and not the database.

**The component type is checked, not assumed.** It arrives from the browser, so
an unknown type is refused before a request is made.

Props are normalised in *both* directions. Sending malformed input would waste
a request; trusting the reply would defeat the point of having a repair layer.

The previous props are kept in component state for one-click undo. The
assistant is rendered with `key={node.id}`, so changing selection remounts it
and the undo buffer resets — applying one component's saved props to another
would write the wrong values.

### Still to come

A change-plan step for instructions that would affect several components at
once ("redesign this whole page"). Today the assistant is deliberately
single-component: it is the simplest thing that is safe, and the spec allows
starting there.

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

### Preview and the device switcher

`/preview/[id]` sits outside `/admin` so no sidebar or topbar is in the layout,
and renders the page inside an **iframe** pointed at `/preview/[id]/frame`.

The iframe is the mechanism, not an implementation detail. **CSS media queries
respond to the viewport, and an iframe has its own.** Narrowing a plain `<div>`
would change the layout width without ever crossing a breakpoint, so `sm:` and
`lg:` rules would stay on their desktop side — the preview would look narrow
and behave wide, quietly lying about what a phone shows.

| Mode | Width |
| ---- | ----- |
| Desktop | Full |
| Tablet | 768px |
| Mobile | 390px |

There is deliberately **no device switcher on the editor canvas**. The canvas
must stay interactive for selection, so it cannot be an iframe — and a
container-narrowing version would show a layout no real device renders. Being
absent is better than being wrong.

### Component-level responsive control

Every block declares a `visibility` prop: `all`, `hideOnMobile`, `mobileOnly`.

The blocks are already responsive by default — grids collapse, type and padding
scale — so the gap was not "make this heading smaller on mobile" but the
editorial decision that a section does not belong on a phone at all. One field
covers that. A desktop/tablet/mobile value for *every* property would triple
the properties panel for a much smaller gain, and the spec explicitly allows
starting with basic responsive properties.

It is applied by the **renderer**, not by each block: which devices a section
appears on is a property of the document, not of how a block draws itself. That
also meant adding it touched one file instead of nine. The wrapper element only
exists when visibility is not `all`.

Pages saved before the field existed default to `all` — `normalizeProps` fills
it in, so old content is shown rather than hidden.

### The public site

`src/app/[[...slug]]/page.tsx` — one optional catch-all serves `/` and every
published page. `/` resolves to the page whose slug is `home`.

Three things keep it safe:

- **Static segments beat a catch-all** in Next.js routing, so `/admin`,
  `/editor` and `/preview` resolve to their own routes and are never treated as
  page slugs.
- **`admin`, `api` and `_next` are rejected as slugs** when a page is created,
  so a page cannot be made that would shadow the CMS.
- **Only `PUBLISHED` pages resolve.** A draft is indistinguishable from a
  missing page — 404, no secret URL.

It renders through the same `PageRenderer` as the preview, so what you approve
is what visitors get.

Currently `force-dynamic`: correctness first, since a published page must never
serve a stale copy after an edit. Caching this route with revalidate-on-save is
a worthwhile V2 change and the only place in the app where it would matter.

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

## Authentication

Everyone who can sign in is an administrator. There are no roles yet, and that
is the honest state of it rather than an oversight to discover later.

### Two layers, and only one of them is security

```
Request to /admin/*, /editor/*, /preview/*
        ↓
src/proxy.ts          cookie present?  →  no: redirect to /login
        ↓                                  (UX only — a cookie can be faked)
requireUser()         validate the session against the database
        ↓                                  ← THIS is the boundary
Page renders
```

`proxy.ts` (Next.js 16's rename of `middleware`) only checks that a cookie
*exists*. It runs on every matched request, so a database round trip there
would tax every navigation — and anyone can send a cookie. Its job is to avoid
rendering a whole admin page just to redirect.

**The real check is `requireUser()`**, called by the admin layout (which every
`/admin/*` route inherits) and by the editor, preview and preview-frame routes
individually, since those sit outside `/admin`.

### Server Actions check for themselves

This is the part it is easiest to get wrong. **A Server Action is a public POST
endpoint.** Protecting the page that renders a form does nothing for the action
behind it — the action has its own URL and can be called directly.

So every mutating action calls `getActionUser()` first and returns a message
rather than redirecting, so a half-finished form is not navigated away from.
The AI actions check *before* reaching the provider, because an unauthenticated
caller must not be able to spend money at a paid API. Upload checks first too,
or the CMS would be an open file drop on your own domain.

This was verified by revoking a session in the database while leaving the
cookie in the browser: the proxy let the request through, and the action
refused it.

### Passwords

scrypt from Node's own `crypto` — memory-hard, no native build step (which on
Windows matters), and no dependency. Stored as
`scrypt$N$r$p$salt$hash`, so the parameters travel with the hash and can be
raised later without invalidating existing ones.

Sign-in does the same work whether or not the account exists: an unknown email
is compared against a dummy hash. Skipping that would make non-existent
accounts answer measurably faster, which is a way to enumerate who has one. The
message is identical for both cases for the same reason.

Comparison is `timingSafeEqual`, not `===`.

The minimum is a **length** floor of 10 characters, in `policy.ts` — free of
`server-only` so the setup form can state the rule it is enforcing.

### Sessions

A random 32-byte token in an `httpOnly`, `sameSite: lax` cookie; the database
stores only its SHA-256.

| Property | Why |
| -------- | --- |
| Database-backed, not a self-contained token | Signing out can actually revoke access. A stateless token cannot be withdrawn before it expires. |
| Only the hash stored | A leaked database dump contains no usable sessions |
| SHA-256, not scrypt | The token is 32 random bytes — there is no guessing attack to slow down. Passwords are low-entropy and need scrypt's cost. |
| `httpOnly` | An XSS bug cannot read the session |
| `sameSite: lax` | Blocks the cross-site POST that CSRF depends on |
| `secure` in production only | localhost is plain HTTP; the cookie would never be sent otherwise |

Expiry is enforced server-side on every check, not left to the cookie's own
lifetime — the cookie is client-side data and can be replayed.

`getCurrentUser` is wrapped in React's `cache`, so a layout, a topbar and a page
in one render share a single query.

### First run

`/setup` creates the first administrator, and the project if there isn't one.
It closes the moment an account exists — otherwise it is a public
"make yourself an admin" endpoint. The action enforces that too, not just the
page, for the Server Action reason above.

`?next=` after sign-in only accepts same-origin paths, so the login form cannot
be turned into an open redirect.

### What is deliberately not protected

`/uploads/*` is served as static files and is public, the same as on any CMS.
Do not put anything confidential in the media library.

### Rate limiting

Ten failed sign-ins in fifteen minutes blocks further attempts for fifteen
minutes, counted against **both** the email and the client IP. Per-email alone
would let an attacker spread guesses across accounts; per-IP alone would let a
botnet through. `x-forwarded-for` is client-settable unless you control the
proxy in front, which is exactly why the email counter exists beside it.

The check runs *before* any password work, so a blocked attacker cannot even
make the server spend scrypt's ~100 ms per guess. Only failures count, so
signing in repeatedly during a normal day never accumulates toward a lockout.

**The counters live in a Map in the process**, not in the database or Redis.
This is one Node process per customer, so that Map sees every attempt reaching
the application. Two consequences, stated rather than hidden: a restart clears
the counters, and this does not survive horizontal scaling. If this ever runs
behind more than one process, `lib/auth/rate-limit.ts` is the file that must
change — the guarantee here does not stretch to cover that.

### Known gaps

No second factor and no roles. Password reset is a CLI command rather than an
emailed link, which is a deliberate trade — see the decision log — not an
omission.

## Page revisions

Every save records the content the page had **before** it, so each row is a
state you can return to and the current page is never stored twice. The
alternative — snapshotting the incoming version — duplicates whatever is live
and makes "restore" mean "restore the second-newest", which is one indirection
nobody wants to reason about mid-panic.

`snapshotBeforeSave` runs ahead of the write and **cannot fail the save**. If
the history write throws it is logged and the save proceeds: trading a working
editor for a history feature is the wrong way round.

**Pruning happens on write, not on a schedule.** After each insert, anything
beyond `PAGE_REVISION_LIMIT` for that page is deleted. A cron job would be one
more thing to install and one more thing to forget; this keeps the table
bounded at every moment with no operator step.

Restoring is itself a save, so the version being replaced is captured on the
way out. That is the difference between a history and a trapdoor — you can
always undo an undo. Restored content also goes back through `parsePageDocument`,
because a revision stored before a block-schema change may contain component
types that no longer exist, and old history must not be a route around today's
rules.

`userEmail` is denormalised alongside the relation, which is set null when an
account is deleted. An audit trail that erases itself when someone leaves the
company is not an audit trail.

### Comparison is structural

`diffDocuments` matches components by id — assigned once and never reused — so a
component that moved is recognised as the same component rather than as one
deletion plus one addition. A character diff of the JSON would be accurate and
useless; what a person needs before restoring is "this brings back the
testimonials and undoes the hero rewrite".

The labels are written from the reader's point of view. A component present in
the revision and missing now is one that restoring *brings back*, so it reads
**restores**, in green — not "removed", in red, which is what the raw diff
direction would suggest and the opposite of what the button will do.

## Media

Files are written to `public/uploads/`, which Next.js serves as static assets —
so an upload is reachable at `/uploads/<name>` with no route of our own. That
convenience is exactly why the checks matter: **anything stored here is served
from our own origin.**

### Three defences, each against a different attack

**SVG is refused outright.** An SVG is a document, not just a picture: it can
carry `<script>`. Served same-origin, an uploaded SVG is stored XSS against the
admin. Supporting it safely means sanitising it or serving uploads from a
separate domain — both worth doing later, neither worth guessing at now.

**Bytes are checked, not the declared type.** `file.type` comes from the
browser and is trivially forged. `checkUpload` compares the file's leading
bytes against the magic number for the type it claims to be, so a text file
declaring `image/png` is refused.

**Stored names are built, not sanitised.** The original filename is kept only
as a display label; the name on disk is constructed from a slugified stem plus
a random suffix. Nothing a person can type reaches a filesystem path, which
rules out `../` traversal by construction rather than by filtering. Deletion
additionally re-checks that the resolved path is inside the upload directory,
since a database row could in principle have been edited by hand.

### Split for the client boundary

`media-types.ts` holds the rules — accepted types, size limit, `formatBytes` —
with no `node:fs` and no `server-only`, because the upload form runs in the
browser and has to display them. `media.ts` holds the filesystem work and
imports the rules from there, so there is still one source of truth for what
may be uploaded.

### Two entry points, one pipeline

Files can be added from the Media screen or from the editor's image picker.
Both post to the **same** `uploadMediaAction`, so there is one place where a
file is validated, named and written — and one library it lands in. A second
upload path would be a second set of rules to keep in step, and the one that
gets forgotten is the one that lets an SVG through.

Making that work needed exactly two additions, neither of them logic: an
optional `alt` field on the form data, and the created row in the action's
return value. The editor needs the row so it can select the new image
immediately; the Media screen ignores it and re-renders from the database as
before.

The picker asks for alt text **before** sending, seeded from the filename.
Alt text is the field most often skipped, and the moment someone has just
chosen a picture is the one moment they can describe it without effort.

Dropping a file onto the image thumbnail does not upload silently — it opens
the picker with that file staged, so both routes converge on the same flow and
neither can quietly skip the description step.

Client-side type and size checks exist for speed of feedback only. They are
explicitly not a control: `checkUpload` on the server re-reads the bytes and is
the only opinion that decides whether a file is stored.

### Deleting something in use

Before deleting, `countMediaUsage` does a text search over stored page JSON for
the file's URL and warns how many pages reference it. Deleting anyway is
allowed — it just should not be a surprise.

A failed database write after a successful file write deletes the orphaned
file, so the two do not drift apart.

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
| Constrain AI output with a schema           | Malformed output becomes unreachable rather than something to recover from    |
| Generate the AI schema from block definitions | Renderer, editor, and AI cannot drift out of sync                          |
| `import "server-only"` on the AI provider   | Makes an API-key leak a build error, not a code-review responsibility        |
| AI results land in the editor, not the database | The person reviews before anything is written                            |
| `AiSetting` as its own table                | Keeps the key out of memory on every unrelated admin request                  |
| AI edits share `updateComponentProps`       | No AI-only path into the document; a change must be one you could make by hand |
| Assistant inside the properties panel       | It acts on the selection, so it needs no separate notion of context           |
| `key={node.id}` instead of a reset effect   | Remounting resets draft text and the undo buffer without an effect            |
| Device preview via iframe, not a narrow div | Only a real viewport crosses CSS breakpoints                                  |
| No device switcher on the editor canvas     | The canvas must stay interactive, so it can't be an iframe — and a fake one lies |
| One `visibility` field, not per-breakpoint values | Blocks are already responsive; the missing piece was "not on phones at all" |
| Visibility applied in the renderer          | It's a document property, not block styling — and it touched one file, not nine |
| Refuse SVG uploads                          | Same-origin SVG can carry `<script>` — that's stored XSS against the admin    |
| Validate magic bytes, not the declared MIME | The browser's `file.type` is attacker-controlled                              |
| Build stored filenames from scratch         | Traversal and odd characters become impossible, not merely filtered           |
| `media-types.ts` split from `media.ts`      | The upload form needs the rules in the browser; the fs work must stay server-side |
| Proxy for redirects, `requireUser` for authz | A cookie can be faked; only a database check is a boundary                   |
| Every Server Action checks its own caller   | Actions are public POST endpoints, independent of the page that renders the form |
| Database sessions, not stateless tokens     | Signing out has to actually revoke access                                     |
| Store only the session token's SHA-256      | A leaked dump then contains no usable sessions                                |
| scrypt from `node:crypto`, no dependency    | Memory-hard, ships with Node, no native build step on Windows                  |
| Same work and message for unknown accounts  | Otherwise sign-in timing enumerates who has an account                        |
| Prisma 7 over pinning to 6                  | Current release; the driver-adapter migration would be unavoidable later      |
| Settings action takes no project id         | One site per install; letting a POST name its own target row grants a capability the guard never checks |
| Site URL normalised before storage          | Two people typing the same address must store the same string                 |
| Only `http`/`https` accepted for site URL   | A stored `javascript:` URL eventually gets rendered as a link                  |
| No site URL means no canonical link         | A guessed domain actively points search engines at the wrong page              |
| One upload action, two entry points         | A second path is a second set of rules, and the forgotten one lets an SVG through |
| The upload action returns the created row   | The editor must select the new image at once; this avoids an editor-only twin  |
| Dropping a file opens the picker            | Both routes then ask for alt text, instead of one silently skipping it         |
| Alt text seeded from the filename           | Correcting three words happens; composing a sentence gets skipped              |
| Revisions store the *outgoing* content      | Every row is a state you can return to; current is never duplicated           |
| A snapshot may never fail a save            | History is worth less than the editor continuing to work                      |
| Prune revisions on write, not on a schedule | Bounded at every moment, with no cron job to install or forget                 |
| Restore is itself a save                    | The version you leave is captured, so a restore can be undone                  |
| Revisions open in the same tab, not a new one | A restore in a second tab would be silently undone by one Save in the editor  |
| The install lock is a database row           | A deployment is the database it points at, not the directory it was copied from |
| `isInstalled()` fails closed                 | A database outage must never make a live deployment look like a fresh one     |
| `/install` refuses with a screen, not a redirect | "Already completed" answers the question; a bounce to /login invites guessing |
| No `siteUrl` on `Installation`               | Phase 13 made it editable on `Project`; a copy would be wrong after the first edit |
| Backfill migration for existing deployments  | Otherwise a live site advertises its own installer as available               |
| Unknown recorded version treated as no baseline | A guessed version would give the update check something false to compare against |
| Installer brings its own Prisma client       | It has the credentials already; the app's client can stay eager and simple    |
| `.env` + one restart, not a runtime config file | Avoids a second secret to protect, ship-proof and reason about precedence for |
| The restart is the last line, not a step     | Nothing can go wrong at a point where everything has already been written     |
| Missing table ≠ unreachable database         | Failing closed on both would make the installer refuse the empty database it exists for |
| `prisma` moved to `dependencies`             | `migrate deploy` must run in a production install, where devDependencies are absent |
| Prisma CLI spawned via `process.execPath`    | No shell, so no `.cmd`/`sh` divergence and no password reaching a shell       |
| Command output redacted before display       | Prisma echoes the datasource URL, which contains the password                 |
| The `Installation` row is written last       | A failed install must not bar its own retry                                   |
| `db` built on first use, behind a Proxy      | Constructing at import made `/install` unreachable without the file it exists to write |
| `postinstall` runs `prisma generate`         | The client is generated code, so a fresh `npm ci` otherwise cannot build      |
| An empty site's root explains itself         | A 404 on a newly installed site reads as broken rather than empty             |
| Re-parse restored content                   | Old history must not be a route around today's block rules                     |
| Structural diff, not textual                | "Brings back the testimonials" is actionable; "byte 4,812 changed" is not      |
| Diff labels written as what *restoring* does | The button's effect and the label must agree, even when the diff direction doesn't |
| `userEmail` denormalised on revisions       | History that erases itself when someone leaves is not history                  |
| Last account cannot be deleted              | A CMS with no users has no way back in short of SQL                            |
| Delete count checked in the action          | The other account may have gone between rendering the button and clicking it   |
| Current password required to change it      | Otherwise a borrowed screen or stolen cookie becomes a stolen account          |
| Rate limiting in-process, not in a table    | One process per customer sees every attempt; no Redis, no write per failure    |
| Count failures against email *and* IP       | Per-email alone spreads across accounts; per-IP alone lets a botnet through    |
| CLI password reset, not an emailed link     | SMTP is a large dependency for a product whose operator has a terminal         |
| Reset revokes every session for the account | A reset that leaves old sessions working has not taken the account back        |
