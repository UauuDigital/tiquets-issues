// Tests de lib/github-board.js amb un fetch fals (sense xarxa).
const test = require('node:test');
const assert = require('node:assert/strict');
const { fetchBoard, moveIssue, findConnectedRepo } = require('../lib/github-board');

const now = new Date('2026-12-02T12:00:00Z');
const REPOS = [
  { id: 'a', label: 'Projecte A', owner: 'UauuDigital', repo: 'repo-a' },
  { id: 'b', label: 'Projecte B', owner: 'UauuDigital', repo: 'repo-b' }
];

function issue(repo, number, extra = {}) {
  return {
    number,
    title: `Issue ${number}`,
    html_url: `https://github.com/UauuDigital/${repo}/issues/${number}`,
    state: 'open',
    labels: [],
    updated_at: '2026-12-01T10:00:00Z',
    ...extra
  };
}

// Respon segons el repo i l'estat de la URL; `routes` retorna un array o un número d'error.
function fakeFetch(routes) {
  const calls = [];
  const impl = async (url, opts = {}) => {
    calls.push({ url, method: opts.method || 'GET', body: opts.body ? JSON.parse(opts.body) : null });
    const result = routes(url, opts);
    if (typeof result === 'number') return { ok: false, status: result, json: async () => ({}), text: async () => '' };
    return { ok: true, status: 200, json: async () => result, text: async () => '' };
  };
  return { impl, calls };
}

test('fetchBoard combina repos i omple ticketId', async () => {
  const { impl } = fakeFetch((url) => {
    if (!url.includes('state=open')) return [];
    return url.includes('repo-a') ? [issue('repo-a', 1)] : [issue('repo-b', 2)];
  });
  const tickets = [{ id: 't1', url: 'https://github.com/UauuDigital/repo-a/issues/1' }];
  const { cards, errors } = await fetchBoard({ repos: REPOS, tickets, now, fetchImpl: impl });
  assert.equal(errors.length, 0);
  assert.equal(cards.length, 2);
  const a = cards.find((c) => c.repoId === 'a');
  assert.equal(a.ticketId, 't1');
  assert.equal(a.key, 'UauuDigital/repo-a#1');
  assert.equal(a.column, 'todo');
  assert.equal(a.repoLabel, 'Projecte A');
  assert.equal(cards.find((c) => c.repoId === 'b').ticketId, null);
});

test('fetchBoard tolera un repo que falla', async () => {
  const { impl } = fakeFetch((url) => {
    if (url.includes('repo-b')) return 404;
    return url.includes('state=open') ? [issue('repo-a', 1)] : [];
  });
  const { cards, errors } = await fetchBoard({ repos: REPOS, tickets: [], now, fetchImpl: impl });
  assert.equal(cards.length, 1);
  assert.equal(errors.length, 1);
  assert.equal(errors[0].repoLabel, 'Projecte B');
  assert.match(errors[0].message, /no s'ha pogut/i);
  // Missatge per a l'usuari: sense noms de variables d'entorn.
  assert.doesNotMatch(errors[0].message, /GITHUB_ADMIN_TOKEN|\.env/);
});

test('fetchBoard demana les tancades amb since de fa 14 dies', async () => {
  const { impl, calls } = fakeFetch(() => []);
  await fetchBoard({ repos: [REPOS[0]], tickets: [], now, fetchImpl: impl });
  const closed = calls.find((c) => c.url.includes('state=closed'));
  assert.ok(closed, 'cal una crida amb state=closed');
  assert.match(closed.url, /since=2026-11-18/);
});

test('fetchBoard pagina fins a 3 pàgines', async () => {
  const full = Array.from({ length: 100 }, (_, i) => issue('repo-a', i + 1));
  const { impl, calls } = fakeFetch((url) => (url.includes('state=open') ? full : []));
  await fetchBoard({ repos: [REPOS[0]], tickets: [], now, fetchImpl: impl });
  const openPages = calls.filter((c) => c.url.includes('state=open')).map((c) => c.url.match(/[?&]page=(\d+)/)[1]);
  assert.deepEqual(openPages, ['1', '2', '3']);
});

test('fetchBoard exclou pull requests i cancel·lades', async () => {
  const { impl } = fakeFetch((url) => (url.includes('state=open')
    ? [issue('repo-a', 1, { pull_request: {} }), issue('repo-a', 2)]
    : [issue('repo-a', 3, { state: 'closed', state_reason: 'not_planned', closed_at: '2026-12-01T00:00:00Z' })]));
  const { cards } = await fetchBoard({ repos: [REPOS[0]], tickets: [], now, fetchImpl: impl });
  assert.deepEqual(cards.map((c) => c.number), [2]);
});

test('moveIssue fa un sol PATCH amb el cos de buildIssuePatch', async () => {
  const { impl, calls } = fakeFetch((url, opts) => (opts.method === 'PATCH' ? {} : { labels: [{ name: 'prioritat: alta' }] }));
  await moveIssue({ owner: 'UauuDigital', repo: 'repo-a', number: 5, column: 'stopped', fetchImpl: impl });
  const patches = calls.filter((c) => c.method === 'PATCH');
  assert.equal(patches.length, 1);
  assert.match(patches[0].url, /repos\/UauuDigital\/repo-a\/issues\/5$/);
  assert.deepEqual(patches[0].body, { labels: ['prioritat: alta', 'estat: Stopped'], state: 'open' });
});

test('moveIssue llança un error en català si GitHub falla', async () => {
  const { impl } = fakeFetch((url, opts) => (opts.method === 'PATCH' ? 403 : { labels: [] }));
  await assert.rejects(
    moveIssue({ owner: 'UauuDigital', repo: 'repo-a', number: 5, column: 'todo', fetchImpl: impl }),
    /No s'ha pogut/
  );
});

test('findConnectedRepo només accepta repos de repos.json (sense distingir majúscules)', () => {
  assert.equal(findConnectedRepo(REPOS, 'uauudigital', 'REPO-A').id, 'a');
  assert.equal(findConnectedRepo(REPOS, 'altre', 'repo-a'), null);
});
