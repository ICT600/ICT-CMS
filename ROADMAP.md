# Roadmap

Combining three inputs:

- **RTCFR brief** — an AI-first CMS for building and editing pages
- **Installable Architecture** — a distributable product, installed once per
  customer against its own PostgreSQL database
- **Direction change (Aug 2026)** — the editor becomes conversational rather
  than palette-driven, and headers/footers become editable templates with
  display conditions

---

## Two decisions that shape everything

### 1. Tenancy: one deployment per customer

```
Master ICT CMS codebase (git)
        ├── ZIP ──▶ Customer A deployment ──▶ Database A
        ├── ZIP ──▶ Customer B deployment ──▶ Database B
        └── ZIP ──▶ Customer C deployment ──▶ Database C
```

Separate Node process, separate `.env`, separate database. **No code needs a
`tenantId`**, and no request decides which customer it belongs to — so the
existing single-project code is already correct.

### 2. The component system stays; the *interface* changes

Building "with AI, not on components" changes how a page is **authored**, not
how it is **stored**. Pages remain a validated tree of typed components,
because that is precisely what makes an AI edit checkable:

> "Set `heading` on `hero-demo01`" can be validated. "Here is some new HTML"
> cannot.

Remove the structure and you lose per-component editing, safe undo, the
renderer, and every guarantee in `normalizeProps`. So: **conversation on top,
components underneath.**

Manual controls stay as a **fallback** — for a typo or a nudge to padding,
where an AI call is slower, costs money, and might reword something you liked.

---

## Completed — Phases 1–11

| # | Phase | Delivered |
|---|-------|-----------|
| 1 | Inspect environment | Node/PostgreSQL survey before any code |
| 2 | PostgreSQL + Prisma | Schema, migrations, `lib/db.ts`, connection test |
| 3 | Admin dashboard | Layout, sidebar, live stats, error boundary |
| 4 | Pages CRUD | Server Actions, validation, inline errors |
| 5 | Components + renderer | 9 blocks, pure-data schema, repair layer |
| 6 | Visual editor | Three panels, canvas selection, save |
| 7 | AI settings + generation | Schema-constrained generation, `server-only` key |
| 8 | AI component editing | Per-component schema, shared update path |
| 9 | Responsive preview + public site | iframe device switcher, `/[[...slug]]` |
| 10 | Media library | Magic-byte validation, picker, usage-aware delete |
| 11 | Authentication | scrypt, DB sessions, per-action guards, `/setup` |

> **Blocking gap:** a successful AI round trip has never been observed — no API
> key has been available. This was tolerable when AI was one feature among
> many. Once the editor *is* AI (Phase 14), it stops being optional. **Verify
> before starting Phase 14.**

---

## Phase 12 — Operations documentation

**Goal.** Make the data that already exists survivable.

There is currently no written procedure for backing up or restoring a
customer's content. That is the gap that loses work.

**Deliverables**

- `pg_dump` / `pg_restore` with a *verified restore* step
- `public/uploads/` backup guidance — the database is not the whole site
- Production deployment: `npm ci` → `npm run build` → `npm start`
- Pre-update checklist: back up, restore into a scratch database, then update
- `OPERATIONS.md`, referenced from the README

**Covers** §14, §17 · **Size** S · **Risk** none — documentation only

---

## Phase 13 — Editable settings

**Goal.** Change your site's name without opening `psql`.

Also a prerequisite for Phase 14: the site description is fed into every AI
prompt, so a good one measurably improves what the AI produces.

**Deliverables**

- Editable name, description, **site URL** (§5 asks for it; nothing stores it)
- Server Action following the existing validation and auth pattern

**Covers** §8 · **Size** S · **Risk** low

---

## Phase 14 — The AI-first editor ⭐

**Goal.** Build and change pages by describing what you want.

Today AI can generate a whole page or edit one *pre-selected* component.
Neither is conversational, and neither can add, delete or reorder anything.

### How it works

Give the model **tools** that map exactly onto the pure functions already in
`lib/blocks/operations.ts`:

