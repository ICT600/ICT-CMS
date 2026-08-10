# Roadmap

Combining the two specifications:

- **RTCFR brief** — an AI-first CMS for building and editing pages
- **Installable Architecture** — a distributable CMS product, installed once per
  customer against its own PostgreSQL database

The AI layer stays and becomes a feature *of* the installable product.

---

## The tenancy model, stated once

The Installable Architecture document describes **one deployment per customer**,
not one application serving many customers:

```
Master ICT CMS codebase (git)
        │
        ├── ZIP ──▶ Customer A deployment ──▶ Database A
        ├── ZIP ──▶ Customer B deployment ──▶ Database B
        └── ZIP ──▶ Customer C deployment ──▶ Database C
```

Each deployment is a separate Node process with its own `.env` and its own
database. Nothing in the code needs a `tenantId`, and no request ever has to
decide which customer it belongs to.

This matters because it means **the current single-project code is already
correct**. Phases 12–23 wrap an installer, a package and operational procedures
around it — they do not require re-architecting what exists.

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

**Not yet verified:** a successful AI round trip. Everything up to the provider
call is tested; no API key has been available.

---

## Phase 12 — Operations documentation

**Goal.** Make the data that already exists survivable.

Nothing here is optional-but-nice: today there is no written procedure for
backing up or restoring a customer's content, and that is the gap that loses
work.

**Deliverables**

- `pg_dump` / `pg_restore` procedure, with a *verified restore* step
- `public/uploads/` backup guidance — the database is not the whole site
- Production deployment: `npm ci` → `npm run build` → `npm start`, Node version,
  process manager notes
- Pre-update checklist: back up, restore into a scratch database, then update
- `OPERATIONS.md`, referenced from the README

**Covers** §14, §17 · **Size** S · **Risk** none — documentation only

---

## Phase 13 — Editable settings

**Goal.** Change your site's name without opening `psql`.

`/admin/settings` currently renders the project read-only. That is the smallest
gap with the most daily friction.

**Deliverables**

- Editable name, description, and **site URL** (§5 asks for it; nothing stores
  it yet)
- Description feeds the AI prompts, so this directly improves generation quality
- Server Action with the same validation and auth pattern as pages

**Covers** §8 · **Size** S · **Risk** low

---

## Phase 14 — Users and administrator management

**Goal.** More than one person can use the CMS.

Today exactly one account can exist, created at setup, with no way to add a
second or change a password.

**Deliverables**

- `/admin/users` — list, add, remove
- Change your own password (requires the current one)
- **Refuse to delete the last remaining account** — otherwise the CMS locks
  itself out permanently
- Deleting a user revokes their sessions (cascade already in the schema)
- Password reset via a one-time link, or documented CLI reset

**Covers** §8, §9 · **Size** M · **Risk** low

> Still no roles. Everyone who signs in is an administrator. Roles are a V2
> concern and the document does not ask for them.

---

## Phase 15 — Storage abstraction

**Goal.** Make S3 a later swap rather than a later rewrite.

`lib/media.ts` calls `node:fs` directly. Every month this waits, there is more
media to migrate.

**Deliverables**

- A `Storage` interface: `save`, `delete`, `url`
- `LocalStorage` implementation — current behaviour, no change in output
- Chosen by config, so a future `S3Storage` needs no call-site changes
- Validation stays *outside* storage; it applies whatever the backend

**Covers** §15 · **Size** M · **Risk** low — behaviour identical when done right

---

## Phase 16 — Installation state and lock

**Goal.** The system knows whether it has been installed, explicitly.

Right now "installed" is inferred from *does a user row exist*. The installer
needs something firmer, and §10 asks for a real message rather than a redirect.

**Deliverables**

- `Installation` table: `installedAt`, `cmsVersion`, `siteUrl`
- CMS version from `package.json`, recorded at install and shown in the admin
- `/install` refuses to run when installed, with an **"Installation already
  completed"** screen — not a silent redirect
- No public route can reset or reinstall

**Covers** §10, §16 · **Size** S · **Risk** low — but must land *before* Phase 17

