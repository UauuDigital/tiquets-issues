// Tests de la cache del tauler: un GET començat abans d'un PATCH no pot
// desar dades velles a la cache.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createBoardCache } = require('../lib/board-cache');

test('retorna les dades dins del TTL i null després', () => {
  let t = 0;
  const cache = createBoardCache({ ttlMs: 30000, now: () => t });
  cache.set(cache.begin(), { cards: [1] });
  t = 29999;
  assert.deepEqual(cache.get(), { cards: [1] });
  t = 30000;
  assert.equal(cache.get(), null);
});

test('un GET començat abans d\'invalidar no desa dades velles', () => {
  const cache = createBoardCache({ ttlMs: 30000, now: () => 0 });
  const gen = cache.begin();   // comença el GET
  cache.invalidate();          // acaba un PATCH mentrestant
  cache.set(gen, { cards: ['vell'] });
  assert.equal(cache.get(), null);
});
