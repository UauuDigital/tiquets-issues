// Lògica pura del tauler de sprints: a quina columna va cada issue de GitHub
// i quines etiquetes ha de tenir quan es mou. No fa cap crida a la xarxa.
const { PRIORITY_LABELS } = require('./labels');

const COLUMNS = ['todo', 'in_progress', 'stopped', 'finished'];
const STATUS_LABEL_PREFIX = 'estat: ';

const COLUMN_LABELS = {
  todo: 'estat: ToDo',
  in_progress: 'estat: In progress',
  stopped: 'estat: Stopped',
  finished: 'estat: Finished'
};

// Correspondència amb els estats dels tiquets del portal (tickets.json).
const COLUMN_TO_TICKET_STATUS = {
  todo: 'no_comencat',
  in_progress: 'comencat',
  stopped: 'en_espera',
  finished: 'acabat'
};

// "cancelat" no té columna: la issue es tanca com a not_planned i no surt.
const TICKET_STATUS_TO_COLUMN = {
  no_comencat: 'todo',
  comencat: 'in_progress',
  en_espera: 'stopped',
  acabat: 'finished',
  cancelat: null
};

// Les issues tancades només es mostren a Finished durant aquests dies.
const FINISHED_WINDOW_DAYS = 14;

function labelNames(labels) {
  return (labels || []).map((l) => (typeof l === 'string' ? l : l && l.name)).filter(Boolean);
}

function columnForIssue(issue, now) {
  if (issue.pull_request) return null;

  if (issue.state === 'closed') {
    if (issue.state_reason === 'not_planned') return null;
    const closedAt = new Date(issue.closed_at).getTime();
    const limit = now.getTime() - FINISHED_WINDOW_DAYS * 24 * 60 * 60 * 1000;
    return closedAt >= limit ? 'finished' : null;
  }

  // Oberta: la primera etiqueta d'estat segons l'ordre de les columnes.
  // Si té "Finished" però és oberta, vol dir que s'ha reobert: va a ToDo.
  const names = labelNames(issue.labels);
  const column = COLUMNS.find((c) => c !== 'finished' && names.includes(COLUMN_LABELS[c]));
  return column || 'todo';
}

function buildIssuePatch(currentLabels, column) {
  const others = labelNames(currentLabels).filter((name) => !name.startsWith(STATUS_LABEL_PREFIX));

  if (column === null) {
    return { labels: others, state: 'closed', state_reason: 'not_planned' };
  }

  const patch = { labels: [...others, COLUMN_LABELS[column]], state: 'open' };
  if (column === 'finished') {
    patch.state = 'closed';
    patch.state_reason = 'completed';
  }
  return patch;
}

function priorityFromLabels(labels) {
  const names = labelNames(labels);
  const entry = Object.entries(PRIORITY_LABELS).find(([, label]) => names.includes(label));
  return entry ? entry[0] : null;
}

module.exports = {
  COLUMNS,
  STATUS_LABEL_PREFIX,
  COLUMN_LABELS,
  COLUMN_TO_TICKET_STATUS,
  TICKET_STATUS_TO_COLUMN,
  FINISHED_WINDOW_DAYS,
  labelNames,
  columnForIssue,
  buildIssuePatch,
  priorityFromLabels
};