| Tool | Existing function |
|------|-------------------|
| `add_component` | `addComponent` |
| `update_component` | `updateComponentProps` |
| `delete_component` | `deleteComponent` |
| `move_component` | `moveComponent` |
| `replace_page` | full-document generation |

The model requests operations; **the server decides whether to carry them
out.** Every call is validated against the component definitions before it
touches the document, so an AI change still cannot take a shape you could not
produce by hand.

This is exactly the tool architecture the RTCFR brief asked for in §14, and the
functions have been sitting there since Phase 6 waiting for it.

```
"Add a testimonials section after the features, and make the hero shorter"
        ↓
Tool-use loop (server-side)
        ↓
add_component(type: testimonials, after: features-x)   ← each call validated
update_component(id: hero-x, props: {...})
        ↓
operations.ts  →  new document
        ↓
Editor state + undo stack + a plain-English summary of what changed
```

**Deliverables**

- Conversation panel as the editor's primary surface
- **Session conversation history**, so follow-ups work: *"actually make it
  shorter"* refers to what just happened
- Multi-step changes in one instruction
- **Undo / redo stack** covering AI *and* manual edits, `Ctrl+Z` / `Ctrl+Shift+Z`
- A change summary after each turn — *"Added a testimonials section, shortened
  the hero"* — so you are never guessing what moved
- Manual palette and properties panel retained as fallback
- Nothing saved until you press Save, as now

**Notes and risks**

- **Cost per turn rises** — a tool loop makes several model calls. Show token
  usage, and keep the cheap manual path for small fixes.
- **Partial failure:** if call 3 of 5 is invalid, apply the valid ones and say
  which were refused. Never apply half a change silently.
- Undo is a **session stack**, lost on reload. Saved revisions are a later
  addition if wanted.

**Covers** RTCFR §14–§16, direction change · **Size** L · **Risk** medium-high

---

## Phase 15 — Header and footer templates ⭐

**Goal.** Site-wide header and footer, edited the same way as pages, appearing
where you choose.

**Deliverables**

- `Template` model — `type: header | footer`, name, the same block JSON,
  display conditions
- **Edited with the same editor and the same AI** as pages. New block types for
  what headers need: nav bar, logo, link row
- Rendered around page content on the public site
- Menus live *inside* a header rather than as a separate module — one fewer
  concept, and menu links get the same page picker

**Display conditions — the simple model**

| Mode | Meaning |
|------|---------|
| **Everywhere** | Every page on the site |
| **Only on** | A chosen list of pages |
| **Except on** | Every page except a chosen list |

Several headers may exist. When more than one matches, the most specific wins —
**only-on** beats **except-on** beats **everywhere** — and the admin flags a
genuine tie rather than picking silently. A page can always show which header
and footer it will get.

**Covers** §8 (navigation), direction change · **Size** M–L · **Risk** medium

---

## Phase 16 — Users and administrator management

**Goal.** More than one person can use the CMS.

**Deliverables**

- `/admin/users` — list, add, remove
- Change your own password (requires the current one)
- **Refuse to delete the last account** — otherwise the CMS locks itself out
- Deleting a user revokes their sessions (cascade already in the schema)
- Password reset by one-time link, or a documented CLI reset
- **Rate limiting on sign-in** — currently absent; scrypt's ~100 ms per attempt
  is friction, not a control

**Covers** §8, §9 · **Size** M · **Risk** low

> Still no roles. Everyone who signs in is an administrator, which is what the
> document asks for.

---

## Phase 17 — Storage abstraction

**Goal.** Make S3 a later swap rather than a later rewrite.

`lib/media.ts` calls `node:fs` directly, and every month this waits there is
more media to migrate.

**Deliverables**

- A `Storage` interface: `save`, `delete`, `url`
- `LocalStorage` — current behaviour, identical output
- Selected by config, so a future `S3Storage` needs no call-site changes
- Validation stays *outside* storage; it applies whatever the backend

**Covers** §15 · **Size** M · **Risk** low

---

## Phase 18 — Installation state and lock

**Goal.** The system knows it has been installed, explicitly.

