// Генератор карты.
(function (root) {
  'use strict';
  const D = root.CDData || require('./data.js');

  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function noise(R, w, h, cell) {
    const gw = Math.ceil(w / cell) + 2, gh = Math.ceil(h / cell) + 2;
    const g = Array.from({ length: gw * gh }, () => R());
    const s = t => t * t * (3 - 2 * t);
    return (x, y) => {
      const fx = x / cell, fy = y / cell, ix = Math.floor(fx), iy = Math.floor(fy);
      const u = s(fx - ix), v = s(fy - iy), at = (a, b) => g[b * gw + a];
      return (at(ix, iy) * (1 - u) + at(ix + 1, iy) * u) * (1 - v) + (at(ix, iy + 1) * (1 - u) + at(ix + 1, iy + 1) * u) * v;
    };
  }

  // Дейкстра на корзинах; costFn(from,to,diag) -> целая цена или -1
  function flood(w, h, start, limit, costFn, extra) {
    const N = w * h, cost = new Int32Array(N).fill(-1), prev = new Int32Array(N).fill(-1);
    const best = new Int32Array(N).fill(1 << 30), buckets = [[start]];
    best[start] = 0;
    for (let c = 0; c < buckets.length && c <= limit; c++) {
      const b = buckets[c];
      if (!b) continue;
      for (let k = 0; k < b.length; k++) {
        const i = b[k];
        if (cost[i] >= 0) continue;
        cost[i] = c;
        const x = i % w, y = (i / w) | 0;
        const push = (j, dc) => {
          const n = c + dc;
          if (dc > 0 && n <= limit && n < best[j]) { best[j] = n; prev[j] = i; (buckets[n] || (buckets[n] = [])).push(j); }
        };
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const j = ny * w + nx;
          if (cost[j] >= 0) continue;
          push(j, costFn(i, j, dx !== 0 && dy !== 0));
        }
        if (extra) extra(i, x, y, push);
      }
    }
    return { cost, prev };
  }

  function generate(o) {
    const w = o.w, h = o.h, N = w * h, R = rng(o.seed);
    const ground = new Array(N).fill('grass'), obj = new Array(N).fill(null);
    const ix = (x, y) => y * w + x, inside = (x, y) => x >= 0 && y >= 0 && x < w && y < h;
    const ri = (a, b) => a + Math.floor(R() * (b - a + 1));
    const ZONE = 7;
    const inZone = y => y < ZONE || y >= h - ZONE;

    const forest = noise(R, w, h, 6), wet = noise(R, w, h, 8), stony = noise(R, w, h, 5);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = ix(x, y), f = forest(x, y), s = stony(x, y);
      if (wet(x, y) > 0.74) ground[i] = 'mud';
      if (f > 0.6) { const r = R(); if (r < 0.34) obj[i] = 'tree'; else if (r < 0.5) obj[i] = 'bush'; }
      else if (s > 0.74) { if (R() < 0.4) obj[i] = 'rock'; }
      else { const r = R(); if (r < 0.016) obj[i] = 'tree'; else if (r < 0.034) obj[i] = 'bush'; else if (r < 0.042) obj[i] = 'rock'; }
    }

    // Река
    const river = R() < 0.65;
    if (river) {
      const a = 1.5 + R() * 2.5, f = 0.12 + R() * 0.12, p = R() * 6, base = h / 2 + (R() - 0.5) * 3;
      for (let x = 0; x < w; x++) {
        const c = Math.round(base + Math.sin(x * f + p) * a);
        for (let y = c - 1; y <= c + 1; y++) if (inside(x, y) && !inZone(y)) { ground[ix(x, y)] = 'water'; obj[ix(x, y)] = null; }
      }
    }

    // Дороги (сами становятся мостами)
    const pave = (x, y) => {
      if (!inside(x, y)) return;
      const i = ix(x, y);
      ground[i] = ground[i] === 'water' || ground[i] === 'bridge' ? 'bridge' : 'road';
      obj[i] = null;
    };
    const nRoads = Math.max(2, Math.round(w / 14));
    for (let k = 0; k < nRoads; k++) {
      let x = Math.floor((k + 0.5) * w / nRoads) + ri(-2, 2);
      for (let y = 0; y < h; y++) {
        const wetHere = ground[ix(Math.min(w - 2, Math.max(0, x)), y)] === 'water';
        if (!wetHere && R() < 0.28) x += R() < 0.5 ? -1 : 1;
        x = Math.max(2, Math.min(w - 4, x));
        pave(x, y); pave(x + 1, y);
      }
    }

    // Постройки
    const boxes = [], want = Math.round(N / 190);
    for (let t = 0; t < want * 14 && boxes.length < want; t++) {
      const bw = ri(5, 8), bh = ri(4, 7), bx = ri(1, w - bw - 2), by = ri(ZONE, h - ZONE - bh);
      if (boxes.some(b => bx < b.x + b.w + 2 && b.x < bx + bw + 2 && by < b.y + b.h + 2 && b.y < by + bh + 2)) continue;
      let bad = false;
      for (let y = by; y < by + bh && !bad; y++) for (let x = bx; x < bx + bw; x++) if (['water', 'bridge', 'road'].includes(ground[ix(x, y)])) { bad = true; break; }
      if (bad) continue;
      boxes.push({ x: bx, y: by, w: bw, h: bh });
      const ruin = R() < 0.45 ? 0.24 : 0.03, rim = [];
      for (let y = by; y < by + bh; y++) for (let x = bx; x < bx + bw; x++) {
        const i = ix(x, y), ex = x === bx || x === bx + bw - 1, ey = y === by || y === by + bh - 1;
        ground[i] = 'floor'; obj[i] = null;
        if (ex || ey) {
          if (!(ex && ey)) rim.push(i);
          if (R() < ruin) ground[i] = 'rubble';
          else obj[i] = !(ex && ey) && R() < 0.3 ? 'window' : 'wall';
        } else if (R() < 0.12) obj[i] = R() < 0.2 ? 'barrel' : 'crate';
      }
      const side = [i => ((i / w) | 0) === by, i => ((i / w) | 0) === by + bh - 1, i => i % w === bx, i => i % w === bx + bw - 1];
      const skip = ri(0, 3);
      side.forEach((f, k) => { if (k === skip) return; const c = rim.filter(f), i = c[ri(0, c.length - 1)]; obj[i] = null; });
    }

    // Россыпь укрытий на открытых местах
    const free = i => !obj[i] && ground[i] !== 'water' && ground[i] !== 'bridge';
    for (let k = 0; k < N / 34; k++) {
      const x = ri(1, w - 3), y = ri(ZONE, h - ZONE - 1), i = ix(x, y);
      if (!free(i) || ground[i] === 'floor') continue;
      const r = R();
      if (r < 0.36) { const n = ri(2, 3), hor = R() < 0.75; for (let j = 0; j < n; j++) { const q = hor ? ix(Math.min(w - 1, x + j), y) : ix(x, Math.min(h - 1, y + j)); if (free(q)) obj[q] = 'sandbag'; } }
      else if (r < 0.68) { obj[i] = 'crate'; if (R() < 0.5 && free(i + 1)) obj[i + 1] = 'crate'; }
      else if (r < 0.84) obj[i] = 'statue';
      else obj[i] = 'barrel';
    }

    if (o.mirror) for (let i = 0; i < N >> 1; i++) { ground[N - 1 - i] = ground[i]; obj[N - 1 - i] = obj[i]; }

    // Зоны развёртывания
    const x0 = Math.floor(w / 2) - 7;
    const spots = [];
    for (let k = 0; k < 8; k++) {
      const x = x0 + k * 2;
      spots.push({ side: 1, type: D.BACK_ROW[k], x, y: 2 }, { side: 1, type: 'P', x, y: 5 });
      spots.push({ side: 0, type: D.BACK_ROW[k], x, y: h - 3 }, { side: 0, type: 'P', x, y: h - 6 });
    }
    for (let y = 0; y < h; y++) if (inZone(y)) for (let x = 0; x < w; x++) {
      const i = ix(x, y), edge = y < 2 || y > h - 3, mid = x >= x0 - 1 && x <= x0 + 15;
      if (ground[i] === 'water') ground[i] = 'grass';
      if (obj[i] && obj[i] !== 'bush' && (edge || mid)) obj[i] = null;
    }
    for (const s of spots) {
      const fwd = s.side ? 1 : -1, i = ix(s.x, s.y + fwd);
      if (s.type === 'K') for (let d = -1; d <= 1; d++) obj[i + d] = 'wall'; // королевский бункер
      else if (R() < (s.type === 'P' ? 0.6 : 0.3)) obj[i] = R() < 0.6 ? 'sandbag' : 'crate';
    }
    for (const s of spots) { const i = ix(s.x, s.y); obj[i] = null; if (ground[i] === 'mud') ground[i] = 'grass'; }

    // Гарантия связности: пробиваем несколько проходов
    const blocked = i => ground[i] === 'water' || (obj[i] && D.OBJ[obj[i]].block);
    for (const tx of [0.5, 0.15, 0.85]) {
      const start = ix(x0 + 8, h - 3), goal = ix(Math.floor(w * tx), 1);
      const f = flood(w, h, start, 1 << 28, (a, b, d) => (d ? 3 : 2) * (blocked(b) ? 9 : 1));
      for (let i = goal; i >= 0; i = f.prev[i]) {
        if (blocked(i)) { obj[i] = null; if (ground[i] === 'water') ground[i] = 'bridge'; }
        const p = f.prev[i];
        if (p >= 0) { // не протискиваемся между двумя углами
          const a = ix(p % w, (i / w) | 0), b = ix(i % w, (p / w) | 0);
          if (a !== i && b !== i && blocked(a) && blocked(b)) { obj[a] = null; if (ground[a] === 'water') ground[a] = 'bridge'; }
        }
      }
    }

    const hp = obj.map(t => (t ? D.OBJ[t].hp : 0));
    return { w, h, ground, obj, hp, spots, seed: o.seed, river, boxes };
  }

  const api = { generate, flood, rng, noise };
  if (typeof module !== 'undefined') module.exports = api;
  root.CDMap = api;
})(typeof window !== 'undefined' ? window : globalThis);
