// Tests de syncTicketToGithub: el canvi d'estat des de tickets-admin també ha
// de posar l'etiqueta "estat:" a la issue, conservant la resta d'etiquetes.
const test = require('node:test');
const assert = require('node:assert/strict');
const { syncTicketToGithub } = require('../lib/github-api');

const ISSUE = { owner: 'UauuDigital', repo: 'prova', issueNumber: 7 };

function stubFetch(labels) {
  const calls = [];
  global.fetch = async (url, opts = {}) => {
    calls.push({ url, method: opts.method || 'GET', body: opts.body ? JSON.parse(opts.body) : null });
    if (!opts.method) return { ok: true, json: async () => ({ labels }) };
    return { ok: true, text: async () => '' };
  };
  return calls;
}

test('canvi a en_espera posa estat: Stopped i conserva prioritat', async () => {
  const calls = stubFetch([{ name: 'prioritat: alta' }, { name: 'estat: ToDo' }]);
  await syncTicketToGithub(ISSUE, { status: 'en_espera' });
  const patch = calls.find((c) => c.method === 'PATCH');
  assert.deepEqual(patch.body, { labels: ['prioritat: alta', 'estat: Stopped'], state: 'open' });
});

test('canvi a cancelat treu estat: i tanca com a not_planned', async () => {
  const calls = stubFetch([{ name: 'estat: ToDo' }, { name: 'tipus: error' }]);
  await syncTicketToGithub(ISSUE, { status: 'cancelat' });
  const patch = calls.find((c) => c.method === 'PATCH');
  assert.deepEqual(patch.body, { labels: ['tipus: error'], state: 'closed', state_reason: 'not_planned' });
});

test('estat i prioritat alhora fan una sola lectura i combinen les etiquetes', async () => {
  const calls = stubFetch([{ name: 'prioritat: baixa' }, { name: 'estat: ToDo' }]);
  await syncTicketToGithub(ISSUE, { status: 'acabat', priority: 'critica' });
  assert.equal(calls.filter((c) => c.method === 'GET').length, 1);
  const patch = calls.find((c) => c.method === 'PATCH');
  assert.deepEqual(patch.body.labels, ['prioritat: crítica', 'estat: Finished']);
  assert.equal(patch.body.state, 'closed');
  assert.equal(patch.body.state_reason, 'completed');
});

test('només prioritat no toca les etiquetes estat ni el state', async () => {
  const calls = stubFetch([{ name: 'estat: Stopped' }, { name: 'prioritat: baixa' }]);
  await syncTicketToGithub(ISSUE, { priority: 'alta' });
  const patch = calls.find((c) => c.method === 'PATCH');
  assert.deepEqual(patch.body, { labels: ['estat: Stopped', 'prioritat: alta'] });
});