"Installed" is currently inferred from *does a user row exist*. The installer
needs something firmer.

**Deliverables**

- `Installation` table: `installedAt`, `cmsVersion`, `siteUrl`
- CMS version from `package.json`, recorded at install, shown in the admin
- `/install` refuses when installed, with an **"Installation already
  completed"** screen — not a silent redirect
- No public route can reset or reinstall

**Covers** §10, §16 · **Size** S · **Risk** low — must land *before* Phase 19

---

## Phase 19 — The installation wizard ⭐

**Goal.** Point it at an empty PostgreSQL database, end up with a working CMS.

```
/install
  1. Welcome          requirements check — Node version, write permissions
  2. Database         host, port, name, user, password
                      [ Test connection ]  ← must pass before continuing
  3. Site             website name, website URL
  4. Administrator    name, email, password
  5. Install          migrate → seed → create admin → record installation
                      live progress, real message on failure
  6. Done             link to sign in
```

- Every step validated server-side; public until it locks itself
- A failed install leaves a recoverable state, not a half-migrated database
- **AI configuration is an optional, skippable step** — the CMS must install
  and work without a key

### Two problems to solve here

**1. Next.js reads `process.env` at startup.** Writing `.env` mid-install does
not affect the running process. WordPress gets away with this because PHP
re-reads per request; Node does not.

| Option | Trade-off |
|---|---|
| **A.** Write `.env`, ask for a restart | Simple, predictable. One manual step in a guided flow |
| **B.** Read `DATABASE_URL` from a runtime config file, lazily | Fully guided, no restart. More moving parts, and the file becomes a secret to protect |

*Recommendation:* **B for the database URL**, with the environment variable kept
as an override. `lib/db.ts` already builds its client through a function, so the
change is contained. **Decide on day one of the phase** — it shapes the rest.

**2. `prisma migrate deploy` needs the Prisma CLI**, currently a
`devDependency` and absent from a production install. Move `prisma` to
`dependencies` and invoke it via `child_process`, capturing output so the
wizard shows real progress and real errors.

**Covers** §5, §6 · **Size** L · **Risk** high — test hardest

---

## Phase 20 — Clean-environment installation test

**Goal.** Prove it works somewhere that has never seen this project.

Everything before this was tested where the database, schema and config already
existed. That is not the same as installing.

**Deliverables**

- Fresh empty database, fresh unzip, no `.env`
- Walk `/install` end to end; confirm migrations, admin, settings, lock
- Repeat against a **second** database to prove installations stay isolated
- A release checklist, run before every package

**Covers** §18, §19 · **Size** M · **Risk** — where the installer's real bugs
surface

---

## Phase 21 — Distributable package

**Goal.** A ZIP you can hand to a deployment.

**Deliverables**

- `npm run package` → `ict-cms-<version>.zip`
- **Includes:** source, `package.json`, `package-lock.json`, `prisma/` with
  migrations, `public/` assets, `.env.example`, docs
- **Excludes:** `node_modules`, `.next`, `.git`, any `.env*` but the example,
  `public/uploads`
- Install guide inside the ZIP: unzip → `npm ci` → `npm run build` →
  `npm start` → open `/install`
- The script **fails loudly** if a real `.env` or an API key would be swept in

**Covers** §13 · **Size** M · **Risk** medium — a secret in a ZIP is the failure
that matters

---

## Phase 22 — Posts and blog

**Goal.** The one named module with no equivalent here.

**Deliverables**

- `Post`: title, slug, excerpt, the same block JSON, status, published date,
  author
- Reuses the editor, renderer and **AI-first flow unchanged** — a post is a page
  with a date and an author
- `/blog` index and `/blog/[slug]`, published-only
- Headers and footers apply to posts through the same display conditions

**Covers** §8 · **Size** M · **Risk** low — mostly reuse

---

## Phase 23 — SEO

**Goal.** Control what search engines and social previews show.

**Deliverables**

- Per page and post: meta title, meta description, OG image, `noindex`
- Fallbacks — page title, site description — so blank fields are safe
- `sitemap.xml` and `robots.txt` from published content
- **AI-assisted:** generate a meta description from the page's own blocks

