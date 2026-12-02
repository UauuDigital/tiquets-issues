# Tauler de sprints (kanban d'issues de GitHub) — disseny

Data: 2026-12-02

## Intenció i per què

L'administrador (`digital@uauu.cat`) vol una vista personal, només per a ell,
on veure **totes les issues de GitHub de tots els projectes connectats** en un
tauler kanban de 4 columnes, i moure-les arrossegant. Cada moviment canvia
l'etiqueta d'estat de la issue a GitHub, perquè GitHub continuï sent la font
de veritat.

## Objectius

- Una pàgina nova `public/sprints.html`, accessible només per a l'admin.
- 4 columnes: **ToDo**, **In progress**, **Stopped**, **Finished**.
- Hi surten totes les issues dels repos de `repos.json`, tant les creades des
  del portal com les creades directament a GitHub.
- Cada issue és una targeta que es pot arrossegar d'una columna a l'altra,
  amb ratolí i amb el dit (mòbil).
- En deixar-la anar, s'actualitza l'etiqueta `estat:` de la issue a GitHub.

## Fora d'abast (no-objectius)

- Sprints amb dates o períodes de temps. De moment és un sol tauler; si cal
  més endavant, es farà amb *milestones* de GitHub i un selector.
- Modificar `tickets.html` o `tickets-admin.html`: queden com estan.
- Editar títol, descripció o comentaris des del tauler. La targeta enllaça a
  la issue de GitHub per a això.
- Ordenar manualment les targetes dins d'una columna. L'ordre no es desa.

## Anti-objectius (seria un fracàs encara que funcionés)

- Que un altre usuari del portal hi pugui accedir o cridar l'API.
- Que el tauler mostri un estat que no coincideix amb GitHub sense avisar, per
  exemple si el moviment falla però la targeta es queda a la columna nova.
- Que es perdin les altres etiquetes de la issue (`prioritat:`, categoria,
  etc.) en canviar l'estat.

## Restriccions

- Stack existent: Node + Express, i frontend sense build step.
- Accés: al frontend, `admin-auth.js`; al backend, `requireAdmin`, que exigeix
  `Bearer` de Supabase i el correu `digital@uauu.cat`.
- Les crides a GitHub es fan amb `GITHUB_ADMIN_TOKEN` (`ghHeaders()` a
  `lib/github-api.js`), igual que la resta de canvis d'admin.
- Les regles de UAUU: modularitat (fitxers de menys de 200 línies), errors en
  català centralitzats a `error-messages.js`, mobile-first, `--font-ui` i
  `--font-heading`, `prefers-reduced-motion`, i cache-busting amb
  `uauu-update-check.js`.

## Enfocaments considerats

| | Enfocament | Pros | Contres |
|---|---|---|---|
| **A (triat)** | Pàgina nova `sprints.html` que llegeix les issues de GitHub de tots els repos i fa servir etiquetes `estat:` | Mostra totes les issues; no toca les pàgines actuals; GitHub és la font de veritat | Més crides a l'API de GitHub; codi nou |
| B | Convertir `tickets-admin.html` en kanban | Reaprofita `board-core.js` | Només mostra els tiquets del portal, no totes les issues |
| C | GitHub Projects v2 (iteracions) | Sprints natius | API GraphQL complexa; GitHub ja ofereix aquest tauler sense portal |

L'usuari ha triat l'**A**.

## Disseny

### Etiquetes d'estat (decisió meva, es pot canviar)

Les etiquetes porten el prefix `estat: `, igual que les de prioritat porten
`prioritat: `, i els noms de les columnes que ha dit l'usuari:

| Columna | Etiqueta | Estat de la issue | Estat del tiquet del portal |
|---|---|---|---|
| ToDo | `estat: ToDo` | open | `no_comencat` |
| In progress | `estat: In progress` | open | `comencat` |
| Stopped | `estat: Stopped` | open | `en_espera` |
| Finished | `estat: Finished` | closed (`completed`) | `acabat` |

Regles per decidir la columna en llegir les issues:

1. Si la issue és tancada amb `state_reason = not_planned`, no surt
   (cancel·lada).
2. Si és tancada per qualsevol altre motiu, va a Finished, només si s'ha
   tancat en els últims 14 dies.
3. Si és oberta i té etiqueta `estat:`, va a la columna corresponent. Si té
   `estat: Finished` però és oberta, va a ToDo, perquè s'ha reobert.
