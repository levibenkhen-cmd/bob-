begin;

create table public.mentorize_work_assignments (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null,
  mentor_id uuid not null,
  kind text not null check (kind in ('mission', 'link', 'ai', 'custom')),
  title text not null check (char_length(trim(title)) between 1 and 100),
  instructions text not null default '' check (char_length(instructions) <= 4000),
  challenge_id text not null default '',
  due_date date,
  topic text not null default '' check (char_length(topic) <= 60),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (student_id, mentor_id) references public.mentorize_assignments(student_id, mentor_id) on delete restrict
);
create index mentorize_work_assignments_student_idx on public.mentorize_work_assignments (student_id, created_at desc);
create index mentorize_work_assignments_mentor_idx on public.mentorize_work_assignments (mentor_id, created_at desc);

create table public.mentorize_submissions (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references public.mentorize_work_assignments(id) on delete cascade,
  student_id uuid not null,
  body text not null default '' check (char_length(body) <= 4000),
  link_url text not null default '' check (char_length(link_url) <= 2048),
  status text not null default 'submitted' check (status in ('submitted', 'done', 'returned')),
  submitted_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (char_length(trim(body)) > 0 or char_length(trim(link_url)) > 0 or status = 'done'),
  unique (assignment_id, student_id)
);
create index mentorize_submissions_student_idx on public.mentorize_submissions (student_id, submitted_at desc);

create table public.mentorize_feedback (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.mentorize_submissions(id) on delete cascade,
  mentor_id uuid not null,
  feedback text not null check (char_length(trim(feedback)) between 1 and 1000),
  created_at timestamptz not null default now()
);

create table public.mentorize_mission_progress (
  student_id uuid not null references public.mentorize_profiles(id) on delete cascade,
  challenge_id text not null,
  completed_steps jsonb not null default '[]'::jsonb check (jsonb_typeof(completed_steps) = 'array'),
  status text not null default 'to_do' check (status in ('to_do', 'in_progress', 'submitted', 'completed')),
  points integer not null default 0 check (points >= 0),
  updated_at timestamptz not null default now(),
  primary key (student_id, challenge_id)
);

