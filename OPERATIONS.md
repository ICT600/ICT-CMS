# Operations

Backup, restore, deployment and updates for a running ICT CMS installation.

The backup and restore procedures here were **executed** against a real
installation (Windows, PostgreSQL 18.4) before being written down, including the
verification drill in §4. The Linux forms are the same tools with the same
flags, but were not run here. Anything else that is documented rather than
tested says so in place.

---

## 1. What has to be backed up

An installation is three separate things. Backing up one of them is not a
backup.

| # | What | Where | Lost if missing |
| - | ---- | ----- | --------------- |
| 1 | **The database** | PostgreSQL, `ictcms` by default | Every page, every setting, every account |
| 2 | **Uploaded files** | `public/uploads/` | Every image — the database only stores the path |
| 3 | **`.env.local`** | Project root | The database password and the AI key |

Points 1 and 2 are **not the same backup**. `Media` rows hold `url` and
`filename`; the bytes are on disk. Restore the database without the directory
and every image on the site is a broken link with a database row insisting it
exists.

**Not worth backing up:** `node_modules/`, `.next/`, `src/generated/`. All three
are rebuilt by `npm ci` and `npm run build`.

**`.env.local` contains secrets.** Its backup is as sensitive as the file. Do
not put it in the same public place as the rest, and never in git — `.gitignore`
excludes `.env*` for that reason.

---

## 2. Before you start

The backup tools ship with PostgreSQL, not with this project.

**Windows.** They are not on `PATH`. Use the full path:

```powershell
$bin = "C:\Program Files\PostgreSQL\18\bin"
& "$bin\pg_dump.exe" --version
```

**Linux.** `pg_dump`, `pg_restore`, `psql`, `createdb` and `dropdb` come from
the `postgresql-client` package and are already on `PATH`.

> **The client version must be ≥ the server version.** A PostgreSQL 16
> `pg_dump` refuses to dump an 18 server. If you are backing up from a different
> machine, install the matching client there.

### The password

Your connection details live in `DATABASE_URL` in `.env.local`. It is a URL, so
special characters in the password are **percent-encoded** there (`@` → `%40`).

`PGPASSWORD` is **not** a URL. Put the real, decoded password in it:

```powershell
$env:PGPASSWORD = "the@ctual password"
```

```bash
export PGPASSWORD='the@ctual password'
```

Do not pass a password as a command-line argument — arguments are visible to
every other process on the machine. `PGPASSWORD`, a `~/.pgpass` file, or letting
the tool prompt are all acceptable; a flag is not.

---

## 3. Backing up

### The database

```powershell
$bin  = "C:\Program Files\PostgreSQL\18\bin"
$date = Get-Date -Format "yyyy-MM-dd-HHmm"
& "$bin\pg_dump.exe" -h localhost -p 5432 -U postgres -d ictcms -Fc -f "D:\backups\ictcms-$date.dump"
```

```bash
pg_dump -h localhost -p 5432 -U postgres -d ictcms -Fc \
  -f "/var/backups/ictcms-$(date +%F-%H%M).dump"
```

**`-Fc` is the custom format, and it is the one to use.** It is compressed, and
`pg_restore` can read it selectively — a single table, or the schema without the
data. A plain `.sql` dump can only be replayed whole.

This database dumps to about 15 KB with four pages and one image. Page content
is JSON in a column, so the dump grows with your content, not with your traffic.

**The dump includes `_prisma_migrations`.** A restored database therefore knows
which migrations have been applied, and `prisma migrate deploy` against it
correctly does nothing. That is what makes the pre-update drill in §7 valid.

### The uploads directory

```powershell
Compress-Archive -Path "D:\Sriganth-works\Projects\ict-cms\public\uploads\*" `
                 -DestinationPath "D:\backups\uploads-$date.zip"
