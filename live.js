if (window.location.protocol === 'file:') {
  window.location.replace(`http://127.0.0.1:8000/live.html${window.location.search}${window.location.hash}`);
} else {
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
  let activeView = 'overview';
  let workAssignments = [];
  let workSubmissions = [];
  let workFeedback = [];
  let missionProgress = [];
  let checkins = [];
  let aiSessions = [];
  let aiActiveSessionId = '';
  let aiBusy = false;
  let featureSetupPending = false;
  const planVersions = new Map();

  function show(name) { sections.forEach(id => { el(id).hidden = id !== name; }); }
  function status(message, error = false) { el('live-status').textContent = message; el('live-status').dataset.error = String(error); }
  function fail(error) { status(error?.message || 'The request could not be completed.', true); }
  function node(tag, value) { const result = document.createElement(tag); result.textContent = value; return result; }
  function action(label, callback) { const result = node('button', label); result.type = 'button'; result.addEventListener('click', callback); return result; }
  async function query(promise) { const { data, error } = await promise; if (error) throw error; return data; }
  function clearPrivate() {
    user = null; profile = null; profiles = []; assignments = []; workAssignments = []; workSubmissions = []; workFeedback = []; missionProgress = []; checkins = []; aiSessions = []; student = ''; mentor = ''; revision++; authRevision++;
    planVersions.clear();
    ['roster', 'admin-assignments', 'messages', 'progress-list'].forEach(id => el(id).replaceChildren());
    ['student-selector', 'mentor-selector'].forEach(id => el(id).replaceChildren());
    ['message-form', 'progress-form', 'assignment-form'].forEach(id => el(id).reset());
    ['sidebar-name', 'welcome-name', 'connection-status', 'message-person'].forEach(id => { el(id).textContent = ''; });
    el('dashboard-action').textContent = 'No next action recorded yet.';
    el('dashboard-progress').textContent = 'No progress notes yet.';
    el('dashboard-person').textContent = 'Not assigned yet';
    el('dashboard-message-preview').textContent = 'No messages yet.';
    ['admin-panel', 'people-panel', 'plan-panel', 'progress-panel', 'messages-panel', 'work-panel'].forEach(id => { el(id).hidden = true; });
    window.dispatchEvent(new CustomEvent('business-of-you-open', { detail: {} }));
  }
  function options(select, choices, selected, placeholder) {
    select.replaceChildren(new Option(placeholder, ''));
    choices.forEach(item => select.add(new Option(item.display_name || 'Unnamed account', item.id)));
    select.value = choices.some(item => item.id === selected) ? selected : '';
  }
  function showView(view) {
    if (!profile || !['overview', 'plan', 'learning', 'work', 'messages', 'progress', 'checkins', 'ai'].includes(view)) return;
    activeView = profile.role === 'admin' ? 'overview' : view;
    document.querySelectorAll('[data-live-panel]').forEach(panel => { panel.hidden = profile.role === 'admin' || panel.dataset.livePanel !== activeView; });
    document.querySelectorAll('.live-nav [data-live-view]').forEach(control => {
      control.hidden = profile.role === 'admin' && control.dataset.liveView !== 'overview';
      if (control.dataset.liveView === activeView) control.setAttribute('aria-current', 'page');
      else control.removeAttribute('aria-current');
    });
    el('admin-panel').hidden = profile.role !== 'admin';
    el('plan-empty').hidden = !!student || profile.role === 'student';
    el('messages-empty').hidden = !!student && !!mentor;
    el('progress-empty').hidden = !!student;
    el('work-form').hidden = profile.role !== 'mentor';
    el('work-title').textContent = profile.role === 'mentor' ? 'Learner assignments' : 'My assignments';
    el('nav-learning-label').textContent = profile.role === 'mentor' ? 'Learner work' : 'Learning lab';
    el('nav-work-label').textContent = profile.role === 'mentor' ? 'Review work' : 'Assignments';
    el('nav-ai-label').textContent = profile.role === 'mentor' ? 'Coaching ideas' : 'AI coach';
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
    el('dashboard-action').textContent = 'No next action recorded yet.';
    window.dispatchEvent(new CustomEvent('business-of-you-open', { detail: {} }));
    if (!selected || !profile) return;
    const plan = await query(client.from('mentorize_plans').select('answers,updated_at').eq('student_id', selected).maybeSingle());
    if (revision !== currentRevision || student !== selected || !profile) return;
    planVersions.set(selected, plan?.updated_at || null);
    const answers = plan?.answers || {};
    const nextAction = [answers.action, answers.doing, answers.nextMove].find(value => typeof value === 'string' && value.trim());
    el('dashboard-action').textContent = nextAction?.trim() || 'No next action recorded yet.';
    window.dispatchEvent(new CustomEvent('business-of-you-open', { detail: { studentId: selected, studentName: profiles.find(item => item.id === selected)?.display_name || 'Student', role: profile.role, liveStorage, answers: plan?.answers || {} } }));
    el('plan-panel').hidden = false;
    showView(activeView);
  }
  async function showConversation() {
    const selectedStudent = student;
    const selectedMentor = mentor;
    const currentRevision = revision;
    el('messages').replaceChildren(); el('progress-list').replaceChildren();
    el('dashboard-progress').textContent = 'No progress notes yet.';
    el('dashboard-message-preview').textContent = 'No messages yet.';
    el('progress-panel').hidden = !selectedStudent;
    el('messages-panel').hidden = !selectedStudent || !selectedMentor;
    showView(activeView);
    if (!selectedStudent || !profile) return;
    const notes = await query(client.from('mentorize_progress').select('id,note,created_at').eq('student_id', selectedStudent).order('created_at', { ascending: false }));
    if (revision !== currentRevision || student !== selectedStudent || mentor !== selectedMentor) return;
    el('progress-list').replaceChildren(...notes.map(note => { const row = node('div', ''); row.append(node('p', note.note), node('small', new Date(note.created_at).toLocaleString())); return row; }));
    if (notes.length) el('dashboard-progress').textContent = notes[0].note;
    el('progress-form').hidden = profile.role !== 'student';
    if (!selectedMentor) return;
    const messages = await query(client.from('mentorize_messages').select('id,sender_id,body,created_at').eq('student_id', selectedStudent).eq('mentor_id', selectedMentor).order('created_at'));
    if (revision !== currentRevision || student !== selectedStudent || mentor !== selectedMentor) return;
    el('message-person').textContent = `Conversation with ${profiles.find(item => item.id === (profile.role === 'student' ? selectedMentor : selectedStudent))?.display_name || 'your connection'}`;
    el('messages').replaceChildren(...messages.map(message => { const row = node('div', ''); row.className = message.sender_id === user.id ? 'live-message mine' : 'live-message'; row.append(node('small', `${message.sender_id === user.id ? 'You' : 'Other participant'} · ${new Date(message.created_at).toLocaleString()}`), node('span', message.body)); return row; }));
    if (messages.length) el('dashboard-message-preview').textContent = messages[messages.length - 1].body;
  }
  const missionCatalog = [
    { id: 'paper-bridge', title: 'Build a small AI business idea', subject: 'Business and AI', time: '25 min', points: 80, description: 'Choose a real problem and use AI to brainstorm a simple, responsible solution.' },
    { id: 'biodiversity-map', title: 'Make a smart spending plan', subject: 'Personal Finance 1', time: '30 min', points: 100, description: 'Turn sample money into a simple plan for needs, wants, saving, and giving.' },
    { id: 'moon-craters', title: 'Explore saving and interest', subject: 'Personal Finance 2', time: '20 min', points: 70, description: 'Compare how saving and interest can change a simple plan over time.' }
  ];
  async function loadFeatureData() {
    if (!user || !profile) return;
    const currentRevision = revision;
    featureSetupPending = false;
    const results = await Promise.allSettled([
      query(client.from('mentorize_work_assignments').select('id,student_id,mentor_id,kind,title,instructions,challenge_id,due_date,topic,created_at').order('created_at', { ascending: false })),
      query(client.from('mentorize_submissions').select('id,assignment_id,student_id,body,link_url,status,submitted_at,updated_at').order('submitted_at', { ascending: false })),
      query(client.from('mentorize_feedback').select('id,submission_id,mentor_id,feedback,created_at').order('created_at', { ascending: false })),
      query(client.from('mentorize_mission_progress').select('student_id,challenge_id,completed_steps,status,points,updated_at').order('updated_at', { ascending: false })),
      query(client.from('mentorize_checkins').select('id,student_id,mentor_id,scheduled_at,topic,support_needed_by,support_request,win,question,mentor_support,next_step,meeting_link,status,created_at').order('scheduled_at', { ascending: true, nullsFirst: false })),
      query(client.from('mentorize_ai_sessions').select('id,owner_id,student_id,mentor_id,title,mode,transcript,shared_with_mentor,created_at,updated_at').order('updated_at', { ascending: false }))
    ]);
    if (revision !== currentRevision || !user || !profile) return;
    const missingTable = results.some(result => result.status === 'rejected' && /schema cache|PGRST205|does not exist/i.test(result.reason?.message || result.reason?.details || ''));
    featureSetupPending = missingTable;
    workAssignments = results[0].status === 'fulfilled' ? results[0].value : [];
    workSubmissions = results[1].status === 'fulfilled' ? results[1].value : [];
    workFeedback = results[2].status === 'fulfilled' ? results[2].value : [];
    missionProgress = results[3].status === 'fulfilled' ? results[3].value : [];
    checkins = results[4].status === 'fulfilled' ? results[4].value : [];
    aiSessions = results[5].status === 'fulfilled' ? results[5].value : [];
    renderWork();
    renderMissions();
    renderCheckins();
    renderAiSessions();
  }
  function renderWork() {
    const list = el('work-list');
    list.replaceChildren();
    const rows = workAssignments.filter(item => profile.role === 'mentor' ? item.student_id === student && item.mentor_id === user.id : item.student_id === user.id);
    if (!rows.length) {
      list.append(node('p', profile.role === 'mentor' ? 'No work has been assigned to this student yet.' : 'No assignments are waiting here yet.'));
      return;
    }
    rows.forEach(item => {
      const row = node('article', ''); row.className = 'live-feature-card';
      row.append(node('strong', item.title), node('p', item.instructions || 'No instructions supplied.'));
      const submission = workSubmissions.find(entry => entry.assignment_id === item.id);
      if (submission) row.append(node('span', `Submission: ${submission.status}`), node('p', submission.body || submission.link_url || 'Marked done'));
      const feedback = submission ? workFeedback.find(entry => entry.submission_id === submission.id) : null;
      if (feedback) row.append(node('strong', 'Mentor feedback'), node('p', feedback.feedback));
      if (profile.role === 'student' && item.student_id === user.id) {
        const form = document.createElement('form'); form.className = 'live-feature-form';
        form.innerHTML = '<label>My response<textarea name="body" maxlength="4000" required></textarea></label><label>Link (optional)<input name="linkUrl" type="url" maxlength="2048"></label>';
        const submit = node('button', submission ? 'Update submission' : 'Submit work'); submit.type = 'submit'; form.append(submit);
        form.addEventListener('submit', async event => {
          event.preventEvent?.();
          event.preventDefault();
          try {
            const body = form.elements.body.value.trim(); const linkUrl = form.elements.linkUrl.value.trim();
            if (!body && !linkUrl) throw new Error('Add a response or link.');
            if (submission) await query(client.from('mentorize_submissions').update({ body, link_url: linkUrl, status: 'submitted' }).eq('id', submission.id).select('id').single());
            else await query(client.from('mentorize_submissions').insert({ assignment_id: item.id, student_id: user.id, body, link_url: linkUrl, status: 'submitted' }).select('id').single());
            await loadFeatureData(); status('Work submitted.');
          } catch (error) { fail(error); }
        });
        row.append(form);
      }
      if (profile.role === 'mentor' && submission) {
        const form = document.createElement('form'); form.className = 'live-feature-form';
        form.innerHTML = '<label>Feedback<textarea name="feedback" maxlength="1000" required></textarea></label>';
        const submit = node('button', 'Return feedback'); submit.type = 'submit'; form.append(submit);
        form.addEventListener('submit', async event => {
          event.preventDefault();
          try {
            const feedbackText = form.elements.feedback.value.trim();
            if (!feedbackText) throw new Error('Add feedback before returning work.');
            await query(client.from('mentorize_submissions').update({ status: 'returned' }).eq('id', submission.id).select('id').single());
            await query(client.from('mentorize_feedback').insert({ submission_id: submission.id, mentor_id: user.id, feedback: feedbackText }).select('id').single());
            await loadFeatureData(); status('Feedback returned.');
          } catch (error) { fail(error); }
        });
        row.append(form);
      }
      list.append(row);
    });
  }
  function renderMissions() {
    const list = el('mission-list'); list.replaceChildren();
    const selectedStudentId = profile.role === 'mentor' ? student : user.id;
    missionCatalog.forEach(mission => {
      const progress = missionProgress.find(item => item.student_id === selectedStudentId && item.challenge_id === mission.id);
      const row = node('article', ''); row.className = 'live-feature-card';
      row.append(node('strong', mission.title), node('p', mission.description), node('span', `${mission.subject} · ${mission.time} · ${progress?.points || 0}/${mission.points} points`));
      if (profile.role === 'student') {
        const complete = action(progress?.status === 'completed' ? 'Completed' : 'Mark completed', async () => {
          if (progress?.status === 'completed') return;
          try { await query(client.from('mentorize_mission_progress').upsert({ student_id: user.id, challenge_id: mission.id, completed_steps: [0, 1, 2, 3], status: 'completed', points: mission.points }, { onConflict: 'student_id,challenge_id' }).select('challenge_id').single()); await loadFeatureData(); status('Mission completed.'); } catch (error) { fail(error); }
        });
        complete.disabled = progress?.status === 'completed'; row.append(complete);
      }
      list.append(row);
    });
  }
  function renderCheckins() {
    const list = el('checkin-list'); list.replaceChildren();
    if (featureSetupPending) {
      list.append(node('p', 'Check-ins are awaiting the feature migration in Supabase. Existing account data is unchanged.'));
      el('checkin-form').hidden = true;
      return;
    }
    el('checkin-form').hidden = false;
    const rows = checkins.filter(item => profile.role === 'student' ? item.student_id === user.id : item.mentor_id === user.id && (!student || item.student_id === student));
    if (!rows.length) list.append(node('p', 'No check-ins are planned yet.'));
    rows.forEach(item => { const row = node('article', ''); row.className = 'live-feature-card'; row.append(node('strong', item.topic), node('p', item.scheduled_at ? new Date(item.scheduled_at).toLocaleString() : 'Date to be agreed'), node('span', item.status)); list.append(row); });
  }
  function renderAiSessions() {
    const sessionList = el('ai-session-list');
    const transcript = el('ai-transcript');
    sessionList.replaceChildren(); transcript.replaceChildren();
    if (!aiSessions.length) {
      sessionList.append(node('p', 'No saved conversations.'));
      transcript.append(node('p', 'Start a conversation with the AI coach.'));
      aiActiveSessionId = '';
    } else {
      if (!aiSessions.some(item => item.id === aiActiveSessionId)) aiActiveSessionId = aiSessions[0].id;
      aiSessions.forEach(session => {
        const button = node('button', session.title || 'AI conversation');
        button.type = 'button'; button.className = 'live-ai-session';
        if (session.id === aiActiveSessionId) button.setAttribute('aria-current', 'true');
        button.addEventListener('click', () => { aiActiveSessionId = session.id; renderAiSessions(); });
        sessionList.append(button);
      });
    }
    const active = aiSessions.find(item => item.id === aiActiveSessionId);
    if (active) {
      const entries = Array.isArray(active.transcript) ? active.transcript : [];
      if (!entries.length) transcript.append(node('p', 'Send a message to begin.'));
      entries.forEach(entry => {
        const row = node('div', ''); row.className = 'live-message';
        if (entry.role === 'user' && entry.speaker === profile.role) row.className += ' mine';
        row.append(node('small', entry.role === 'assistant' ? 'AI coach' : entry.speaker === 'mentor' ? 'Mentor' : 'Student'), node('span', entry.content || ''));
        transcript.append(row);
      });
    }
    el('ai-share-label').hidden = profile.role !== 'student' || !active;
    if (active && profile.role === 'student') el('ai-share-toggle').checked = !!active.shared_with_mentor;
    el('ai-join-conversation').hidden = profile.role !== 'mentor' || !student || !active;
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
    const currentRole = profile.role;
    const currentRevision = revision;
    const [nextProfiles, nextAssignments] = await Promise.all([
      query(client.from('mentorize_profiles').select('id,display_name,role,status,created_at').order('created_at')),
      query(client.from('mentorize_assignments').select('student_id,mentor_id,active').order('created_at'))
    ]);
    if (!user || user.id !== currentUser || !profile || profile.role !== currentRole || revision !== currentRevision) return;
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
    const counterpart = profiles.find(item => item.id === (profile.role === 'student' ? mentor : student));
    el('dashboard-person').textContent = counterpart?.display_name || (profile.role === 'student' ? 'Not assigned yet' : 'No student assigned');
    if (student !== previousStudent || mentor !== previousMentor) revision++;
    if (student !== previousStudent) await showPlan();
    if (student !== previousStudent || mentor !== previousMentor) await showConversation();
    await loadFeatureData();
    showView(activeView);
  }
  function subscribe() {
    if (channel) client.removeChannel(channel);
    channel = client.channel(`mentorize-${user.id}`);
    ['mentorize_profiles', 'mentorize_assignments', 'mentorize_plans', 'mentorize_progress', 'mentorize_messages', 'mentorize_work_assignments', 'mentorize_submissions', 'mentorize_feedback', 'mentorize_mission_progress', 'mentorize_checkins', 'mentorize_ai_sessions'].forEach(table => {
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
    if (error && error.name !== 'AuthSessionMissingError') throw error;
    if (error || !data.user) {
      signedIn = false;
      clearPrivate(); if (channel) { client.removeChannel(channel); channel = null; }
      el('sign-out').hidden = true; show('auth'); status('Sign in to your account.'); return;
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
    el('sidebar-name').textContent = next.display_name || 'Account';
    el('workspace-kicker').textContent = next.role === 'admin' ? 'ACCOUNT MANAGEMENT' : next.role === 'mentor' ? 'MENTOR WORKSPACE' : 'YOUR LEARNING SPACE';
    el('dashboard-eyebrow').textContent = next.role === 'mentor' ? 'YOUR MENTOR SPACE' : 'YOUR LEARNING SPACE';
    el('dashboard-heading').textContent = next.role === 'mentor' ? `Welcome${next.display_name ? `, ${next.display_name}` : ''}.` : `Your next step starts here${next.display_name ? `, ${next.display_name}` : ''}.`;
    el('dashboard-copy').textContent = next.role === 'mentor' ? 'Review your assigned students, their plans, and your conversations.' : 'Keep your plan, progress, and conversations together.';
    el('nav-overview-label').textContent = next.role === 'admin' ? 'Accounts' : 'Overview';
    el('nav-plan-label').textContent = next.role === 'mentor' ? 'Student plan' : 'My plan';
    el('dashboard-plan-label').textContent = next.role === 'mentor' ? 'Student plan' : 'My plan';
    el('dashboard-person-heading').textContent = next.role === 'mentor' ? 'Selected student' : 'Your mentor';
    el('people-panel').hidden = next.role === 'admin'; show('workspace');
    if (changed) activeView = 'overview';
    showView(activeView);
    if (changed) subscribe();
    const activeUser = user.id;
    await loadRelationships();
    await loadFeatureData();
    if (user?.id === activeUser) status('Account access is active. Privacy verification is still in progress.');
  }
  el('work-form').addEventListener('submit', async event => {
    event.preventDefault();
    if (profile?.role !== 'mentor' || !student) return;
    const form = event.currentTarget;
    try {
      await query(client.from('mentorize_work_assignments').insert({ student_id: student, mentor_id: user.id, kind: form.elements.kind.value, title: form.elements.title.value.trim(), instructions: form.elements.instructions.value.trim(), due_date: form.elements.dueDate.value || null }).select('id').single());
      form.reset(); await loadFeatureData(); status('Work assigned.');
    } catch (error) { fail(error); }
  });
  el('checkin-form').addEventListener('submit', async event => {
    event.preventDefault();
    if (!student) return;
    const form = event.currentTarget;
    const studentId = profile.role === 'student' ? user.id : student;
    const mentorId = profile.role === 'student' ? mentor : user.id;
    if (!mentorId) { fail(new Error('An assigned mentor is required.')); return; }
    try {
      await query(client.from('mentorize_checkins').insert({ student_id: studentId, mentor_id: mentorId, scheduled_at: form.elements.scheduledAt.value ? new Date(form.elements.scheduledAt.value).toISOString() : null, topic: form.elements.topic.value.trim(), support_needed_by: form.elements.supportNeededBy.value || null, support_request: form.elements.supportRequest.value.trim() }).select('id').single());
      form.reset(); await loadFeatureData(); status('Check-in planned.');
    } catch (error) { fail(error); }
  });
  el('ai-form').addEventListener('submit', async event => {
    event.preventDefault();
    if (aiBusy) return;
    const input = event.currentTarget.elements.question;
    const question = input.value.trim();
    if (!question) return;
    const studentId = profile.role === 'student' ? user.id : student;
    const mentorId = profile.role === 'student' ? mentor : user.id;
    if (!studentId) { fail(new Error('Select or sign in to an assigned student.')); return; }
    aiBusy = true; el('ai-form').querySelector('button[type="submit"]').disabled = true;
    try {
      status('The AI coach is replying...');
      const { data: sessionData } = await client.auth.getSession();
      const accessToken = sessionData?.session?.access_token;
      if (!accessToken) throw new Error('Sign in again before using the AI coach.');
      const active = aiSessions.find(item => item.id === aiActiveSessionId);
      const history = Array.isArray(active?.transcript) ? active.transcript : [];
      const messages = history
        .filter(entry => entry.role === 'user' || entry.role === 'assistant')
        .map(entry => ({ role: entry.role === 'assistant' ? 'assistant' : 'user', content: entry.content }))
        .concat({ role: 'user', content: question });
      const response = await fetch('/api/ai/chat', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${accessToken}` }, body: JSON.stringify({ mode: 'chat', speaker: profile.role === 'mentor' ? 'mentor' : 'student', studentId, messages }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error?.message || 'The AI coach is unavailable.');
      const nextTranscript = history.concat([
        { role: 'user', speaker: profile.role, content: question },
        { role: 'assistant', speaker: 'assistant', content: result.text }
      ]);
      if (active) {
        await query(client.from('mentorize_ai_sessions').update({ transcript: nextTranscript, title: active.title === 'New chat' ? question.slice(0, 80) : active.title }).eq('id', active.id).select('id').single());
      } else {
        const inserted = await query(client.from('mentorize_ai_sessions').insert({ owner_id: user.id, student_id: studentId || null, mentor_id: mentorId || null, title: question.slice(0, 80), mode: 'chat', transcript: nextTranscript, shared_with_mentor: profile.role === 'student' && !!el('ai-share-toggle').checked }).select('id').single());
        aiActiveSessionId = inserted.id;
      }
      input.value = ''; await loadFeatureData(); status('AI reply added to the conversation.');
    } catch (error) { fail(error); } finally { aiBusy = false; el('ai-form').querySelector('button[type="submit"]').disabled = false; }
  });
  el('ai-new-session').addEventListener('click', () => { aiActiveSessionId = ''; aiSessions = []; renderAiSessions(); el('ai-form').elements.question.focus(); });
  el('ai-share-toggle').addEventListener('change', async event => {
    const active = aiSessions.find(item => item.id === aiActiveSessionId);
    if (!active) return;
    try { await query(client.from('mentorize_ai_sessions').update({ shared_with_mentor: event.target.checked }).eq('id', active.id).select('id').single()); await loadFeatureData(); status(event.target.checked ? 'Conversation shared with your assigned mentor.' : 'Conversation sharing stopped.'); } catch (error) { fail(error); }
  });
  el('ai-join-conversation').addEventListener('click', async () => {
    if (!student || profile.role !== 'mentor') return;
    const shared = aiSessions.find(item => item.student_id === student && item.shared_with_mentor);
    if (shared) { aiActiveSessionId = shared.id; renderAiSessions(); status('Joined the shared AI conversation.'); return; }
    try {
      const inserted = await query(client.from('mentorize_ai_sessions').insert({ owner_id: user.id, student_id: student, mentor_id: user.id, title: 'Joint AI conversation', mode: 'chat', transcript: [], shared_with_mentor: true }).select('id').single());
      aiActiveSessionId = inserted.id; await loadFeatureData(); status('Joined conversation.');
    } catch (error) { fail(error); }
  });
  async function checkAiStatus() {
    try {
      const response = await fetch('/api/health', { cache: 'no-store' });
      const result = await response.json();
      el('ai-status').textContent = result.aiConfigured ? 'The local AI coach is ready.' : 'AI setup is needed on the local server.';
    } catch { el('ai-status').textContent = 'The AI server is unavailable. Start Mentorize with the local server launcher.'; }
  }
  checkAiStatus();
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
  el('refresh').addEventListener('click', async () => {
    if (profile?.role === 'student' && !(await window.mentorizeLivePlan.flush()) && !confirm('Some plan changes were not saved. Refresh and discard those unsaved changes?')) return;
    try { await refreshAccount(); if (profile && profile.role !== 'admin') { await showPlan(); await showConversation(); } } catch (error) { fail(error); }
  });
  document.querySelectorAll('[data-live-view]').forEach(control => control.addEventListener('click', () => showView(control.dataset.liveView)));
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
    event.preventDefault(); const input = event.currentTarget.elements.note; const author = user?.id; const note = input.value.trim();
    if (!author || !note) return;
    try { await query(client.from('mentorize_progress').insert({ student_id: author, note })); if (user?.id === author && input.value.trim() === note) input.value = ''; if (user?.id === author) await showConversation(); } catch (error) { fail(error); }
  });
  el('message-form').addEventListener('submit', async event => {
    event.preventDefault(); if (sending || !student || !mentor) return; const input = event.currentTarget.elements.message; const selectedStudent = student; const selectedMentor = mentor; const body = input.value.trim();
    if (!body) return;
    sending = true;
    try { await query(client.from('mentorize_messages').insert({ student_id: selectedStudent, mentor_id: selectedMentor, body })); if (student === selectedStudent && mentor === selectedMentor && input.value.trim() === body) input.value = ''; if (student === selectedStudent && mentor === selectedMentor) await showConversation(); } catch (error) { fail(error); } finally { sending = false; }
  });
  async function start() {
    try {
      window.lucide?.createIcons();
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
        setTimeout(() => refreshAccount().catch(error => { if (!user) { clearPrivate(); show('auth'); } fail(error); }), 0);
      });
      await refreshAccount();
      setInterval(() => { if (signedIn) refreshAccount().catch(error => { if (!user) { clearPrivate(); show('auth'); } fail(error); }); }, 20000);
    } catch (error) { show('setup'); fail(error); }
  }
  start();
})();
}