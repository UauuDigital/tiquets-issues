/**
 * Comprovació d'accés compartida per a les pàgines d'administració
 * (admin.html, tickets-admin.html, solicituds-admin.html). L'admin és un
 * usuari normal del portal (sessió de Supabase Auth, mateix login.html que
 * tothom): només hi té accés si el correu de la sessió activa és
 * digital@uauu.cat. Cap altra credencial (ADMIN_TOKEN) hi intervé.
 *
 * Cada pàgina ha d'embolcallar el seu contingut amb:
 *   <div id="adminApp" hidden> ... </div>
 */
(function () {
  const appEl = document.getElementById('adminApp');
  const ADMIN_EMAIL = 'digital@uauu.cat';
  // Una pàgina pot ampliar l'accés amb data-allowed-emails="a@x,b@y" a #adminApp
  // (p. ex. el tauler de sprints). La protecció real és sempre al backend.
  const allowed = (appEl.dataset.allowedEmails || ADMIN_EMAIL)
    .split(',').map((e) => e.trim().toLowerCase()).filter(Boolean);

  async function boot() {
    const session = await AuthSession.getSession();
    const isAdmin = session && allowed.includes((session.user.email || '').toLowerCase());
    if (!isAdmin) {
      window.location.href = 'login.html';
      return;
    }
    window.adminAccessToken = session.access_token;
    appEl.hidden = false;
    document.dispatchEvent(new CustomEvent('admin-authenticated'));
  }

  function logout() {
    AuthSession.signOut().finally(() => { window.location.href = 'login.html'; });
  }
  document.querySelectorAll('[data-logout]').forEach((btn) => btn.addEventListener('click', logout));

  boot();
})();
