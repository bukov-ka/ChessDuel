// Компьютерный игрок. Пользуется только тем, что видит или помнит его сторона.
(function (root) {
  'use strict';
  const D = root.CDData || require('./data.js');
  const Game = root.CDGame || require('./engine.js');
  const MapGen = root.CDMap || require('./map.js');
  const { MODES, RULES } = D;

  const LEVELS = {
    // danger — осторожность, king — осторожность короля, push — напор, blunder — шанс походить случайной фигурой
    easy:   { noise: 1.2, danger: 0.25, king: 0.3, push: 0.8, ow: 0, blunder: 0.5 },
    normal: { noise: 0.8, danger: 0.4, king: 0.7, push: 1, ow: 0.15, blunder: 0.12 },
    hard:   { noise: 0, danger: 0.4, king: 1, push: 0.6, ow: 0.2, blunder: 0 },
  };
  const PROGRESS = { P: 0.10, N: 0.10, B: 0.06, R: 0.07, Q: 0.05, K: 0 };

  const avg = m => (m.dmg[0] + m.dmg[1]) / 2;
  const worth = (G, t, frac) => { frac = Math.min(frac, G.guardLeft(t) / t.hp); const f = Math.min(1, frac); return t.p.value * (0.4 * f * Math.min(1, t.hp / t.maxHp + 0.3) + 0.6 * f * f); };

  function expected(G, u, m, x, y, t, tx, ty) {
    const p = m.kind === 'melee' && Game.dist(x, y, tx, ty) > m.max ? 0 : G.chance(u, m, x, y, t, tx, ty);
    if (!p) return 0;
    const crit = G.critChance(m, tx, ty, x, y) / 100;
    return p / 100 * m.shots * Math.max(1, avg(m) * (1 + crit * 0.5) - (m.pierce ? 0 : t.armor));
  }

  // Куда наступать: к известному королю, иначе туда, куда давно не смотрели
  function pickGoal(G, side) {
    const foe = 1 - side, k = G.king(foe), m = G.mem[side].get(k.id);
    if (m) return G.i(m.x, m.y);
    const home = G.i(k.side ? Math.floor(G.w / 2) + 1 : Math.floor(G.w / 2) + 1, foe ? 2 : G.h - 3);
    if (G.lastSeen[side][home] === 0) return home;
    let best = home, bs = -1;
    for (let i = 0; i < G.N; i += 3) {
      if (G.solid(i)) continue;
      const y = (i / G.w) | 0, homeDist = foe ? y : G.h - 1 - y;
      const s = (G.turnNo - G.lastSeen[side][i]) - homeDist * 0.6;
      if (s > bs) { bs = s; best = i; }
    }
    return best;
  }

  function context(G, side) {
    const goal = pickGoal(G, side);
    const field = MapGen.flood(G.w, G.h, goal, 1 << 28, (a, b, d) => {
      if (G.map.ground[b] === 'water') return -1;
      const solid = G.solid(b);
      return (d ? 3 : 2) * (solid ? 5 : 1);
    }).cost;
    const own = G.team(side), ds = own.filter(u => u.type !== 'K').map(u => field[G.i(u.x, u.y)] / 2).sort((a, b) => a - b);
    const foes = [];
    for (const m of G.mem[side].values()) if (G.turnNo - m.turn <= 8) {
      const best = m.u.p.modes.map(k => MODES[k]).filter(q => q.kind === 'gun').map(q => ({ q, n: Math.max(1, Math.floor(m.u.maxTu * 0.8 / q.tu)) }));
      foes.push({ u: m.u, x: m.x, y: m.y, guns: best, sure: G.vis[side].has(m.u) });
    }
    // затишье: чем дольше нет боя, тем смелее обе стороны лезут вперёд
    const bored = Math.max(0, Math.min(10, (G.turnNo - G.lastFight - 24) / 5));
    return { bored, goal, field, foes, median: ds[ds.length >> 1] || 0 };
  }

  function posScore(G, u, x, y, C, L, tuLeft) {
    const j = G.i(x, y), type = u.type;
    let s = 0, dMax = 0, dSum = 0, ow = 0;
    for (const e of C.foes) {
      let d = 0;
      for (const g of e.guns) d = Math.max(d, g.n * expected(G, e.u, g.q, e.x, e.y, u, x, y));
      if (type === 'K' && !d && Game.dist(e.x, e.y, x, y) < 12) d = 6;
      d = Math.min(1.2, d / u.hp) * (e.sure ? 1 : 0.7);
      dMax = Math.max(dMax, d); dSum += d;
      if (e.u.ow && d) ow += 0.4 * d;
    }
    const V = type === 'K' ? 14 : u.p.value + 0.4;
    s -= (type === 'K' ? L.king : L.danger) / (1 + C.bored) * V * (0.5 * dMax + 0.07 * dSum + 0.3 * ow);
    const f0 = C.field[G.i(u.x, u.y)] / 2, f1 = C.field[j] / 2;
    if (f1 >= 0 && f0 >= 0) {
      let w = L.push * PROGRESS[type] * (1 + Math.min(1.5, G.turnNo / 80));
      if (type === 'K') w = 0.015 * C.bored;
      w *= 1 + C.bored;
      if (!C.bored && f1 < C.median - 9) w *= 0.25;
      if (type === 'B' && !C.bored) w *= f1 < 12 ? 0 : 1;
      s += (f0 - f1) * w;
    }
    const gx = C.goal % G.w, gy = (C.goal / G.w) | 0;
    s += 0.16 * G.coverVs(x, y, gx, gy) * (type === 'K' ? 2 : 1);
    if (type === 'P') {
      const left = u.side ? G.h - 1 - y : y;
      if (left === 0) s += 7; else if (left < 10) s += (10 - left) * 0.12;
    }
    if (type === 'K' && !C.bored) s -= 0.05 * Math.abs(y - (u.side ? 1 : G.h - 2));
    if (tuLeft >= G.owCost(u) && type !== 'K') s += L.ow;
    return s;
  }

  function planUnit(G, u, C, L) {
    const r = G.reach(u), pos = [], here = G.i(u.x, u.y), side = u.side;
    const targets = [...G.vis[side]].filter(e => e.alive);
    const home = posScore(G, u, u.x, u.y, C, L, u.tu);
    let best = { score: home, act: 'stay' };
    const offer = (score, plan) => { if (score > best.score + 0.02) best = Object.assign(plan, { score }); };
    const guns = u.p.modes.map(k => MODES[k]).filter(m => m.kind === 'gun' || m.kind === 'melee');

    for (let j = 0; j < G.N; j++) {
      if (r.cost[j] < 0) continue;
      const x = j % G.w, y = (j / G.w) | 0, left = u.tu - r.cost[j], s = j === here ? home : posScore(G, u, x, y, C, L, left);
      pos.push([r.cost[j], s, j]);
      if (j !== here) offer(s, { act: 'move', to: j });
      for (const m of guns) {
        const n = Math.floor(left / m.tu);
        if (n < 1) continue;
        for (const t of targets) {
          const e = expected(G, u, m, x, y, t, t.x, t.y);
          if (!e) continue;
          const v = worth(G, t, e * n / t.hp) + s - 0.02 * n;
          offer(v, j === here ? { act: 'attack', key: m.key, x: t.x, y: t.y } : { act: 'move', to: j });
        }
      }
    }
    // выстрел с места, затем отход
    const after = tu => { let b = -1e9; for (const p of pos) if (p[0] <= tu && p[1] > b) b = p[1]; return b; };
    for (const m of guns) for (let n = 1; n * m.tu <= u.tu; n++) {
      const rest = after(u.tu - n * m.tu);
      for (const t of targets) {
        const e = expected(G, u, m, u.x, u.y, t, t.x, t.y);
        if (e) offer(worth(G, t, e * n / t.hp) + rest - 0.02 * n, { act: 'attack', key: m.key, x: t.x, y: t.y });
      }
    }
    // взрывчатка
    for (const k of u.p.modes) {
      const m = MODES[k];
      if (m.kind !== 'blast' || !G.usable(u, m)) continue;
      const rest = after(u.tu - m.tu);
      for (const c of targets) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const x = c.x + dx, y = c.y + dy;
        if (!G.inside(x, y) || Game.dist(x, y, u.x, u.y) <= m.radius) continue;
        const p = G.blastChance(u, m, x, y) / 100;
        if (!p) continue;
        let v = -0.25;
        for (const t of G.units) {
          const d = Game.dist(t.x, t.y, x, y);
          if (!t.alive || d > m.radius || !G.visible(side, t)) continue;
          const w = worth(G, t, (0.35 + 0.65 * p) * Math.max(1, avg(m) * (1 - 0.45 * d / m.radius) - t.armor) / t.hp);
          v += t.side === side ? -1.6 * w : w;
        }
        offer(v + rest, { act: 'attack', key: k, x, y });
      }
    }
    // аптечка
    if (u.ammo.medkit > 0 && u.tu >= MODES.medkit.tu) for (const a of G.team(side)) {
      const need = Math.min(35, a.maxHp - a.hp);
      if (need >= 20 && Game.dist(a.x, a.y, u.x, u.y) <= 1.5) offer(home + 0.25 + 0.5 * need / a.maxHp * Math.min(9, a.p.value), { act: 'attack', key: 'medkit', x: a.x, y: a.y });
    }
    best.gain = best.score - home;
    return best;
  }

  async function castleIfWise(G, side, C) {
    const rooks = G.castleRooks(side), k = G.king(side);
    if (!rooks.length || !C.foes.length) return false;
    const near = (x, y) => Math.min(...C.foes.map(e => Game.dist(e.x, e.y, x, y)));
    const now = near(k.x, k.y);
    if (now > 14) return false;
    const r = rooks.sort((a, b) => near(b.x, b.y) - near(a.x, a.y))[0];
    if (near(r.x, r.y) < now + 7) return false;
    return G.castle(side, r);
  }

  async function takeTurn(G, level, pause) {
    const side = G.turn, L = LEVELS[level] || LEVELS.normal;
    let C = context(G, side);
    if (await castleIfWise(G, side, C)) return;
    const lost = G.rand() < L.blunder; // «зевок»: фигура выбирается наугад
    let pick = null, slice = Date.now();
    for (const u of G.team(side)) {
      const p = planUnit(G, u, C, L);
      const g = lost ? G.rand() : p.gain + (G.rand() - 0.5) * L.noise;
      if (p.act !== 'stay' && (!pick || g > pick.g)) pick = { u, p, g };
      if (pause && Date.now() - slice > 12) { await pause(); slice = Date.now(); } // не подвешиваем интерфейс
    }
    if (!pick) {
      const u = G.team(side).filter(q => !q.ow && q.type !== 'K' && q.tu >= G.owCost(q)).sort((a, b) => C.field[G.i(a.x, a.y)] - C.field[G.i(b.x, b.y)])[0];
      if (u) await G.overwatch(u);
      return;
    }
    const u = pick.u;
    let plan = pick.p;
    for (let k = 0; k < 9 && u.alive && G.winner === null; k++) {
      if (plan.act === 'stay') break;
      const ok = plan.act === 'move' ? await G.move(u, plan.to) : await G.attack(u, plan.key, plan.x, plan.y);
      if (!ok || !u.alive || G.winner !== null) break;
      C = context(G, side);
      plan = planUnit(G, u, C, L);
    }
    if (u.alive && G.winner === null && level !== 'easy') await G.overwatch(u);
  }

  const api = { takeTurn, LEVELS };
  if (typeof module !== 'undefined') module.exports = api;
  root.CDAI = api;
})(typeof window !== 'undefined' ? window : globalThis);
