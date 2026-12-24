// Обучение: подсказки в первой партии. Каждая ждёт, пока игрок сделает показанное (или нажмёт «Понятно»).
(function (root) {
  'use strict';
  const { t } = root.CDI18n, $ = id => document.getElementById(id), KEY = 'chessduel.tutorial';
  // when — условие показа, done — условие перехода, mark — что подсветить (см. style.css)
  const STEPS = [
    { title: 'Choose a piece', text: 'You play White. Click one of your pieces on the field or in the list at the top. A pawn is a good start.', mark: 'roster',
      done: (G, S) => !!S.sel },
    { title: 'Move it', text: 'Click a highlighted tile. From the blue area the piece can still fire its basic weapon, from the yellow one it cannot. Shields show which sides are covered.',
      done: G => !!G.active },
    { title: 'Finish the turn', text: 'Only one piece acts per turn. If it has enough AP left, put it on overwatch: it will fire at the first enemy that moves in sight. Then end the turn.', mark: 'end',
      done: (G, S, from) => G.turnNo > from.turnNo },
    { title: 'Your turn again', text: 'A piece gets back only half its AP each turn, so take turns with different pieces. Look around: drag the map, move the mouse to the screen edge, use the wheel to zoom.',
      done: (G, S, from) => G.turnNo > from.turnNo },
    { title: 'Enemy in sight', text: 'Select a piece. The number above an enemy is the chance to hit, and pointing at the enemy shows how it adds up. If cover spoils the shot, come from another side. Click the enemy to fire.',
      when: G => G.vis[0].size > 0, done: (G, S, from) => G.stats[0].shots > from.shots },
    { title: 'The goal', text: 'Kill the enemy king and keep yours alive. A red dashed line to your king means check: hide him or remove the attacker. Everything else is in the rules (H). Good luck!' },
  ];
  let step = -1, from = null, shown = '';

  const isDone = () => { try { return localStorage.getItem(KEY) === 'done'; } catch (e) { return false; } };
  function mark(G) { from = { turnNo: G.turnNo, shots: G.stats[0].shots }; }
  function finish() { step = -1; try { localStorage.setItem(KEY, 'done'); } catch (e) { /* хранилище недоступно */ } $('setup').elements.tips.checked = false; }

  let G = null;
  const api = {
    start(game, on) { G = game; step = on ? 0 : -1; mark(G); },
    next() { if (++step >= STEPS.length) finish(); else mark(G); },
    // Зовётся каждый кадр; DOM трогает, только когда подсказка меняется
    update(S, hidden) {
      let s = STEPS[step];
      const mine = s && G.turn === 0 && G.winner === null;
      if (mine && !S.busy && s.done && (!s.when || s.when(G)) && s.done(G, S, from)) { api.next(); s = STEPS[step]; }
      const show = s && mine && !hidden && (!s.when || s.when(G)), key = show ? step + root.CDI18n.lang : '';
      if (key === shown) return;
      shown = key; $('coach').hidden = !show;
      document.body.dataset.coach = (show && s.mark) || '';
      if (!show) return;
      $('coT').textContent = t(s.title); $('coP').textContent = t(s.text); $('coN').textContent = `${step + 1}/${STEPS.length}`;
      $('coSkip').hidden = step === STEPS.length - 1;
    },
  };
  $('coOk').onclick = () => api.next();
  $('coSkip').onclick = finish;
  $('setup').elements.tips.checked = !isDone();
  root.CDCoach = api;
})(window);
