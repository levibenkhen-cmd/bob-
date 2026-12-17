# Host the Mentorize account pilot

## Before you publish

This package is for fake-account testing only. The supplied Supabase project has not yet been verified end to end: admin sign-in, student/mentor isolation, cross-device saves, messages, and Realtime must all be checked. Two-factor authentication for admins is not implemented. Do not invite real students or enter real student information until those checks and an independent security and privacy review are complete.

The generated `dist-account-pilot` folder contains the account sign-in page, its JavaScript and styles, the Supabase browser client, the previously published JETS logo and hero video, and the existing browser demo. It deliberately excludes the local student and mentor portrait folders pending review for public use. It contains the Supabase **publishable** URL/key, which are public by design; database RLS is the security boundary. It must not contain `.env`, passwords, secret keys, or a service-role key.

The signed-in pilot currently includes account approval, student/mentor assignment, the Business of You plan, progress notes, and messages. The older Mentorize workspace is a separate browser-only demo: its role switch, classes, assignments, and messages are not secured or synchronized by the account system. The AI coach needs its own server and is not included as a working hosted service in this static package.

## Existing GitHub repository

The repository's GitHub Actions workflow is configured to run tests, build the static pilot, and deploy it to GitHub Pages when changes are pushed to `main`. Before enabling that deployment, an owner must set Pages' source to **GitHub Actions** and add three repository variables under **Settings → Secrets and variables → Actions → Variables**: `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, and `SUPABASE_LIVE_ENABLED` set to `true`. The URL and publishable key are public settings, not secrets. Never use a secret/service-role key. If the variables are missing or invalid, the workflow stops rather than replacing the existing site with a broken sign-in.

Deploying this build replaces the repository's current Pages site with the pilot homepage. The previous Mentorize demo remains at `mentorize.html`, and the separately hosted JETS Kitchen page is retained. The account pilot remains test-only until the verification below is complete. These local changes are not published until committed and pushed.

## Option: GitHub Pages

1. Ask the adult who owns the Supabase project to create a **separate GitHub repository for the test pilot**. GitHub Pages sites are public on the free public-repository option, so use only fake data. Do not replace an existing site or use a repository containing private files.
2. Upload the **contents** of `dist-account-pilot` to the root of that repository, preserving folders. The root must contain `index.html`, `live.html`, `live.js`, `live-config.json`, the `assets` folder, and the `node_modules/@supabase/supabase-js/dist/umd/supabase.js` file. Do not upload `.env` or other private files. The generated `node_modules` folder contains only the Supabase browser bundle, not the entire dependency tree.
3. In the repository, open **Settings → Pages**. Under **Build and deployment**, choose **Deploy from a branch**, select `main` and `/ (root)`, and save. Wait for GitHub to display the HTTPS site address.
4. In Supabase, open **Authentication → URL Configuration**. Set the Site URL to the new site address and add the exact confirmation redirect `https://YOUR-USERNAME.github.io/YOUR-REPOSITORY/live.html` to **Redirect URLs**. Replace the username and repository with the actual address. Save. The URL must include the repository path; a custom domain or user-site repository may have a different path.
5. Open the hosted site. A previously approved, email-confirmed test admin signs in with their own email and password. Never share passwords or verification links in chat. The `test-admin@example.com` address is fictional and cannot receive email; use an adult-controlled test inbox or have the project owner create and auto-confirm a fake test account in the Supabase dashboard.
6. Create fake student accounts with controlled test inboxes. An admin approves them, changes a test account to mentor if appropriate, and assigns the student to that mentor. Test each role in a separate browser profile. Supabase's default test email service has delivery restrictions and rate limits; custom SMTP may be required for real email delivery.

## Checks before real use

Follow **Required live verification** in [SUPABASE-SETUP.md](SUPABASE-SETUP.md): test sign-in, saves after sign-out, two-way messages, Realtime, guessed IDs and direct API calls, unrelated users, account disabling, and assignment removal. Verify Supabase RLS on the deployed project, not just local tests. Test exports and restores, arrange off-site backups, implement admin MFA, and obtain an adult's security, privacy, and consent review before real users or data.

Free services can pause or change their limits and are not a substitute for backups. GitHub Pages is static hosting; it does not run the local Node AI server. If choosing Vercel instead, check the selected plan's terms for your organization and configure its output directory to the generated static folder.

## Rebuild after changes

The builder refuses to overwrite an existing output folder. After preserving or moving the old generated folder, install dependencies with `npm install` and run `npm run build:account-pilot` with `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, and `SUPABASE_LIVE_ENABLED=true` set in the build environment. The URL and publishable key become public in the output; never set a Supabase secret/service-role key as the publishable key. Without explicit valid settings, the account pilot builds in a disabled state.