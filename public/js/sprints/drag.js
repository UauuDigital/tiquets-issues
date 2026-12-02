// Arrossegar targetes entre columnes amb Pointer Events (ratolí, llapis i
// dit, sense llibreries) i moure-les amb les fletxes del teclat.
(function (SB) {
  const DRAG_THRESHOLD_PX = 6;
  const TOUCH_HOLD_MS = 200;
  const EDGE_PX = 40;
  const EDGE_SCROLL_STEP = 14;

  let drag = null; // { card, key, pointerId, startX, startY, offsetX, offsetY, clone, armed, active, timer, target }
  let suppressClick = false;

  function columnAt(x, y) {
    const hit = document.elementFromPoint(x, y);
    return hit ? hit.closest('.sprint-column') : null;
  }

  function setTarget(column) {
    if (drag.target === column) return;
    if (drag.target) drag.target.classList.remove('is-drop-target');
    drag.target = column;
    if (column) column.classList.add('is-drop-target');
  }

  function startDrag(boardEl) {
    const rect = drag.card.getBoundingClientRect();
    drag.offsetX = drag.startX - rect.left;
    drag.offsetY = drag.startY - rect.top;
    const clone = drag.card.cloneNode(true);
    clone.classList.add('sprint-card--ghost');
    clone.removeAttribute('tabindex');
    clone.setAttribute('aria-hidden', 'true');
    clone.style.width = `${rect.width}px`;
    document.body.append(clone);
    drag.clone = clone;
    drag.active = true;
    drag.card.classList.add('is-placeholder');
    boardEl.classList.add('is-dragging');
    moveGhost(drag.startX, drag.startY);
  }

  function moveGhost(x, y) {
    drag.clone.style.transform = `translate3d(${x - drag.offsetX}px, ${y - drag.offsetY}px, 0) rotate(-1.5deg)`;
  }

  // Al mòbil el tauler és un carrusel: si el dit és a prop de la vora, es desplaça.
  function edgeScroll(boardEl, x) {
    if (boardEl.scrollWidth <= boardEl.clientWidth) return;
    const rect = boardEl.getBoundingClientRect();
    if (x < rect.left + EDGE_PX) boardEl.scrollLeft -= EDGE_SCROLL_STEP;
    else if (x > rect.right - EDGE_PX) boardEl.scrollLeft += EDGE_SCROLL_STEP;
  }

  function cleanup(boardEl) {
    if (!drag) return;
    clearTimeout(drag.timer);
    if (drag.clone) drag.clone.remove();
    if (drag.target) drag.target.classList.remove('is-drop-target');
    drag.card.classList.remove('is-placeholder', 'is-armed');
    boardEl.classList.remove('is-dragging');
    drag = null;
  }

  SB.initDrag = function initDrag(boardEl) {
    boardEl.addEventListener('pointerdown', (e) => {
      const card = e.target.closest('.sprint-card');
      if (!card || e.button !== 0 || e.target.closest('a') || drag) return;
      drag = {
        card,
        key: card.dataset.key,
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        armed: e.pointerType !== 'touch',
        active: false,
        target: null
      };
      // Ratolí/llapis: captura immediata, perquè el pointerup arribi encara
      // que es deixi anar el botó fora del tauler (si no, quedaria encallat).
      if (e.pointerType !== 'touch') boardEl.setPointerCapture(e.pointerId);
      // Al tàctil cal mantenir premut una estona perquè el scroll continuï funcionant.
      if (e.pointerType === 'touch') {
        drag.timer = setTimeout(() => {
          if (!drag) return;
          drag.armed = true;
          card.classList.add('is-armed');
        }, TOUCH_HOLD_MS);
      }
    });

    boardEl.addEventListener('pointermove', (e) => {
      if (!drag || e.pointerId !== drag.pointerId) return;
      const moved = Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY);
      if (!drag.active) {
        if (moved < DRAG_THRESHOLD_PX) return;
        // Moviment abans del temps de pulsació al tàctil: és scroll, no arrossegament.
        if (!drag.armed) { cleanup(boardEl); return; }
        boardEl.setPointerCapture(e.pointerId);
        startDrag(boardEl);
      }
      moveGhost(e.clientX, e.clientY);
      setTarget(columnAt(e.clientX, e.clientY));
      edgeScroll(boardEl, e.clientX);
    });

    // Un cop armat, s'impedeix que el navegador desplaci la pàgina amb el dit.
    boardEl.addEventListener('touchmove', (e) => {
      if (drag && drag.armed) e.preventDefault();
    }, { passive: false });

    boardEl.addEventListener('contextmenu', (e) => {
      if (drag && drag.armed) e.preventDefault();
    });

    boardEl.addEventListener('pointerup', (e) => {
      if (!drag || e.pointerId !== drag.pointerId) return;
      const { active, key, target } = drag;
      cleanup(boardEl);
      if (!active) return;
      suppressClick = true;
      setTimeout(() => { suppressClick = false; }, 0);
      if (target && target.dataset.column) SB.moveCard(key, target.dataset.column);
    });

    boardEl.addEventListener('pointercancel', () => cleanup(boardEl));
    // Xarxa de seguretat: si es perd la captura abans de començar a arrossegar,
    // o la finestra perd el focus, es buida l'arrossegament penjat.
    boardEl.addEventListener('lostpointercapture', (e) => {
      if (drag && e.pointerId === drag.pointerId && !drag.active) cleanup(boardEl);
    });
    window.addEventListener('blur', () => cleanup(boardEl));

    // Després d'arrossegar, el clic que dispara el navegador no ha d'obrir res.
    boardEl.addEventListener('click', (e) => {
      if (suppressClick) { e.preventDefault(); e.stopPropagation(); }
    }, true);

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && drag) { cleanup(boardEl); return; }
      const card = e.target.closest && e.target.closest('.sprint-card');
      if (!card || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
      const current = card.closest('.sprint-column').dataset.column;
      const idx = SB.COLUMNS.indexOf(current) + (e.key === 'ArrowRight' ? 1 : -1);
      if (idx < 0 || idx >= SB.COLUMNS.length) return;
      e.preventDefault();
      SB.moveCard(card.dataset.key, SB.COLUMNS[idx]);
    });
  };
})(window.SprintsBoard);
