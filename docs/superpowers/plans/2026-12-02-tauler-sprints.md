# Tauler de sprints — Pla d'implementació

> **Per a agents:** SUB-SKILL OBLIGATÒRIA: fes servir superpowers:subagent-driven-development o superpowers:executing-plans per implementar aquest pla tasca per tasca. Els passos fan servir caselles (`- [ ]`) per al seguiment.

**Objectiu:** una pàgina `sprints.html`, només per a l'admin, amb un kanban de 4 columnes (ToDo / In progress / Stopped / Finished) de totes les issues de GitHub dels repos connectats. Les targetes s'arrosseguen i cada moviment canvia l'etiqueta `estat:` a GitHub.

**Arquitectura:** la lògica pura (quina columna correspon a cada issue, quines etiquetes queden) va a `lib/board-columns.js`, amb tests de `node:test`. Les crides a GitHub van a `lib/github-board.js`. Les rutes d'Express van a `routes/admin/board.js`, darrere de `requireAdmin`. El frontend és vanilla JS a `public/js/sprints/`, amb arrossegament fet amb Pointer Events.

**Stack:** Node ≥18 + Express, `node:test` (integrat, sense dependència nova), i HTML/CSS/JS sense build.

**Especificació:** `docs/superpowers/specs/2026-12-02-tauler-sprints-design.md`

## Restriccions globals

- Prohibit `git commit` / `git push` sense que l'usuari ho demani. Al final de cada tasca, pregunta "Vols que generi un missatge de commit?" i fes servir el format `Millora: …` / `Correcció: …`, sense línia de coautoria.
- Comentaris del codi en català.
- Fitxers en `kebab-case`, de menys de 200 línies cadascun (avís tou).
- Cap error tècnic en cru a la interfície. Els missatges nous van a `public/js/i18n.js` (`ca` i `es`) i s'exposen a `public/js/error-messages.js`.
- `--font-ui` (Inter) per a la interfície i `--font-heading` (Ogg) només per a títols, ja definides a `public/css/variables.css`.
- Mobile-first: comprova a 375px, 768px i 1280px. Focus visible amb teclat. Respecta `prefers-reduced-motion`.
- Les crides a GitHub des del tauler fan servir `GITHUB_ADMIN_TOKEN` (`ghHeaders()`).
- Etiquetes exactes: `estat: ToDo`, `estat: In progress`, `estat: Stopped` i `estat: Finished`. El prefix és `estat: `.
- Finestra de Finished: issues tancades en els darrers **14 dies**.
- Cache del `GET` del tauler: **30 s** en memòria, i cada `PATCH` la invalida.
- Paginació: màxim **3 pàgines de 100** per repo i per estat.

## Punts a revisar

1. Una issue oberta que té alhora dues etiquetes `estat:` (posades a mà a GitHub): s'ha d'agafar la primera segons l'ordre de les columnes, i en moure-la totes dues s'han de substituir per una de sola. → Test a la Tasca 1.
2. Una *pull request* que surt a l'API d'issues no ha d'aparèixer mai com a targeta. → Test a la Tasca 1.
3. Un repo que dona 404 o 403 (per exemple, si `GITHUB_ADMIN_TOKEN` no hi té accés) no ha de fer caure tot el tauler: es mostren els altres i un avís en català amb el nom del repo. → Test a la Tasca 2.
4. Un `PATCH` contra un `owner/repo` que no és a `repos.json` s'ha de rebutjar amb 400, per evitar que l'admin escrigui a repos aliens si li fan una crida falsa. → Test a la Tasca 2.
5. Un arrossegament que falla a GitHub ha de tornar la targeta a la columna original i mostrar l'error. També cal comprovar que un clic curt sense moviment obre l'enllaç i no inicia l'arrossegament. → Verificació manual a la Tasca 4.

---

### Tasca 1: Lògica pura de columnes i etiquetes

**Fitxers:**
- Crear: `lib/board-columns.js`
- Crear: `test/board-columns.test.js`
- Modificar: `package.json` (script `"test": "node --test test/"`)

