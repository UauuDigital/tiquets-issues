// Tests de la lògica pura del tauler de sprints (columnes i etiquetes d'estat).
const test = require('node:test');
const assert = require('node:assert/strict');
const {
  columnForIssue,
  buildIssuePatch,
  priorityFromLabels,
  TICKET_STATUS_TO_COLUMN
} = require('../lib/board-columns');
const { TICKET_STATUSES } = require('../lib/labels');

const now = new Date('2026-12-02T12:00:00Z');
const lbl = (...names) => names.map((name) => ({ name }));

test('oberta sense etiqueta estat va a todo', () => {
  assert.equal(columnForIssue({ state: 'open', labels: [] }, now), 'todo');
});

test('oberta amb estat: Stopped va a stopped', () => {
  assert.equal(columnForIssue({ state: 'open', labels: lbl('estat: Stopped') }, now), 'stopped');
});

test('oberta amb estat: Finished (reoberta) va a todo', () => {
  assert.equal(columnForIssue({ state: 'open', labels: lbl('estat: Finished') }, now), 'todo');
});

test("oberta amb dues etiquetes estat agafa la primera segons l'ordre de COLUMNS", () => {
  const issue = { state: 'open', labels: lbl('estat: Stopped', 'estat: In progress') };
  assert.equal(columnForIssue(issue, now), 'in_progress');
});

test('tancada completed fa 3 dies va a finished', () => {
  const issue = { state: 'closed', state_reason: 'completed', closed_at: '2026-11-29T12:00:00Z', labels: [] };
  assert.equal(columnForIssue(issue, now), 'finished');
});

test('tancada fa 15 dies no surt', () => {
  const issue = { state: 'closed', state_reason: 'completed', closed_at: '2026-11-17T12:00:00Z', labels: [] };
  assert.equal(columnForIssue(issue, now), null);
});

test('tancada not_planned no surt', () => {
  const issue = { state: 'closed', state_reason: 'not_planned', closed_at: '2026-12-01T12:00:00Z', labels: [] };
  assert.equal(columnForIssue(issue, now), null);
});

test('pull request no surt', () => {
  assert.equal(columnForIssue({ state: 'open', labels: [], pull_request: {} }, now), null);
});

test('buildIssuePatch conserva les altres etiquetes', () => {
  const patch = buildIssuePatch(lbl('prioritat: alta', 'estat: ToDo', 'estat: Stopped'), 'in_progress');
  assert.deepEqual(patch, { labels: ['prioritat: alta', 'estat: In progress'], state: 'open' });
});

test('buildIssuePatch a finished tanca com a completed', () => {
  const patch = buildIssuePatch(lbl('tipus: error'), 'finished');
  assert.equal(patch.state, 'closed');
  assert.equal(patch.state_reason, 'completed');
  assert.ok(patch.labels.includes('estat: Finished'));
  assert.ok(patch.labels.includes('tipus: error'));
});

test('buildIssuePatch null cancel·la', () => {
  const patch = buildIssuePatch(lbl('estat: ToDo', 'tipus: error'), null);
  assert.deepEqual(patch, { labels: ['tipus: error'], state: 'closed', state_reason: 'not_planned' });
});

test('buildIssuePatch accepta etiquetes com a cadenes', () => {
  const patch = buildIssuePatch(['estat: ToDo', 'tipus: error'], 'stopped');
  assert.deepEqual(patch.labels, ['tipus: error', 'estat: Stopped']);
});

test('priorityFromLabels', () => {
  assert.equal(priorityFromLabels(lbl('prioritat: crítica')), 'critica');
  assert.equal(priorityFromLabels([]), null);
});

test('TICKET_STATUS_TO_COLUMN cobreix tots els TICKET_STATUSES', () => {
  for (const status of TICKET_STATUSES) {
    assert.ok(Object.prototype.hasOwnProperty.call(TICKET_STATUS_TO_COLUMN, status), status);
  }
  assert.equal(TICKET_STATUS_TO_COLUMN.cancelat, null);
});
