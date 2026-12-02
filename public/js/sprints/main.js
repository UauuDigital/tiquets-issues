// Arrencada del tauler de sprints: espera la validació d'admin i carrega les dades.
(function (SB) {
  const boardEl = document.getElementById('sprintsBoard');
  const loadingEl = document.getElementById('sprintsLoading');
  const refreshBtn = document.getElementById('sprintsRefresh');
  let dragReady = false;

  async function load() {
    refreshBtn.disabled = true;
    loadingEl.hidden = false;
    try {
      await SB.loadBoard();
      SB.showRepoErrors();
      boardEl.hidden = false;
      SB.render();
      if (!dragReady && SB.initDrag) {
        SB.initDrag(boardEl);
        dragReady = true;
      }
    } catch (err) {
      SB.showAlert(err.message);
    } finally {
      loadingEl.hidden = true;
      refreshBtn.disabled = false;
    }
  }

  refreshBtn.addEventListener('click', load);
  // admin-auth.js pot haver disparat l'esdeveniment abans que aquest script
  // l'escolti (sessió ja en memòria): en aquest cas es carrega directament.
  if (window.adminAccessToken) {
    load();
  } else {
    document.addEventListener('admin-authenticated', load, { once: true });
  }
})(window.SprintsBoard);
