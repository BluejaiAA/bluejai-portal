# Bluejai client portal

Secure online health and safety files for Bluejai Safety Solutions clients, at **portal.bluejai.co.uk**.

## What's in this folder

| Folder | What it is |
|---|---|
| `web/` | The portal itself (the pages clients see). Published to GitHub Pages. |
| `web/config.js` | The two Supabase settings the portal needs (project URL and anon public key). |
| `supabase/schema.sql` | Creates the database, the security rules and file storage. Run once in the Supabase SQL Editor. Safe to run again after updates. |
| `supabase/upgrade-1.sql` | Adds inspections, the equipment register, emergency information, incident references and action priorities. Run after `schema.sql`. Safe to run again. |
| `supabase/upgrade-2.sql` | Adds photos on reports, hazard reports, proof when actions are done, and inspection checklists. Run after `upgrade-1.sql`. Safe to run again. |
| `supabase/upgrade-3.sql` | Adds manual handling, COSHH and HAVS sub-folders, folders switched on per client, and the template library. Run after `upgrade-2.sql`. Safe to run again. |
| `supabase/upgrade-19.sql` | Adds the Safety MOT to every client file: private drafts, the question set, photos, and sending the report and actions in one step. Safe to run again. |
| `web/mot/` | The page for putting H&S MOT on a phone's home screen with its own icon. |
| `supabase/setup-amie.sql` | Makes Amie the adviser and adds 1st Choice with its Cardiff and Yeovil sites. |
| `supabase/reminders-schedule.sql` | Schedules the daily reminder emails. |
| `supabase/functions/` | Server functions: user invites, emails, reminders, staff sign links and HSE news. |
| `.github/workflows/deploy.yml` | Publishes the portal and the server functions automatically when the code changes. |
| `test/` | The automated click-through test used during development. |

## How it keeps data safe

- Every client sees only their own business's documents and records. This is enforced inside the database (row-level security), not just in the pages.
- Nothing can be read until the user has passed two-step sign-in with an authenticator app.
- Files are stored privately and only opened through short-lived links.
- People can't sign themselves up: Amie invites every user.
- User levels: **Client admin** (everything), **Can download** (read, download, upload, report, request) and **View only** (read and request). Access can be limited to certain sites and given an end date.

## Settings the server functions need (Supabase > Edge Functions > Secrets)

| Name | Value |
|---|---|
| `RESEND_API_KEY` | Your Resend API key |
| `EMAIL_FROM` | `Bluejai Portal <portal@bluejai.co.uk>` |
| `PORTAL_URL` | `https://portal.bluejai.co.uk` |
| `CRON_SECRET` | Any long random phrase (also used in `reminders-schedule.sql`) |

See the set-up guide for the full step-by-step instructions.
