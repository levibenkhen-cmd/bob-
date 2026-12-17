# Mentorize Feature-Parity Inventory

## Audit scope

- Original demo: `mentorize.html`, `business-of-you.js`, and existing demo assets/scripts.
- Connected app: `live.html`, `live.css`, `live.js`, `business-of-you.js` live adapter.
- Supabase: `supabase/migrations/202612160001_mentorize_access.sql` and `supabase-access.test.mjs`.
- AI: `server.mjs` API routes and `voice-worker.py`/`voice.mjs` integration.

No existing application behavior was changed during this audit. The inventory below describes implementation status, not completion claims.

## Status legend

- **Working connected**: present in `live.html`/`live.js` and backed by Supabase records.
- **Needs Supabase integration**: useful behavior exists in the original demo but is still browser/sample/demo-backed.
- **Missing**: no real-account equivalent exists yet.
- **Demo-only**: intentionally preview or browser-only behavior.
- **Human setup**: requires a project owner, account, provider, or privacy decision outside the code.

## Original demo feature map

| Original feature/action | Demo implementation | Current connected-app status | Required integration |
|---|---|---|---|
| Supabase sign-in and account creation | Demo role switch and browser profiles only | **Working connected** for email/password auth and pending/active/disabled profiles | Keep and verify with real owner-controlled accounts |
| Role routing | `data-role` student/mentor switching in `mentorize.html` | **Working connected** for active student/mentor/admin based on `mentorize_profiles.role` | Remove demo switch; retain active DB role only |
| Student workspace overview | Home/overview in `mentorize.html` | **Working connected** shell and live dashboard overview | Carry over real next actions and recent records |
| Mentor workspace overview | Mentor hub in `mentorize.html` | **Working connected** shell with assigned student/mentor selection | Carry over real learner activity and review counts |
| Admin workspace | Not in the original demo | **Working connected** account/assignment controls | Verify live RBAC and admin MFA remains human setup |
| Business of You student plan | `business-of-you.js`, localStorage in demo mode | **Working connected** plan read/write for the student, read-only for assigned mentor | Preserve all existing plan fields and optimistic `updated_at` handling |
| Student path/goal profile | `student-path-select`, `student-path-goal`, `studentProfiles` in localStorage | **Needs Supabase integration** | Store in plan answers or add a reviewed profile field/table |
| Progress notes | Demo mission XP/progress and local browser state | **Working connected** as student-written `mentorize_progress` notes | Preserve mission/progress history separately |
| Direct conversation | Two-party thread, class/mentor groups, meeting link | **Working connected** for assigned student/mentor messages | Keep Realtime; add verified live persistence and assignments |
| Learning lab/missions | Three missions, steps, completion and XP in `mentorize.html` | **Needs final live verification**: mission cards and Supabase mission progress are in the live app | Preserve the original mission content; verify live writes and assigned-mentor visibility with owner-controlled accounts |
| Mission steps | `missionSteps`, checkboxes, completion state | **Missing** in the connected app | New progress fields or mission-progress table |
| Mission feedback | Mentor feedback field stored in `mentorize-demo-v1` | **Missing** in the connected app | New assignment/work/feedback tables and RLS |
| Student submitted work | Text/link work on assignments, stored in localStorage | **Missing** in the connected app | New submissions and feedback records, or reviewed storage/upload design |
| Project/mission assignment | `mentorize_assignments` is demo/student-mentor relationship only, not work assignment | **Needs final live verification**: `mentorize_work_assignments` now stores real work assignments with RLS | Verify mentor create, student submit, mentor feedback, and cross-mentor denial in live Supabase |
| Class catalog | Business & Finance, Real Estate, Kitchen, Entrepreneurship | **Missing** in the connected app | Decide whether classes are static catalog content or database-managed |
| Class roster | Demo profiles, class IDs and sample roster | **Missing** in the connected app | Add class enrollment or derive roster from mentor assignments |
| Class stream/announcements | Demo posts stored in `announcements` | **Missing** in the connected app | New announcement/post table with participant and mentor permissions |
| Finance/subject lessons | Finance lessons `biodiversity-map`, `moon-craters` | **Missing** in the connected app | Preserve static lesson content; persist completion/submission separately |
| Check-in booking | Date/time, mentor, due date, support prompts stored in `booking` | **Needs final live verification**: `mentorize_checkins` is connected with pair RLS | Verify live planning and authorized updates; calendar-provider integration remains optional setup |
| Meeting link | `meetingLinks` stored by conversation key | **Missing** in the connected app | Persist only safe HTTPS meeting links and restrict read/write by pair |
| Student file | Profile, path, goals, assigned work, progress, shared AI | **Missing** in the connected app | Build from profile, plan, progress, assignments, and explicitly approved AI sharing |
| Shared AI conversation | Stored per demo student in `sharedAiConversations` | **Missing** in the connected app | Add consented sharing/persistence or keep private until explicitly approved |
| AI study coach chat | Modes: chat, lesson, check-in, assignment | **Partial integration**: live UI, persisted AI sessions, bearer-session verification, and assigned-student context exist | Verify live Supabase profile/session endpoints and provider availability; add lesson/check-in mode controls |
| AI mentor coaching | Mentor speaker mode and coaching guidance | **Needs Supabase integration**: server supports mentor speaker role | Add mentor UI and verify it can only use assigned student context |
| AI mini-class | Lesson mode with topic and level | **Needs Supabase integration**: server exists | Add live UI and persist session/history only as approved |
| AI check-in facilitation | Check-in mode for mentor-call and class reflection | **Needs Supabase integration**: server exists | Add live UI and avoid private details; no calendar/class-record claims |
| AI assignment rewrite | Mentor enters source; AI returns reviewed student-facing draft | **Missing** as a real workflow | Add mentor assignment-draft workflow and then create real assignment only after review |
| AI voice/speech | Browser speech synthesis and custom voice endpoint | **Needs setup/integration** | Keep provider/server keys hidden; preserve in live account UI only when server is reachable |
| Speech recognition | Browser microphone recognition in original demo | **Demo-only currently** | Add browser permission handling and no private audio persistence |
| AI conversation sessions | In-memory plus browser-only demo sessions | **Demo-only/missing persisted history** | Decide whether sessions remain private browser state or new account-owned tables |
| Progress XP/levels | XP, level, completed missions, subject totals | **Missing** in the connected app | Map to mission completion data; do not invent real grades or levels |
| Curiosity points/badges | Demo XP and mission rewards | **Demo-only**: no real account equivalent | Keep only if accepted as engagement data; do not present as grades or certification |
| Themes | Light/dark workspace switch | **Demo-only** | Add as account preference later only if it has no security or data impact |
| Announcements | Demo class stream announcements | **Missing** | New class/post or account relationship schema |
| Portfolio/sharing | Marketing copy and shared AI/selected work in demo | **Missing** | Requires explicit sharing, permissions, retention, and file-storage design |
| Demo profile selector | Student/mentor profile select controls | **Demo-only** and must not enter live app | Remove from connected signed-in app; keep only under clearly separate demo route |
| Public role switch | `data-role` switch | **Demo-only** and prohibited in live app | Ensure no role switch or role select appears in live workspace |