```

```bash
tar -czf "/var/backups/uploads-$(date +%F-%H%M).tar.gz" -C /srv/ict-cms/public uploads
```

Take both in the same run, close together. A database from 09:00 and uploads
from 17:00 disagree about which files exist.

### `.env.local`

Copy it once, by hand, to wherever you keep credentials. It changes only when
you change the database password or the AI key.

---

## 4. Restoring — and proving the backup is real

**An untested backup is not a backup.** The drill below restores into a
throwaway database and compares it against the live one. It touches nothing you
depend on, so it is safe to run any time — and it is the only way to find out
that a dump is truncated *before* you need it.

This is the exact procedure that was run to verify this document.

#### Step 1 — restore into a scratch database

```powershell
$bin = "C:\Program Files\PostgreSQL\18\bin"
& "$bin\createdb.exe" -h localhost -p 5432 -U postgres ictcms_restore_check
& "$bin\pg_restore.exe" -h localhost -p 5432 -U postgres -d ictcms_restore_check "D:\backups\ictcms-2026-08-10-1400.dump"
$LASTEXITCODE   # must be 0
```

```bash
createdb -h localhost -U postgres ictcms_restore_check
pg_restore -h localhost -U postgres -d ictcms_restore_check /var/backups/ictcms-2026-08-10-1400.dump
echo $?   # must be 0
```

The target database must exist and be empty. `pg_restore` creates tables, not
databases.

#### Step 2 — compare it with the live database

Save this as `check.sql`:

```sql
SELECT 'User' t, count(*) FROM "User"
UNION ALL SELECT 'Session',   count(*) FROM "Session"
UNION ALL SELECT 'Project',   count(*) FROM "Project"
UNION ALL SELECT 'Page',      count(*) FROM "Page"
UNION ALL SELECT 'Media',     count(*) FROM "Media"
UNION ALL SELECT 'AiSetting', count(*) FROM "AiSetting"
ORDER BY 1;

-- Content, not just row counts: a page whose blocks were lost still counts as 1.
SELECT title, status, jsonb_array_length(content->'children') AS blocks
FROM "Page" ORDER BY title;

