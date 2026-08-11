@AGENTS.md

# ICT CMS

A self-hosted, AI-first CMS. Pages are stored as a **validated tree of typed
components** (JSON in `Page.content`), never as HTML — that is what makes an AI
edit checkable and is the decision everything else rests on.

## Read these before starting work

| File | What it holds |
|------|---------------|
| `HANDOFF.md` | Current state, what is verified, known gotchas — **read first** |
| `ROADMAP.md` | Phases 12–31, decisions taken, risks |
| `ARCHITECTURE.md` | How the pieces fit and why |
| `README.md` | Setup, usage, troubleshooting |
| `OPERATIONS.md` | Backup, verified restore, deployment, update checklist |
| `RELEASE-CHECKLIST.md` | Run before packaging — and the install-only bugs it has caught |

## Non-negotiables

- **Never import `src/lib/db.ts`, `lib/ai/provider.ts`, `lib/auth/*` or
  `lib/media.ts` from a `"use client"` file.** They carry `server-only`, which
  makes a leak a build error rather than a shipped bug.
- **Every Server Action checks its own caller** via `getActionUser()`. Actions
  are public POST endpoints; protecting the page that renders a form secures
  nothing.
- **All AI output goes through `parsePageDocument` / `normalizeProps`.** The
  schema constrains the shape; the repair layer is what makes it safe.
- **Tailwind needs literal class names.** Style tokens map to full class strings
  in lookup tables — `` `py-${size}` `` compiles to nothing.
- **A Prisma schema change requires a dev-server restart.** The client is cached
  on `globalThis` to survive hot reloads, so it keeps the pre-migration version.
  Symptom: `Cannot read properties of undefined (reading 'findUnique')`.

## Commands

```bash
npm run dev            # dev server (one per project directory — Next 16 lockfile)
npm run build          # also the type check
npm run test:blocks    # 109 assertions over the block/AI schema layer
npm run test:settings  # 29 assertions over settings validation and URL handling
npm run test:auth      # 9 assertions over sign-in rate limiting
npm run auth:reset -- <email>   # reset a password and revoke that user's sessions
npm run db:migrate     # apply a schema change, then RESTART the dev server
npm run db:studio      # database browser
npm run db:seed        # demo project
npm run db:demo        # page containing every component
```
