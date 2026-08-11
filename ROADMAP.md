# Roadmap

Combining four inputs:

- **RTCFR brief** — an AI-first CMS for building and editing pages
- **Installable Architecture** — a distributable product, installed once per
  customer against its own PostgreSQL database
- **Direction change (Aug 2026)** — conversational editor; headers and footers
  as editable templates with display conditions
- **Requests (Aug 2026)** — any AI provider, uploads from inside the editor, a
  plugin section

Phases marked **★** are the load-bearing ones. Phases marked **▸ suggested** are
my proposals, not requirements — reject freely.

---

## Three decisions that shape everything

### 1. Tenancy: one deployment per customer

```
Master ICT CMS codebase (git)
        ├── ZIP ──▶ Customer A deployment ──▶ Database A
        ├── ZIP ──▶ Customer B deployment ──▶ Database B
        └── ZIP ──▶ Customer C deployment ──▶ Database C
```

Separate Node process, separate `.env`, separate database. **No code needs a
`tenantId`** — so the existing single-project code is already correct.

### 2. The component system stays; the *interface* changes

Building "with AI, not on components" changes how a page is **authored**, not
how it is **stored**. Pages remain a validated tree of typed components, because
that is precisely what makes an AI edit checkable:

> "Set `heading` on `hero-demo01`" can be validated. "Here is some new HTML"
> cannot.

Remove the structure and you lose per-component editing, safe undo, the
renderer, and every guarantee in `normalizeProps`. **Conversation on top,
components underneath.** Manual controls stay as a fallback — a typo should not
cost an API call.

### 3. Plugins require a rebuild, and that is not negotiable

WordPress plugins work because PHP interprets files per request. **Next.js
compiles at build time.** A dropped-in folder cannot become live code without
rebuilding. Phase 30 covers what is actually achievable; pretending otherwise
would produce a broken feature.

---

## Completed — Phases 1–14, 18, 20, 22, 23, 24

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
| 12 | Operations documentation | `OPERATIONS.md` — backup, **verified** restore drill, deployment, update checklist |
| 13 | Editable settings | Name, description and site URL; `siteUrl` feeds public page metadata |
| 14 | Uploads inside the editor | Upload panel and drag-and-drop in the image picker, through the same action |
| 18 | Page revisions | Snapshot before every save, structural comparison, restore-as-a-save, pruned on write |
| 20 | Users and administrators | `/admin/users`, own-password change, last-account guard, CLI reset, sign-in rate limiting |
| 22 | Installation state and lock | `Installation` row, version recorded and shown, `/install` refuses with a real screen |
| 23 | Installation wizard | Seven steps at `/install`; installer-owned Prisma client, so the only restart is the last line |
| 24 | Clean-environment install test | Two installs from a fresh tree into two empty databases; `RELEASE-CHECKLIST.md`; five install-only bugs fixed |

> **Blocking gap:** a successful AI round trip has never been observed — no API
> key has been available. Tolerable while AI was one feature among many. Once
> the editor *is* AI, it stops being optional. **Verify before Phase 16.**

---

# Track A — Authoring

## Phase 12 — Operations documentation ✅ done

**Goal.** Make the data that already exists survivable.

There is no written procedure for backing up or restoring a customer's content.
That is the gap that loses work.

- ✅ `pg_dump` / `pg_restore` with a *verified restore* step
- ✅ `public/uploads/` backup guidance — the database is not the whole site
- ✅ Production deployment: `npm ci` → `npm run build` → `npm start`
- ✅ Pre-update checklist: back up, restore into a scratch database, then update
- ✅ `OPERATIONS.md`, referenced from the README

**Delivered.** The restore drill was *executed*, not just written: a `-Fc` dump
of the live database restored into a scratch database, row counts compared
across all six tables, page block counts compared (13 / 9 / 1 / 0) and the
`_prisma_migrations` history confirmed to survive — which is what makes the
"migrate a scratch copy before updating" step in §7 valid. Scratch database
dropped afterwards; nothing live was touched.

The deployment section is **documented but not executed** — this project has
only ever run under `npm run dev`. The section says so in place rather than
implying otherwise. Phase 23's wizard supersedes most of it.