**Interfícies:**
- Produeix:
  - `COLUMNS: ['todo','in_progress','stopped','finished']`
  - `STATUS_LABEL_PREFIX = 'estat: '`
  - `COLUMN_LABELS: { todo:'estat: ToDo', in_progress:'estat: In progress', stopped:'estat: Stopped', finished:'estat: Finished' }`
  - `COLUMN_TO_TICKET_STATUS: { todo:'no_comencat', in_progress:'comencat', stopped:'en_espera', finished:'acabat' }`
  - `TICKET_STATUS_TO_COLUMN`: la inversa de l'anterior. `cancelat` correspon a `null`.
  - `columnForIssue(issue, now: Date): string|null`. `issue` és l'objecte cru de l'API de GitHub. Retorna `null` si la issue no s'ha de mostrar.
  - `buildIssuePatch(currentLabels: Array<string|{name}>, column: string|null): { labels: string[], state: 'open'|'closed', state_reason?: string }`. Amb `column === null`, fa la cancel·lació: treu les etiquetes `estat:` i retorna `state:'closed'` i `state_reason:'not_planned'`.
  - `priorityFromLabels(labels): string|null`. Retorna la clau de `PRIORITY_LABELS` (`baixa`…`critica`) o `null`.

- [ ] **Pas 1: Escriu els tests a `test/board-columns.test.js`** (`node:test` + `node:assert/strict`), amb `now = new Date('2026-12-02T12:00:00Z')`:
  - `oberta sense etiqueta estat va a todo` → `columnForIssue({state:'open', labels:[]}, now) === 'todo'`
  - `oberta amb estat: Stopped va a stopped` → `'stopped'`
  - `oberta amb estat: Finished (reoberta) va a todo` → `'todo'`
  - `oberta amb dues etiquetes estat agafa la primera segons l'ordre de COLUMNS`: amb `['estat: Stopped','estat: In progress']` → `'in_progress'`
  - `tancada completed fa 3 dies va a finished` → `'finished'` (`closed_at: '2026-11-29T12:00:00Z'`, `state_reason:'completed'`)
  - `tancada fa 15 dies no surt` → `null`
  - `tancada not_planned no surt` → `null`
  - `pull request no surt` → `columnForIssue({state:'open', labels:[], pull_request:{}}, now) === null`
  - `buildIssuePatch conserva les altres etiquetes`: `buildIssuePatch([{name:'prioritat: alta'},{name:'estat: ToDo'},{name:'estat: Stopped'}], 'in_progress')` dona `{labels:['prioritat: alta','estat: In progress'], state:'open'}`
  - `buildIssuePatch a finished tanca com a completed` → `state:'closed'`, `state_reason:'completed'`, i les etiquetes inclouen `'estat: Finished'`
  - `buildIssuePatch null cancel·la`: `buildIssuePatch([{name:'estat: ToDo'},{name:'tipus: error'}], null)` dona `{labels:['tipus: error'], state:'closed', state_reason:'not_planned'}`
  - `priorityFromLabels` → `[{name:'prioritat: crítica'}]` dona `'critica'`, i `[]` dona `null`

- [ ] **Pas 2:** `npm test` → FALLA (no troba el mòdul `../lib/board-columns`).

- [ ] **Pas 3: Implementa `lib/board-columns.js`** amb les interfícies anteriors. `priorityFromLabels` fa servir `PRIORITY_LABELS` de `lib/labels.js`. Les etiquetes poden venir com a cadena o com a `{name}`: normalitza-les amb un helper intern.

- [ ] **Pas 4:** `npm test` → passen tots els tests.

