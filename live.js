(() => {
  const el = id => document.getElementById(id);
  const sections = ['setup', 'auth', 'waiting', 'workspace'];
  let client;
  let user = null;
  let profile = null;
  let profiles = [];
  let assignments = [];
  let student = '';
  let mentor = '';
  let channel = null;
  let revision = 0;
  let authRevision = 0;
  let signedIn = false;
  let refreshTimer;
  let sending = false;
  const planVersions = new Map();

  function show(name) { sections.forEach(id => { el(id).hidden = id !== name; }); }
  function status(message, error = false) { el('live-status').textContent = message; el('live-status').dataset.error = String(error); }
  function fail(error) { status(error?.message || 'The request could not be completed.', true); }
  function node(tag, value) { const result = document.createElement(tag); result.textContent = value; return result; }
  function action(label, callback) { const result = node('button', label); result.type = 'button'; result.addEventListener('click', callback); return result; }
  async function query(promise) { const { data, error } = await promise; if (error) throw error; return data; }
  function clearPrivate() {
    user = null; profile = null; profiles = []; assignments = []; student = ''; mentor = ''; revision++; authRevision++;
    planVersions.clear();
    ['roster', 'admin-assignments', 'messages', 'progress-list'].forEach(id => el(id).replaceChildren());
    ['admin-panel', 'people-panel', 'plan-panel', 'progress-panel', 'messages-panel'].forEach(id => { el(id).hidden = true; });
    window.dispatchEvent(new CustomEvent('business-of-you-open', { detail: {} }));
  }
  function options(select, choices, selected, placeholder) {
    select.replaceChildren(new Option(placeholder, ''));
    choices.forEach(item => select.add(new Option(item.display_name || 'Unnamed account', item.id)));
    select.value = choices.some(item => item.id === selected) ? selected : '';
  }
  const liveStorage = {
    async save(studentId, answers) {
      const version = planVersions.get(studentId);
      if (version === undefined) throw new Error('The saved plan has not been loaded.');
      const result = version
        ? await query(client.from('mentorize_plans').update({ answers }).eq('student_id', studentId).eq('updated_at', version).select('updated_at').maybeSingle())
        : await query(client.from('mentorize_plans').insert({ student_id: studentId, answers }).select('updated_at').single());
      if (!result) throw new Error('The plan changed in another session. Copy your unsaved answers before reopening it.');
      planVersions.set(studentId, result.updated_at);
    }
  };
  async function showPlan() {
    const selected = student;
    const currentRevision = revision;
    el('plan-panel').hidden = true;
    window.dispatchEvent(new CustomEvent('business-of-you-open', { detail: {} }));
    if (!selected || !profile) return;
    const plan = await query(client.from('mentorize_plans').select('answers,updated_at').eq('student_id', selected).maybeSingle());
    if (revision !== currentRevision || student !== selected || !profile) return;
    planVersions.set(selected, plan?.updated_at || null);
    window.dispatchEvent(new CustomEvent('business-of-you-open', { detail: { studentId: selected, studentName: profiles.find(item => item.id === selected)?.display_name || 'Student', role: profile.role, liveStorage, answers: plan?.answers || {} } }));
    el('plan-panel').hidden = false;
  }
  async function showConversation() {
    const selectedStudent = student;
    const selectedMentor = mentor;
    const currentRevision = revision;
    el('messages').replaceChildren(); el('progress-list').replaceChildren();
    el('progress-panel').hidden = !selectedStudent;
    el('messages-panel').hidden = !selectedStudent || !selectedMentor;
    if (!selectedStudent || !profile) return;
    const notes = await query(client.from('mentorize_progress').select('id,note,created_at').eq('student_id', selectedStudent).order('created_at', { ascending: false }));
    if (revision !== currentRevision || student !== selectedStudent || mentor !== selectedMentor) return;
    el('progress-list').replaceChildren(...notes.map(note => { const row = node('div', ''); row.append(node('p', note.note), node('small', new Date(note.created_at).toLocaleString())); return row; }));
    el('progress-form').hidden = profile.role !== 'student';
    if (!selectedMentor) return;
    const messages = await query(client.from('mentorize_messages').select('id,sender_id,body,created_at').eq('student_id', selectedStudent).eq('mentor_id', selectedMentor).order('created_at'));
    if (revision !== currentRevision || student !== selectedStudent || mentor !== selectedMentor) return;
    el('message-person').textContent = `Conversation with ${profiles.find(item => item.id === (profile.role === 'student' ? selectedMentor : selectedStudent))?.display_name || 'your connection'}`;
    el('messages').replaceChildren(...messages.map(message => { const row = node('div', ''); row.className = 'live-message'; row.append(node('small', `${message.sender_id === user.id ? 'You' : 'Other participant'} · ${new Date(message.created_at).toLocaleString()}`), node('span', message.body)); return row; }));
  }
  function renderAdmin() {
    el('roster').replaceChildren();
    profiles.forEach(item => {
      const row = node('div', ''); row.className = 'live-row';
      row.append(node('strong', item.display_name || 'Unnamed account'), node('small', item.id));
      if (item.role === 'admin') row.append(node('span', `Admin · ${item.status}`));
      else {
        const role = document.createElement('select');
        role.setAttribute('aria-label', `Role for ${item.display_name || item.id}`);
        ['student', 'mentor'].forEach(value => role.add(new Option(value, value))); role.value = item.role;
        const accountStatus = document.createElement('select');
        accountStatus.setAttribute('aria-label', `Status for ${item.display_name || item.id}`);
        ['pending', 'active', 'disabled'].forEach(value => accountStatus.add(new Option(value, value))); accountStatus.value = item.status;
        row.append(role, accountStatus, action('Save', async () => {
          try { await query(client.from('mentorize_profiles').update({ role: role.value, status: accountStatus.value }).eq('id', item.id).select('id').single()); await loadRelationships(); status('Account updated.'); } catch (error) { fail(error); }
        }));
      }
      el('roster').append(row);
    });
    const form = el('assignment-form');
    options(form.elements.student, profiles.filter(item => item.role === 'student' && item.status === 'active'), form.elements.student.value, 'Choose a student');
    options(form.elements.mentor, profiles.filter(item => item.role === 'mentor' && item.status === 'active'), form.elements.mentor.value, 'Choose a mentor');
    el('admin-assignments').replaceChildren(...assignments.filter(item => item.active).map(item => {
      const row = node('div', ''); row.className = 'live-row';
      const studentName = profiles.find(person => person.id === item.student_id)?.display_name || 'Student';
      const mentorName = profiles.find(person => person.id === item.mentor_id)?.display_name || 'Mentor';
      row.append(node('span', `${studentName} · ${mentorName}`), action('Unassign', async () => {
        try { await query(client.from('mentorize_assignments').update({ active: false }).eq('student_id', item.student_id).eq('mentor_id', item.mentor_id).select('student_id').single()); await loadRelationships(); status('Assignment removed; messages were retained.'); } catch (error) { fail(error); }
      }));
      return row;
    }));
  }
  async function loadRelationships() {
    if (!user || !profile) return;
    const currentUser = user.id;
    const [nextProfiles, nextAssignments] = await Promise.all([
      query(client.from('mentorize_profiles').select('id,display_name,role,status,created_at').order('created_at')),
      query(client.from('mentorize_assignments').select('student_id,mentor_id,active').order('created_at'))
    ]);
    if (!user || user.id !== currentUser) return;
    profiles = nextProfiles; assignments = nextAssignments;
    if (profile.role === 'admin') { renderAdmin(); return; }
    const previousStudent = student; const previousMentor = mentor;
    const active = assignments.filter(item => item.active);
    if (profile.role === 'student') {
      student = user.id;
      const people = profiles.filter(item => item.role === 'mentor' && active.some(pair => pair.student_id === user.id && pair.mentor_id === item.id));
      mentor = people.some(item => item.id === mentor) ? mentor : people[0]?.id || '';
      options(el('mentor-selector'), people, mentor, 'Choose a mentor');
      el('mentor-selector-label').hidden = people.length < 2; el('student-selector-label').hidden = true;
      el('connection-status').textContent = people.length ? `Assigned mentor: ${people.find(item => item.id === mentor)?.display_name || 'Mentor'}` : 'No mentor assigned yet.';
    } else {
      const people = profiles.filter(item => item.role === 'student' && active.some(pair => pair.mentor_id === user.id && pair.student_id === item.id));
      student = people.some(item => item.id === student) ? student : people[0]?.id || '';
      mentor = student ? user.id : '';
      options(el('student-selector'), people, student, 'Choose a student');
      el('student-selector-label').hidden = !people.length; el('mentor-selector-label').hidden = true;
      el('connection-status').textContent = people.length ? '' : 'No students assigned yet.';
    }
    if (student !== previousStudent || mentor !== previousMentor) revision++;
    if (student !== previousStudent) await showPlan();
    if (student !== previousStudent || mentor !== previousMentor) await showConversation();
  }
  function subscribe() {
    if (channel) client.removeChannel(channel);
    channel = client.channel(`mentorize-${user.id}`);
    ['mentorize_profiles', 'mentorize_assignments', 'mentorize_plans', 'mentorize_progress', 'mentorize_messages'].forEach(table => {
      ['INSERT', 'UPDATE'].forEach(event => channel.on('postgres_changes', { event, schema: 'public', table }, () => {
        clearTimeout(refreshTimer);
        refreshTimer = setTimeout(async () => {
          try {
            await refreshAccount();
            if (profile?.role === 'mentor' && student) await showPlan();
            if (profile && profile.role !== 'admin') await showConversation();
          } catch (error) { fail(error); }
        }, 300);
      }));
    });
    channel.subscribe(state => { if (state === 'CHANNEL_ERROR' || state === 'TIMED_OUT') status('Live updates are unavailable. Use Refresh to check for changes.', true); });
  }
  async function refreshAccount() {
    const currentRevision = ++authRevision;
    const { data, error } = await client.auth.getUser();
    if (currentRevision !== authRevision) return;
    if (error || !data.user) {
      signedIn = false;
      clearPrivate(); if (channel) { client.removeChannel(channel); channel = null; }
      el('sign-out').hidden = true; show('auth'); status(error ? 'Please sign in again.' : 'Use a fake test account until the pilot is verified.', !!error); return;
    }
    const next = await query(client.from('mentorize_profiles').select('id,display_name,role,status').eq('id', data.user.id).maybeSingle());
    if (currentRevision !== authRevision) return;
    signedIn = true;
    if (!next || next.status !== 'active') {
      clearPrivate(); if (channel) { client.removeChannel(channel); channel = null; }
      el('sign-out').hidden = false;
      el('waiting-copy').textContent = next?.status === 'disabled' ? 'This account is disabled. Contact an administrator.' : 'An administrator must approve your account before you can use the workspace.';
      show('waiting'); status('Account access is not active.'); return;
    }
    const changed = !user || user.id !== data.user.id || profile?.role !== next.role;
    if (changed) clearPrivate();
    user = data.user; profile = next;
    el('sign-out').hidden = false; el('role-label').textContent = `${next.role.toUpperCase()} WORKSPACE`; el('welcome-name').textContent = next.display_name || 'Your workspace';
    el('admin-panel').hidden = next.role !== 'admin'; el('people-panel').hidden = next.role === 'admin'; show('workspace');
    if (changed) subscribe();
    const activeUser = user.id;
    await loadRelationships();
    if (user?.id === activeUser) status('Pilot only: use fake accounts until access and live updates are verified.');
  }
  el('auth-form').addEventListener('submit', async event => {
    event.preventDefault(); const form = event.currentTarget;
    try {
      if (event.submitter?.value === 'signup' && !form.elements.displayName.value.trim()) {
        status('Enter a display name so an administrator can identify your account.', true);
        form.elements.displayName.focus();
        return;
      }
      status('Contacting the account service...');
      const credentials = { email: form.elements.email.value.trim(), password: form.elements.password.value };
      const result = event.submitter?.value === 'signup'
        ? await client.auth.signUp({ ...credentials, options: { data: { display_name: form.elements.displayName.value.trim() }, emailRedirectTo: new URL('live.html', location.href).href } })
        : await client.auth.signInWithPassword(credentials);
      if (result.error) throw result.error;
      form.elements.password.value = '';
      if (event.submitter?.value === 'signup' && !result.data.session) status('Check your email to confirm your account, then wait for administrator approval.');
    } catch (error) { fail(error); }
  });
  el('sign-out').addEventListener('click', async () => {
    if (!(await window.mentorizeLivePlan.flush()) && !confirm('Your latest plan changes could not be saved. Sign out anyway?')) return;
    const { error } = await client.auth.signOut({ scope: 'local' }); if (error) fail(error);
  });
  el('refresh').addEventListener('click', () => refreshAccount().then(() => profile?.role !== 'admin' && showConversation()).catch(fail));
  el('student-selector').addEventListener('change', async event => { revision++; student = event.target.value; mentor = student ? user.id : ''; try { await showPlan(); await showConversation(); } catch (error) { fail(error); } });
  el('mentor-selector').addEventListener('change', async event => { revision++; mentor = event.target.value; try { await showConversation(); } catch (error) { fail(error); } });
  el('assignment-form').addEventListener('submit', async event => {
    event.preventDefault(); const studentId = event.currentTarget.elements.student.value; const mentorId = event.currentTarget.elements.mentor.value;
    try {
      if (assignments.some(item => item.student_id === studentId && item.mentor_id === mentorId)) await query(client.from('mentorize_assignments').update({ active: true }).eq('student_id', studentId).eq('mentor_id', mentorId).select('student_id').single());
      else await query(client.from('mentorize_assignments').insert({ student_id: studentId, mentor_id: mentorId, active: true }).select('student_id').single());
      await loadRelationships(); status('Mentor assigned.');
    } catch (error) { fail(error); }
  });
  el('progress-form').addEventListener('submit', async event => {
    event.preventDefault(); const input = event.currentTarget.elements.note;
    try { await query(client.from('mentorize_progress').insert({ student_id: user.id, note: input.value.trim() })); input.value = ''; await showConversation(); } catch (error) { fail(error); }
  });
  el('message-form').addEventListener('submit', async event => {
    event.preventDefault(); if (sending || !student || !mentor) return; const input = event.currentTarget.elements.message; sending = true;
    try { await query(client.from('mentorize_messages').insert({ student_id: student, mentor_id: mentor, body: input.value.trim() })); input.value = ''; await showConversation(); } catch (error) { fail(error); } finally { sending = false; }
  });
  async function start() {
    try {
      let response = await fetch(new URL('live-config.json', location.href), { cache: 'no-store' });
      if (response.status === 404) response = await fetch(new URL('api/live-config', location.href), { cache: 'no-store' });
      if (!response.ok) throw new Error('Account setup could not be checked.');
      const config = await response.json();
      if (!config.enabled) { show('setup'); status('Account setup is not enabled.'); return; }
      if (!window.supabase?.createClient) throw new Error('The account client is unavailable.');
      client = window.supabase.createClient(config.url, config.publishableKey);
      client.auth.onAuthStateChange((event, session) => {
        if (event === 'SIGNED_OUT') {
          signedIn = false; clearPrivate();
          if (channel) { client.removeChannel(channel); channel = null; }
          el('sign-out').hidden = true; show('auth'); status('Signed out.');
          return;
        }
        if (session?.user?.id && user && session.user.id !== user.id) { clearPrivate(); show('auth'); }
        setTimeout(() => refreshAccount().catch(error => { clearPrivate(); show('auth'); fail(error); }), 0);
      });
      await refreshAccount();
      setInterval(() => { if (signedIn) refreshAccount().catch(error => { clearPrivate(); show('auth'); fail(error); }); }, 20000);
    } catch (error) { show('setup'); fail(error); }
  }
  start();
})();