# Release checklist

Run this before packaging a release. It exists because a CMS that works on the
machine it was written on tells you nothing about whether it *installs*.

Every item below is here because it broke once. Nothing is theoretical.

---

## 1. The clean-environment install

**The one that matters.** Everything else is a formality by comparison.

- [ ] Copy the source to an empty directory, **excluding** `node_modules`,
      `.next`, `.git`, `src/generated`, `public/uploads` and `.env.local`
- [ ] `npm ci` — confirm `src/generated/prisma` **is** created by `postinstall`
- [ ] `npm run build` — must succeed with no database reachable
- [ ] Create an **empty** PostgreSQL database
- [ ] Start with **no `.env.local` at all** (`npm start`)
- [ ] Open `/install` — the wizard must render. It must not 500, and it must not
      claim to be already installed
- [ ] Walk all seven steps and finish the install
- [ ] Restart, then confirm: `/install` says already completed, `/login` renders,
      `/admin` redirects to sign in, `/` shows the empty-site screen
- [ ] Sign in with the account the wizard created

### Then do it again, against a second database

- [ ] Delete `.env.local`, install again into a different empty database
- [ ] Confirm the first database is **untouched** — same user, same site name,
      one installation row each

## 2. Installer failure paths

Each of these must produce a sentence an operator can act on, and must leave
**nothing** written:

- [ ] Wrong password → "The user or password was rejected by PostgreSQL"
- [ ] Closed port → "Nothing is listening on that host and port"
- [ ] Non-existent database → "That database does not exist"
- [ ] A malformed AI key → refused, with the note that the key is optional
- [ ] After any failure: no tables created, no `.env.local` written, and
      pressing **Install** again still works

## 3. Secrets

- [ ] No `.env.local` anywhere in the copied tree
- [ ] No API key in any committed file — `git grep -i "sk-ant-"` finds nothing
      outside documentation examples
- [ ] Installer output on screen shows `********` where a password would be
- [ ] `.env.example` contains placeholders only

## 4. The usual checks

- [ ] `npm run build` (this is also the type check)
- [ ] `npm run lint`
- [ ] `npm run test:blocks`, `npm run test:settings`, `npm run test:auth`
- [ ] `prisma/migrations/` contains every migration, and the newest one applies
      to a **restored copy of real data** — not only to an empty database
      (`OPERATIONS.md` §7 step 3)
- [ ] `package.json` version bumped

## 5. Update path

- [ ] Unzip the new release over a *previous* installation
- [ ] `npm ci` → `prisma migrate deploy` → `npm run build` → restart
- [ ] Confirm content, uploads and `.env.local` all survived
- [ ] Confirm the dashboard shows the new version

---

## What this checklist has caught

Kept as a record, because each one looked impossible until it happened.

| Found | Why it was invisible in development |
|---|---|
| **`npm ci` produced no Prisma client**, so `next build` could not resolve `@/generated/prisma/client` | The client is generated code and git-ignored. A developed machine always has one from a previous `db:migrate` |
| **`lib/db.ts` threw at import when `DATABASE_URL` was unset**, so `/install` — the page whose job is to write `.env.local` — could not render without it | A developed machine always has `.env.local` |
| **`isInstalled()` failed closed on a missing table**, so the wizard refused to run on an empty database | The `Installation` table always exists once you have migrated once |
| **The public site 500'd on a pre-migration database** | Same reason |
| **A fresh site 404'd at its own root** with a project but no published pages | A developed database always has pages |

The pattern is worth naming: **every one of these came from state a developed
machine always has and a customer's machine never does.** No amount of reading
the code found them; installing from nothing found all five in an hour.
