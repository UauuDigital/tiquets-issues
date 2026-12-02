// Rutes del tauler de sprints (només BOARD_USERS de lib/board-config.js):
// llistat d'issues dels repos connectats + repos extra del tauler, i canvi de
// columna d'una issue.
const express = require('express');

const reposStore = require('../../repos.store');
const ticketsStore = require('../../tickets.store');
const activityStore = require('../../activity.store');
const requireBoardUser = require('../../middleware/require-board-user');
const { boardRepos } = require('../../lib/board-config');
const { GITHUB_ADMIN_TOKEN } = require('../../lib/github-api');
const { COLUMNS, COLUMN_TO_TICKET_STATUS } = require('../../lib/board-columns');
const { fetchBoard, moveIssue, findConnectedRepo } = require('../../lib/github-board');
const { buildStatusUpdate } = require('../../lib/ticket-status');
const boardCache = require('../../lib/board-cache-instance');

const router = express.Router();

// Missatge per a l'usuari; el detall tècnic queda al log del servidor.
const MISSING_TOKEN = { error: "El tauler no està connectat a GitHub en aquest servidor. Cal revisar-ne la configuració." };

function logMissingToken() {
  console.error("Tauler de sprints: falta GITHUB_ADMIN_TOKEN a les variables d'entorn.");
}

router.get('/api/admin/board', requireBoardUser, async (_req, res) => {
  if (!GITHUB_ADMIN_TOKEN) { logMissingToken(); return res.status(500).json(MISSING_TOKEN); }
  const cached = boardCache.get();
  if (cached) return res.json(cached);

  try {
    const gen = boardCache.begin();
    const data = await fetchBoard({ repos: boardRepos(reposStore.list()), tickets: ticketsStore.list() });
    boardCache.set(gen, data);
    res.json(data);
  } catch (err) {
    console.error('Error carregant el tauler:', err);
    res.status(502).json({ error: "No s'han pogut carregar les incidències des de GitHub." });
  }
});

router.patch('/api/admin/board/:owner/:repo/:number', requireBoardUser, async (req, res) => {
  const { column } = req.body || {};
  if (!COLUMNS.includes(column)) {
    return res.status(400).json({ error: 'Columna no vàlida.' });
  }
  const number = Number(req.params.number);
  if (!Number.isInteger(number) || number <= 0) {
    return res.status(400).json({ error: "Número d'incidència no vàlid." });
  }
  const repoEntry = findConnectedRepo(boardRepos(reposStore.list()), req.params.owner, req.params.repo);
  if (!repoEntry) {
    return res.status(400).json({ error: 'Aquest repositori no està connectat al portal.' });
  }
  if (!GITHUB_ADMIN_TOKEN) { logMissingToken(); return res.status(500).json(MISSING_TOKEN); }

  try {
    await moveIssue({ owner: repoEntry.owner, repo: repoEntry.repo, number, column });
  } catch (err) {
    return res.status(502).json({ error: err.message });
  }

  // Si la issue ve d'un tiquet del portal, en manté l'estat coherent.
  const issueUrl = `https://github.com/${repoEntry.owner}/${repoEntry.repo}/issues/${number}`;
  const ticket = ticketsStore.list().find((t) => (t.url || '').toLowerCase() === issueUrl.toLowerCase());
  // Mateixa lògica que tickets-admin: closedAt (autoeliminació) i activitat.
  if (ticket) {
    const { patch, activity } = buildStatusUpdate(ticket, COLUMN_TO_TICKET_STATUS[column]);
    ticketsStore.update(ticket.id, patch);
    if (activity) activityStore.add(activity);
  }

  boardCache.invalidate();
  res.json({ ok: true, column });
});

module.exports = router;