**Covers** §14, §17 · **Size** S · **Risk** none

---

## Phase 13 — Editable settings ✅ done

**Goal.** Change your site's name without opening `psql`.

Also a prerequisite for the AI editor: the site description is fed into every
prompt, so a good one measurably improves output.

- ✅ Editable name, description, **site URL** (§5 asks for it; nothing stores it)
- ✅ Server Action following the existing validation and auth pattern

**Delivered.** `Project.siteUrl` added by migration `add_site_url`.
`updateSettingsAction` guards with `getActionUser()` and takes **no project id
from the form** — the row it writes is the one `getCurrentProject()` returns,
because a public POST endpoint has not earned the right to name its own target.

The site URL is normalised on the way in: a bare `example.com` becomes
`https://example.com`, trailing slashes, query strings and fragments are
stripped, and anything that is not `http`/`https` is refused — a stored
`javascript:` URL would eventually be rendered as a link. 29 assertions in
`npm run test:settings`.

Rather than store a value nothing reads, the site URL now feeds
`metadataBase` on the public site, so published pages carry a correct absolute
`<link rel="canonical">`. **Blank emits no canonical at all** — a guessed
domain would actively tell search engines the real page is elsewhere. Both
branches verified in the browser.

**Covers** §8 · **Size** S · **Risk** low

---

## Phase 14 — Uploads from inside the editor ✅ done

**Goal.** Add an image while building a page, without leaving for the Media
screen — and have it land in the library like any other file.

Today the editor's picker can only choose from what is already uploaded; you
have to open Media in another tab first.

**Deliverables**

- **Upload button inside the image picker**, and drag-and-drop onto the image
  field
- The upload goes through **the same `uploadMediaAction`** as the Media screen —
  same magic-byte validation, same SVG refusal, same constructed filename
- The new file therefore **appears in `/admin/media` automatically**. It is one
  library, reachable from two places, not two stores
- Newly uploaded image is selected immediately, and its alt text carries into
  the block as it does now
- Alt text promptable at upload time, since that is the moment you know what the
  picture is

**Why it is small:** the pipeline already exists. This is a second entry point
to it, not a second implementation.

**Delivered.** `uploadMediaAction` gained two things and no new logic: an
optional `alt` field, and the created row in its return value. That return is
what lets the editor select the new image immediately — and is the reason there
is one action rather than an editor-only twin.

Dropping a file on the image thumbnail **opens the picker with the file already
staged**, so dropping and clicking end in the same flow and both ask for alt
text. The alt field is seeded from the filename, because correcting three words
is something people do and composing a sentence is something they skip.

Client-side type and size checks were added for a faster answer, and are
explicitly a courtesy: the server re-checks everything and remains the only
opinion that counts.

**Covers** direct request · **Size** S · **Risk** low

---

## Phase 15 — Multiple AI providers

**Goal.** The AI menu offers more than Claude, and the choice does not weaken
any safety guarantee.

Doing this **before** the AI editor is deliberate: the editor needs tool-calling
as well as structured output, and both differ per provider. Designing the
abstraction once is far cheaper than retrofitting it around a finished editor.

**Provider support for what we actually rely on**

| Provider | Structured output | Tool calling | Notes |
|---|---|---|---|
| **Anthropic** (Claude) | `output_config.format` — JSON Schema | ✅ | Current implementation |
| **OpenAI** (GPT) | `response_format` json_schema, `strict: true` | ✅ | Closest match |
| **Google** (Gemini) | `responseSchema` + JSON mime type | ✅ | OpenAPI-subset schema; needs a dialect translation |
| **Ollama / local** | `format: json` only — no strict schema | partial | Weakest; see below |

**Deliverables**

- A `Provider` interface: `generateStructured(schema, system, messages)` and
  `runTools(tools, ...)`
- One adapter per provider, each translating our generated JSON Schema into that
  provider's dialect
- Settings screen: provider dropdown → model list for that provider → its own
  API key. **Keys stored per provider**, so switching back does not mean
  re-entering one
- Test connection works for whichever is selected
- Capability flags, so a provider that cannot do strict schemas is *labelled*
  rather than silently worse

