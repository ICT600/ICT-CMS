# Handoff

State as of Phase 12, August 2026. Written to move this work into a fresh
session without losing what only existed in conversation.

---

## Where things stand

**Phases 1–14, 18, 20 and 22–24 are built.** The CMS works end to end: create a page,
edit it visually, preview it at three device widths, publish it, see it on the
public site. Media uploads work, now from inside the editor too. Authentication
works, with user management and sign-in rate limiting. Pages keep revisions.
Settings are editable. Content has a documented and **verified** recovery path —
[OPERATIONS.md](OPERATIONS.md).

**Phases 13, 14, 18 and 20 have not been clicked through.** All are behind
sign-in and the test browser has no session. Their pure logic is covered by
tests — 155 assertions across three suites — but no one has used the screens.
See the table below for exactly what that leaves unproven.

**One thing has never been verified: a successful AI round trip.** No API key
was ever available during development. Everything up to the provider call is
tested — settings, key masking, schema generation, context assembly, and a real
401 correctly translated — but nobody has yet seen the AI return a page.

That was tolerable while AI was one feature among several. **Phase 16 makes the
editor itself conversational, so verify before starting it.**

---

## Verify the AI first — 10 minutes

1. Get a key at [console.anthropic.com](https://console.anthropic.com/settings/keys)
2. Sign in → **AI** in the sidebar → paste the key → **Save settings**
3. **Test connection** — expect *"Connected to claude-opus-5. Replied: ready"*
4. Open any page in the editor → **Generate with AI** → describe a page
5. Select the hero → **Ask AI** → *"make this more premium"*

If any step misbehaves, that is the first thing to fix. Roughly $0.10–0.30 per
page generation on Opus 5, less on Sonnet.

---

## What is verified, and how

| Area | Evidence |
|------|----------|
| Database | `npm run db:test` — write, read, cascade delete |
| Blocks, AI schema, operations | `npm run test:blocks` — 109 assertions |
| Pages CRUD | Driven through a browser; duplicate slug, reserved slug, empty fields |
| Editor | Select, edit, add, reorder, duplicate, delete, save; verified in `psql` |
| Corrupt-document repair | Deliberately broken JSON in the database — 5 children → 3 valid blocks, `<script>` string absent from the DOM |
| Responsive preview | Computed styles inside the iframe at 388/766/1246px — grids and padding genuinely change |
| Public site | `/` → home, drafts 404, publish gate opens both ways |
| Media | Real PNG stored with a rebuilt filename; **text-file-as-PNG rejected on magic bytes**; **SVG rejected**; nothing written by either |
| Auth | All private routes 307; unknown email and wrong password give identical messages; sign-out deletes the row; `?next=` open redirect blocked |
| **Action guards** | Session revoked in the database while the cookie stayed — the proxy let it through and the action refused it |
| **Backup / restore** | `pg_dump -Fc` restored into a scratch database — all six tables' row counts identical, page block counts identical (13/9/1/0), `_prisma_migrations` intact. Scratch database dropped |
| Settings validation | `npm run test:settings` — 29 assertions, including `javascript:`/`data:`/`file:` refused and URL normalisation |
| Site URL → metadata | Set in the database, then read in the browser: `/about` → `canonical=https://…/about`, `/` → `canonical=https://…/`. Cleared → **no canonical emitted**, page still renders |
| Settings **form** | ⚠️ not driven in a browser — the test browser has no session and I will not enter your password. See below |
| Editor uploads | ⚠️ **not driven in a browser.** Types check, lint passes, `npm run build` succeeds — but nobody has dropped a file on the thumbnail |
| Revision comparison | `npm run test:blocks` — 8 of the 117 assertions cover the structural diff |
| Sign-in rate limiting | `npm run test:auth` — 9 assertions: lockout, IP rotation, per-account isolation, reset on success |
| CLI password reset | Run against a missing email: refused, and it listed the real accounts. **A real reset was never performed** — it would have changed your password |
| Revisions / Users screens | ⚠️ **not driven in a browser** — same session problem |
| **Install lock** | ✅ `/install` loaded in a browser: *"Installation already completed"*, dated 8 Aug 2026, version at install "not recorded", running 0.1.0. `/setup` still redirects |
| Installation backfill | Migration ran against this database — `installedAt` matches the earliest account exactly |
| **Installer, empty database** | ✅ Scratch database created, `.env.local` pointed at it, dev server restarted: the wizard rendered and all three requirement checks passed |
| Installer, failure paths | ✅ Driven in the browser — bad password → *"The user or password was rejected"*; closed port → *"Nothing is listening on that host and port"*; **Continue** stayed disabled throughout |
| Installer, success path | ✅ Via a script using the same modules: `migrate deploy` applied all 6 migrations, 9 tables created, user/project/installation rows written, **password absent from the captured output** |
| Installer lock after install | ✅ `/install` on the freshly installed scratch database → "already completed", version 0.1.0 |
| **Clean install, twice** | ✅ Fresh tree, no `.env.local`, no `node_modules`, two empty databases. Wizard walked end to end in the browser both times; each database ended with one user, one site, one installation row, neither touching the other |
| Install failure paths | ✅ Bad password, closed port, malformed AI key — each stopped the install with **zero tables created and no `.env.local` written** |
| Post-install routes | ✅ `/install` locked, `/login` renders, `/admin` 307s, `/` shows the empty-site screen |
| Production deployment | ⚠️ **partly** — `npm run build` succeeds; `npm ci`, `migrate deploy` and `npm start` never run in anger |
| AI success path | ❌ **never observed** |

---

## Local environment

- PostgreSQL 18.4, service `postgresql-x64-18`, database `ictcms`, port 5432
- `psql` is **not on PATH**: `& "C:\Program Files\PostgreSQL\18\bin\psql.exe"`
- Credentials live in `.env.local` (git-ignored). The password contains `@`,
  which **must** be percent-encoded as `%40` in `DATABASE_URL`
- Node 24, npm 11, Next.js 16.3, Prisma 7.9, React 19.2

**PowerShell quoting:** `psql -c "SELECT ... \"Page\""` mangles reliably. Write
the SQL to a file and use `-f`.

---

## Current database contents

| | |
|---|---|
| Users | 1 (yours) |
| Project | *My Website* |
| Pages | Home, About, Component showcase (published); contact-us (draft) |
| Media | 1 test image |
| AI key | none |

Things I changed while testing, undo freely:

- **About** was published to test the draft gate — set it back in Pages →
  About → Settings if you want
- **Component showcase** points at the test image; `npm run db:demo` resets it
- The test image can be deleted from Media whenever

---

## Gotchas that cost time

**Prisma schema change → restart the dev server.** The client is cached on
`globalThis` so it survives hot reloads, which means it keeps the pre-migration
version. Symptom: `Cannot read properties of undefined (reading 'findUnique')`.
Hit twice during development.

**One dev server per project directory.** Next 16 uses a lockfile. If port 3000
is taken by this project, that *is* the dev server.

**`server-only` will fail your build, and that is the point.** It caught two
real mistakes — a client component importing password policy, and another
importing media rules. The fix is always to split the pure values into their own
file (`lib/auth/policy.ts`, `lib/media-types.ts`), never to remove the guard.

**Testing React from the console:** `onBlur` is delegated via `focusout`, not
`blur`. State updates are async, so reading the DOM in the same call as the
click shows the *old* value — split them across two calls.

---

## Architectural decisions worth not relitigating

| Decision | Why |
|----------|-----|
| Pages stored as a component tree, not HTML | The only reason an AI edit can be validated |
| `BLOCK_DEFINITIONS` is pure data | One file drives renderer, properties panel *and* AI JSON Schema |
| AI schema generated from those definitions | The three can never drift apart |
| Component ids assigned server-side | Models reliably duplicate invented identifiers |
| AI edits go through `updateComponentProps` | The same function hand edits use — no AI-only path into the document |
| Results land in editor state, not the database | An AI that silently overwrites your page is a worse tool |
| Database sessions, not stateless tokens | Signing out must actually revoke |
| Store only the session token's SHA-256 | A leaked dump then contains no usable sessions |
| Device preview via iframe | Only a real viewport crosses CSS breakpoints |
| One media library, two entry points | Never a second store |
| Refuse SVG uploads | Same-origin SVG can carry `<script>` |

Full reasoning in `ARCHITECTURE.md`.

---

## Known gaps

- **No rate limiting on sign-in** — scrypt's ~100 ms is friction, not a control.
  Folded into Phase 20.
- **Rate-limit counters are in memory.** A server restart clears them, and they
  are not shared across processes. Fine for one deployment per customer; stated
  in `lib/auth/rate-limit.ts` rather than assumed.
- **Public site is `force-dynamic`** — every request hits the database. Worth
  caching before a real customer site goes live.
- **Two phases have not been clicked through**, both because the test browser
  has no session. Ten minutes, once signed in:
  1. **Settings** → change the name → **Save settings**. Then try
     `not a url` in Site URL and check the inline error. Validation itself is
     covered by `npm run test:settings`.
  2. **Editor** → an Image component → **Choose image** → upload a file with
     alt text → confirm it is selected, then confirm it appears in **Media**.
     Then drop a file straight onto the thumbnail. Then try dropping a `.svg`
     and check it is refused.
  3. **Pages → a page → Revisions.** Save twice in the editor, then compare and
     restore. Check the restore itself appears as a new revision.
  4. **Users.** Add an account, sign in as it, remove it. Confirm the Remove
     button is disabled when only one account remains.
- **`public/uploads/` is public by design.** Nothing confidential belongs there.
- **No backup is actually scheduled.** The procedure exists and has been proven;
  nobody has set up the cron job or scheduled task. `OPERATIONS.md` §5.
- **Production deployment is untested.** Documented, never run.

---

## Suggested next step

**Sign in and click through 13, 14, 18 and 20** — twenty minutes, and it closes
the only gap in any of them.

Then **Phase 25** — the distributable package. `npm run package` producing
`ict-cms-<version>.zip`, with the script **failing loudly** rather than
filtering silently if a real `.env` or an API key would be swept in. Phase 24's
checklist is written; 25 is what it gets run against.

Do not skip `RELEASE-CHECKLIST.md` before any package. It caught five install-
only bugs in an hour, every one of them from state a developed machine always
has and a customer's machine never does.

**Phases 15, 16 and 17 remain blocked on an API key** — 15's own risk note says
not to ship a provider that has never been called end to end, and right now
that includes Anthropic. Everything else in Track B and Track C is unblocked.

Do not start **Phase 16** until the AI round trip above is confirmed working.
