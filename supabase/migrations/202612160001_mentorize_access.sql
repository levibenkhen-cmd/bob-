begin;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated;

create table public.mentorize_profiles (
  id uuid primary key references auth.users(id) on delete restrict,
  display_name text not null default '' check (char_length(display_name) <= 120),
  role text not null default 'student' check (role in ('student', 'mentor', 'admin')),
  status text not null default 'pending' check (status in ('pending', 'active', 'disabled')),
  created_at timestamptz not null default now()
);

create table public.mentorize_assignments (
  student_id uuid not null references public.mentorize_profiles(id) on delete restrict,
  mentor_id uuid not null references public.mentorize_profiles(id) on delete restrict,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  primary key (student_id, mentor_id),
  check (student_id <> mentor_id)
);
create index mentorize_assignments_mentor_idx on public.mentorize_assignments (mentor_id, student_id) where active;

create table public.mentorize_plans (
  student_id uuid primary key references public.mentorize_profiles(id) on delete restrict,
  answers jsonb not null default '{}'::jsonb check (jsonb_typeof(answers) = 'object'),
  updated_at timestamptz not null default now()
);

create table public.mentorize_progress (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.mentorize_profiles(id) on delete restrict,
  note text not null check (char_length(trim(note)) between 1 and 4000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index mentorize_progress_student_idx on public.mentorize_progress (student_id, created_at desc);

create table public.mentorize_messages (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null,
  mentor_id uuid not null,
  sender_id uuid not null default auth.uid() references public.mentorize_profiles(id) on delete restrict,
  body text not null check (char_length(trim(body)) between 1 and 4000),
  created_at timestamptz not null default now(),
  foreign key (student_id, mentor_id) references public.mentorize_assignments(student_id, mentor_id) on delete restrict,
  check (sender_id in (student_id, mentor_id))
);
create index mentorize_messages_conversation_idx on public.mentorize_messages (student_id, mentor_id, created_at);

create function private.mentorize_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.mentorize_profiles (id, display_name)
  values (new.id, left(coalesce(new.raw_user_meta_data ->> 'display_name', ''), 120));
  return new;
end;
$$;
revoke all on function private.mentorize_new_user() from public, anon, authenticated;
create trigger mentorize_auth_user_created after insert on auth.users
for each row execute function private.mentorize_new_user();

create function private.mentorize_is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.mentorize_profiles where id = (select auth.uid()) and role = 'admin' and status = 'active');
$$;

create function private.mentorize_valid_pair(student uuid, mentor uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.mentorize_profiles where id = student and role = 'student' and status = 'active')
     and exists (select 1 from public.mentorize_profiles where id = mentor and role = 'mentor' and status = 'active');
$$;

create function private.mentorize_can_view_student(student uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.mentorize_profiles student_profile
    join public.mentorize_profiles viewer on viewer.id = (select auth.uid()) and viewer.status = 'active'
    where student_profile.id = student and student_profile.role = 'student' and student_profile.status = 'active'
      and ((viewer.id = student and viewer.role = 'student') or (viewer.role = 'mentor' and exists (
        select 1 from public.mentorize_assignments assignment
        where assignment.student_id = student and assignment.mentor_id = viewer.id and assignment.active
      )))
  );
$$;

create function private.mentorize_can_view_pair(student uuid, mentor uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select (select auth.uid()) in (student, mentor)
    and private.mentorize_valid_pair(student, mentor)
    and exists (select 1 from public.mentorize_assignments where student_id = student and mentor_id = mentor and active);
$$;

create function private.mentorize_can_view_profile(target uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select target = (select auth.uid()) or private.mentorize_is_admin() or exists (
    select 1 from public.mentorize_assignments assignment
    where assignment.active and private.mentorize_valid_pair(assignment.student_id, assignment.mentor_id)
      and ((assignment.student_id = target and assignment.mentor_id = (select auth.uid()))
        or (assignment.mentor_id = target and assignment.student_id = (select auth.uid())))
  );
$$;

create function private.mentorize_touch_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end;
$$;
create trigger mentorize_plans_updated before update on public.mentorize_plans for each row execute function private.mentorize_touch_updated_at();
create trigger mentorize_progress_updated before update on public.mentorize_progress for each row execute function private.mentorize_touch_updated_at();

revoke all on function private.mentorize_is_admin() from public, anon;
revoke all on function private.mentorize_valid_pair(uuid, uuid) from public, anon;
revoke all on function private.mentorize_can_view_student(uuid) from public, anon;
revoke all on function private.mentorize_can_view_pair(uuid, uuid) from public, anon;
revoke all on function private.mentorize_can_view_profile(uuid) from public, anon;
grant execute on function private.mentorize_is_admin() to authenticated;
grant execute on function private.mentorize_valid_pair(uuid, uuid) to authenticated;
grant execute on function private.mentorize_can_view_student(uuid) to authenticated;
grant execute on function private.mentorize_can_view_pair(uuid, uuid) to authenticated;
grant execute on function private.mentorize_can_view_profile(uuid) to authenticated;

alter table public.mentorize_profiles enable row level security;
alter table public.mentorize_assignments enable row level security;
alter table public.mentorize_plans enable row level security;
alter table public.mentorize_progress enable row level security;
alter table public.mentorize_messages enable row level security;
revoke all on public.mentorize_profiles, public.mentorize_assignments, public.mentorize_plans, public.mentorize_progress, public.mentorize_messages from public, anon, authenticated;
grant select on public.mentorize_profiles, public.mentorize_assignments, public.mentorize_plans, public.mentorize_progress, public.mentorize_messages to authenticated;
grant update (role, status) on public.mentorize_profiles to authenticated;
grant insert (student_id, mentor_id, active), update (active) on public.mentorize_assignments to authenticated;
grant insert (student_id, answers), update (answers) on public.mentorize_plans to authenticated;
grant insert (student_id, note), update (note) on public.mentorize_progress to authenticated;
grant insert (student_id, mentor_id, body) on public.mentorize_messages to authenticated;

create policy mentorize_profiles_select on public.mentorize_profiles for select to authenticated using (private.mentorize_can_view_profile(id));
create policy mentorize_profiles_admin_update on public.mentorize_profiles for update to authenticated
  using (private.mentorize_is_admin() and role <> 'admin' and id <> (select auth.uid()))
  with check (private.mentorize_is_admin() and role in ('student', 'mentor'));
create policy mentorize_assignments_select on public.mentorize_assignments for select to authenticated
  using (private.mentorize_is_admin() or private.mentorize_can_view_pair(student_id, mentor_id));
create policy mentorize_assignments_admin_insert on public.mentorize_assignments for insert to authenticated
  with check (private.mentorize_is_admin() and (not active or private.mentorize_valid_pair(student_id, mentor_id)));
create policy mentorize_assignments_admin_update on public.mentorize_assignments for update to authenticated
  using (private.mentorize_is_admin())
  with check (private.mentorize_is_admin() and (not active or private.mentorize_valid_pair(student_id, mentor_id)));
create policy mentorize_plans_select on public.mentorize_plans for select to authenticated using (private.mentorize_can_view_student(student_id));
create policy mentorize_plans_insert on public.mentorize_plans for insert to authenticated
  with check (student_id = (select auth.uid()) and private.mentorize_can_view_student(student_id));
create policy mentorize_plans_update on public.mentorize_plans for update to authenticated
  using (student_id = (select auth.uid()) and private.mentorize_can_view_student(student_id))
  with check (student_id = (select auth.uid()) and private.mentorize_can_view_student(student_id));
create policy mentorize_progress_select on public.mentorize_progress for select to authenticated using (private.mentorize_can_view_student(student_id));
create policy mentorize_progress_insert on public.mentorize_progress for insert to authenticated
  with check (student_id = (select auth.uid()) and private.mentorize_can_view_student(student_id));
create policy mentorize_progress_update on public.mentorize_progress for update to authenticated
  using (student_id = (select auth.uid()) and private.mentorize_can_view_student(student_id))
  with check (student_id = (select auth.uid()) and private.mentorize_can_view_student(student_id));
create policy mentorize_messages_select on public.mentorize_messages for select to authenticated using (private.mentorize_can_view_pair(student_id, mentor_id));
create policy mentorize_messages_insert on public.mentorize_messages for insert to authenticated
  with check (sender_id = (select auth.uid()) and private.mentorize_can_view_pair(student_id, mentor_id));

alter publication supabase_realtime add table public.mentorize_profiles, public.mentorize_assignments, public.mentorize_plans, public.mentorize_progress, public.mentorize_messages;

commit;