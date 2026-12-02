// Crides a GitHub del tauler de sprints: llegeix les issues de tots els repos
// connectats i mou una issue de columna (canvi d'etiqueta "estat:").
const { ghHeaders } = require('./github-api');
const {
  columnForIssue,
  buildIssuePatch,
  priorityFromLabels,
  FINISHED_WINDOW_DAYS
} = require('./board-columns');

const PER_PAGE = 100;
const MAX_PAGES = 3;
const API = 'https://api.github.com';

// Llegeix fins a MAX_PAGES pàgines d'issues d'un repo amb un filtre d'estat.
async function listIssues({ owner, repo }, query, fetchImpl) {
  const all = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const url = `${API}/repos/${owner}/${repo}/issues?${query}&per_page=${PER_PAGE}&page=${page}`;
    const res = await fetchImpl(url, { headers: ghHeaders() });
    if (!res.ok) throw new Error(`GitHub ${res.status} a ${owner}/${repo}`);
    const items = await res.json();
    all.push(...items);
    if (items.length < PER_PAGE) break;
  }
  return all;
}

function toCard(issue, repoEntry, column, ticketsByUrl) {
  return {
    key: `${repoEntry.owner}/${repoEntry.repo}#${issue.number}`,
    repoId: repoEntry.id,
    repoLabel: repoEntry.label,
    owner: repoEntry.owner,
    repo: repoEntry.repo,
    number: issue.number,
    title: issue.title,
    url: issue.html_url,
    column,
    priority: priorityFromLabels(issue.labels),
    updatedAt: issue.updated_at,
    ticketId: ticketsByUrl.get(issue.html_url) || null
  };
}

async function fetchBoard({ repos, tickets, now = new Date(), fetchImpl = fetch }) {
  const since = new Date(now.getTime() - FINISHED_WINDOW_DAYS * 24 * 60 * 60 * 1000).toISOString();
  const ticketsByUrl = new Map(tickets.filter((t) => t.url).map((t) => [t.url, t.id]));

  const results = await Promise.allSettled(repos.map(async (repoEntry) => {
    const [open, closed] = await Promise.all([
      listIssues(repoEntry, 'state=open', fetchImpl),
      listIssues(repoEntry, `state=closed&since=${encodeURIComponent(since)}`, fetchImpl)
    ]);
    return [...open, ...closed]
      .map((issue) => ({ issue, column: columnForIssue(issue, now) }))
      .filter(({ column }) => column !== null)
      .map(({ issue, column }) => toCard(issue, repoEntry, column, ticketsByUrl));
  }));

  const cards = [];
  const errors = [];
  results.forEach((result, i) => {
    if (result.status === 'fulfilled') {
      cards.push(...result.value);
    } else {
      console.error('Error carregant issues per al tauler:', result.reason);
      errors.push({
        repoLabel: repos[i].label,
        message: `No s'ha pogut carregar ${repos[i].label}: GitHub no hi ha donat accés o no ha respost. La resta de projectes es mostren igualment.`
      });
    }
  });
  return { cards, errors };
}

async function moveIssue({ owner, repo, number, column, fetchImpl = fetch }) {
  const url = `${API}/repos/${owner}/${repo}/issues/${number}`;
  const getRes = await fetchImpl(url, { headers: ghHeaders() });
  if (!getRes.ok) {
    console.error('Error llegint issue per moure-la:', getRes.status);
    throw new Error("No s'ha pogut llegir la incidència a GitHub.");
  }
  const issue = await getRes.json();

  const patchRes = await fetchImpl(url, {
    method: 'PATCH',
    headers: { ...ghHeaders(), 'Content-Type': 'application/json' },
    body: JSON.stringify(buildIssuePatch(issue.labels, column))
  });
  if (!patchRes.ok) {
    console.error('Error movent issue a GitHub:', patchRes.status, await patchRes.text());
    throw new Error("No s'ha pogut canviar l'estat de la incidència a GitHub.");
  }
}

// Només es permet escriure a repos connectats al portal (repos.json).
function findConnectedRepo(repos, owner, repo) {
  const o = String(owner).toLowerCase();
  const r = String(repo).toLowerCase();
  return repos.find((x) => x.owner.toLowerCase() === o && x.repo.toLowerCase() === r) || null;
}

module.exports = { fetchBoard, moveIssue, findConnectedRepo };
