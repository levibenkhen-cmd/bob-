begin;

alter policy mentorize_ai_sessions_select on public.mentorize_ai_sessions
  using (owner_id = (select auth.uid())
    or (shared_with_mentor
      and private.mentorize_can_view_pair(student_id, mentor_id)));

alter policy mentorize_ai_sessions_owner_update on public.mentorize_ai_sessions
  using (owner_id = (select auth.uid())
    or (shared_with_mentor
      and mentor_id = (select auth.uid())
      and private.mentorize_can_view_pair(student_id, mentor_id)))
  with check (owner_id = (select auth.uid())
    or (shared_with_mentor
      and mentor_id = (select auth.uid())
      and private.mentorize_can_view_pair(student_id, mentor_id)));

commit;