create table public.mentorize_checkins (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null,
  mentor_id uuid not null,
  scheduled_at timestamptz,
  topic text not null check (char_length(trim(topic)) between 1 and 90),
  support_needed_by date,
  support_request text not null default '' check (char_length(support_request) <= 220),
  win text not null default '' check (char_length(win) <= 220),
  question text not null default '' check (char_length(question) <= 220),
  mentor_support text not null default '' check (char_length(mentor_support) <= 220),
  next_step text not null default '' check (char_length(next_step) <= 220),
  meeting_link text not null default '' check (char_length(meeting_link) <= 2048),
  status text not null default 'planned' check (status in ('planned', 'completed', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (student_id, mentor_id) references public.mentorize_assignments(student_id, mentor_id) on delete restrict
);

create table public.mentorize_ai_sessions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.mentorize_profiles(id) on delete cascade,
  student_id uuid,
  mentor_id uuid,
  title text not null default 'New chat' check (char_length(title) <= 120),
  mode text not null default 'chat' check (mode in ('chat', 'lesson', 'checkin', 'assignment')),
  transcript jsonb not null default '[]'::jsonb check (jsonb_typeof(transcript) = 'array'),
  shared_with_mentor boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index mentorize_ai_sessions_owner_idx on public.mentorize_ai_sessions (owner_id, updated_at desc);

create trigger mentorize_work_assignments_updated before update on public.mentorize_work_assignments for each row execute function private.mentorize_touch_updated_at();
create trigger mentorize_submissions_updated before update on public.mentorize_submissions for each row execute function private.mentorize_touch_updated_at();
create trigger mentorize_mission_progress_updated before update on public.mentorize_mission_progress for each row execute function private.mentorize_touch_updated_at();
create trigger mentorize_checkins_updated before update on public.mentorize_checkins for each row execute function private.mentorize_touch_updated_at();
create trigger mentorize_ai_sessions_updated before update on public.mentorize_ai_sessions for each row execute function private.mentorize_touch_updated_at();

alter table public.mentorize_work_assignments enable row level security;
alter table public.mentorize_submissions enable row level security;
alter table public.mentorize_feedback enable row level security;
alter table public.mentorize_mission_progress enable row level security;
alter table public.mentorize_checkins enable row level security;
alter table public.mentorize_ai_sessions enable row level security;

revoke all on public.mentorize_work_assignments, public.mentorize_submissions, public.mentorize_feedback,
  public.mentorize_mission_progress, public.mentorize_checkins, public.mentorize_ai_sessions
  from public, anon, authenticated;

grant select on public.mentorize_work_assignments, public.mentorize_submissions, public.mentorize_feedback,
  public.mentorize_mission_progress, public.mentorize_checkins, public.mentorize_ai_sessions to authenticated;
grant insert, update on public.mentorize_work_assignments to authenticated;
grant insert, update on public.mentorize_submissions to authenticated;
grant insert on public.mentorize_feedback to authenticated;
grant insert, update on public.mentorize_mission_progress to authenticated;
grant insert, update on public.mentorize_checkins to authenticated;
grant insert, update, delete on public.mentorize_ai_sessions to authenticated;

create policy mentorize_work_assignments_select on public.mentorize_work_assignments for select to authenticated
  using (private.mentorize_is_admin() or private.mentorize_can_view_pair(student_id, mentor_id));
create policy mentorize_work_assignments_mentor_insert on public.mentorize_work_assignments for insert to authenticated
  with check (mentor_id = (select auth.uid()) and private.mentorize_can_view_pair(student_id, mentor_id));
create policy mentorize_work_assignments_mentor_update on public.mentorize_work_assignments for update to authenticated
  using (mentor_id = (select auth.uid()) and private.mentorize_can_view_pair(student_id, mentor_id))
  with check (mentor_id = (select auth.uid()) and private.mentorize_can_view_pair(student_id, mentor_id));

create policy mentorize_submissions_select on public.mentorize_submissions for select to authenticated
  using (private.mentorize_is_admin() or exists (
    select 1 from public.mentorize_work_assignments a
    where a.id = assignment_id and private.mentorize_can_view_pair(a.student_id, a.mentor_id)
  ));
create policy mentorize_submissions_student_insert on public.mentorize_submissions for insert to authenticated
  with check (student_id = (select auth.uid()) and exists (
    select 1 from public.mentorize_work_assignments a
    where a.id = assignment_id and a.student_id = (select auth.uid())
      and private.mentorize_can_view_pair(a.student_id, a.mentor_id)
  ));
create policy mentorize_submissions_student_update on public.mentorize_submissions for update to authenticated
  using (student_id = (select auth.uid()) and exists (
    select 1 from public.mentorize_work_assignments a
    where a.id = assignment_id and a.student_id = (select auth.uid())
      and private.mentorize_can_view_pair(a.student_id, a.mentor_id)
  ))
  with check (student_id = (select auth.uid()) and status in ('submitted', 'done') and exists (
    select 1 from public.mentorize_work_assignments a
    where a.id = assignment_id and a.student_id = (select auth.uid())
      and private.mentorize_can_view_pair(a.student_id, a.mentor_id)
  ));

create policy mentorize_submissions_mentor_update on public.mentorize_submissions for update to authenticated
  using (exists (
    select 1 from public.mentorize_work_assignments a
    where a.id = assignment_id and a.mentor_id = (select auth.uid())
      and private.mentorize_can_view_pair(a.student_id, a.mentor_id)
  ))
  with check (status in ('submitted', 'done', 'returned') and exists (
    select 1 from public.mentorize_work_assignments a
    where a.id = assignment_id and a.mentor_id = (select auth.uid())
      and private.mentorize_can_view_pair(a.student_id, a.mentor_id)
  ));

create policy mentorize_feedback_select on public.mentorize_feedback for select to authenticated
  using (private.mentorize_is_admin() or exists (
    select 1 from public.mentorize_submissions s
    join public.mentorize_work_assignments a on a.id = s.assignment_id
    where s.id = submission_id and private.mentorize_can_view_pair(a.student_id, a.mentor_id)
  ));
create policy mentorize_feedback_mentor_insert on public.mentorize_feedback for insert to authenticated
  with check (mentor_id = (select auth.uid()) and exists (
    select 1 from public.mentorize_submissions s
    join public.mentorize_work_assignments a on a.id = s.assignment_id
    where s.id = submission_id and a.mentor_id = (select auth.uid())
      and private.mentorize_can_view_pair(a.student_id, a.mentor_id)
  ));

create policy mentorize_mission_progress_select on public.mentorize_mission_progress for select to authenticated
  using (private.mentorize_can_view_student(student_id));
create policy mentorize_mission_progress_student_insert on public.mentorize_mission_progress for insert to authenticated
  with check (student_id = (select auth.uid()) and private.mentorize_can_view_student(student_id));
create policy mentorize_mission_progress_student_update on public.mentorize_mission_progress for update to authenticated
  using (student_id = (select auth.uid()) and private.mentorize_can_view_student(student_id))
  with check (student_id = (select auth.uid()) and private.mentorize_can_view_student(student_id));

create policy mentorize_checkins_select on public.mentorize_checkins for select to authenticated
  using (private.mentorize_is_admin() or private.mentorize_can_view_pair(student_id, mentor_id));
create policy mentorize_checkins_pair_insert on public.mentorize_checkins for insert to authenticated
  with check ((student_id = (select auth.uid()) or mentor_id = (select auth.uid()))
    and private.mentorize_can_view_pair(student_id, mentor_id));
create policy mentorize_checkins_pair_update on public.mentorize_checkins for update to authenticated
  using ((student_id = (select auth.uid()) or mentor_id = (select auth.uid()))
    and private.mentorize_can_view_pair(student_id, mentor_id))
  with check ((student_id = (select auth.uid()) or mentor_id = (select auth.uid()))
    and private.mentorize_can_view_pair(student_id, mentor_id));

create policy mentorize_ai_sessions_select on public.mentorize_ai_sessions for select to authenticated
  using (owner_id = (select auth.uid())
    or (shared_with_mentor and mentor_id = (select auth.uid())
      and private.mentorize_can_view_pair(student_id, mentor_id)));
create policy mentorize_ai_sessions_owner_insert on public.mentorize_ai_sessions for insert to authenticated
  with check (owner_id = (select auth.uid())
    and (owner_id = student_id or owner_id = mentor_id or private.mentorize_can_view_pair(student_id, mentor_id)));
create policy mentorize_ai_sessions_owner_update on public.mentorize_ai_sessions for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));
create policy mentorize_ai_sessions_owner_delete on public.mentorize_ai_sessions for delete to authenticated
  using (owner_id = (select auth.uid()));

alter publication supabase_realtime add table
  public.mentorize_work_assignments,
  public.mentorize_submissions,
  public.mentorize_feedback,
  public.mentorize_mission_progress,
  public.mentorize_checkins,
  public.mentorize_ai_sessions;

commit;