SELECT count(*) AS applied_migrations
FROM "_prisma_migrations" WHERE finished_at IS NOT NULL;
```

Run it against both and compare the output:

```powershell
& "$bin\psql.exe" -h localhost -U postgres -d ictcms                -f check.sql
& "$bin\psql.exe" -h localhost -U postgres -d ictcms_restore_check  -f check.sql
```

> **Use `-f`, never `-c`, on Windows.** PowerShell mangles the doubled quotes
> that PostgreSQL needs around `"Page"`. Writing the SQL to a file sidesteps the
> quoting entirely. This bites reliably enough to be worth the extra file.

The two outputs must be identical. Verified on this installation — six tables,
four pages with 13 / 9 / 1 / 0 blocks, one media row, three applied migrations,
all matching.

**Check the row counts *and* the block counts.** A `Page` row survives a
truncated dump; its `content` may not. Counting rows alone would call that
backup good.

#### Step 3 — throw the scratch database away

```powershell
& "$bin\dropdb.exe" -h localhost -p 5432 -U postgres ictcms_restore_check
```

```bash
dropdb -h localhost -U postgres ictcms_restore_check
```

> Check the name before you press enter. `dropdb ictcms` is not recoverable and
> the two names differ by a suffix.

### Restoring for real

When you actually need the backup — not the drill:

1. **Stop the application.** A running CMS writing into a half-restored database
   produces a mess that is worse than the original failure.
2. Restore into an **empty** database. Either create a new one and point
   `DATABASE_URL` at it, or drop and recreate the existing one. Restoring over
   live tables leaves you with a blend of old and new rows.
3. Unpack the matching uploads archive into `public/uploads/`.
4. Start the application and open `/admin/media` — if images render there, the
   database and the directory agree.

---

## 5. Automating it

Manual backups are the ones that stop happening. Both schedulers below run the
commands from §3 unchanged.

**Windows — Task Scheduler.** Put the §3 commands in `backup.ps1`, then:

```powershell
$action  = New-ScheduledTaskAction -Execute "powershell.exe" -Argument "-File D:\scripts\backup.ps1"
$trigger = New-ScheduledTaskTrigger -Daily -At 2am
Register-ScheduledTask -TaskName "ICT CMS backup" -Action $action -Trigger $trigger -RunLevel Highest
```

**Linux — cron.** `crontab -e`, then:

```
0 2 * * * /usr/local/bin/ictcms-backup.sh >> /var/log/ictcms-backup.log 2>&1
```

Keep the credential out of the script itself — `~/.pgpass` (mode `600`) on
Linux, a scheduled task running as the right account on Windows.

**Retention.** Daily for 7 days, weekly for 4, monthly for 12 is enough for a
content site, and this database is small. Prune old dumps in the same script.

**Two things that turn a schedule into an actual backup:**

- **Copy the dumps off the machine.** A backup on the disk that fails is not a
  backup. Any second location will do.
- **Run the §4 drill on a schedule too** — monthly, or after any schema change.
  A cron job that has been silently writing 0-byte dumps looks exactly like one
  that is working.

---

## 6. Production deployment

> Partly executed. `npm run build` has been run and succeeds. `npm ci`,
> `prisma migrate deploy` against a production database and `npm start` have
> not — this project has so far only served traffic under `npm run dev`. Expect
> to correct something here the first time through, and update this section
> when you do. Phase 23's installation wizard will replace most of it.

```bash
npm ci                      # exact versions from package-lock.json
npx prisma migrate deploy   # apply migrations; never `migrate dev` in production
npm run build               # also the type check — a type error fails the build
npm start                   # serves on port 3000
```

- **`npm ci`, not `npm install`.** It installs exactly what the lockfile says
  and fails if `package.json` and the lockfile disagree, rather than quietly
  resolving a newer version.
- **`prisma migrate deploy`, not `migrate dev`.** `migrate dev` can decide your
  database has drifted and offer to reset it. That prompt has no business
  existing near production data.
- **`npm run build` is the type check.** There is no separate `tsc` step, so a
  build failure is often a type error, not an infrastructure problem.
- **`.env.local` is read by `next start` as well as `next dev`** — Next.js loads
  it in every environment except `test`. One secrets file covers the app, and
  `prisma.config.ts` loads the same file for the CLI.
- **`NEXT_PUBLIC_APP_URL` is inlined at build time.** Changing it afterwards has
  no effect until you rebuild. Server-side variables like `DATABASE_URL` are
  read at runtime and only need a restart.
- **Keep the process alive** with a process manager — `systemd` or `pm2`. `npm
  start` in a terminal ends when the terminal does.
- **Put a reverse proxy in front** (nginx, Caddy) for TLS. The CMS speaks plain
  HTTP on 3000.
- **`public/uploads/` must be writable** by the account running Node, and must
  survive a redeploy. Do not unpack a new release over the top of it.

---

## 7. Updating an installation

Do this in order. Steps 1–3 are the ones people skip and then regret.

1. **Back up the database and the uploads** — §3.
2. **Verify that backup** — §4, all three steps. The drill is worth the five
   minutes precisely because you are about to change something.
3. **Restore into a scratch database and run the new migrations against it:**

   ```bash
   createdb -U postgres ictcms_upgrade_test
   pg_restore -U postgres -d ictcms_upgrade_test /var/backups/ictcms-latest.dump
   DATABASE_URL='postgresql://postgres:PASSWORD@localhost:5432/ictcms_upgrade_test' npx prisma migrate deploy
   ```

   ```powershell
   & "$bin\createdb.exe" -U postgres ictcms_upgrade_test
   & "$bin\pg_restore.exe" -U postgres -d ictcms_upgrade_test D:\backups\ictcms-latest.dump
   $env:DATABASE_URL = "postgresql://postgres:PASSWORD@localhost:5432/ictcms_upgrade_test?schema=public"
   npx prisma migrate deploy
   $env:DATABASE_URL = ""
   ```

   Take the URL from `.env.local` and change only the database name — the
   password stays percent-encoded, because this *is* a URL. **A `DATABASE_URL`
   already in the environment wins over `.env.local`**: `prisma.config.ts` loads
   that file without overriding what is already set, so the scratch database is
   what gets migrated. Verified — against a restored copy of this installation
   `migrate deploy` reported *"3 migrations found … No pending migrations to
   apply"*, exit code 0, confirming the dump carries its migration history.

   This is where a migration that fails **against real data** shows up — while
   the live site is still running and nothing is at stake. Drop the scratch
   database afterwards.
4. **Stop the application.**
5. **Unpack the new version**, keeping `.env.local` and `public/uploads/`.
6. `npm ci` → `npx prisma migrate deploy` → `npm run build`.
7. **Start it and check:** the admin dashboard loads, a published page renders,
   an image in `/admin/media` displays, sign-out and sign-in work.

**If it goes wrong:** stop the app, restore the previous version's files,
restore the database dump from step 1 into an empty database, restart. This
works because step 2 proved the dump restores — which is the entire argument for
doing step 2.

> **A schema change needs a dev-server restart in development.** The Prisma
> client is cached on `globalThis` to survive hot reloads, so after
> `npm run db:migrate` it keeps the pre-migration client. Symptom:
> `Cannot read properties of undefined (reading 'findUnique')`.

---

## 8. Rebuilding from nothing

The full path from backups to a working site on a new machine:

1. Install Node 20.9+ and PostgreSQL 14+ (built on Node 24 and PostgreSQL 18.4).
2. `createdb -U postgres ictcms`
3. Unpack the source. `npm ci`.
4. Restore `.env.local`, or copy `.env.example` and fill it in. Percent-encode
   any `@ : / ? # &` in the password.
