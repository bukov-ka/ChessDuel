// Автотест: партии ИИ против ИИ с проверкой инвариантов. node tests/sim.js [число партий] [ур.белых] [ур.чёрных]
const Game = require('../js/engine.js'), AI = require('../js/ai.js');
const n = +process.argv[2] || 10, lv = [process.argv[3] || 'normal', process.argv[4] || 'normal'];
const SIZES = [[36, 34], [44, 42], [56, 52]];
function check(G) {
  const live = G.units.filter(u => u.alive);
  for (const u of live) {
    if (G.at[G.i(u.x, u.y)] !== u) throw Error('сетка и юнит разошлись: ' + u.id);
    if (G.solid(G.i(u.x, u.y))) throw Error('юнит внутри преграды');
    if (u.tu < 0 || u.tu > u.maxTu || u.hp <= 0 || u.hp > u.maxHp) throw Error('ОД/HP вне границ ' + JSON.stringify([u.type, u.tu, u.hp]));
  }
  if (G.at.filter(Boolean).length !== live.length) throw Error('призраки на сетке');
}
(async () => {
  const wins = [0, 0, 0], lens = []; let worst = 0, promos = 0, castles = 0, reacts = 0, booms = 0, left = 0, stuck = 0;
  for (let s = 1; s <= n; s++) {
    const [w, h] = SIZES[s % 3];
    const G = new Game({ w, h, seed: s * 7919, fog: s % 4 !== 0, mirror: s % 5 === 0, fx: async t => { if (t === 'promo') promos++; if (t === 'castle') castles++; if (t === 'react') reacts++; if (t === 'boom') booms++; } });
    const f = G.reach(G.king(0), 1 << 28).cost;
    for (const u of G.units) { let ok = false; for (let d = 0; d < 9; d++) { const x = u.x + d % 3 - 1, y = u.y + (d / 3 | 0) - 1; if (G.inside(x, y) && f[G.i(x, y)] >= 0) ok = true; } if (!ok) throw Error('фигура отрезана, seed ' + s); }
    while (G.winner === null && G.turnNo < 500) {
      const t = Date.now(); await AI.takeTurn(G, lv[G.turn]); worst = Math.max(worst, Date.now() - t);
      check(G); await G.endTurn();
    }
    if (G.winner === null) stuck++;
    wins[G.winner === null ? 2 : G.winner]++; lens.push(G.turnNo); left += G.units.filter(u => u.alive).length;
    if (n <= 12) console.log(s, w + 'x' + h, 'победитель', G.winner, 'ходов', G.turnNo, 'живых', G.team(0).length, G.team(1).length, JSON.stringify(G.stats));
  }
  lens.sort((a, b) => a - b);
  console.log({ белые: wins[0], чёрные: wins[1], безРезультата: stuck, медианаХодов: lens[n >> 1], мин: lens[0], макс: lens[n - 1], promos, castles, reacts, booms, живыхВСреднем: left / n, худшийХодМс: worst });
})().catch(e => { console.error(e); process.exit(1); });
