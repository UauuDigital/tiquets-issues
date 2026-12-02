// Canvi d'estat d'un tiquet del portal: calcula el patch (amb closedAt per a
// l'autoeliminació de lib/auto-delete.js) i l'entrada d'activitat, si n'hi ha.
// Compartit entre tickets-admin (routes/admin/tickets.js) i el tauler de sprints.
const crypto = require('crypto');

function buildStatusUpdate(ticket, status, now = new Date().toISOString()) {
  const isClosed = status === 'acabat' || status === 'cancelat';
  const patch = { status, closedAt: isClosed ? now : null };

  const from = ticket.status || 'no_comencat';
  const activity = from === status ? null : {
    id: crypto.randomUUID(),
    ticketId: ticket.id,
    ticketNumber: ticket.number,
    ticketTitle: ticket.title,
    type: 'status',
    from,
    to: status,
    at: now
  };

  return { patch, activity };
}

module.exports = { buildStatusUpdate };
