const { getUserFromAccessToken } = require('../lib/supabase');
const { isBoardUser } = require('../lib/board-config');

// Protecció de les rutes del tauler de sprints: exigeix una sessió de Supabase
// (Authorization: Bearer <access_token>) d'un dels comptes de BOARD_USERS.
async function requireBoardUser(req, res, next) {
  const authHeader = req.get('authorization') || '';
  const accessToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;
  if (!accessToken) {
    return res.status(401).json({ error: 'Cal iniciar sessió per accedir al tauler.' });
  }

  const user = await getUserFromAccessToken(accessToken);
  if (!user || !isBoardUser(user.email)) {
    return res.status(401).json({ error: 'No tens accés al tauler de sprints.' });
  }

  next();
}

module.exports = requireBoardUser;
