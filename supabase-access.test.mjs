import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { PGlite } from '@electric-sql/pglite';

test('database policies isolate students, assigned mentors, pending users and administrators', async () => {
  const db = new PGlite();
  const student = '11111111-1111-4111-8111-111111111111';
  const otherStudent = '22222222-2222-4222-8222-222222222222';
  const mentor = '33333333-3333-4333-8333-333333333333';
  const otherMentor = '44444444-4444-4444-8444-444444444444';
  const admin = '55555555-5555-4555-8555-555555555555';
  const pending = '66666666-6666-4666-8666-666666666666';
  try {
    await db.exec(`create role anon; create role authenticated; create schema auth;
      create table auth.users (id uuid primary key, raw_user_meta_data jsonb);
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
      grant usage on schema auth to authenticated; grant execute on function auth.uid() to authenticated;
      create publication supabase_realtime;`);
    await db.exec(await readFile(new URL('./supabase/migrations/202612160001_mentorize_access.sql', import.meta.url), 'utf8'));
    for (const id of [student, otherStudent, mentor, otherMentor, admin, pending]) {
      await db.query('insert into auth.users (id, raw_user_meta_data) values ($1, $2)', [id, JSON.stringify({ display_name: 'Fake account', role: 'admin', status: 'active' })]);
    }
    assert.deepEqual((await db.query('select distinct role, status from public.mentorize_profiles')).rows, [{ role: 'student', status: 'pending' }]);
    await db.query("update public.mentorize_profiles set status = 'active' where id = any($1::uuid[])", [[student, otherStudent, mentor, otherMentor, admin]]);
    await db.query("update public.mentorize_profiles set role = 'mentor' where id = any($1::uuid[])", [[mentor, otherMentor]]);
    await db.query("update public.mentorize_profiles set role = 'admin' where id = $1", [admin]);
    await db.query('insert into public.mentorize_assignments (student_id, mentor_id) values ($1, $2)', [student, mentor]);
    const as = async id => { await db.exec('reset role'); await db.query("select set_config('request.jwt.claim.sub', $1, false)", [id]); await db.exec('set role authenticated'); };
    await as(student);
    await db.query('insert into public.mentorize_plans (student_id, answers) values ($1, $2)', [student, JSON.stringify({ who: 'Fake student plan' })]);
    await db.query('insert into public.mentorize_progress (student_id, note) values ($1, $2)', [student, 'Fake progress']);
    await db.query('insert into public.mentorize_messages (student_id, mentor_id, body) values ($1, $2, $3)', [student, mentor, 'Fake student message']);
    assert.equal((await db.query("update public.mentorize_profiles set role = 'admin' where id = $1 returning id", [student])).rows.length, 0);
    assert.equal((await db.query('select role from public.mentorize_profiles where id = $1', [student])).rows[0].role, 'student');
    await assert.rejects(db.query('insert into public.mentorize_plans (student_id, answers) values ($1, $2)', [otherStudent, '{}']));
    await assert.rejects(db.query('insert into public.mentorize_progress (student_id, note) values ($1, $2)', [otherStudent, 'Not my progress']));
    await assert.rejects(db.query('insert into public.mentorize_messages (student_id, mentor_id, sender_id, body) values ($1, $2, $3, $4)', [student, mentor, mentor, 'Impersonation']));
    await as(mentor);
    assert.equal((await db.query('select * from public.mentorize_plans')).rows.length, 1);
    assert.equal((await db.query('select * from public.mentorize_progress')).rows.length, 1);
    assert.equal((await db.query('select * from public.mentorize_messages')).rows.length, 1);
    assert.equal((await db.query('update public.mentorize_plans set answers = $1 returning student_id', ['{}'])).rows.length, 0);
    await db.query('insert into public.mentorize_messages (student_id, mentor_id, body) values ($1, $2, $3)', [student, mentor, 'Fake mentor message']);
    await as(otherMentor);
    assert.equal((await db.query('select * from public.mentorize_plans')).rows.length, 0);
    assert.equal((await db.query('select * from public.mentorize_messages')).rows.length, 0);
    await assert.rejects(db.query('insert into public.mentorize_messages (student_id, mentor_id, body) values ($1, $2, $3)', [student, mentor, 'Not authorized']));
    await as(otherStudent);
    assert.equal((await db.query('select * from public.mentorize_plans')).rows.length, 0);
    assert.equal((await db.query('select * from public.mentorize_messages')).rows.length, 0);
    assert.equal((await db.query('select * from public.mentorize_profiles where id = $1', [student])).rows.length, 0);
    await as(pending);
    assert.equal((await db.query('select * from public.mentorize_profiles')).rows.length, 1);
    assert.equal((await db.query('select * from public.mentorize_plans')).rows.length, 0);
    await assert.rejects(db.query('insert into public.mentorize_plans (student_id, answers) values ($1, $2)', [pending, '{}']));
    await as(admin);
    assert.equal((await db.query('select * from public.mentorize_profiles')).rows.length, 6);
    await assert.rejects(db.query("update public.mentorize_profiles set role = 'admin' where id = $1", [pending]));
    await db.query("update public.mentorize_profiles set status = 'active' where id = $1", [pending]);
    await db.query('update public.mentorize_assignments set active = false where student_id = $1 and mentor_id = $2', [student, mentor]);
    await as(mentor);
    assert.equal((await db.query('select * from public.mentorize_plans')).rows.length, 0);
    assert.equal((await db.query('select * from public.mentorize_messages')).rows.length, 0);
    await db.exec('reset role; set role anon');
    await assert.rejects(db.query('select * from public.mentorize_messages'));
  } finally {
    await db.close();
  }
});