**The safety story is unchanged, and this is the point.** `parsePageDocument`
and `normalizeProps` already treat every AI response as untrusted. A weaker
provider produces *worse* pages, never *unsafe* ones — the repair layer catches
the difference. That is why supporting Ollama is acceptable at all.

**Notes and risks**

- **Schema dialects differ.** Gemini rejects some JSON Schema constructs we emit
  (`const`, some `anyOf` shapes). The adapter must translate, and the
  `test:blocks` suite should assert each dialect round-trips.
- **Do not offer a provider you have not tested end to end.** A dropdown entry
  that fails on first use is worse than an absent one.
- Keep Anthropic as the default — it is the one currently proven.

**Covers** direct request, RTCFR §9 · **Size** M–L · **Risk** medium

---

## Phase 16 — The AI-first editor ★

**Goal.** Build and change pages by describing what you want.

Today AI can generate a whole page or edit one *pre-selected* component. Neither
is conversational, and neither can add, delete or reorder anything.

**How it works.** Give the model **tools** mapping exactly onto the pure
functions already in `lib/blocks/operations.ts`:

| Tool | Existing function |
|------|-------------------|
| `add_component` | `addComponent` |
| `update_component` | `updateComponentProps` |
| `delete_component` | `deleteComponent` |
| `move_component` | `moveComponent` |
| `replace_page` | full-document generation |

The model requests operations; **the server decides whether to carry them out.**
Every call is validated against the component definitions first, so an AI change
still cannot take a shape you could not produce by hand.

This is the tool architecture the RTCFR brief asked for in §14 — the functions
have been waiting since Phase 6.

