// Instància única de la cache del tauler de sprints (30 s), compartida entre
// les rutes del tauler i tickets-admin perquè qualsevol canvi d'estat la buidi.
const { createBoardCache } = require('./board-cache');

module.exports = createBoardCache({ ttlMs: 30 * 1000 });