5. `pg_restore -U postgres -d ictcms <dump>` — this brings the schema, the
   content **and** the migration history, so no `migrate deploy` is needed.
6. Unpack the uploads archive into `public/uploads/`.
7. `npm run build` → `npm start`.
8. Confirm: sign in, a published page renders, an image displays.

**If you have no `.env.local` and no database backup**, you have a fresh
installation, not a recovery. Run `npm run db:migrate` to build the schema and
visit `/setup` to create the first account.

**If you have the database but not `.env.local`**, you need the PostgreSQL
password (reset it as the `postgres` superuser) and your AI key (re-issue it —
it is stored in the `AiSetting` table, so check there before assuming it is
gone).

---

## 9. Things that will bite you

| Symptom | Cause | Fix |
| ------- | ----- | --- |
| `pg_dump: command not found` (Windows) | The PostgreSQL `bin` directory is not on `PATH` | Use the full path — `& "C:\Program Files\PostgreSQL\18\bin\pg_dump.exe"` |
| `server version mismatch` | Client older than the server | Install a client version ≥ the server's |
| `Authentication failed for user "postgres"` | `PGPASSWORD` was set to the percent-encoded form | `PGPASSWORD` takes the real password; only `DATABASE_URL` encodes it |
| `psql: relation "page" does not exist` | PowerShell ate the quotes around `"Page"` | Put the SQL in a file, use `-f` |
| `pg_restore: database "x" does not exist` | The target was never created | `createdb` first — `pg_restore` creates tables, not databases |
| Restore "succeeds" but the site is empty | Restored into the wrong database, or `DATABASE_URL` points elsewhere | Check `DATABASE_URL`; run the §4 comparison |
| Pages fine, every image broken | The database was restored, `public/uploads/` was not | Unpack the matching uploads archive |
| `Cannot read properties of undefined (reading 'findUnique')` | Prisma schema changed while `next dev` was running | Restart the dev server |
| Backup script runs, dumps are 0 bytes | No credential in the scheduler's environment | `~/.pgpass`, or run the task as an account that has one. Caught by the §4 drill; nothing else catches it |

---

## Quick reference

| Task | Command |
| ---- | ------- |
| Back up the database | `pg_dump -U postgres -d ictcms -Fc -f ictcms.dump` |
| Back up uploads | `tar -czf uploads.tar.gz -C public uploads` |
| Verify a dump | `createdb …_check` → `pg_restore -d …_check` → compare → `dropdb` |
| Restore for real | Stop app → restore into an empty database → unpack uploads → start |
| Deploy | `npm ci` → `prisma migrate deploy` → `npm run build` → `npm start` |
| Update | Back up → **verify** → migrate a scratch copy → stop → unpack → build → start |
