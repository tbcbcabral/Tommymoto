# Tommymoto 🏍️

[![Web app](https://img.shields.io/badge/Web-App-208AEF?style=for-the-badge&logo=github)](https://tbcbcabral.github.io/Tommymoto/)

A personal, offline-first log for my vehicles: refuels, maintenance, accessories, other expenses and service reminders. Runs as an Android app and as a web app, with the same data on both.

## Features

- **Garage**: vehicles with photo, plate, nickname and default fuel; archive or permanently delete.
- **Refuels**: litres, price, odometer, full-tank flag and receipt photo. Consumption uses the full-to-full method, averaged by distance.
- **Maintenance**: one visit with several service items, garage and receipt photo.
- **Accessories and other expenses**: insurance, taxes, tolls, etc., all counted in the totals.
- **Reminders**: by kilometres and/or months, shown on the dashboard. A daily server job (08:37 UTC) sends a push notification digest to every browser where notifications are enabled (Reminders tab); the Android app also schedules local notifications when you log.
- **Dashboard**: distance, L/100km, fuel and running cost per km, spending by category.
- **Backup**: export everything as JSON from the dashboard.

## How it works

```
 Android app ─┐                         ┌─> Supabase Postgres (row-level security)
              ├─ local SQLite (PowerSync)┤
 Web app ─────┘   works offline          └─> Supabase Storage "photos" (private)
```

- Every screen reads and writes the **local** database (`src/db/queries.ts`). PowerSync uploads local changes to Supabase (`src/lib/powersync/SupabaseConnector.ts`) and streams server changes back down. There is one sync path, and no direct Supabase writes from screens.
- Photos are uploaded to the private `photos` bucket under `<user id>/`. Database columns hold the storage path; the app shows them through short-lived signed URLs (`src/lib/photos.ts`). Photos taken offline are uploaded at the next launch.
- Sign-in is email and password (single user, no sign-up). Data is only readable by its owner.

## Project layout

| Path | What |
| --- | --- |
| `src/app/` | Screens (Expo Router). `(tabs)/`: Home, Logs, Reminders, Garage plus the centre + button; `add-*.tsx` are the entry forms (one New entry screen with Refuel/Service/Gear/Other tabs). |
| `src/theme.ts` | Design tokens (dark graphite + orange), fonts, Paper and navigation themes. |
| `src/components/` | Shared UI (`ui.tsx`: cards, chips, buttons, category icons), entry-form shell and fields, vehicle cards, settings list. |
| `src/db/queries.ts` | All reads and writes to the local database. |
| `src/hooks/useData.ts` | Reactive queries (screens update live as data syncs). |
| `src/lib/logs.ts`, `stats.ts` | Pure functions: unified log list, statistics, reminder status. |
| `src/lib/powersync/` | Local schema, connection lifecycle, upload connector. |
| `supabase/schema.sql` | Base schema, RLS, publication and storage policies. |
| `supabase/migrations/` | Later schema changes, in order (types and service names, server reminders, daily job). |
| `supabase/functions/send-reminders/` | Edge function: finds due reminders (`due_reminders()` SQL) and sends web push. Secrets live in Supabase Vault. |
| `tests/` | Unit tests for logs, statistics, reminders and the Excel export (`npm test`). |
| `supabase/powersync-sync-rules.yaml` | Sync rules deployed on the PowerSync instance. |

**PowerSync instance settings that must stay in place:** client auth uses the Supabase JWKS with `additional_audiences: ["authenticated"]` (Supabase tokens carry `aud: authenticated`; without it every download connection fails with `PSYNC_S2105`), and Postgres needs the `powersync` publication from `supabase/schema.sql`.

## Development

```bash
npm install
npm run web        # or: npm run android
npm run typecheck
npm run lint
npm test
npm run check      # all three; CI runs this before every deploy
```

## Deployment

Pushing to `master` runs GitHub Actions:

- `deploy.yml` builds the web app to GitHub Pages.
- `eas-update.yml` publishes an over-the-air update to the `production` and `preview` channels, which installed Android apps pick up on launch.
- `keep-alive.yml` pings Supabase daily so the free project isn't paused, and fails (GitHub emails
  you) if the PowerSync instance is down.
- `powersync-redeploy.yml` redeploys the free PowerSync instance, unchanged, every 4 days so it
  isn't deprovisioned for inactivity (it also brings it back if it was). It needs the repository
  secret `POWERSYNC_TOKEN`, a PowerSync personal access token. Sync connections alone were not
  enough: a daily one (pg_cron job `powersync-keepalive-daily` calling the `powersync-keepalive`
  edge function) still runs, but the instance was deprovisioned anyway on 17 Dec 2026.
- `backup.yml` makes a weekly encrypted off-site database backup; the database also snapshots itself daily. Setup, download and restore steps: [docs/BACKUPS.md](docs/BACKUPS.md).

New native dependencies need a new APK build (`eas build`); JavaScript-only changes ship over the air.
