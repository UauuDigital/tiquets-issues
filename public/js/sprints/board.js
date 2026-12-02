// Pinta les columnes, les targetes i el filtre per projecte del tauler de sprints.
(function (SB) {
  const boardEl = document.getElementById('sprintsBoard');
  const filterEl = document.getElementById('sprintsFilter');
  const alertEl = document.getElementById('sprintsAlert');
  const liveEl = document.getElementById('sprintsLive');

  const PRIORITY_TEXT = { baixa: 'Baixa', mitjana: 'Mitjana', alta: 'Alta', critica: 'Crítica' };

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function buildCard(card) {
    const article = el('article', 'sprint-card');
    article.dataset.key = card.key;
    article.tabIndex = 0;
    if (card.priority) article.dataset.priority = card.priority;
    if (SB.state.pending.has(card.key)) article.classList.add('is-saving');
    article.setAttribute('aria-label', `${card.repoLabel} #${card.number}: ${card.title}`);

    const meta = el('div', 'sprint-card-meta');
    meta.append(el('span', 'sprint-card-repo', card.repoLabel), el('span', 'sprint-card-number', `#${card.number}`));

    const title = el('p', 'sprint-card-title', card.title);

    const foot = el('div', 'sprint-card-foot');
    if (card.priority) foot.append(el('span', 'sprint-tag sprint-tag--priority', PRIORITY_TEXT[card.priority]));
    if (card.ticketId) foot.append(el('span', 'sprint-tag', 'Portal'));
    const link = el('a', 'sprint-card-link', 'Obrir a GitHub');
    link.href = card.url;
    link.target = '_blank';
    link.rel = 'noopener';
    foot.append(link);

    article.append(meta, title, foot);
    return article;
  }

  function renderFilter() {
    const repos = new Map();
    SB.state.cards.forEach((c) => repos.set(c.repoId, c.repoLabel));
    if (SB.state.repoFilter !== 'all' && !repos.has(SB.state.repoFilter)) SB.state.repoFilter = 'all';

    filterEl.replaceChildren();
    const options = [['all', 'Tots els projectes'], ...[...repos.entries()].sort((a, b) => a[1].localeCompare(b[1]))];
    options.forEach(([id, label]) => {
      const btn = el('button', 'sprints-chip', label);
      btn.type = 'button';
      btn.dataset.repo = id;
      btn.setAttribute('aria-pressed', String(SB.state.repoFilter === id));
      filterEl.append(btn);
    });
  }

  SB.render = function render() {
    // Conserva el focus de teclat a la mateixa targeta després de re-pintar.
    const focusedKey = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.key : null;

    renderFilter();
    const visible = SB.state.cards
      .filter((c) => SB.state.repoFilter === 'all' || c.repoId === SB.state.repoFilter)
      .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));

    SB.COLUMNS.forEach((column) => {
      const section = boardEl.querySelector(`[data-column="${column}"]`);
      const cards = visible.filter((c) => c.column === column);
      section.querySelector('[data-count]').textContent = cards.length;
      const body = section.querySelector('[data-cards]');
      body.replaceChildren(...cards.map(buildCard));
      if (!cards.length) body.append(el('p', 'sprint-empty', 'Cap incidència'));
    });

    if (focusedKey) {
      const again = boardEl.querySelector(`[data-key="${CSS.escape(focusedKey)}"]`);
      if (again) again.focus();
    }
  };

  SB.showAlert = function showAlert(message) {
    alertEl.textContent = message;
    alertEl.hidden = !message;
  };

  SB.showRepoErrors = function showRepoErrors() {
    const msgs = SB.state.errors.map((e) => e.message);
    SB.showAlert(msgs.join(' '));
  };

  SB.announce = function announce(text) {
    liveEl.textContent = text;
  };

  filterEl.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-repo]');
    if (!btn) return;
    SB.state.repoFilter = btn.dataset.repo;
    SB.render();
  });
})(window.SprintsBoard);