```
"Add a testimonials section after the features, and make the hero shorter"
        ↓
Tool-use loop (server-side, provider-agnostic after Phase 15)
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
- **Session conversation history**, so *"actually make it shorter"* refers to
  what just happened
- Multi-step changes from one instruction
- **Undo / redo stack** covering AI *and* manual edits, `Ctrl+Z` / `Ctrl+Shift+Z`
- A change summary each turn — *"Added testimonials, shortened the hero"*
- Manual palette and properties panel retained as fallback
- Nothing saved until you press Save

**Notes and risks**

- **Cost per turn rises** — a tool loop makes several calls. Show token usage;
  keep the manual path for small fixes.
- **Partial failure:** if call 3 of 5 is invalid, apply the valid ones and say
  which were refused. Never apply half a change silently.
- Undo is a **session** stack, lost on reload. Phase 18 makes it durable.

**Covers** RTCFR §14–§16 · **Size** L · **Risk** medium-high

---

## Phase 17 — Header and footer templates ★

**Goal.** Site-wide header and footer, edited like pages, appearing where you
choose.

**Deliverables**

- `Template` model — `type: header | footer`, name, the same block JSON, display
  conditions, active flag
- **Edited with the same editor and the same AI** as pages. New block types for
  what headers need: nav bar, logo, link row, footer columns
- Rendered around page content on the public site
- Menus live *inside* a header rather than as a separate module — one fewer
  concept, and menu links get a page picker so they cannot silently 404

**Display conditions**

| Mode | Meaning |
|------|---------|
| **Everywhere** | Every page on the site |
| **Only on** | A chosen list of pages |
| **Except on** | Every page except a chosen list |

Later additions once the model proves itself: *all posts*, *pages matching a
path prefix*, *the homepage only*.

Several headers may exist. When more than one matches, **most specific wins** —
only-on beats except-on beats everywhere — and the admin **flags a genuine tie
rather than picking silently**. Every page can show which header and footer it
will get, so the rule is never a mystery.

**Covers** §8, direction change · **Size** M–L · **Risk** medium

---

## Phase 18 — Page revisions ▸ suggested ✅ done

**Goal.** Recover a page after a bad change, including a bad AI change.

The single most valuable safety net once the editor is conversational. Session
undo disappears on reload; this does not.

- ✅ A snapshot on every save, retaining the last N (configurable, default 20)
- ✅ Compare a revision with what is current
- ✅ Restore a revision as a new save, never destroying what came after
- ✅ Records who and what — a person's edit, or which AI instruction produced it
- ✅ Prune ~~on a schedule~~ **on write** so the table cannot grow without bound

**Delivered.** A revision holds the content a page had **before** a save
replaced it, not after. Every row is therefore a state you can return to and
the current page is never stored twice.

Pruning happens on write rather than on a schedule — a deliberate deviation. A
cron job is one more thing to install and one more thing to forget; trimming
after each insert keeps the table bounded at every moment with no operator step
at all. `PAGE_REVISION_LIMIT` sets the depth; 0 disables history.

Comparison is **structural, not textual**: components are matched by id, so a
component that moved is recognised rather than reported as one deletion and one
addition. Labels are written from the reader's point of view — a component
missing from the page now is one that restoring *brings back*, so it reads
"restores" in green rather than "removed" in red.

A snapshot can never fail a save. If the history write throws, it is logged and
the save proceeds: trading a working editor for a history feature would be the
wrong way round.

AI attribution is threaded from the panel that produced it, so a revision can
say *"make the hero more premium"* rather than merely "AI". Undoing an AI change
drops the attribution rather than crediting the AI with taking it back.

**Why here:** Phases 16 and 17 both let AI rewrite large amounts at once. This
is the phase that makes that comfortable rather than nervous.

**Size** M · **Risk** low

---

## Phase 19 — Theme and design tokens ▸ suggested

**Goal.** Set a customer's brand once, and have every block follow it.

Block colours and fonts are currently hardcoded Tailwind classes, so every
customer site looks identical unless each block is edited individually. For an
agency running many installations, this is the highest-leverage change on the
list.

- Brand colours, heading and body fonts, corner radius, section spacing scale —
  set in Settings
- Blocks read tokens instead of literal classes (CSS custom properties, so
  Tailwind's literal-class requirement still holds)
- A theme preview showing every block under the current tokens
- **AI can propose a palette** from the site description — a natural fit for the
  structured-output layer

**Size** M · **Risk** medium — touches all nine blocks

---

# Track B — The installable product

## Phase 20 — Users and administrator management ✅ done

- ✅ `/admin/users` — list, add, remove
- ✅ Change your own password (requires the current one)
- ✅ **Refuse to delete the last account** — otherwise the CMS locks itself out
- ✅ Deleting a user revokes their sessions (cascade already in the schema)
- ✅ Password reset by ~~one-time link~~ **a documented CLI reset**
- ✅ **Rate limiting on sign-in**

**Delivered.** The last-account check counts users *in the action*, not in the
page that rendered the button — between render and click, someone else may have
deleted the other account.

**Password reset is CLI, not email.** `npm run auth:reset -- <email>` generates
or accepts a password and **revokes every session for that account**; a reset
that leaves old sessions working has not taken the account back. A one-time
link would need SMTP, which is a large dependency to add to a product whose
selling point is that it installs anywhere — and whose operator has a terminal.

**Rate limiting is in-process**, a Map rather than a table or Redis. This is one
Node process per customer, so that Map sees every attempt that reaches the
application. The costs are stated in the file rather than hidden: a restart
clears the counters, and it does not survive horizontal scaling — if this ever
runs behind more than one process, that file is what must change.

Attempts count against **both** the email and the IP. Per-email alone lets an
attacker spread guesses across accounts; per-IP alone lets a botnet through.
`x-forwarded-for` is client-settable unless you control the proxy, which is
precisely why the email counter exists beside it. Only failures count, so a busy
afternoon of signing in never accumulates toward a lockout. 9 assertions in
`npm run test:auth`.

**Covers** §8, §9 · **Size** M · **Risk** low

> Still no roles. Everyone who signs in is an administrator, which is what the
> document asks for. Roles become worth adding only alongside plugins (Phase 30).

---

## Phase 21 — Storage abstraction

**Goal.** Make S3 a later swap rather than a later rewrite.

- A `Storage` interface: `save`, `delete`, `url`
- `LocalStorage` — current behaviour, identical output
- Selected by config, so a future `S3Storage` needs no call-site changes
- Validation stays *outside* storage; it applies whatever the backend

**Covers** §15 · **Size** M · **Risk** low

---

## Phase 22 — Installation state and lock ✅ done

- ✅ `Installation` table: `installedAt`, `cmsVersion`, ~~`siteUrl`~~
- ✅ CMS version from `package.json`, recorded at install, shown in the admin
- ✅ `/install` refuses when installed, with an **"Installation already
  completed"** screen — not a silent redirect
- ✅ No public route can reset or reinstall

**Delivered.** **No `siteUrl` on this table** — a deliberate departure. The
roadmap listed one, but Phase 13 has since put an editable `siteUrl` on
`Project`, and a second copy here would be wrong the first time anybody changed
it in Settings.

**The lock is the row's existence, in the database rather than a file.** A
deployment is defined by the database it points at — that is the tenancy model
— so a copied directory or a rebuilt container aimed at an existing database is
correctly seen as installed, while the same code against an empty one is not.

`isInstalled()` **fails closed**: if the database cannot be read it answers
"installed". A transient outage must never make a live deployment look fresh,
because the failure mode is reinstalling over real content.

A second migration backfills the row for deployments that predate the table,
dated from the earliest account. Without it an existing site would advertise
its own `/install` as available. The version is recorded as `unknown` rather
than guessed, and treated as "no baseline" so Phase 26's update check is not
handed a false one.

`recordInstallation` uses `create` and swallows the duplicate-key error, so two
concurrent first-run requests produce one installation and the loser cannot
overwrite the winner's `installedAt`.

**Covers** §10, §16 · **Size** S · **Risk** low — must land *before* Phase 23

---

## Phase 23 — The installation wizard ★ ✅ done

**Decision taken: option A**, with one change that removes its only real cost.
The installer **brings its own Prisma client**, built from the credentials just
typed, and runs `prisma migrate deploy` in a child process with `DATABASE_URL`
in that child's environment. Neither touches the singleton in `lib/db.ts`, so
the whole wizard completes without a restart and the restart lands on the
*success* screen — a line of instructions, not a step in the flow that can go
wrong.

Option B was rejected on cost rather than difficulty: a runtime config file
holding database credentials is a new secret to gitignore, permission-restrict
and keep out of the Phase 25 ZIP, it travels silently when a directory is
copied, and it needs precedence rules against the environment variable.
Revisit it only if this must install somewhere the operator cannot restart the
process.

**Two bugs this found, both fatal to a real install and neither visible on a
developed machine:**

- `isInstalled()` and `getInstallation()` threw on an empty database, because
  the `Installation` table does not exist before the first migration. Failing
  closed was right for an unreachable database and exactly wrong here: the
  wizard would have refused to run on the only kind of database it exists to
  install into. Missing-table is now told apart from unreachable.
- The public site returned 500 rather than "nothing here yet" on a
  pre-migration database, so a new operator's first visit to their own homepage
  was an error page.

Driver errors are mapped to actionable text (*"Nothing is listening on that
host and port. Is PostgreSQL running?"*), which required walking the error's
`cause` chain — Prisma wraps the driver, so the outer message says only
"Invalid `prisma.$queryRaw()` invocation" and matching on it silently fell
through.

Command output is shown verbatim so failures are diagnosable, with the
password redacted on the way out — Prisma echoes the datasource URL on several
paths, which would otherwise print it on screen.

```
/install
  1. Welcome          requirements check — Node version, write permissions
  2. Database         host, port, name, user, password
                      [ Test connection ]  ← must pass before continuing
  3. Site             website name, website URL
  4. Administrator    name, email, password
  5. AI (optional)    provider, model, key — skippable
  6. Install          migrate → seed → create admin → record installation
                      live progress, real message on failure
  7. Done             link to sign in
