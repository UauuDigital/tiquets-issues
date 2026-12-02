// Tests de la configuració fixa del tauler de sprints (usuaris i repos extra).
const test = require('node:test');
const assert = require('node:assert/strict');
const { boardRepos, isBoardUser } = require('../lib/board-config');

test('boardRepos afegeix el CRM als repos connectats', () => {
  const repos = boardRepos([{ id: 'tiquets-issues', label: 'Tiquets', owner: 'UauuDigital', repo: 'tiquets-issues' }]);
  assert.deepEqual(repos.map((r) => `${r.owner}/${r.repo}`), ['UauuDigital/tiquets-issues', 'UauuDigital/uauu-crm']);
});

test('boardRepos no duplica un repo extra que ja estigui connectat', () => {
  const repos = boardRepos([{ id: 'crm', label: 'CRM connectat', owner: 'uauudigital', repo: 'UAUU-CRM' }]);
  assert.equal(repos.length, 1);
  assert.equal(repos[0].label, 'CRM connectat');
});

test('isBoardUser accepta digital i marc, sense distingir majúscules', () => {
  assert.equal(isBoardUser('digital@uauu.cat'), true);
  assert.equal(isBoardUser('Marc@UAUU.cat'), true);
  assert.equal(isBoardUser('altre@uauu.cat'), false);
  assert.equal(isBoardUser(undefined), false);
});