**Covers** §8 · **Size** M · **Risk** low

---

## Phase 24 — Update and versioning

**Goal.** Ship a new version to an existing customer without losing content.

**Deliverables**

- Documented update: back up → unzip over → `npm ci` → `npm run build` →
  `prisma migrate deploy` → restart
- Version comparison on boot; admin notice when code is newer than the record
- Explicit guarantee that uploads and content survive
- Rollback procedure

**Covers** §16 · **Size** M · **Risk** medium — migrations against real data

---

## Phase 25 — CLI installer *(optional)*

`npx create-ict-cms my-site`. The document says this comes only after the
browser installer is stable. Nothing depends on it.

**Covers** §20 · **Size** M · **Risk** low

---

## Order and dependencies

```
12 Ops docs ──┐
13 Settings ──┴──▶ 14 AI editor ──▶ 15 Header/footer ──▶ 22 Posts ──▶ 23 SEO
                        ⭐                ⭐

16 Users ─────┐
17 Storage ───┴──▶ independent, any time

18 Install state ──▶ 19 Wizard ──▶ 20 Clean test ──▶ 21 Package ──▶ 24 Updates
                        ⭐

25 CLI  (after 20)
```

**Two tracks that do not block each other** — the *authoring* track (14, 15, 22,
23) and the *product* track (18 → 19 → 20 → 21 → 24).

**Suggested sequence:**
`12 → 13 → 14 → 15 → 16 → 18 → 19 → 20 → 21 → 17 → 22 → 23 → 24 → 25`

Phase 13 before 14 because settings feed the AI prompts. Phase 20 before 21
because there is no point packaging an installer that has not been proven.

---

## Where AI now sits

AI is no longer one feature among several — after Phase 14 it is the primary
way the CMS is used.

| Phase | AI touchpoint |
|-------|---------------|
| 13 | Site description feeds every prompt |
| 14 | **The editor itself** — tool-driven build, edit, add, delete, reorder |
| 15 | Headers and footers authored the same way |
| 19 | Optional, skippable installer step — the CMS installs without a key |
| 21 | `AI_API_KEY` must never be packaged; enforced by the script |
| 22 | Posts inherit the whole flow with no new AI code |
| 23 | Meta descriptions generated from a page's own blocks |

Each customer supplies their own key. None is ever bundled.

---

## Honest risks

| Risk | Where | Mitigation |
|------|-------|------------|
| **AI round trip still unverified** | before 14 | Blocking. The editor depends on it entirely |
| AI misreads an instruction and mangles a page | 14 | Undo stack, change summary, manual fallback, nothing saved until Save |
| Cost per edit rises with a tool loop | 14 | Show usage; keep the manual path for small fixes |
| Ambiguous header/footer match | 15 | Specificity rule, and flag genuine ties rather than choose silently |
| Installer half-fails, leaving a broken database | 19 | Test connection before any write; recoverable steps; repeat on empty databases |
| Runtime-config decision made late | 19 | Decide A vs B on day one |
| A secret ships inside a ZIP | 21 | Packaging fails loudly rather than filtering silently |
| Migration damages customer data | 24 | Verified restore before any update, documented in 12 |
| Scope drift into multi-tenant SaaS | throughout | One deployment per customer. Not negotiable without re-architecting |

---

## Decisions taken

| Question | Decision |
|----------|----------|
| Manual editing after the AI editor? | **Kept as a fallback** — AI-first, but a typo should not need an API call |
| Header/footer display conditions | **Everywhere / only on / except on**, most specific wins |
| Undo depth | **Session undo/redo stack**, covering AI and manual changes alike |
| Page storage | **Stays a validated component tree** — it is what makes AI edits checkable |
| Tenancy | **One deployment per customer**, separate database |

---

## Still outstanding from earlier work

- **A successful AI round trip has never been observed.** Now blocking Phase 14.
- **No rate limiting on sign-in** — folded into Phase 16.
- **The public site is `force-dynamic`** — every request hits the database.
  Worth caching with revalidate-on-save before a real customer site goes live.