```

- Every step validated server-side; public until it locks itself
- A failed install leaves a recoverable state, not a half-migrated database
- The CMS must install and work **without** an AI key

### Two problems to solve here

**1. Next.js reads `process.env` at startup.** Writing `.env` mid-install does
not affect the running process. WordPress gets away with this because PHP
re-reads per request; Node does not.

| Option | Trade-off |
|---|---|
| **A.** Write `.env`, ask for a restart | Simple, predictable. One manual step in a guided flow |
| **B.** Read `DATABASE_URL` from a runtime config file, lazily | Fully guided, no restart. More moving parts, and the file becomes a secret to protect |

*Original recommendation:* B. **Decided: A**, because the installer never needs
the app's client — it has the credentials in hand and can build its own. That
removes the restart from the flow without adding a second secrets file. See the
note at the top of this phase.

**2. `prisma migrate deploy` needs the Prisma CLI**, currently a `devDependency`
and absent from a production install. Move `prisma` to `dependencies` and invoke
it via `child_process`, capturing output so the wizard shows real progress and
real errors.

**Covers** §5, §6 · **Size** L · **Risk** high — test hardest

---

## Phase 24 — Clean-environment installation test ✅ done

Everything before this was tested where the database, schema and config already
existed. That is not the same as installing.

- ✅ Fresh empty database, fresh unzip, no `.env`
- ✅ Walk `/install` end to end; confirm migrations, admin, settings, lock
- ✅ Repeat against a **second** database to prove installations stay isolated
- ✅ A release checklist, run before every package — `RELEASE-CHECKLIST.md`

**This phase earned its place.** Five bugs, all fatal to a real install, none
visible on a developed machine:

| Found | Why development never showed it |
|---|---|
| `npm ci` produced **no Prisma client**, so `next build` could not resolve `@/generated/prisma/client` | The client is generated and git-ignored; a dev machine always has one already |
| **`lib/db.ts` threw at import** when `DATABASE_URL` was unset — so `/install`, the page whose job is to *write* `.env.local`, could not render without it. The installer was unreachable on exactly the installations it exists for | A dev machine always has `.env.local` |
| `isInstalled()` **failed closed on a missing table**, so the wizard refused the empty database it was built to fill | The table always exists once you have migrated once |
| The public site **500'd on a pre-migration database** | Same |
| A fresh site **404'd at its own root** | A dev database always has pages |

`db.ts` now builds its client on first use behind a Proxy rather than at import,
which is the smallest change that makes the installer reachable while leaving
every call site untouched. `postinstall` runs `prisma generate`.

**Verified twice, through the browser**, on two empty databases from one clean
tree: wizard rendered with no `.env.local`, connection tested, seven steps
walked, migrations applied, account and site created, AI deliberately skipped,
lock engaged afterwards. Both databases ended with exactly one user, one site
and one installation row, neither touching the other. Failure paths confirmed to
write nothing: a malformed AI key stopped the install with zero tables created
and no `.env.local` on disk.

**Covers** §18, §19 · **Size** M · **Risk** — where the installer's real bugs
surface

---

## Phase 25 — Distributable package

- `npm run package` → `ict-cms-<version>.zip`
- **Includes:** source, `package.json`, `package-lock.json`, `prisma/` with
  migrations, `public/` assets, `.env.example`, docs
- **Excludes:** `node_modules`, `.next`, `.git`, any `.env*` but the example,
  `public/uploads`
- Install guide inside the ZIP
- The script **fails loudly** if a real `.env` or any API key would be swept in

**Covers** §13 · **Size** M · **Risk** medium — a secret in a ZIP is the failure
that matters

---

## Phase 26 — Update and versioning

- Documented update: back up → unzip over → `npm ci` → `npm run build` →
  `prisma migrate deploy` → restart
- Version comparison on boot; admin notice when code is newer than the record
- Explicit guarantee that uploads and content survive
- Rollback procedure

**Covers** §16 · **Size** M · **Risk** medium — migrations against real data

---

# Track C — Content modules and extensibility

## Phase 27 — Posts and blog

- `Post`: title, slug, excerpt, the same block JSON, status, published date,
  author
- Reuses the editor, renderer and **AI flow unchanged** — a post is a page with
  a date and an author
- `/blog` index and `/blog/[slug]`, published-only
- Headers and footers apply through the same display conditions

**Covers** §8 · **Size** M · **Risk** low — mostly reuse

---

## Phase 28 — SEO

- Per page and post: meta title, meta description, OG image, `noindex`
- Fallbacks — page title, site description — so blank fields are safe
- `sitemap.xml` and `robots.txt` from published content
- **AI-assisted:** generate a meta description from the page's own blocks

**Covers** §8 · **Size** M · **Risk** low

---

## Phase 29 — Forms ▸ suggested

**Goal.** A contact form, which every customer site needs and none can currently
have.

- A `form` block: fields configured in the properties panel
- Submissions stored in the database and listed in the admin
- Email notification, spam honeypot, rate limiting
- **AI can build a form from a description** — "a quote request form with
  company, volume and destination"

**Size** M · **Risk** medium — the first block that accepts *public* input, so
validation matters more than anywhere else

---

## Phase 30 — Plugins ★

**Goal.** A Plugins section in the admin, and a real extension path.

### The constraint, stated first

**Next.js compiles at build time.** Dropping a folder into `plugins/` cannot
make it live code the way WordPress does. Three models exist, and only two are
honest:

| Model | How | Verdict |
|---|---|---|
| **1. Built-in modules, toggled** | Features ship in the codebase; the admin enables, disables and configures them | ✅ **Do this.** No rebuild, no risk, works today |
| **2. npm packages + rebuild** | `npm install ict-cms-plugin-x` → rebuild → registered | ✅ **Do this** as the third-party path. Needs terminal access, which a self-hosted operator has |
| **3. Runtime code loading** | Load JavaScript from a folder at request time | ❌ **No.** Arbitrary code execution by design, and Next.js does not support it cleanly |

Anyone promising WordPress-style drop-in plugins on Next.js is either rebuilding
behind the scenes or running arbitrary code. Say which one you are doing.

### What a plugin can extend

The architecture is already definition-driven, which makes these clean seams:

| Extension point | Mechanism | Difficulty |
|---|---|---|
| **New block types** | Append to `BLOCK_DEFINITIONS` + the component registry | **Easy** — the whole system is built on this. Editor, renderer, properties panel *and AI* pick a new block up for free |
| New admin pages | Register a route + sidebar entry | Easy |
| Lifecycle hooks | `onPageSave`, `onPublish`, `onMediaUpload` | Medium |
| New AI tools | Add to the Phase 16 tool set | Medium |
| Public routes | e.g. a shop, a directory | Medium |

**The block registry is the best plugin surface you have.** Because
`BLOCK_DEFINITIONS` is pure data, a plugin that adds one block automatically
gains an editor UI, a properties panel, renderer support, JSON-Schema generation
and AI awareness — with no plugin-specific code in any of them. That is worth
protecting as the design settles.

**Deliverables**

- `/admin/plugins` — installed list, enable/disable, per-plugin settings,
  version, and what each one contributes
- A `Plugin` manifest: name, version, CMS version range, extension points used
- A registry loaded at build time from installed packages
- `Plugin` table recording enabled state and settings per installation
- Two reference plugins built in, proving both directions: one adding a block,
  one adding an admin page
- Documentation for authors, including **which CMS versions a plugin supports**
- **Disabling a plugin must not delete its content** — blocks it contributed
  render as "unavailable" placeholders, exactly like the existing unknown-block
  fallback, and return when re-enabled

**Notes and risks**

- **Version compatibility is the hard part.** A plugin built for CMS 1.2 may
  break on 1.4. The manifest declares a range and the admin refuses to enable a
  mismatch.
- **Plugin code is your code.** There is no sandbox. Say so in the docs.
- Do not start this until the block schema is stable — plugins turn it into a
  public API you cannot casually change.

**Covers** direct request · **Size** L · **Risk** high

---

## Phase 31 — CLI installer *(optional)*

`npx create-ict-cms my-site`. The document says this comes only after the
browser installer is stable. Nothing depends on it.

**Covers** §20 · **Size** M · **Risk** low

---

## Order and dependencies

```
Track A — authoring
12 Ops ─┬─ 13 Settings ─┬─ 14 Editor uploads
        │               └─ 15 Multi-provider AI ─── 16 AI editor ★
        │                                               │
        │                                    17 Header/footer ★
        │                                    18 Revisions
        │                                    19 Theme
        │
