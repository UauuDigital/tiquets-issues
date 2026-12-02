// Configuració fixa del tauler de sprints.
// - BOARD_USERS: comptes que poden veure i fer servir el tauler (la resta
//   de l'administració continua només per a digital@uauu.cat).
// - BOARD_EXTRA_REPOS: repos que surten al tauler però NO al formulari públic
//   de tiquets (p. ex. repos privats on UauuBot no té accés). Es llegeixen
//   amb GITHUB_ADMIN_TOKEN.
const BOARD_USERS = ['digital@uauu.cat', 'marc@uauu.cat'];

const BOARD_EXTRA_REPOS = [
  { id: 'board-uauu-crm', label: 'CRM', owner: 'UauuDigital', repo: 'uauu-crm' }
];

function isBoardUser(email) {
  return BOARD_USERS.includes(String(email || '').toLowerCase());
}

// Repos connectats al portal + repos extra del tauler, sense duplicats.
function boardRepos(connected) {
  const key = (r) => `${r.owner}/${r.repo}`.toLowerCase();
  const seen = new Set(connected.map(key));
  return [...connected, ...BOARD_EXTRA_REPOS.filter((r) => !seen.has(key(r)))];
}

module.exports = { BOARD_USERS, BOARD_EXTRA_REPOS, isBoardUser, boardRepos };
