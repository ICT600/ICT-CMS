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
| `http://localhost:3000`         | Your public site               |
| `http://localhost:3000/admin`   | Admin dashboard                |

Next.js allows only one dev server per project directory. If you see
*"Another next dev server is already running"*, one is already up — open it, or
stop it with the `taskkill` command the message prints.

---

## 7. AI configuration

Go to **AI** in the sidebar, or `http://localhost:3000/admin/ai`.

1. Get a key from [console.anthropic.com](https://console.anthropic.com/settings/keys)
   (it starts with `sk-ant-`)
2. Paste it into **API key**, choose a model, and **Save settings**
3. Click **Test connection** — it sends one tiny request and reports the result

| Model | When to use it |
| ----- | -------------- |
| Claude Opus 5 | Default. Best page structure and copy. |
| Claude Sonnet 5 | Faster and cheaper; good for iterating. |
| Claude Haiku 4.5 | Fastest and cheapest. |

**Where the key goes**

- The browser never receives it. Your browser calls this CMS; this CMS calls
  Anthropic.
- It is stored as **plain text in your own PostgreSQL database**. This is a
  self-hosted CMS — anyone with database access can read it.
- To avoid storing it at all, set `AI_API_KEY` in `.env.local`. That takes
  priority over anything saved in the settings screen, and the settings field
  becomes read-only.

> Changing the model or key takes effect on the next generation — no restart.

---

## 8. First run: your account and your project

Start the server and open `http://localhost:3000/admin`. With no account yet,
you land on **`/setup`**, which creates your administrator account — and your
website, if there isn't one.

Passwords need at least 10 characters. That is a length floor rather than a
"must contain a symbol" rule: forced character classes push people toward
short, mangled passwords they then reuse, while length is what actually costs
an attacker.

> **`/setup` closes permanently once an account exists.** Otherwise it would be
> a public "make yourself an administrator" form. After that, `/login` is the
> way in.

There are no roles — everyone who can sign in is an administrator.

**Forgotten the password?** There is no reset flow yet. Delete the row and run
setup again:

```bash
psql -U postgres -d ictcms -c "DELETE FROM \"User\";"
```

`npm run db:seed` still exists as a shortcut for creating a demo project
without going through setup.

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

Open a page in the editor and click **Generate with AI**. Describe the page in
a sentence or two, for example:

> Create a services page for an AI logistics company with a hero, six service
> cards, statistics and a call to action.

The AI returns a structured page, which appears in the editor for you to review
and adjust. **Nothing is saved until you press Save** — generating never writes
to the database on its own.

If the page already has sections, generating replaces all of them, and you are
asked to confirm first.

### Editing one component with AI

Select a section on the canvas. At the bottom of the properties panel is an
**Ask AI** box that acts on just that component.

| Action | How |
| ------ | --- |
| Ask | Type an instruction and press **Enter** (Shift+Enter for a newline) |
| Quick actions | *Make this more premium*, *Make the copy shorter*, *Make it more direct* |
| Undo | **Undo AI change** restores the props from before the last AI edit |

The AI only ever receives that one component's properties plus the project and
page context — not the whole page, and not the database. Its answer is
constrained to exactly the properties that component declares, so it cannot
add, rename, or invent a field.

As with generation, changes land in the editor and are saved only when you
press **Save**.

---

## 10a. Previewing on different devices

**Preview** (from the editor or the pages list) has a **Desktop / Tablet /
Mobile** switcher.

The page renders inside an iframe, which gives it its own viewport — so
switching device genuinely crosses CSS breakpoints. A three-column grid really
does become one column at 390px, exactly as it will on a phone.

> The editor canvas itself has no device switcher. Narrowing a panel inside the
> same window would change the layout width *without* crossing a breakpoint, so
> it would show you something a real phone never renders. Use Preview.

Each section also has a **Show on** setting: *All devices*, *Hide on mobile*, or
*Mobile only*.

## 10b. Your public site

Published pages are served from the site root:

| Page slug | Public URL |
| --------- | ---------- |
| `home`    | `/` and `/home` |
| `about`   | `/about` |
| `services`| `/services` |

Only **Published** pages appear. A draft returns 404, which is what "draft"
should mean — there is no secret URL to leak.

`/admin`, `/editor` and `/preview` always win over a page slug, and `admin`,
`api` and `_next` are rejected as slugs, so a page can never shadow the CMS.

---

## 11. Media

**Media** in the sidebar, or `http://localhost:3000/admin/media`.

| Action | How |
| ------ | --- |
| Upload | Choose a file → **Upload** |
| Alt text | Type it on the card; it saves when you click away |
| Use on a page | Editor → add an **Image** component → **Choose image** |
| Delete | **Delete**. If the image is on a page, you are told how many before confirming |

Picking an image sets both the source **and** the alt text from the library —
unless you have already written alt text on that component, which is left alone.

**What is accepted:** JPEG, PNG, GIF, WebP, up to 5 MB.

**SVG is deliberately refused.** An SVG is a document, not just a picture — it
can carry `<script>`, and these files are served from your own origin, so
accepting one is stored cross-site scripting against your admin.

Uploads are checked against their actual leading bytes, not the type the
browser claims, so renaming `something.exe` to `photo.png` does not get past
it. Files are stored under `public/uploads/` with a name built from scratch, so
nothing you type ends up in a filesystem path.

> `public/uploads/` is git-ignored — your uploads are yours, not part of the
> repository. Back it up alongside your database.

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
| Redirected to `/login` unexpectedly                        | Session expired or was revoked     | Sign in again. Sessions last 30 days.                               |
| `/setup` redirects to `/login`                             | An account already exists          | Expected. Setup runs once.                                          |
| Forgotten your password                                    | No reset flow yet                  | `DELETE FROM "User";` then run setup again                          |
| `prisma:error … Unique constraint failed` in the terminal  | You reused a page slug             | Expected. Prisma logs it; the form shows "slug already exists"      |
| `Cannot read properties of undefined (reading 'findUnique')` | Prisma schema changed while `next dev` was running | **Restart the dev server.** The shared client is cached across hot reloads, so it keeps the pre-migration version |
| `The API key was rejected`                                 | Wrong or expired key               | Re-paste it in **AI** settings; **Test connection** to confirm      |
| `AI is not configured`                                     | No key saved                       | Add one in **AI** settings                                          |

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
| 7     | AI settings + page generation      | Done   |
| 8     | AI component editing               | Done   |
| 9     | Responsive preview + public site   | Done   |
| 10    | Media library                      | Done   |

See [ARCHITECTURE.md](ARCHITECTURE.md) for how the pieces fit together.