Track B — product
        └─ 20 Users
           21 Storage
           22 Install state ─── 23 Wizard ★ ─── 24 Clean test ─── 25 Package ─── 26 Updates

Track C — modules
           27 Posts ─── 28 SEO ─── 29 Forms ─── 30 Plugins ★ ─── 31 CLI
```

**Hard dependencies only:**

- 13 → 16 (site description feeds prompts)
- **15 → 16** (abstract providers *before* building the tool loop on one)
- 16 → 17 (headers are edited with the AI editor)
- 22 → 23 → 24 → 25 → 26
- 27, 28, 29 → 30 (the block schema must settle before plugins make it public)

**Suggested sequence**

```
12 → 13 → 14 → 15 → 16 → 18 → 17 → 19 → 20 → 22 → 23 → 24 → 25 → 21 → 27 → 28 → 29 → 26 → 30 → 31
```

Reasoning for the less obvious placements:

- **14 early** — small, self-contained, removes daily friction now
- **15 before 16** — retrofitting provider abstraction around a finished tool
  loop costs far more than building it in
- **18 before 17** — revisions before the phase that lets AI rewrite site-wide
  templates
- **24 before 25** — no point packaging an installer that has not been proven
- **30 last** — plugins make the block schema a public API

---

## Where AI now sits

After Phase 16, AI is the primary way the CMS is used.

| Phase | AI touchpoint |
|-------|---------------|
| 13 | Site description feeds every prompt |
| 15 | **Any provider** — Claude, GPT, Gemini, local |
| 16 | **The editor itself** — tool-driven build, edit, add, delete, reorder |
| 17 | Headers and footers authored the same way |
| 19 | Palette proposed from the site description |
| 23 | Optional, skippable installer step — installs fine without a key |
| 25 | No API key may ever be packaged; enforced by the script |
| 27 | Posts inherit the whole flow with no new AI code |
| 28 | Meta descriptions from a page's own blocks |
| 29 | Forms built from a description |
| 30 | Plugins can contribute new AI tools |

Each customer supplies their own key. None is ever bundled.

---

## Honest risks

| Risk | Where | Mitigation |
|------|-------|------------|
| **AI round trip still unverified** | before 16 | Blocking. The editor depends on it entirely |
| Provider dialects reject our schema | 15 | Translate per adapter; assert each in `test:blocks`; never ship an untested provider |
| AI mangles a page | 16 | Undo stack, change summary, manual fallback, nothing saved until Save |
| Cost per edit rises with a tool loop | 16 | Show usage; keep the manual path |
| Ambiguous header/footer match | 17 | Specificity rule; flag ties rather than choose silently |
| Theme change breaks a block's contrast | 19 | Theme preview covering every block on every background |
| Installer half-fails | 23 | Test connection before any write; recoverable steps; repeat on empty databases |
| ~~Runtime-config decision made late~~ | 23 | **Decided: A**, installer-owned client, restart on the success screen |
| A secret ships inside a ZIP | 25 | Packaging fails loudly rather than filtering silently |
| Public form spam or injection | 29 | Honeypot, rate limit, server-side validation, stored as data never markup |
| Plugin breaks after a CMS update | 30 | Manifest version range; refuse to enable a mismatch |
| Plugin content lost when disabled | 30 | Unknown-block placeholder, content preserved |
| Scope drift into multi-tenant SaaS | throughout | One deployment per customer. Not negotiable |

---

## Decisions taken

| Question | Decision |
|----------|----------|
| Manual editing after the AI editor? | **Kept as a fallback** — a typo should not need an API call |
| Header/footer display conditions | **Everywhere / only on / except on**, most specific wins, ties flagged |
| Undo depth | Session stack now (16), durable revisions at 18 |
| Page storage | **Stays a validated component tree** — what makes AI edits checkable |
| Tenancy | **One deployment per customer**, separate database |
| Editor uploads | **One media library, two entry points** — never a second store |
| AI providers | **Pluggable, Anthropic default**; repair layer keeps weak providers safe |
| Plugin model | **Built-in toggles + npm packages with rebuild.** No runtime code loading |

---

## Still outstanding from earlier work

- **A successful AI round trip has never been observed.** Now blocking Phase 16.
- ~~No rate limiting on sign-in~~ — done in Phase 20, in-process.
- **The public site is `force-dynamic`** — every request hits the database.
  Worth caching with revalidate-on-save before a real customer site goes live.
