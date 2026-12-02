// Cache en memòria del tauler de sprints amb comptador de generació: cada
// canvi (invalidate) incrementa la generació, i un GET que havia començat
// abans del canvi ja no pot desar les seves dades (que serien velles).
function createBoardCache({ ttlMs, now = Date.now }) {
  let generation = 0;
  let entry = null;

  return {
    get() {
      if (!entry || now() - entry.at >= ttlMs) return null;
      return entry.data;
    },
    begin() {
      return generation;
    },
    set(gen, data) {
      if (gen !== generation) return;
      entry = { data, at: now() };
    },
    invalidate() {
      generation += 1;
      entry = null;
    }
  };
}

module.exports = { createBoardCache };