---

## Phase 17 — The installation wizard ⭐

**Goal.** A browser-guided first run: point it at an empty PostgreSQL database
and end up with a working CMS.

This is the centrepiece and the riskiest phase. It writes configuration and runs
migrations, so it gets built carefully and tested against a genuinely empty
database.

**Deliverables**

```
/install
  1. Welcome            requirements check — Node version, write permissions
  2. Database           host, port, name, user, password
                        [ Test connection ]  ← must pass before continuing
  3. Site               website name, website URL
  4. Administrator      name, email, password
  5. Install            migrate → seed → create admin → record installation
                        live progress, and a real message on failure
  6. Done               link to sign in
```

- Every step validated server-side; the wizard is a public route until it locks
- A failed install leaves a recoverable state, not a half-migrated database
- Credentials never reach the browser after submission

### Two problems to solve here

**1. Next.js reads `process.env` at startup.** Writing `.env` mid-install does
not affect the running process, so the app cannot simply "start using" the new
database. Two options:

| Option | How | Trade-off |
|---|---|---|
| **A. Write `.env`, then restart** | Installer writes the file and asks the operator to restart the server | Simple and predictable. One manual step in an otherwise guided flow |
| **B. Runtime config file** | `DATABASE_URL` read from `config/installation.json` at first use rather than from env; `lib/db.ts` constructs the client lazily | Fully guided, no restart. More moving parts, and the config file becomes a secret to protect |

*Recommendation:* **B for the database URL, with the environment variable kept
as an override.** It matches the document's "guided and repeatable" goal, and
`lib/db.ts` already constructs its client through a function, so the change is
contained. Decide this at the start of the phase — it shapes everything after.

**2. Running migrations from inside the app.** `prisma migrate deploy` needs the
Prisma CLI, which is currently a `devDependency` and would be absent from a
production install. Move `prisma` to `dependencies` and invoke it via
`child_process`, capturing output so the wizard can show real progress and real
errors.

**Covers** §5, §6 · **Size** L · **Risk** high — the one phase to test hardest

---

## Phase 18 — Posts and blog

**Goal.** The one CMS module the document names that has no equivalent here.

**Deliverables**

- `Post` model: title, slug, excerpt, `content` as the same block JSON, status,
  published date, author
- Reuses the **existing editor, renderer and AI layer unchanged** — a post is a
  page with a date and an author
- `/blog` index and `/blog/[slug]`, published-only, same as pages
- AI generation and per-component editing work on posts for free

**Covers** §8 · **Size** M · **Risk** low — mostly reuse

---

## Phase 19 — Navigation and menus

**Goal.** A header and footer the customer controls.

**Deliverables**

- `Menu` and `MenuItem`: label, link, order, nesting one level deep
- Header and footer rendered on the public site from the menu
- Link picker offering existing pages, so menu links cannot silently 404
- Drag-free reordering (up/down), consistent with the editor

**Covers** §8 · **Size** M · **Risk** low

---

## Phase 20 — SEO

**Goal.** Per-page control over what search engines and social previews show.

**Deliverables**

- Per page and post: meta title, meta description, OG image, `noindex`
- Sensible fallbacks — page title, site description — so blank fields are safe
- `sitemap.xml` and `robots.txt` generated from published content
- **AI-assisted:** generate a meta description from the page's own blocks. A
  natural fit for the existing structured-output layer

**Covers** §8 · **Size** M · **Risk** low

---

## Phase 21 — Distributable package

**Goal.** A ZIP you can hand to a deployment.

**Deliverables**

- `npm run package` producing `ict-cms-<version>.zip`
- **Includes:** source, `package.json`, `package-lock.json`, `prisma/` with
  migrations, `public/` static assets, `.env.example`, docs
- **Excludes:** `node_modules`, `.next`, `.git`, any `.env*` except the example,
  `public/uploads`
- An install guide inside the ZIP: unzip → `npm ci` → `npm run build` →
  `npm start` → open `/install`
- The packaging script refuses to run if a real `.env` would be swept in

