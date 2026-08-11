-- Backfill for deployments set up before the Installation table existed.
--
-- A deployment that already has accounts IS installed, whatever the new table
-- says. Without this, an existing site would show its own /install page as
-- available, and `/setup` would be the only thing standing between the public
-- and a fresh administrator account.
--
-- The earliest account's creation date is the closest honest answer to "when
-- was this installed". The version is recorded as 'unknown' rather than
-- guessed: this migration cannot know which release created the data, and a
-- wrong version would give Phase 26's update check a false baseline.
--
-- Safe to re-run and safe on a genuinely empty database: HAVING COUNT(*) > 0
-- yields no rows when there are no users, and ON CONFLICT protects the row if
-- one already exists.
INSERT INTO "Installation" ("id", "installedAt", "cmsVersion", "updatedAt")
SELECT 'default', MIN("createdAt"), 'unknown', CURRENT_TIMESTAMP
FROM "User"
HAVING COUNT(*) > 0
ON CONFLICT ("id") DO NOTHING;