## Connected app code surface

### Already present

- Supabase client initialization and public-config loading.
- Auth sign-in/sign-up and auth state handling.
- DB-backed profile role/status routing.
- Pending-account and disabled-account states.
- Student plan load/save with optimistic `updated_at` concurrency.
- Student progress note create/read for the student and assigned mentor.
- Student/mentor direct message read/send for assigned pairs.
- Realtime subscriptions for profiles, assignments, plans, progress, and messages.
- Admin account status/role updates and assignment activation/unassignment.
- Responsive live sidebar/dashboard/plan/messages/progress views.
- RLS policies for profiles, assignments, plans, progress, and messages.

### Present but not connected

- AI coach and voice API implementation exists only in `server.mjs` and `voice.mjs`.
- Existing demo lesson and mission content exists in `mentorize.html` but is not connected to Supabase.
- Existing demo class/assignment/submission/feedback UI exists but is localStorage-backed.
- Existing student file and AI-sharing UI exists but is demo-profile-backed.

### Missing from connected app

- Remaining class content, rosters, enrollment, and announcements.
- Live verification of work assignments and submission/feedback records.
- Mission completion and step progress records.
- Check-in scheduling and meeting links.
- Assignment/project files or uploads.
- Remaining durable AI mode controls and authorized sharing workflow.
- Admin MFA and independent live account verification.