**Covers** §13 · **Size** M · **Risk** medium — an accidental secret in a ZIP is
the failure that matters

---

## Phase 22 — Clean-environment installation test

**Goal.** Prove the whole thing works somewhere that has never seen this project.

Everything before this has been tested on a machine where the database, the
schema and the config already existed. That is not the same as installing.

**Deliverables**

- Fresh empty database, fresh unzip, no `.env`
- Walk `/install` end to end and confirm: migrations applied, admin created,
  settings written, installation locked, `/install` refuses to re-run
- Repeat against a **second** database to prove two installations stay isolated
- Documented as a release checklist, run before every package

**Covers** §18, §19, §21-phase-7 · **Size** M · **Risk** — this is where the
installer's real bugs surface

---

## Phase 23 — Update and versioning process

**Goal.** Ship a new CMS version to an existing customer without losing content.

**Deliverables**

- Documented update: back up → unzip over → `npm ci` → `npm run build` →
  `prisma migrate deploy` → restart
- Version comparison on boot; admin notice when code is newer than the recorded
  installation
- Explicit guarantee that `public/uploads` and all content survive
- Rollback procedure

**Covers** §16 · **Size** M · **Risk** medium — migrations against real data

---

## Phase 24 — CLI installer *(optional)*

**Goal.** `npx create-ict-cms my-site`.

The document itself says this comes only "after the browser-based installer is
stable". Nothing depends on it.

**Covers** §20 · **Size** M · **Risk** low

---

## Order and dependencies

```
12 Ops docs ─────────────┐
13 Settings ─────────────┤
14 Users ────────────────┼──▶ independent, any order, all low risk
15 Storage ──────────────┘

16 Install state ──▶ 17 Install wizard ──▶ 21 Package ──▶ 22 Clean test ──▶ 23 Updates

18 Posts ────────────────┐
19 Menus ────────────────┼──▶ independent of the installer track
20 SEO ──────────────────┘

24 CLI  (after 22)
```

**Two tracks that do not block each other:** the *product* track (16 → 17 → 21 →
22 → 23) and the *content modules* track (18, 19, 20). Phases 12–15 are quick
wins that can be taken first or slotted between.

**Suggested sequence:** 12 → 13 → 14 → 16 → 17 → 22 → 21 → 15 → 18 → 19 → 20 →
23 → 24.

Phase 22 before 21 is deliberate: prove the installer works before building
packaging around it.

---

## Where AI fits

The Installable Architecture document does not mention AI. It stays, and the
merged product treats it as a first-class feature:

| Phase | AI touchpoint |
|-------|---------------|
| 13 | Site description feeds every AI prompt — better settings, better output |
| 17 | AI configuration becomes an **optional** installer step, skippable |
| 18 | Post generation and editing work through the existing layer, no new code |
| 20 | Meta descriptions generated from a page's own blocks |
| 21 | `AI_API_KEY` must never be packaged — enforced by the packaging script |

The AI layer is per-installation: each customer supplies their own key, and no
key is ever bundled.

---

## Honest risks

| Risk | Where | Mitigation |
|------|-------|------------|
| Installer half-fails, leaving a broken database | 17 | Test connection before any write; make each step recoverable; test on empty databases repeatedly |
| Runtime-config decision made late | 17 | Decide A vs B on day one of the phase |
| A secret ships inside a ZIP | 21 | Packaging script fails loudly rather than filtering silently |
| Migration damages customer data | 23 | Backup + verified restore before any update, documented in 12 |
| Scope drift into multi-tenant SaaS | throughout | One deployment per customer. Not negotiable without re-architecting |

---

## Still outstanding from earlier work

- **A successful AI round trip has never been observed** — no API key has been
  available. Worth closing before Phase 13, since settings feed the prompts.
- **No rate limiting on sign-in.** scrypt makes each attempt cost ~100ms, which
  is friction but not a control. Worth folding into Phase 14.
- **The public site is `force-dynamic`.** Correct, but every request hits the
  database. Caching with revalidate-on-save is worth doing before a real
  customer site goes live.
