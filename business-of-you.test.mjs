import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import test from 'node:test';

const source = readFileSync(new URL('./business-of-you.js', import.meta.url), 'utf8');

function createWorkspace({ failStorage = false, initialValues = [] } = {}) {
  const handlers = {};
  const listeners = {};
  const values = new Map(initialValues);
  const fields = ['who', 'where', 'doing', 'priority', 'action'].map(name => ({ name, value: '' }));
  const elements = {
    '#boy-student-name': { textContent: '' },
    '#boy-plan-name': { textContent: '' },
    '#boy-save-status': { textContent: '' },
    '#boy-form': { addEventListener(type, handler) { handlers[type] = handler; } },
    '.boy-flow-student': { hidden: false },
    '#boy-student-summary': { hidden: false },
    '#boy-summary-who': { textContent: '' },
    '#boy-summary-direction': { textContent: '' },
    '#boy-summary-action': { textContent: '' },
    '#boy-summary-support': { textContent: '' },
    '[data-boy-legacy]': { innerHTML: '' },
    '.boy-legacy': { hidden: false }
  };
  const root = {
    innerHTML: '',
    querySelector(selector) { return elements[selector]; },
    querySelectorAll(selector) { return selector === '#boy-form textarea, #boy-form input, #boy-form select' ? fields : []; },
    addEventListener(type, handler) { handlers[`root:${type}`] = handler; }
  };
  const localStorage = {
    getItem(key) { if (failStorage) throw new Error('Storage unavailable'); return values.get(key) || null; },
    setItem(key, value) { if (failStorage) throw new Error('Storage unavailable'); values.set(key, value); }
  };
  const fakeWindow = { addEventListener(type, handler) { listeners[type] = handler; } };
  runInNewContext(source, {
    document: { getElementById() { return root; } },
    window: fakeWindow,
    localStorage
  });
  return {
    root, fields, values, elements,
    open(studentId, studentName, role = 'student', extra = {}) { listeners['business-of-you-open']({ detail: { studentId, studentName, role, ...extra } }); },
    flush() { return fakeWindow.mentorizeLivePlan.flush(); },
    edit(name, value) { const field = fields.find(item => item.name === name); field.value = value; handlers.input({ target: field }); }
  };
}

test('personal plans save separately for each demo student', () => {
  const workspace = createWorkspace();
  workspace.open('alex', 'Alex');
  workspace.edit('priority', 'Explore finance');
  workspace.open('jeff', 'Jeff');
  assert.equal(workspace.fields.find(field => field.name === 'priority').value, '');
  workspace.edit('priority', 'Try filmmaking');
  workspace.open('alex', 'Alex');
  assert.equal(workspace.fields.find(field => field.name === 'priority').value, 'Explore finance');
  assert.equal(JSON.parse(workspace.values.get('mentorize-business-of-you-v1:jeff')).priority, 'Try filmmaking');
});

test('unsaved plans remain available in the tab when storage fails', () => {
  const workspace = createWorkspace({ failStorage: true });
  workspace.open('alex', 'Alex');
  workspace.edit('action', 'Talk to an advisor');
  workspace.open('jeff', 'Jeff');
  workspace.open('alex', 'Alex');
  assert.equal(workspace.fields.find(field => field.name === 'action').value, 'Talk to an advisor');
  assert.match(workspace.elements['#boy-save-status'].textContent, /storage unavailable/i);
});

test('the Part A keeps the existing key and avoids invented readiness scores', () => {
  assert.match(source, /mentorize-business-of-you-v1:/);
  assert.doesNotMatch(source, /percent = completed \* 25|% ready/);
  assert.match(source, /goalShort/);
  assert.match(source, /goalMedium/);
  assert.match(source, /goalLong/);
});

test('mentor mode is read-only and uses the saved student summary', () => {
  const key = 'mentorize-business-of-you-v1:alex';
  const workspace = createWorkspace({ initialValues: [[key, JSON.stringify({ where: 'Explore healthcare', action: 'Interview a nurse', helpRequest: 'An introduction' })]] });
  workspace.open('alex', 'Alex', 'mentor');
  assert.equal(workspace.elements['.boy-flow-student'].hidden, true);
  assert.equal(workspace.elements['#boy-summary-direction'].textContent, 'Explore healthcare');
  assert.equal(workspace.elements['#boy-summary-action'].textContent, 'Interview a nurse');
  assert.equal(workspace.elements['#boy-summary-support'].textContent, 'An introduction');
  workspace.edit('action', 'Changed by mentor');
  assert.equal(JSON.parse(workspace.values.get(key)).action, 'Interview a nurse');
});

test('legacy answers remain visible and survive edits to the new plan', () => {
  const key = 'mentorize-business-of-you-v1:alex';
  const workspace = createWorkspace({ initialValues: [[key, JSON.stringify({ skills: 'Writing', story: 'A prior vision', custom: 'Previous project', unknownOld: 'Keep this', strengthsSelected: ['Listening'] })]] });
  workspace.open('alex', 'Alex');
  assert.match(workspace.elements['#boy-summary-who'].textContent, /Writing/);
  assert.match(workspace.elements['#boy-summary-who'].textContent, /Listening/);
  assert.match(workspace.elements['#boy-summary-direction'].textContent, /prior vision/);
  assert.match(workspace.elements['[data-boy-legacy]'].innerHTML, /unknown Old/);
  workspace.edit('action', 'A new action');
  const saved = JSON.parse(workspace.values.get(key));
  assert.equal(saved.custom, 'Previous project');
  assert.equal(saved.unknownOld, 'Keep this');
  assert.equal(saved.action, 'A new action');
});

test('unreadable stored plans are never overwritten', () => {
  const key = 'mentorize-business-of-you-v1:alex';
  const workspace = createWorkspace({ initialValues: [[key, '{invalid json']] });
  workspace.open('alex', 'Alex');
  workspace.edit('action', 'A new action');
  assert.equal(workspace.values.get(key), '{invalid json');
  assert.match(workspace.elements['#boy-save-status'].textContent, /storage unavailable/i);
});

test('live plans save in order without writing demo storage and mentors cannot edit', async () => {
  const workspace = createWorkspace();
  const writes = [];
  const liveStorage = { async save(studentId, answers) { writes.push({ studentId, answers }); } };
  workspace.open('live-alex', 'Alex', 'student', { liveStorage, answers: { who: 'Existing answer', unknown: 'Preserved' } });
  workspace.edit('action', 'First step');
  workspace.edit('action', 'Updated step');
  assert.equal(await workspace.flush(), true);
  assert.equal(writes.length, 2);
  assert.equal(writes[1].answers.action, 'Updated step');
  assert.equal(writes[1].answers.unknown, 'Preserved');
  assert.equal(workspace.values.size, 0);
  workspace.open('live-alex', 'Alex', 'mentor', { liveStorage, answers: writes[1].answers });
  workspace.edit('action', 'Mentor edit');
  await workspace.flush();
  assert.equal(writes.length, 2);
});

test('a failed live save is reported without replacing demo data', async () => {
  const workspace = createWorkspace();
  workspace.open('live-alex', 'Alex', 'student', { liveStorage: { async save() { throw new Error('offline'); } }, answers: {} });
  workspace.edit('action', 'Unsaved step');
  assert.equal(await workspace.flush(), false);
  assert.match(workspace.elements['#boy-save-status'].textContent, /could not save/i);
  assert.equal(workspace.values.size, 0);
});