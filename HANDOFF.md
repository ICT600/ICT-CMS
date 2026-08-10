# Handoff

State as of commit `a8b9064`, August 2026. Written to move this work into a
fresh session without losing what only existed in conversation.

---

## Where things stand

**Phases 1–11 are built and tested.** The CMS works end to end: create a page,
edit it visually, preview it at three device widths, publish it, see it on the
public site. Media uploads work. Authentication works.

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
- **No password reset.** `DELETE FROM "User";` then re-run `/setup`.
- **Public site is `force-dynamic`** — every request hits the database. Worth
  caching before a real customer site goes live.
- **Settings is read-only** — Phase 13.
- **`public/uploads/` is public by design.** Nothing confidential belongs there.
- **No backup procedure is written down** — Phase 12, and the reason it is first.

---

## Suggested next step

Start at **Phase 12** (operations docs) — cheapest, and it protects content that
currently has no documented recovery path.

**Phase 14** (uploads from inside the editor) is the tempting alternative: about
a day's work, immediately visible, and it needs no API key.

Do not start **Phase 16** until the AI round trip above is confirmed working.