## Existing RLS assessment

The migration has strong boundaries for the current five tables:

- New accounts are forced to pending student by the auth trigger.
- Public signup cannot grant mentor or admin through profile metadata.
- Students can read/write their own plan and progress.
- Assigned mentors can read only the assigned student's plan, progress, profile, and pair conversation.
- Students cannot read or write another student's records.
- Messages require an assigned active pair and sender membership in the pair.
- Admins are the only users intended to update account roles/status and assignments.

Remaining verifications:

- Live cloud execution has not been proven through separate owner-controlled accounts.
- The migration must be confirmed applied in the intended Supabase project.
- Admin promotion and account approval must use an existing confirmed account; no fake account was created.
- MFA is not implemented.
- AI endpoints in `server.mjs` currently need account-aware authorization if moved beyond local/server-only use.

## Required new schema for full parity

Add separate reviewed migrations for:

1. Assignment/work records:
   - assignment ID, assigned student, assigned mentor, type, title, instructions, challenge/class reference, due date, status, timestamps.
2. Submission records:
   - assignment ID, student ID, text/link/file reference, submitted status, timestamps.
3. Feedback records:
   - submission/assignment ID, mentor ID, feedback, returned status, timestamps.
4. Mission/lesson progress:
   - student ID, challenge/lesson ID, completed steps, completion state, timestamps.
5. Check-ins:
   - student ID, mentor ID, date/time, topic, support request, preparation prompts, status.
6. AI sessions:
   - account owner, role context, optional student/mentor pair, mode, transcript or summary, consent sharing flag, timestamps.
7. Optional class/enrollment/announcements:
   - class catalog, mentor, enrollments, assignments, posts, and authorization rules.

No schema should be created without RLS policies and migration tests.

## Role-by-role target map

### Student

- Overview: next action, progress, assigned mentor, latest message.
- Personal plan: student-owned and mentor-readable.
- Learning lab: missions and lessons with student-owned completion/submissions.
- Classes: enrolled class, assignments, stream, submissions.
- Student file: profile, goals, plan, work, progress, approved AI shares.
- Mentor communication: one assigned conversation and check-in preparation.
- Progress: personal mission completion, assignment state, and notes.
- AI: student modes for chat, lesson, check-in, and assignment help.

### Mentor

- Overview: assigned learner activity and items needing review.
- Student files: assigned students only.
- Learner plans: read-only.
- Learning lab: assigned student work and review queues.
- Classes: class settings, assignments, announcements, and feedback.
- Communication: assigned student conversations and meeting/check-in context.
- Progress: assigned learner milestones and progress.
- AI: mentor coaching ideas and assignment draft review.

### Admin

- Account roster and status management.
- Mentor/student role assignment.
- Student/mentor relationship management.
- No public role self-selection.
- Explicitly verify direct API operations and disabled-account behavior.

## Phase 2–5 blockers and setup

- The `live.html` page is currently a functional account shell, not parity-complete for the original demo.
- The original demo's localStorage and sample-person arrays must remain isolated from live Supabase records.
- The original demo role switch and profile selectors must not appear in the live app.
- AI provider keys remain server-only; the live UI needs account-aware API integration.
- Assignment, feedback, class, mission, check-in, file-sharing, and AI-history workflows need reviewed migrations before UI integration.
- A real verification pass requires owner-controlled separate student, mentor, and admin accounts. It must not use generated or fictional accounts.
- Cloud Supabase RLS, Auth, Realtime, redirect URLs, email confirmation, and assignment revocation remain to be verified separately.

## Recommended implementation order

1. Preserve and expand the live navigation shell using the original demo's student/mentor page names and content.
2. Add mission/lesson progress and assignment/submission/feedback migrations.
3. Port the learning lab and class views into `live.html`, feeding each from Supabase or clearly static catalog content.
4. Add student-file aggregation and authorized sharing.
5. Integrate AI chat, lesson, check-in, and assignment-draft workflows into the live app with server-side account validation.
6. Add check-ins and meeting links.
7. Run role-isolation, RLS, Realtime, mobile, and desktop verification with owner-controlled accounts.
