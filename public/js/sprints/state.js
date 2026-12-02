// Estat i crides a l'API del tauler de sprints (només admin).
window.SprintsBoard = window.SprintsBoard || {};

(function (SB) {
  SB.COLUMNS = ['todo', 'in_progress', 'stopped', 'finished'];
  SB.COLUMN_NAMES = { todo: 'ToDo', in_progress: 'In progress', stopped: 'Stopped', finished: 'Finished' };
  SB.state = { cards: [], errors: [], repoFilter: 'all', pending: new Set() };

  function authHeaders() {
    return { Authorization: `Bearer ${window.adminAccessToken || ''}`, 'Content-Type': 'application/json' };
  }

  // Missatge per a l'usuari segons la resposta; el detall tècnic va a la consola.
  async function failMessage(res, fallback) {
    if (res.status === 401) return ERROR_MESSAGES.boardSessionExpired;
    const data = await res.json().catch(() => ({}));
    console.error('Error del tauler:', res.status, data);
    return data.error || fallback;
  }

  SB.loadBoard = async function loadBoard() {
    let res;
    try {
      res = await fetch('/api/admin/board', { headers: authHeaders() });
    } catch (err) {
      console.error('Error de xarxa carregant el tauler:', err);
      throw new Error(ERROR_MESSAGES.boardLoadFailed);
    }
    if (!res.ok) throw new Error(await failMessage(res, ERROR_MESSAGES.boardLoadFailed));
    let data;
    try {
      data = await res.json();
    } catch (err) {
      // Resposta que no és JSON (p. ex. pàgina d'error del hosting).
      console.error('Resposta del tauler no vàlida:', err);
      throw new Error(ERROR_MESSAGES.boardLoadFailed);
    }
    SB.state.cards = data.cards || [];
    SB.state.errors = data.errors || [];
  };

  // Moviment optimista: la targeta canvia de columna a l'instant i, si GitHub
  // falla, torna a la columna d'origen i es mostra l'error.
  SB.moveCard = async function moveCard(key, column) {
    const card = SB.state.cards.find((c) => c.key === key);
    if (!card || card.column === column || SB.state.pending.has(key)) return;
    const from = card.column;
    card.column = column;
    SB.state.pending.add(key);
    SB.render();
    SB.announce(`${card.title}: mogut a ${SB.COLUMN_NAMES[column]}`);

    try {
      const res = await fetch(`/api/admin/board/${encodeURIComponent(card.owner)}/${encodeURIComponent(card.repo)}/${card.number}`, {
        method: 'PATCH',
        headers: authHeaders(),
        body: JSON.stringify({ column })
      });
      if (!res.ok) throw new Error(await failMessage(res, ERROR_MESSAGES.boardMoveFailed));
      card.updatedAt = new Date().toISOString();
      SB.showRepoErrors();
    } catch (err) {
      console.error('Error movent la targeta:', err);
      card.column = from;
      // Sessió caducada té el seu missatge; la resta, el missatge genèric del moviment.
      SB.showAlert(err.message === ERROR_MESSAGES.boardSessionExpired ? err.message : ERROR_MESSAGES.boardMoveFailed);
      SB.announce(`${card.title}: no s'ha pogut moure, torna a ${SB.COLUMN_NAMES[from]}`);
    } finally {
      SB.state.pending.delete(key);
      SB.render();
    }
  };
})(window.SprintsBoard);