- [ ] **Pas 5: Coherència amb `tickets-admin`.** A `lib/github-api.js` → `syncTicketToGithub`, quan `status !== undefined`, llegeix la issue (la mateixa lectura que ja es fa per a `priority`; fes-ne només una si s'envien tots dos camps). Calcula `buildIssuePatch(labels, TICKET_STATUS_TO_COLUMN[status])` i fusiona'n `labels`, `state` i `state_reason` dins de `body`. Si també hi ha `priority`, primer aplica la substitució de prioritat a la llista d'etiquetes i després passa-la a `buildIssuePatch`. Afegeix el test `TICKET_STATUS_TO_COLUMN cobreix tots els TICKET_STATUSES` (cada valor de `TICKET_STATUSES` és una clau).

- [ ] **Pas 6:** `npm test` → passen. Després `npm start`: canvia l'estat d'un tiquet de prova a `tickets-admin.html` a "En espera" i comprova que la issue de GitHub té `estat: Stopped` i conserva `prioritat: …`.

- [ ] **Pas 7:** Pregunta a l'usuari si vol el missatge de commit (`Millora: Lògica d'etiquetes d'estat per al tauler de sprints`).

---

### Tasca 2: API del tauler (`GET` / `PATCH`)

**Fitxers:**
- Crear: `lib/github-board.js`
- Crear: `routes/admin/board.js`
- Modificar: `routes/admin/index.js` (`router.use(require('./board'))`)
- Crear: `test/github-board.test.js`

**Interfícies:**
- Fa servir: `columnForIssue`, `buildIssuePatch`, `priorityFromLabels`, `COLUMNS` i `COLUMN_TO_TICKET_STATUS` (Tasca 1); `reposStore.list()`; `ticketsStore.list()` i `ticketsStore.update(id, patch)`; `ghHeaders()` de `lib/github-api.js` (cal afegir-la al `module.exports` si encara no hi és).
- Produeix:
  - `fetchBoard({ repos, tickets, now, fetchImpl = fetch }): Promise<{ cards: Card[], errors: {repoLabel, message}[] }>`
  - `Card = { key:'owner/repo#number', repoId, repoLabel, owner, repo, number, title, url, column, priority, updatedAt, ticketId|null }`
  - `moveIssue({ owner, repo, number, column, fetchImpl = fetch }): Promise<void>`. Llança un `Error` amb un missatge en català si GitHub falla.
  - `GET /api/admin/board` → `200 { cards, errors }`
  - `PATCH /api/admin/board/:owner/:repo/:number`, amb el cos `{ column }` → `200 { ok:true, column }`. Retorna `400` si la columna o el repo no són vàlids, i `502` si GitHub falla, amb `{ error }` en català.

- [ ] **Pas 1: Escriu els tests a `test/github-board.test.js`**, amb un `fetchImpl` fals que respon segons la URL:
  - `fetchBoard combina repos i omple ticketId`: dos repos amb una issue oberta cadascun; un tiquet amb `url` igual a la `html_url` d'una d'elles té `ticketId === tiquet.id`, i l'altra té `null`.
  - `fetchBoard tolera un repo que falla`: un repo respon `404` → `cards` conté les de l'altre repo i `errors` és `[{ repoLabel:'<label>', message: <cadena que conté "no s'ha pogut"> }]`.
  - `fetchBoard demana les tancades amb since de fa 14 dies`: la URL de `state=closed` conté `since=2026-11-18`.
  - `fetchBoard pagina fins a 3 pàgines`: si les pàgines 1, 2 i 3 retornen 100 elements cadascuna, no es demana la pàgina 4.
  - `moveIssue fa un sol PATCH amb el cos de buildIssuePatch`: el `PATCH` rep `{labels:[…,'estat: Stopped'], state:'open'}`.

- [ ] **Pas 2:** `npm test` → FALLA.

- [ ] **Pas 3: Implementa `lib/github-board.js`.** Per a cada repo, en paral·lel (`Promise.allSettled`), fa dues llistes: `state=open` i `state=closed&since=<now-14d ISO>`, amb `per_page=100&page=N` fins que una pàgina tingui menys de 100 elements o s'arribi a 3 pàgines. Filtra amb `columnForIssue`. La correspondència amb els tiquets es fa amb la `url` del tiquet igual a `issue.html_url`. Els repos que fallen van a `errors` amb el missatge `No s'ha pogut carregar <label> des de GitHub (revisa que GITHUB_ADMIN_TOKEN hi tingui accés).`, i l'error tècnic es registra amb `console.error`.

- [ ] **Pas 4: Implementa `routes/admin/board.js`.** Fes servir `requireAdmin` a totes dues rutes. Cache en memòria `{ data, at }` de 30 s per al `GET`. El `PATCH` valida que `column` sigui a `COLUMNS` i que `owner/repo` coincideixi (sense distingir majúscules) amb una entrada de `reposStore.list()`; si no, retorna `400 { error:'Aquest repositori no està connectat al portal.' }`. Després crida `moveIssue`. Si funciona, actualitza el tiquet amb aquella URL (`ticketsStore.update(id, { status: COLUMN_TO_TICKET_STATUS[column] })`) i buida la cache. Si `GITHUB_ADMIN_TOKEN` no hi és, retorna `500` amb el mateix text que `routes/admin/tickets.js`.

- [ ] **Pas 5:** `npm test` → passen. Prova manual: `npm start` i, amb el token de sessió de l'admin, fes `curl -H "Authorization: Bearer <token>" localhost:<port>/api/admin/board` → retorna JSON amb `cards`. Sense capçalera → `401`.

- [ ] **Pas 6:** Pregunta a l'usuari si vol el missatge de commit (`Millora: API del tauler de sprints amb issues de GitHub`).

---

### Tasca 3: Pàgina `sprints.html` i targetes (sense arrossegament)

**Fitxers:**
- Crear: `public/sprints.html`
- Crear: `public/js/sprints/state.js`, `public/js/sprints/board.js`, `public/js/sprints/main.js`
- Crear: `public/css/sprints-board.css`, `public/css/sprints-card.css`
- Modificar: `public/admin.html` i `public/tickets-admin.html` (enllaç "Tauler de sprints" a `.admin-nav-links`)
- Modificar: `public/js/i18n.js` i `public/js/error-messages.js` (claus `error.boardLoadFailed`, `error.boardMoveFailed`, `error.boardRepoUnavailable`)

**Interfícies:**
- Fa servir: `GET /api/admin/board` (Tasca 2); `window.adminAccessToken` i l'esdeveniment `admin-authenticated` (`admin-auth.js`).
- Produeix (globals en un objecte `SprintsBoard`, perquè no hi ha mòduls ES al projecte):
  - `SprintsBoard.state = { cards: Card[], repoFilter: 'all'|repoId }`
  - `SprintsBoard.loadBoard(): Promise<void>`
  - `SprintsBoard.moveCard(key, column): Promise<void>`. Fa el moviment optimista, el `PATCH` i el *rollback* si falla. El defineix `state.js`.
  - `SprintsBoard.render()`
  - Cada targeta és `<article class="sprint-card" data-key="owner/repo#n" tabindex="0">` dins de `<section class="sprint-column" data-column="todo">`.

- [ ] **Pas 1: Crea `sprints.html`** amb la mateixa estructura de capçalera, `crumb-trail`, favicon i scripts de Supabase que `tickets-admin.html`. El contingut va dins de `<div id="adminApp" hidden>`. Inclou `uauu-update-check.js` amb `data-version-url="/version.json"` i els CSS/JS nous amb el mateix sistema de versionat que fan servir les altres pàgines.

- [ ] **Pas 2: Implementa `state.js` i `board.js`.** El `render` pinta 4 columnes amb un títol en `--font-heading`, un comptador i les targetes ordenades per `updatedAt` (la més recent primer). Cada targeta mostra el nom del projecte, `#número`, el títol, una marca de prioritat si n'hi ha, una marca "Portal" si té `ticketId` i un enllaç "Obrir a GitHub" (`target="_blank" rel="noopener"`). Afegeix xips de filtre per projecte. Els `errors` de l'API es mostren en una franja d'avís sobre el tauler. El text s'insereix amb `textContent`, mai amb `innerHTML`, a partir de dades de GitHub.

- [ ] **Pas 3: CSS mobile-first.** Fins a 767px, les columnes van en un carrusel horitzontal amb `scroll-snap-type: x mandatory`, una columna d'ample al 88vw. A partir de 768px, una graella de 2×2. A partir de 1280px, 4 columnes. Aplica la secció 15 de les regles de UAUU (tria de colors i estil de targeta pròpia). Afegeix `:focus-visible` a les targetes.

- [ ] **Pas 4: Verificació manual.** Amb `npm start`, obre `/sprints.html`: sense sessió redirigeix a `login.html`; amb un usuari que no és l'admin, també redirigeix; amb l'admin, surten les 4 columnes amb les issues reals. Comprova-ho a 375, 768 i 1280px.

- [ ] **Pas 5:** Pregunta a l'usuari si vol el missatge de commit (`Millora: Pàgina del tauler de sprints amb les issues de tots els projectes`).

---

### Tasca 4: Arrossegar i moure amb teclat

**Fitxers:**
- Crear: `public/js/sprints/drag.js`
- Crear: `public/css/sprints-drag.css`
- Modificar: `public/sprints.html` (incloure'ls)

**Interfícies:**
- Fa servir: `SprintsBoard.moveCard(key, column)` i el DOM de la Tasca 3.
- Produeix: `SprintsBoard.initDrag(rootEl)`, que es crida des de `main.js` un cop després del primer `render`. Fa servir delegació d'esdeveniments, de manera que sobreviu als re-renders.

- [ ] **Pas 1: Implementa l'arrossegament amb Pointer Events.**
  - `pointerdown` sobre una targeta: només el botó principal, i no si el clic és a l'enllaç.
  - L'arrossegament comença quan el punter s'ha mogut més de **6 px**. Al tàctil, a més, cal mantenir-lo premut **200 ms** perquè el scroll del carrusel continuï funcionant.
  - Mentre s'arrossega, es mou un clon (`transform: translate3d`) i la targeta original queda amb un estil de "lloc".
  - La columna de destinació es calcula amb `document.elementFromPoint` i es ressalta.
  - En mòbil, si el punter queda a menys de 40 px de la vora del carrusel, aquest es desplaça automàticament.
  - `pointerup`: si la columna és diferent, crida `moveCard`.
  - `pointercancel` i Escape: cancel·len l'arrossegament.
  - Fes servir `setPointerCapture`. Durant l'arrossegament, `touch-action: none` a la targeta.

- [ ] **Pas 2: Teclat.** Amb el focus en una targeta, ← i → la mouen a la columna anterior o següent (`moveCard`) i el focus es manté a la targeta després del re-render. Afegeix un `aria-live="polite"` que anunciï "Mogut a <columna>".

- [ ] **Pas 3: Moviment.** Les transicions de la targeta i el ressalt de columna només fan servir `transform`/`opacity`, amb una `cubic-bezier` pròpia. Amb `prefers-reduced-motion: reduce`, sense transicions.

- [ ] **Pas 4: Verificació manual (Punts a revisar, punt 5)**, a escriptori i a 375px (emulació tàctil):
  - Arrossegar de ToDo a Stopped: canvia l'etiqueta a GitHub i la resta d'etiquetes es manté.
  - Arrossegar a Finished: la issue es tanca. Tornar-la a ToDo: es reobre.
  - Un clic curt a l'enllaç obre GitHub sense iniciar l'arrossegament.
  - Simula un error (per exemple, amb un `GITHUB_ADMIN_TOKEN` buit): la targeta torna a la columna original i surt `error.boardMoveFailed`.
  - Amb teclat: Tab fins a una targeta, la fletxa → la mou de columna.
  - Si la targeta ve del portal, el canvi també es veu a `tickets-admin.html`.

- [ ] **Pas 5:** Actualitza `CLAUDE.md` (estructura: `sprints.html`, `/js/sprints`, `routes/admin/board.js`, `lib/board-columns.js`, `lib/github-board.js`, `npm test`), i afegeix una nota sobre les etiquetes `estat:` i el requisit que `GITHUB_ADMIN_TOKEN` tingui escriptura a tots els repos. Al `README.md`, afegeix `npm test`.

- [ ] **Pas 6:** Pregunta a l'usuari si vol el missatge de commit (`Millora: Arrossegar targetes al tauler de sprints i sincronitzar l'estat amb GitHub`).
