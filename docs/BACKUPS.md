# Backups

The Supabase project is on the free plan, which keeps **no backups**. Two layers cover that:

| | Layer 1: daily snapshots | Layer 2: weekly off-site copy |
|---|---|---|
| Where | Inside the database (`backup.snapshots`) | GitHub Actions artifact, encrypted (`.github/workflows/backup.yml`) |
| When | Every day 03:17 UTC (pg_cron job `daily-data-snapshot`) | Sundays 02:41 UTC, or run it by hand |
| Kept | Every day for 30 days, then the first of each month, forever | 90 days (about 13 weekly copies) |
| Protects against | Bad edits, a device uploading stale data, accidental deletes | The project being paused, reset or deleted |
| Contains | All app tables as JSON | Full `pg_dump` of the app tables and snapshots, plus the login account |

**Not covered:** receipt and vehicle photos in Storage (bucket `photos`), and Supabase settings
(auth config, the PowerSync instance settings in the README).

## One-time setup for layer 2

Add two repository secrets on GitHub: **Settings → Secrets and variables → Actions → New repository secret**.

1. **`SUPABASE_DB_URL`**: in the Supabase dashboard open **Connect** (top bar) → **Session pooler**
   and copy the URI. It looks like
   `postgresql://postgres.mubjklmroxoooywwjkel:[YOUR-PASSWORD]@aws-…-eu-west-1.pooler.supabase.com:5432/postgres`.
   Replace `[YOUR-PASSWORD]` with the database password. Use the *session pooler*, not the
   direct connection: GitHub's runners have no IPv6, and the direct host is IPv6-only.
   If you don't know the password, reset it under **Project Settings → Database**. Whenever you
   change it, update this secret too.
2. **`BACKUP_PASSPHRASE`**: a long random passphrase that you invent. **Save it in your password
   manager.** Without it the backups cannot be opened, and nobody can recover it.

Then run it once by hand: **Actions → Encrypted database backup → Run workflow**. A green run means
the dump restored into a test database with the same row counts as live, and was encrypted.

**Keep it running:** GitHub disables scheduled workflows in a public repository after 60 days
with no commits. Any push (such as an app update) resets that. If it does get disabled, GitHub
emails you; re-enable it on the Actions tab.

## Getting a copy out (layer 2)

1. **Actions → Encrypted database backup** → open a run → **Artifacts** → download
   `tommymoto-db-YYYY-MM-DD`. GitHub gives you a `.zip` holding `tommymoto-YYYY-MM-DD.tar.gz.gpg`.
2. Decrypt and unpack (Linux/macOS terminal; on Windows use Git Bash or WSL):

```bash
unzip tommymoto-db-*.zip
```

```bash
gpg --decrypt tommymoto-*.tar.gz.gpg > backup.tar.gz
```

```bash
tar -xzf backup.tar.gz
```

You get `app.dump` (app tables and snapshots) and `auth.dump` (your login account).

## Restoring

### A few rows or one table, from a daily snapshot (layer 1)

Run in the Supabase SQL editor. List the snapshots:

```sql
select id, taken_at, row_counts from backup.snapshots order by taken_at desc;
```

Compare a snapshot with the live data, for example refuels changed or deleted since snapshot 12:

```sql
select * from jsonb_populate_recordset(null::public.refueling_events,
  (select data->'refueling_events' from backup.snapshots where id = 12))
except
select * from public.refueling_events;
```

Put back rows that were deleted, leaving everything else alone:

```sql
insert into public.refueling_events
select * from jsonb_populate_recordset(null::public.refueling_events,
  (select data->'refueling_events' from backup.snapshots where id = 12))
on conflict (id) do nothing;
```

The same works for every table: `vehicles`, `refueling_events`, `maintenance_events`,
`service_items`, `accessories`, `expenses`, `reminders`. Changes made in the database reach the app
through PowerSync on their own. Deleting a vehicle deletes its logs too (foreign keys), so restore
parent rows (vehicles, then maintenance events) before their children.

### Everything, into a new or reset project (layer 2)

1. Create the project and run `supabase/schema.sql`, then the files in `supabase/migrations/`
   in date order.
2. Restore the login account first, then the data, using a session pooler URL for the new project:

```bash
pg_restore --no-owner --no-privileges --data-only -d "$NEW_DB_URL" auth.dump
```

```bash
pg_restore --no-owner --no-privileges --data-only -d "$NEW_DB_URL" app.dump
```

3. Point the app at the new project (`src/lib/supabase.ts`) and the PowerSync instance at the new
   database. See the PowerSync notes in the README.
