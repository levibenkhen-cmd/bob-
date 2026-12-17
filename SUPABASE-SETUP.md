# Mentorize account pilot setup

This is an unverified pilot, not a production student-record system. Use accounts you control and only non-sensitive information until the live checks below, backup/restore testing, and organizational privacy and security reviews are complete. The original browser demo remains separate; its local data is not automatically copied or deleted.

For the prepared static test package and GitHub Pages instructions, see [HOST-ACCOUNT-PILOT.md](HOST-ACCOUNT-PILOT.md). A static host serves the account pilot only; the existing demo is not converted into a secure account-based workspace.

## Adult setup

1. An adult should own the Supabase project and recovery email, confirm that it is the intended test project, and decide whether the project is suitable for the pilot. Do not use a project containing real student records for the first test.
2. Run `npm install` in this workspace. The browser pilot uses `@supabase/supabase-js`; the supplied Next.js middleware and `@supabase/ssr` are not used by this Node/static app.
3. In the Supabase dashboard, open the test project's SQL Editor. Review and run the complete versioned migration in [supabase/migrations/202612160001_mentorize_access.sql](supabase/migrations/202612160001_mentorize_access.sql). It creates the tables, signup trigger, grants, RLS policies, and Realtime publication entries. If it reports an error, stop; do not enable the pilot.
4. In Authentication settings, enable the chosen email/password signup and confirmation settings. Configure the site URL and allowed redirect URL to the pilot's actual URL, for example `http://127.0.0.1:8000/live.html` for a test on this computer. Email links to localhost work only on the same computer. Use HTTPS for a deployed site.
5. After the migration, select an existing confirmed account you control in Authentication > Users. Obtain its UUID from the dashboard, then use the SQL Editor as the project owner to run the following once with that UUID. Do not paste passwords or secret keys into chat. This trusted dashboard action is the only initial admin bootstrap; the public signup form cannot choose an admin or mentor role.

   ```sql
   update public.mentorize_profiles
   set role = 'admin', status = 'active'
   where id = 'REPLACE-WITH-ADMIN-UUID';
   ```

6. In the existing ignored `.env` file, add `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` using the project URL and **publishable** key already supplied. Add `SUPABASE_LIVE_ENABLED=true` only after the migration succeeds. Do not replace any existing AI configuration. Never use a secret/service-role key, database password, or admin password in these values or browser code.
7. Restart the local server. Open `http://127.0.0.1:8000/live.html` (or the port shown by the launcher), and sign in with the approved admin account you control. An admin can approve other accounts you control, promote one to mentor in the account roster, and assign a student to that mentor. Confirm emails through the configured provider; never send passwords to Copilot.

## Feature migration

The original account migration only creates profiles, assignments, plans, progress, and messages. The assignments, submissions, feedback, mission progress, check-ins, and AI-session feature tables require the separate versioned migration `supabase/migrations/202612170002_mentorize_feature_parity.sql`.

1. In the same Supabase project as the account migration, open SQL Editor.
2. Review and run `202612170002_mentorize_feature_parity.sql` once.
3. Confirm it finishes without errors. Supabase PostgREST should refresh its exposed schema automatically.
4. Refresh the signed-in app.

Until this migration is run, the app keeps existing account features usable and shows setup guidance for unavailable feature tables. It will not invent or copy demo data.

## Required live verification

- Use separate browser profiles or devices with accounts you control for two students, an assigned mentor, an unrelated mentor, and an admin. Verify that signup creates a pending student, that a crafted signup cannot grant mentor/admin, and that disabled users cannot read or write protected data.
- Have the student save a non-sensitive plan and progress note; verify they persist after sign-out and in a second session. Verify only the assigned mentor can read them and cannot edit the student's plan. Check guessed IDs and direct API requests as well as the UI.
- Send clearly labeled, non-sensitive check messages in both directions. Verify they persist and appear to the assigned participant, and that other students and mentors cannot read them via either the API or Realtime. Verify unassignment and disabling block access. Assignment removals may take up to 20 seconds to disappear from an already-open screen; database access must stop immediately.
- The local `supabase-access.test.mjs` exercises both migrations using isolated PostgreSQL fixtures, and the plan tests cover the demo and injected live storage. These are useful checks, not proof that the cloud project, Supabase Auth, email, Realtime, or production hosting are secure. Do not call the service verified until the separate-session cloud checks pass.

## Preservation, deletion, and recovery

- The `mentorize-business-of-you-v1:<studentId>` browser data is left in place for rollback. There is no automatic migration or merging of demo profiles into accounts. Export or review it separately before deciding whether to import it; do not enter sensitive data into the demo.
- The pilot admin UI supports approval, role changes between student and mentor, disabling, and assignment/unassignment. It does not delete accounts. Before removing any account through trusted database/dashboard tools, an adult must confirm the impact on its plans, progress, messages, and assignment history. Foreign keys deliberately prevent cascading deletion of those records.
- Schedule regular off-site exports and test restoring them into a separate test project, including the Auth users and application data needed for recovery. Keep backups and database passwords out of Git and chat. Follow Supabase's [backup guidance](https://supabase.com/docs/guides/platform/backups) and [database backup and restore guide](https://supabase.com/docs/guides/platform/migrating-and-upgrading-projects#backup-and-restore-using-the-cli). Do not rely on the free tier as an automatic backup or guaranteed always-on service; inactive free projects can pause.
- The current server binds to localhost and is not a production hosting solution. A separate HTTPS deployment, secure configuration endpoint, independent security review, privacy/consent review, and verified backup plan are required before real users or real student information are introduced.