4. Si és oberta i no té etiqueta `estat:`, va a ToDo.
5. Les *pull requests* (l'API d'issues també les retorna) s'exclouen.

Si les etiquetes `estat:` no existeixen en un repo, GitHub les crea
automàticament en assignar-les (sense color). Opcionalment, el backend les pot
crear amb un color fix la primera vegada (`POST /repos/{o}/{r}/labels`, i
ignorar el 422 si ja existeixen).

### Backend

Fitxer nou `routes/admin/board.js`, registrat a `routes/admin/index.js`, amb
la lògica de GitHub a un fitxer nou `lib/github-board.js`, perquè
`github-api.js` no creixi:

- `GET /api/admin/board` (`requireAdmin`): per a cada repo de `repos.json`, fa
  `GET /repos/{o}/{r}/issues?state=all&since=<fa 14 dies>` només per a les
  tancades, i `state=open` per a les obertes, amb `per_page=100` i paginació.
  Les crides es fan en paral·lel per repo. Retorna una llista de targetes:
  `{ repoId, repoLabel, owner, repo, number, title, url, labels, column,
  priority, updatedAt, ticketId? }`. `ticketId` s'omple si la URL coincideix
  amb un tiquet de `tickets.json`. Si un repo falla, es retornen la resta i
  s'afegeix a `errors: [{ repoLabel, message }]`.
- `PATCH /api/admin/board/:owner/:repo/:number` amb el cos `{ column }`
  (`requireAdmin`): valida que `owner/repo` sigui a `repos.json` i que
  `column` sigui una de les 4. Llegeix la issue, treu les etiquetes `estat:`,
  afegeix la nova i fixa `state`/`state_reason` segons la taula. Després fa
  un sol `PATCH` a GitHub. Si hi ha un tiquet del portal amb aquesta URL,
  actualitza el seu `status` a `tickets.json`. Si falla GitHub, no es desa res
  en local i es retorna 502 amb un missatge en català.
- Cache: el `GET` pot desar el resultat en memòria durant 30 s, per no
  esgotar el límit de crides de GitHub si es refresca sovint. Cada `PATCH`
  invalida la cache.

### Coherència amb `tickets-admin.html` (decisió meva)

Si es canvia l'estat d'un tiquet des de `tickets-admin.html`,
`syncTicketToGithub` també ha d'actualitzar l'etiqueta `estat:` amb la mateixa
taula. Altrament, els dos taulers no coincidirien. `cancelat` treu l'etiqueta
`estat:` i tanca la issue com a `not_planned`, igual que ara.

### Frontend

- `public/sprints.html`: carrega `admin-auth.js` (que fa la redirecció si no
  és l'admin), `uauu-update-check.js` i la navegació d'admin habitual.
  S'afegeix l'enllaç "Tauler de sprints" a `admin.html` i a
  `tickets-admin.html`.
- Fitxers JS a `public/js/sprints/`:
  - `state.js`: fetch de `/api/admin/board` i del `PATCH`, amb `Bearer`.
  - `board.js`: pinta les 4 columnes i les targetes, i el filtre per projecte.
  - `drag.js`: arrossegament amb Pointer Events (funciona igual amb ratolí i
    amb el dit, sense llibreria), amb una alternativa amb teclat: en enfocar
    una targeta, les fletxes ← → la mouen de columna.
  - `main.js`: arrencada.
- Moviment optimista: la targeta canvia de columna a l'instant, amb un estat
  visual de "desant". Si el `PATCH` falla, torna a la columna original i es
  mostra el missatge d'error en català.
- Targeta: nom del projecte, `#número`, títol, prioritat (si té l'etiqueta
  `prioritat:`), si ve del portal, i un enllaç a GitHub.
- Filtre per projecte (xips o desplegable) i un comptador per columna.
- Mòbil (375px): les columnes es mostren en un carrusel horitzontal amb
  *scroll-snap*, una columna per pantalla. En arrossegar una targeta prop de
  la vora, el carrusel es desplaça.
- CSS a `public/css/sprints-board.css` i `sprints-card.css`.
- Errors nous a `public/js/error-messages.js`.

## Què queda en mans de qui ho construeixi

- Els colors exactes de les etiquetes i el disseny visual de les targetes,
  seguint la secció 15 de les regles de UAUU.
- El llindar de distància o temps per distingir un clic d'un arrossegament.
- El límit de paginació (es proposen 3 pàgines de 100 per repo).
