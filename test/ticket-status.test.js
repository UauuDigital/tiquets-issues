// Tests del canvi d'estat d'un tiquet del portal (closedAt + activitat),
// compartit entre tickets-admin i el tauler de sprints.
const test = require('node:test');
const assert = require('node:assert/strict');
const { buildStatusUpdate } = require('../lib/ticket-status');

const NOW = '2026-12-02T12:00:00.000Z';
const ticket = { id: 't1', number: 133, title: 'Prova', status: 'no_comencat', closedAt: null };

test('passar a acabat posa closedAt = ara i registra activitat', () => {
  const { patch, activity } = buildStatusUpdate(ticket, 'acabat', NOW);
  assert.deepEqual(patch, { status: 'acabat', closedAt: NOW });
  assert.equal(activity.type, 'status');
  assert.equal(activity.from, 'no_comencat');
  assert.equal(activity.to, 'acabat');
  assert.equal(activity.ticketId, 't1');
  assert.equal(activity.at, NOW);
});

test('reobrir un tiquet acabat esborra el closedAt vell', () => {
  const closed = { ...ticket, status: 'acabat', closedAt: '2026-11-20T00:00:00.000Z' };
  const { patch } = buildStatusUpdate(closed, 'no_comencat', NOW);
  assert.equal(patch.closedAt, null);
});

test('mateix estat no registra activitat', () => {
  const { activity } = buildStatusUpdate({ ...ticket, status: 'comencat' }, 'comencat', NOW);
  assert.equal(activity, null);
});
