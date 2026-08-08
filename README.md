# AI CMS

A self-hosted content management system with AI-assisted page building. Pages
are stored as structured data rather than raw HTML, so both the visual editor
and the AI assistant can safely modify individual components.

> **Status:** in development. Phases 1–3 of 10 are complete (database, admin
> shell). See [Project status](#project-status) for what works today.

---

## 1. Requirements

| Software   | Version    | Notes                                    |
| ---------- | ---------- | ---------------------------------------- |
| Node.js    | 20.9+      | Next.js 16 minimum. Built on v24.        |
| npm        | 10+        | Ships with Node.                         |
| PostgreSQL | 14+        | Built on 18.4.                           |
| Git        | any recent | Local only — no GitHub account required. |

Check what you have:

```bash
node --version && npm --version && git --version
```

---

## 2. Installation

```bash
git clone <your-repo> ict-cms
cd ict-cms
npm install
```

---

## 3. PostgreSQL setup

### Confirm PostgreSQL is running (Windows)

```bash
Get-Service postgresql*
```

Status should be `Running`. If it is `Stopped`:

```bash
Start-Service postgresql-x64-18
```

### Create the database

`psql` is usually not on your PATH. Call it by full path:

```bash
& "C:\Program Files\PostgreSQL\18\bin\psql.exe" -U postgres -h localhost -c "CREATE DATABASE ictcms;"
```

You will be prompted for the password you set when installing PostgreSQL.

| Setting  | Default value |
| -------- | ------------- |
| Database | `ictcms`      |
| Username | `postgres`    |
| Host     | `localhost`   |
| Port     | `5432`        |
| Password | yours         |

---

## 4. Environment variables

Copy the template and fill in your own values:

```bash
Copy-Item .env.example .env.local
```

| Variable              | Purpose                              | Exposed to browser? |
| --------------------- | ------------------------------------ | ------------------- |
| `DATABASE_URL`        | PostgreSQL connection string         | **No**              |
| `AI_API_KEY`          | AI provider key (used from Phase 7)  | **No**              |
| `AI_MODEL`            | Model identifier                     | **No**              |
| `NEXT_PUBLIC_APP_URL` | Base URL of the app                  | **Yes**             |

**`.env.local` vs `.env.example`**

- `.env.local` holds your real secrets. It is git-ignored and never leaves your
  machine.
- `.env.example` is committed. It lists which variables exist without revealing
  their values, so a new machine can be set up from it.

Only variables prefixed `NEXT_PUBLIC_` reach the browser — they are inlined into
the JavaScript bundle and readable by anyone. Never prefix a secret with it.

> **URL-encoding the password.** If your password contains `@ : / ? # &` it must
> be percent-encoded in `DATABASE_URL`. `@` becomes `%40`. An unencoded `@`
> splits the URL in the wrong place and the connection fails.
>
> ```
> Password:  Icode@dmin
> In URL:    postgresql://postgres:Icode%40dmin@localhost:5432/ictcms?schema=public
> ```

---

## 5. Prisma setup

Apply the schema to your database and generate the typed client:

```bash
npm run db:migrate
```

Verify it worked:

```bash
npm run db:test
```

Expected output ends with `ALL CHECKS PASSED`. The script creates a temporary
project and page, reads them back, then deletes them.

Create a demo project so the dashboard has content:

```bash
npm run db:seed
```

---

## 6. Running the development server

```bash
npm run dev
```

| URL                             | What it is                     |
| ------------------------------- | ------------------------------ |
| `http://localhost:3000`         | Public site (placeholder)      |
| `http://localhost:3000/admin`   | Admin dashboard                |

Next.js allows only one dev server per project directory. If you see
*"Another next dev server is already running"*, one is already up — open it, or
stop it with the `taskkill` command the message prints.

---

## 7. AI configuration

Not implemented yet — arrives in Phase 7.

The design constraint is fixed already: the API key lives only in server-side
environment variables and database rows. The browser calls our own API route,
and our server calls the AI provider. The key is never sent to the client.

---

## 8. Creating a project

The setup wizard is not built yet. For now, `npm run db:seed` creates a demo
project. It is safe to run repeatedly — it does nothing if a project exists.

---

## 9. Creating pages

Go to **Pages** in the sidebar, or `http://localhost:3000/admin/pages`.

| Action | How |
| ------ | --- |
| Create | **New page** → enter a title (the slug fills itself in) → **Create page** |
| Edit   | Click a page title, or its **Edit** button |
| Delete | **Delete** → confirm |

**Slugs** are the page's URL and must be unique within the project: lowercase
letters, numbers, and single hyphens (`about-us`). `admin`, `api` and `_next`
are reserved, since a page using them would shadow the CMS's own routes.

**Status** is `Draft` or `Published`. Drafts will not appear on the public site.

### Editing page content

Click a page title, or **Edit**, to open the visual editor at `/editor/<id>`.

```
┌───────────┬──────────────────────┬────────────┐
│ Components│        CANVAS        │ Properties │
│           │                      │            │
│ Hero      │  click a section     │ Heading    │
│ Text      │  to select it        │ Background │
│ Cards …   │                      │ Padding …  │
└───────────┴──────────────────────┴────────────┘
```

| Action | How |
| ------ | --- |
| Add     | Click a component on the left. It lands below the selected one, or at the end |
| Select  | Click a section on the canvas. Click the background to deselect |
| Edit    | Change fields on the right — the canvas updates as you type |
| Reorder | ↑ ↓ on the selected section's toolbar |
| Duplicate / Delete | ⧉ and ✕ on the same toolbar |
| Save    | **Save**, or `Ctrl+S` |

The editor needs a screen at least 1024px wide. Leaving with unsaved changes
prompts for confirmation.

---

## 10. Using the AI editor

Not implemented yet — arrives in Phases 7–8.

---

## 11. Database commands

| Command              | What it does                                              |
| -------------------- | --------------------------------------------------------- |
| `npm run db:migrate` | Apply schema changes and create a migration file          |
| `npm run db:generate`| Regenerate the typed Prisma client                        |
| `npm run db:studio`  | Open a database browser at `localhost:5555`               |
| `npm run db:test`    | Verify the database connection end to end                 |
| `npm run db:seed`    | Create a demo project (no-op if one exists)               |
| `npm run db:demo`    | Create a page containing every component type             |
| `npm run test:blocks`| Check the component schema repairs malformed input        |

---

## 12. Troubleshooting

| Symptom                                                    | Cause                              | Fix                                                                |
| ---------------------------------------------------------- | ---------------------------------- | ------------------------------------------------------------------ |
| `Authentication failed for user "postgres"`                | Wrong password, or `@` not encoded | Percent-encode special characters in `DATABASE_URL`                |
| `Can't reach database server at localhost:5432`            | Service stopped                    | `Start-Service postgresql-x64-18`                                  |
| `Database "ictcms" does not exist`                         | Not created                        | Re-run the `CREATE DATABASE` command in section 3                  |
| `PrismaClient was instantiated without any options`        | Prisma 7 needs a driver adapter    | Import `db` from `src/lib/db.ts` — never construct `PrismaClient`  |
| `Cannot find module '@/generated/prisma/client'`           | Client not generated               | `npm run db:generate`                                              |
| `Cannot find name 'LayoutProps'` / `'PageProps'`           | Route types not generated yet      | `npx next typegen`, or run `npm run dev` once                      |
| `Another next dev server is already running`               | One is already up                  | Use the existing one, or `taskkill /PID <pid> /F`                   |
| Admin page shows the red error card                        | Database unreachable               | Follow the steps printed on the card                                |
| `prisma:error … Unique constraint failed` in the terminal  | You reused a page slug             | Expected. Prisma logs it; the form shows "slug already exists"      |

---

## Project status

| Phase | Deliverable                        | Status |
| ----- | ---------------------------------- | ------ |
| 1     | Inspect environment                | Done   |
| 2     | PostgreSQL + Prisma                | Done   |
| 3     | Admin dashboard shell              | Done   |
| 4     | Pages CRUD                         | Done   |
| 5     | Structured page components         | Done   |
| 6     | Visual editor                      | Done   |
| 7     | AI settings + page generation      | Next   |
| 8     | AI component editing               | —      |
| 9     | Responsive preview                 | —      |
| 10    | Media library                      | —      |

See [ARCHITECTURE.md](ARCHITECTURE.md) for how the pieces fit together.
