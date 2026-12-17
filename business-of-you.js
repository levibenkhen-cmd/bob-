(() => {
  const root = document.getElementById('business-of-you-app');
  if (!root) return;

  const escape = value => String(value ?? '').replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
  const ideas = {
    strengths: ['Listening', 'Persistence', 'Teamwork', 'Creative problem solving', 'Leadership', 'Planning', 'Writing', 'Patience', 'Adaptability', 'Attention to detail', 'Curiosity', 'Empathy', 'Organization', 'Initiative', 'Communication'],
    interests: ['Technology', 'Business', 'Health', 'Art', 'Helping people', 'Sports', 'Finance', 'Science', 'Film', 'Community', 'Education', 'Music', 'Food', 'Design', 'Nature'],
    values: ['Family', 'Learning', 'Faith', 'Service', 'Independence', 'Honesty', 'Responsibility', 'Growth', 'Community', 'Well-being', 'Creativity', 'Stability', 'Generosity', 'Integrity', 'Connection'],
    capabilities: ['Organizing', 'Speaking', 'Teaching', 'Building', 'Research', 'Design', 'Coding', 'Sales', 'Counseling', 'Hands-on work', 'Writing', 'Budgeting', 'Coaching', 'Editing', 'Problem solving'],
    directions: ['Career exploration', 'College or certification', 'Start a project', 'Build a skill', 'Create a business', 'Job shadowing', 'A routine', 'A volunteer role', 'A short course', 'Still figuring this out', 'Find a mentor', 'Explore a trade', 'Make a portfolio', 'Community work', 'Compare pathways'],
    support: ['A mentor', 'A teacher', 'Family', 'A professional', 'A study partner', 'Career services', 'A club', 'A family friend', 'An employer', 'A professional community', 'A course', 'A library', 'Practice time', 'Feedback', 'An introduction']
  };
  const legacyFields = {
    story: 'Story and personal vision', skills: 'Talents and skills', value: 'What makes me valuable', market: 'Career opportunities',
    strengths: 'Strengths and limitations', advisors: 'Advisors', reputation: 'Reputation and network', finance: 'Financial plan',
    resources: 'Resources', milestones: 'Milestones', progress: 'Evidence of progress', custom: 'Other idea',
    startingPoint: 'Starting point', nextMove: 'Next move', timeframe: 'Vision timeframe', doing: 'What I am doing'
  };
  const textField = (name, label, placeholder = '', hint = '') => `<label class="boy-field"><span>${escape(label)}</span>${hint ? `<small>${escape(hint)}</small>` : ''}<textarea name="${escape(name)}" maxlength="3000" placeholder="${escape(placeholder)}"></textarea></label>`;
  const ideaField = (name, label) => `<section class="boy-idea-field"><label class="boy-field" for="boy-add-${name}"><span>${label}</span><small>Type an idea and press Enter, or choose an example.</small></label><div class="boy-idea-entry"><input id="boy-add-${name}" data-boy-entry="${name}" maxlength="120" placeholder="Add your own"><button type="button" data-boy-add="${name}">Add</button></div><div class="boy-selected" data-boy-selected="${name}" aria-live="polite"></div><div class="boy-ideas" data-boy-ideas="${name}"></div><button type="button" class="boy-more" data-boy-more="${name}">Show me more ideas</button></section>`;
  const commitment = (suffix, heading) => `<section class="boy-commitment-fields"><h3>${heading}</h3>${textField(`action${suffix}`, 'Action', 'What will I do?')}<div class="boy-field-row">${textField(`target${suffix}`, 'Target or frequency', 'For example, twice a week')}${textField(suffix ? `actionWhen${suffix}` : 'actionDate', 'Date or time horizon', 'When works for me?')}</div>${textField(`evidence${suffix}`, 'Evidence to look for', 'What would show this happened?')}${textField(`recorded${suffix}`, 'Evidence recorded so far', 'What happened or changed?')}</section>`;

  root.innerHTML = `
    <header class="boy-flow-header"><div><span class="boy-flow-kicker">MY PERSONAL PLAN</span><h1 id="business-of-you-title" tabindex="-1">The Business of You</h1><p id="boy-student-name">Student workspace</p></div><div class="boy-flow-save"><strong id="boy-plan-name">Your plan</strong><span id="boy-save-status" role="status">Changes save in this browser</span></div></header>
    <p class="boy-flow-privacy">Demo only: plans stay in this browser and are not secure or account-based. Use sample information, not sensitive details.</p>
    <div class="boy-flow-student">
      <section data-boy-page="home"><div class="boy-flow-intro"><span class="boy-flow-kicker">YOUR PLAN, YOUR DIRECTION</span><h2 tabindex="-1">Start with a question.</h2><p>Choose where to begin. Your answers can change as you learn.</p></div><div class="boy-flow-cards">
        <button type="button" class="boy-flow-card" data-boy-open="who"><span class="boy-card-number">01</span><strong>Who am I?</strong><span>Understand what matters to me and what I bring.</span><span class="boy-card-footer"><span data-boy-status="who">Not started</span><span aria-hidden="true">&#8599;</span></span></button>
        <button type="button" class="boy-flow-card" data-boy-open="where"><span class="boy-card-number">02</span><strong>Where am I going?</strong><span>Describe a life or direction I want to explore.</span><span class="boy-card-footer"><span data-boy-status="where">Not started</span><span aria-hidden="true">&#8599;</span></span></button>
        <button type="button" class="boy-flow-card" data-boy-open="doing"><span class="boy-card-number">03</span><strong>What am I doing about it?</strong><span>Choose actions and learn from progress.</span><span class="boy-card-footer"><span data-boy-status="doing">Not started</span><span aria-hidden="true">&#8599;</span></span></button>
      </div></section>
      <form id="boy-form">
        <section class="boy-guided" data-boy-page="who" hidden><button type="button" class="boy-back" data-boy-open="home">&#8592; All questions</button><span class="boy-flow-kicker">01 / DISCOVER</span><h2 tabindex="-1">Who am I?</h2><p>Start with what you know. Everything here is optional.</p>${textField('who', 'How would I describe myself?', 'In my own words...')}${ideaField('strengths', 'Strengths')}${ideaField('interests', 'Interests')}${ideaField('values', 'Values')}${ideaField('capabilities', 'Capabilities')}${textField('purpose', 'What matters to me or gives me purpose?', 'What guides my choices?')}${textField('learning', 'What am I learning or want to improve?', 'A skill, subject, or habit...')}<button type="button" class="boy-next" data-boy-open="where">Continue to where I am going &#8594;</button></section>
        <section class="boy-guided" data-boy-page="where" hidden><button type="button" class="boy-back" data-boy-open="home">&#8592; All questions</button><span class="boy-flow-kicker">02 / ENVISION</span><h2 tabindex="-1">Where am I going?</h2><p>It is okay to be certain, undecided, or still exploring.</p>${textField('where', 'What kind of life do I want?', 'Describe a direction or vision...', 'Think about your professional, personal, financial, and spiritual life if useful.')}${textField('priority', 'What goal or question matters to me now?', 'A goal, opportunity, or question...')}${ideaField('directions', 'Directions I might explore')}<div class="boy-goal-fields"><h3>Goals in my own time</h3><p>Use any horizon that helps. No deadline is required.</p>${textField('goalShort', 'Short term', 'A goal for the near future...')}${textField('goalMedium', 'Medium term', 'A goal further ahead...')}${textField('goalLong', 'Long term', 'A goal for the longer term...')}</div><button type="button" class="boy-next" data-boy-open="doing">Continue to my actions &#8594;</button></section>
        <section class="boy-guided" data-boy-page="doing" hidden><button type="button" class="boy-back" data-boy-open="home">&#8592; All questions</button><span class="boy-flow-kicker">03 / TAKE ACTION</span><h2 tabindex="-1">What am I doing about it?</h2><p>Choose a small step, then record what you learn.</p>${commitment('', 'My next move')}<details class="boy-extra"><summary>Add another commitment</summary>${commitment('2', 'Commitment 2')}</details><details class="boy-extra"><summary>Add a third commitment</summary>${commitment('3', 'Commitment 3')}</details>${textField('risks', 'What might get in the way? What else could I try?', 'An obstacle or alternate approach...')}${textField('routines', 'What routines or learning could help?', 'A habit, practice, or skill...')}${textField('helper', 'Who or what could help?', 'A person or resource...')}${ideaField('support', 'People or resources')}${textField('helpRequest', 'What specific help do I want?', 'Feedback, an introduction, or practice...')}<details class="boy-extra"><summary>Quarterly review</summary>${textField('accomplished', 'What did I accomplish?', 'What did I try or finish?')}${textField('learned', 'What did I learn?', 'What worked or did not work?')}${textField('nextQuarter', 'What might I change next quarter?', 'A change I want to try...')}</details><button type="button" class="boy-next" data-boy-open="home">Return to my plan &#8594;</button></section>
        <details class="boy-legacy" hidden><summary>Earlier answers</summary><p>Answers from the previous plan are kept here.</p><div data-boy-legacy></div></details>
      </form>
    </div>
    <section class="boy-flow-summary" id="boy-student-summary" aria-labelledby="boy-summary-title"><div class="boy-summary-top"><div><span class="boy-flow-kicker">PLAN AT A GLANCE</span><h2 id="boy-summary-title">My plan</h2></div><span>Based on your answers</span></div><div class="boy-flow-summary-grid"><div><h3>Who I am</h3><p id="boy-summary-who">Not filled in</p></div><div><h3>Where I’m going</h3><p id="boy-summary-direction">Not filled in</p></div><div><h3>What I’m doing</h3><p id="boy-summary-action">Not filled in</p></div><div><h3>Support I want</h3><p id="boy-summary-support">Not filled in</p></div></div></section>`;

  let studentId = '';
  let studentName = '';
  let workspaceRole = 'student';
  let plan = {};
  let saveAvailable = true;
  let activePage = 'home';
  let ideaCounts = {};
  let liveStorage = null;
  let liveSaveQueue = Promise.resolve();
  let liveSaveError = null;
  let liveSaveVersion = 0;
  const sessionPlans = new Map();
  const form = root.querySelector('#boy-form');
  const value = name => typeof plan[name] === 'string' ? plan[name].trim() : '';
  const selected = name => Array.isArray(plan[`${name}Selected`]) ? plan[`${name}Selected`].filter(item => typeof item === 'string') : [];
  const unique = values => values.filter((item, index) => item && values.findIndex(other => other.toLocaleLowerCase() === item.toLocaleLowerCase()) === index);
  const answer = values => unique(values).join(' · ') || 'Not filled in';

  function showPage(page) {
    activePage = ['home', 'who', 'where', 'doing'].includes(page) ? page : 'home';
    root.querySelectorAll('[data-boy-page]').forEach(section => { section.hidden = section.dataset.boyPage !== activePage; });
    const summary = root.querySelector('#boy-student-summary');
    if (summary) summary.hidden = workspaceRole !== 'mentor' && activePage !== 'home';
  }

  function renderIdeas(name) {
    const chosen = selected(name);
    const selectedContainer = root.querySelector(`[data-boy-selected="${name}"]`);
    const ideasContainer = root.querySelector(`[data-boy-ideas="${name}"]`);
    const more = root.querySelector(`[data-boy-more="${name}"]`);
    if (selectedContainer) selectedContainer.innerHTML = chosen.map(item => `<span class="boy-selected-chip">${escape(item)}<button type="button" data-boy-remove="${name}" data-boy-value="${escape(item)}" aria-label="Remove ${escape(item)}">&#215;</button></span>`).join('');
    if (ideasContainer) ideasContainer.innerHTML = ideas[name].slice(0, ideaCounts[name] || 5).filter(item => !chosen.some(existing => existing.toLocaleLowerCase() === item.toLocaleLowerCase())).map(item => `<button type="button" data-boy-idea="${name}" data-boy-value="${escape(item)}">+ ${escape(item)}</button>`).join('');
    if (more) more.hidden = (ideaCounts[name] || 5) >= ideas[name].length;
  }

  function renderSummary() {
    const set = (selector, text) => { const element = root.querySelector(selector); if (element) element.textContent = text; };
    set('#boy-summary-title', `${studentName || 'Student'}’s plan`);
    set('#boy-summary-who', answer([value('who'), ...selected('strengths'), ...selected('interests'), ...selected('values'), ...selected('capabilities'), value('purpose'), value('learning'), value('skills'), value('strengths'), value('value')]));
    set('#boy-summary-direction', answer([value('where'), value('priority'), ...selected('directions'), value('goalShort'), value('goalMedium'), value('goalLong'), value('timeframe'), value('story'), value('market'), value('finance'), value('milestones')]));
    const commitments = ['', '2', '3'].map(suffix => {
      const action = value(`action${suffix}`);
      const details = [value(`target${suffix}`), value(suffix ? `actionWhen${suffix}` : 'actionDate'), value(`evidence${suffix}`) && `Evidence to look for: ${value(`evidence${suffix}`)}`, value(`recorded${suffix}`) && `Evidence recorded: ${value(`recorded${suffix}`)}`].filter(Boolean);
      return [action, ...details].filter(Boolean).join(' — ');
    });
    set('#boy-summary-action', answer([...commitments, value('doing'), value('nextMove'), value('accomplished') && `Recorded: ${value('accomplished')}`, value('progress') && `Recorded: ${value('progress')}`]));
    set('#boy-summary-support', answer([value('helper'), ...selected('support'), value('advisors'), value('resources'), value('helpRequest')]));
    const sections = {
      who: [value('who'), ...selected('strengths'), ...selected('interests'), ...selected('values'), ...selected('capabilities'), value('purpose'), value('learning'), value('skills'), value('strengths'), value('value')],
      where: [value('where'), value('priority'), ...selected('directions'), value('goalShort'), value('goalMedium'), value('goalLong'), value('timeframe'), value('story'), value('market'), value('finance'), value('milestones')],
      doing: [...commitments, value('doing'), value('nextMove'), value('progress'), value('risks'), value('routines'), value('helper'), ...selected('support'), value('helpRequest'), value('accomplished'), value('learned'), value('nextQuarter')]
    };
    Object.entries(sections).forEach(([name, values]) => {
      const count = values.filter(Boolean).length;
      set(`[data-boy-status="${name}"]`, count === 0 ? 'Not started' : !saveAvailable ? 'Not saved' : count >= 3 ? 'Ready to review' : 'In progress');
    });
  }

  function savePlan() {
    renderSummary();
    if (!studentId || workspaceRole === 'mentor' || !saveAvailable) return;
    if (liveStorage) {
      const currentStudent = studentId;
      const currentStorage = liveStorage;
      const version = ++liveSaveVersion;
      const snapshot = JSON.parse(JSON.stringify(plan));
      const status = root.querySelector('#boy-save-status');
      if (status) status.textContent = 'Saving to your account...';
      liveSaveQueue = liveSaveQueue.then(async () => {
        try {
          await currentStorage.save(currentStudent, snapshot);
          liveSaveError = null;
          if (studentId === currentStudent && liveStorage === currentStorage && version === liveSaveVersion && status) status.textContent = 'Saved to your account';
        } catch (error) {
          liveSaveError = error;
          if (studentId === currentStudent && liveStorage === currentStorage && status) status.textContent = `Could not save. ${error?.message || 'Copy your answers before leaving.'}`;
        }
      });
      return;
    }
    try {
      localStorage.setItem(`mentorize-business-of-you-v1:${studentId}`, JSON.stringify(plan));
      const status = root.querySelector('#boy-save-status');
      if (status) status.textContent = 'Saved in this browser';
    } catch {
      saveAvailable = false;
      if (sessionPlans.has(studentId)) sessionPlans.get(studentId).storageAvailable = false;
      const status = root.querySelector('#boy-save-status');
      if (status) status.textContent = 'Browser storage unavailable; changes stay in this tab';
      renderSummary();
    }
  }

  function openStudent(detail) {
    const previousStudentId = studentId;
    studentId = detail?.studentId || '';
    studentName = detail?.studentName || 'Student';
    workspaceRole = detail?.role || 'student';
    liveStorage = detail?.liveStorage || null;
    if (liveStorage && studentId !== previousStudentId) liveSaveError = null;
    plan = {};
    saveAvailable = true;
    ideaCounts = {};
    if (studentId && liveStorage) {
      plan = detail.answers && typeof detail.answers === 'object' && !Array.isArray(detail.answers) ? detail.answers : {};
    } else if (studentId && sessionPlans.has(studentId)) {
      const session = sessionPlans.get(studentId);
      plan = session.values;
      saveAvailable = session.storageAvailable;
    } else if (studentId) {
      try {
        const saved = JSON.parse(localStorage.getItem(`mentorize-business-of-you-v1:${studentId}`) || '{}');
        if (!saved || typeof saved !== 'object' || Array.isArray(saved)) throw new Error('Invalid plan');
        plan = saved;
      } catch {
        saveAvailable = false;
      }
      sessionPlans.set(studentId, { values: plan, storageAvailable: saveAvailable });
    }
    const name = root.querySelector('#boy-student-name');
    const planName = root.querySelector('#boy-plan-name');
    const status = root.querySelector('#boy-save-status');
    if (name) name.textContent = studentName;
    if (planName) planName.textContent = `${studentName}’s plan`;
    if (status) status.textContent = !studentId ? 'Choose a student to open a plan' : !saveAvailable ? 'Browser storage unavailable; changes stay in this tab' : workspaceRole === 'mentor' ? 'Read-only student plan' : liveStorage ? 'Changes save to your account' : 'Changes save in this browser';
    const privacy = root.querySelector('.boy-flow-privacy');
    if (privacy && liveStorage) privacy.textContent = 'Account workspace: do not enter sensitive student information while access controls are being verified.';
    const legacy = root.querySelector('[data-boy-legacy]');
    const legacySection = root.querySelector('.boy-legacy');
    const currentFields = new Set(['who', 'where', 'priority', 'goalShort', 'goalMedium', 'goalLong', 'purpose', 'learning', 'action', 'target', 'actionDate', 'evidence', 'recorded', 'action2', 'target2', 'actionWhen2', 'evidence2', 'recorded2', 'action3', 'target3', 'actionWhen3', 'evidence3', 'recorded3', 'risks', 'routines', 'helper', 'helpRequest', 'accomplished', 'learned', 'nextQuarter']);
    const existingLegacy = Object.keys(plan).filter(field => !currentFields.has(field) && value(field)).map(field => [field, legacyFields[field] || field.replace(/([a-z])([A-Z])/g, '$1 $2')]);
    if (legacy) legacy.innerHTML = existingLegacy.map(([field, label]) => textField(field, label)).join('');
    if (legacySection) legacySection.hidden = !existingLegacy.length || workspaceRole === 'mentor';
    root.querySelectorAll('#boy-form textarea, #boy-form input, #boy-form select').forEach(field => { field.value = typeof plan[field.name] === 'string' ? plan[field.name] : ''; });
    Object.keys(ideas).forEach(renderIdeas);
    const student = root.querySelector('.boy-flow-student');
    if (student) student.hidden = workspaceRole === 'mentor' || !studentId;
    showPage('home');
    renderSummary();
  }

  function addIdea(name, text) {
    if (!studentId || workspaceRole === 'mentor' || !ideas[name]) return;
    const item = text.trim();
    if (!item) return;
    const chosen = selected(name);
    if (!chosen.some(existing => existing.toLocaleLowerCase() === item.toLocaleLowerCase())) {
      plan[`${name}Selected`] = [...chosen, item];
      savePlan();
      renderIdeas(name);
    }
  }

  root.addEventListener('click', event => {
    const pageButton = event.target.closest('[data-boy-open]');
    if (pageButton) { showPage(pageButton.dataset.boyOpen); root.querySelector(`[data-boy-page="${activePage}"] h2`)?.focus(); }
    const idea = event.target.closest('[data-boy-idea]');
    if (idea) addIdea(idea.dataset.boyIdea, idea.dataset.boyValue);
    const add = event.target.closest('[data-boy-add]');
    if (add) { const input = root.querySelector(`[data-boy-entry="${add.dataset.boyAdd}"]`); if (input) { addIdea(add.dataset.boyAdd, input.value); input.value = ''; input.focus(); } }
    const remove = event.target.closest('[data-boy-remove]');
    if (remove && studentId && workspaceRole !== 'mentor') { const field = remove.dataset.boyRemove; plan[`${field}Selected`] = selected(field).filter(item => item !== remove.dataset.boyValue); savePlan(); renderIdeas(field); root.querySelector(`[data-boy-entry="${field}"]`)?.focus(); }
    const more = event.target.closest('[data-boy-more]');
    if (more) { const field = more.dataset.boyMore; ideaCounts[field] = (ideaCounts[field] || 5) + 5; renderIdeas(field); }
  });
  form.addEventListener('submit', event => event.preventDefault());
  form.addEventListener('keydown', event => {
    const field = event.target.dataset?.boyEntry;
    if (field && event.key === 'Enter') { event.preventDefault(); addIdea(field, event.target.value); event.target.value = ''; }
  });
  form.addEventListener('input', event => {
    const field = event.target;
    if (!studentId || workspaceRole === 'mentor' || !field.name) return;
    plan[field.name] = field.value;
    savePlan();
  });
  window.mentorizeLivePlan = { async flush() { await liveSaveQueue; return !liveSaveError; } };
  window.addEventListener('business-of-you-open', event => openStudent(event.detail));
})();
