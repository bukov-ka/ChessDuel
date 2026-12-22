// Процедурная графика: силуэты фигур, спрайты местности, фактура земли.
(function (root) {
  'use strict';
  const T = 48; // размер клетки в мировых единицах
  const SHAPES = {
    P: 'M50 12a15 15 0 0 1 10 26l8 6v5H61c1 14 6 22 14 30v9H25v-9c8-8 13-16 14-30H32v-5l8-6A15 15 0 0 1 50 12Z',
    R: 'M24 14h12v9h8v-9h12v9h8v-9h12v22l-9 8 3 28 9 7v9H21v-9l9-7 3-28-9-8Z',
    B: 'M50 4a6 6 0 0 1 4 10.500c10 8 17 18 17 28 0 8-5 13-11 16 1 9 5 14 15 20v9.500H25V78.500c10-6 14-11 15-20-6-3-11-8-11-16 0-10 7-20 17-28A6 6 0 0 1 50 4Z',
    N: 'M28 88v-9c2-15 15-21 17-33-6 1-10 5-15 9-3 2-9 1-12-3-2-4-1-7 2-10 6-7 8-13 13-19l-1-14 11 8c19-2 33 12 35 32 1 14-4 20-2 30v9Z',
    Q: 'M27 88v-9l6-8-5-17L13 27l18 13 3-25 11 22 5-28 5 28 11-22 3 25 18-13-15 27-5 17 6 8v9Z',
    K: 'M46 3h8v7h7v8h-7v8c13-4 29 0 29 15 0 12-9 17-12 28l5 10v9H24v-9l5-10c-3-11-12-16-12-28 0-15 16-19 29-15v-8h-7v-8h7Z',
  };
  const paths = {};
  for (const k in SHAPES) paths[k] = new Path2D(SHAPES[k]);
  const SIDE = [
    { fill: '#f4ecd8', edge: '#4a4030', ring: '#4f9bd0', disc: '#24465c', name: 'White' },
    { fill: '#2a2624', edge: '#f0a088', ring: '#dd4f33', disc: '#7a2a1c', name: 'Black' },
  ];

  // Силуэт фигуры в квадрате size с центром (cx, cy)
  function piece(c, type, side, cx, cy, size) {
    const s = SIDE[side], k = size / 100;
    c.save();
    c.translate(cx - size / 2, cy - size / 2); c.scale(k, k);
    c.lineJoin = 'round'; c.lineWidth = 6; c.strokeStyle = s.edge; c.stroke(paths[type]);
    c.fillStyle = s.fill; c.fill(paths[type]);
    c.lineWidth = 3.5; c.strokeStyle = s.edge; c.globalAlpha = 0.75; c.beginPath();
    if (type === 'B') { c.moveTo(56, 22); c.lineTo(46, 40); }
    if (type === 'N') { c.moveTo(38, 32); c.lineTo(41, 33); }
    if (type === 'R') { c.moveTo(34, 43); c.lineTo(66, 43); }
    c.moveTo(31, 78); c.lineTo(69, 78);
    c.stroke();
    c.restore();
  }

  const BIOMES = {
    meadow: { name: 'Meadow', grass: ['#6f8a4c', '#647f45', '#7b9355'], road: '#b19a6d', mud: '#66603d', water: ['#3f7486', '#569099'], tree: ['#3c6135', '#4d7840', '#6a9450'], bush: '#5b8542', rock: ['#7f8178', '#a3a498'], speck: '#8ba463', mini: '#6f8a4c' },
    desert: { name: 'Desert', grass: ['#c9a873', '#c09d67', '#d2b27f'], road: '#a48255', mud: '#a8834e', water: ['#3e8286', '#5da39c'], tree: ['#52703f', '#6a874a', '#8ea35b'], bush: '#98934f', rock: ['#a1704d', '#c4936a'], speck: '#b18f5b', mini: '#c9a873' },
    winter: { name: 'Winter', grass: ['#d3dcdf', '#c7d2d7', '#dde5e6'], road: '#a39d92', mud: '#a9b6bb', water: ['#587f98', '#7ba0b4'], tree: ['#2f5350', '#44706a', '#e4ecee'], bush: '#8fa5a0', rock: ['#747f88', '#cdd6da'], speck: '#b9c6cc', mini: '#d3dcdf' },
  };

  const hash = (x, y, k) => { let h = (x * 374761393 + y * 668265263 + (k || 0) * 982451653) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

  function groundTile(c, map, B, x, y) {
    const g = map.ground[y * map.w + x], X = x * T, Y = y * T, at = (a, b) => (a < 0 || b < 0 || a >= map.w || b >= map.h ? g : map.ground[b * map.w + a]);
    c.save(); c.beginPath(); c.rect(X, Y, T, T); c.clip();
    c.fillStyle = B.grass[(hash(x >> 1, y >> 1, 1) * 3) | 0]; c.fillRect(X, Y, T, T);
    for (let k = 0; k < 5; k++) { c.fillStyle = B.speck; c.globalAlpha = 0.6; c.fillRect(X + hash(x, y, k + 2) * T, Y + hash(x, y, k + 9) * T, 2, 5); }
    c.globalAlpha = 1;
    // дорога, топь и вода сливаются со своими соседями скруглёнными пятнами
    const blob = (kinds, r, color) => {
      c.fillStyle = color; c.beginPath();
      for (let b = y - 1; b <= y + 1; b++) for (let a = x - 1; a <= x + 1; a++) if (kinds.includes(at(a, b)) && a >= 0 && b >= 0 && a < map.w && b < map.h) {
        const cx = a * T + T / 2, cy = b * T + T / 2; c.moveTo(cx + r, cy); c.arc(cx, cy, r, 0, 7);
        for (const [p, q] of [[1, 0], [0, 1], [1, 1], [-1, 1]]) if (kinds.includes(at(a + p, b + q)) && a + p >= 0 && a + p < map.w && b + q < map.h) {
          const ex = cx + p * T, ey = cy + q * T, l = Math.hypot(p, q), nx = -q / l * r, ny = p / l * r;
          c.moveTo(cx + nx, cy + ny); c.lineTo(cx - nx, cy - ny); c.lineTo(ex - nx, ey - ny); c.lineTo(ex + nx, ey + ny); c.closePath();
        }
      }
      c.fill('nonzero');
    };
    blob(['mud'], 27, B.mud);
    blob(['road', 'bridge'], 25, B.road);
    blob(['water', 'bridge'], 32, B.mud); blob(['water', 'bridge'], 28, B.water[0]);
    if (g === 'water') { c.strokeStyle = B.water[1]; c.lineWidth = 2; const o = hash(x, y, 4) * 20; c.beginPath(); c.moveTo(X + 6 + o, Y + 14); c.quadraticCurveTo(X + 13 + o, Y + 9, X + 20 + o, Y + 14); c.moveTo(X + 22 - o / 2, Y + 35); c.quadraticCurveTo(X + 29 - o / 2, Y + 30, X + 36 - o / 2, Y + 35); c.stroke(); }
    if (g === 'mud') { c.fillStyle = 'rgba(0,0,0,.13)'; for (let k = 0; k < 3; k++) { c.beginPath(); c.ellipse(X + hash(x, y, k) * T, Y + hash(x, y, k + 5) * T, 8, 4, 0, 0, 7); c.fill(); } }
    if (g === 'bridge') { c.fillStyle = '#7d5f3d'; c.fillRect(X, Y, T, T); c.fillStyle = '#9b7a50'; for (let k = 0; k < 4; k++) c.fillRect(X, Y + k * 12 + 1, T, 10); }
    if (g === 'floor' || g === 'rubble') {
      if (g === 'floor') { c.fillStyle = '#9a8f7e'; c.fillRect(X, Y, T, T); c.fillStyle = '#a89d8b'; c.fillRect(X + 1, Y + 1, 22, 22); c.fillRect(X + 25, Y + 25, 22, 22); }
      else for (let k = 0; k < 13; k++) { const s = 4 + hash(x, y, k) * 9; c.fillStyle = ['#6d675d', '#8f887a', '#544f47'][k % 3]; c.save(); c.translate(X + hash(x, y, k + 20) * T, Y + hash(x, y, k + 40) * T); c.rotate(k); c.fillRect(-s / 2, -s / 2, s, s * 0.7); c.restore(); }
    }
    if ((x + y) % 2) { c.fillStyle = 'rgba(20,24,14,.085)'; c.fillRect(X, Y, T, T); } // намёк на шахматную доску
    c.restore();
  }

  const S = 2, PAD = 14, cache = new Map();
  function sprite(kind, v, B, biome) {
    const key = kind + v + biome;
    if (cache.has(key)) return cache.get(key);
    const cv = document.createElement('canvas'); cv.width = cv.height = (T + PAD * 2) * S;
    const c = cv.getContext('2d'); c.scale(S, S); c.translate(PAD, PAD);
    const r = k => hash(v + 3, k, 77), m = T / 2;
    const shadow = (w, h, y) => { c.fillStyle = 'rgba(15,20,12,.32)'; c.beginPath(); c.ellipse(m + 4, y, w, h, 0, 0, 7); c.fill(); };
    const box = (x, y, w, h, z, top, front, edge) => { c.fillStyle = front; c.fillRect(x, y, w, h); c.fillStyle = top; c.fillRect(x, y, w, h - z); c.strokeStyle = edge; c.lineWidth = 1.5; c.strokeRect(x, y, w, h); };
    if (kind === 'tree') {
      shadow(23, 17, 32);
      if (biome === 'winter') {
        for (let k = 0; k < 4; k++) { const w = 25 - k * 5.500, y = 38 - k * 11; c.fillStyle = B.tree[k % 2]; c.beginPath(); c.moveTo(m - w, y); c.lineTo(m, y - 22); c.lineTo(m + w, y); c.closePath(); c.fill(); c.fillStyle = B.tree[2]; c.beginPath(); c.moveTo(m - w * 0.45, y - 12); c.lineTo(m, y - 22); c.lineTo(m + w * 0.45, y - 12); c.lineTo(m, y - 8); c.closePath(); c.fill(); }
      } else for (let l = 0; l < 3; l++) { c.fillStyle = B.tree[l]; for (let k = 0; k < 7; k++) { const a = k / 7 * 6.28 + v, d = (14 - l * 4.500) * (0.8 + r(k) * 0.35); c.beginPath(); c.arc(m - l * 2 + Math.cos(a) * d, m - 3 - l * 3 + Math.sin(a) * d, 11 - l * 3 + r(k + 8) * 2, 0, 7); c.fill(); } }
    } else if (kind === 'bush') {
      shadow(17, 9, 32);
      for (let k = 0; k < 7; k++) { c.fillStyle = k % 2 ? B.bush : B.tree[1]; c.beginPath(); c.arc(9 + r(k) * 30, 16 + r(k + 9) * 17, 5 + r(k + 5) * 4, 0, 7); c.fill(); }
    } else if (kind === 'rock') {
      shadow(25, 14, 36);
      const pts = []; for (let k = 0; k < 8; k++) { const a = k / 8 * 6.28, d = 20 + r(k) * 6; pts.push([m + Math.cos(a) * d, m + Math.sin(a) * d * 0.9]); }
      const poly = (f, dx, dy, s) => { c.fillStyle = f; c.beginPath(); pts.forEach(([x, y]) => c.lineTo(m + (x - m) * s + dx, m + (y - m) * s + dy)); c.closePath(); c.fill(); };
      poly('#3f403b', 0, 2, 1.06); poly(B.rock[0], 0, 0, 1); poly(B.rock[1], -3, -5, 0.68);
      c.strokeStyle = 'rgba(0,0,0,.3)'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(m + 4, m - 6); c.lineTo(m + 10, m + 5); c.lineTo(m + 6, m + 15); c.stroke();
    } else if (kind === 'statue') {
      shadow(24, 12, 38);
      box(4, 30, 40, 14, 5, '#a8a596', '#6f6c61', '#3d3b35');
      c.save(); c.translate(m, m - 5); c.rotate((r(1) - 0.5) * 0.5); c.scale(0.5, 0.5); c.translate(-50, -50);
      const p = paths['PRNB'[v % 4]]; c.lineWidth = 6; c.strokeStyle = '#3d3b35'; c.stroke(p); c.fillStyle = '#bdb9a8'; c.fill(p); c.restore();
      c.fillStyle = B.bush; c.globalAlpha = 0.8; c.beginPath(); c.arc(9, 40, 5, 0, 7); c.arc(16, 43, 4, 0, 7); c.fill();
    } else if (kind === 'wall') {
      c.fillStyle = 'rgba(15,20,12,.3)'; c.fillRect(4, 6, T, T);
      box(0, -8, T, T + 8, 15, '#c0ad93', '#80694f', '#443728');
      c.strokeStyle = 'rgba(60,45,30,.4)'; c.lineWidth = 1; c.beginPath(); for (let k = 0; k < 3; k++) { c.moveTo(0, -8 + 14 * (k + 1)); c.lineTo(T, -8 + 14 * (k + 1)); c.moveTo(12 + (k % 2) * 16, -8 + 14 * k); c.lineTo(12 + (k % 2) * 16, 6 + 14 * k); } c.stroke();
    } else if (kind === 'window') {
      box(0, 5, T, T - 10, 9, '#a8957c', '#6e5a44', '#443728'); c.fillStyle = '#8fc4d4'; c.fillRect(6, 13, T - 12, 12); c.fillStyle = '#d8f0f2'; c.fillRect(9, 15, 9, 4); c.strokeStyle = '#443728'; c.strokeRect(6, 13, T - 12, 12);
    } else if (kind === 'crate') {
      shadow(22, 9, 42); box(5, 3, 38, 40, 10, '#b38a51', '#7a5a30', '#40301a'); c.strokeStyle = '#7a5a30'; c.lineWidth = 3; c.beginPath(); c.moveTo(8, 6); c.lineTo(40, 30); if (v % 2) { c.moveTo(40, 6); c.lineTo(8, 30); } c.stroke();
    } else if (kind === 'sandbag') {
      shadow(24, 9, 38);
      for (const [x, y] of [[9, 32], [24, 33], [39, 32], [16, 23], [32, 23], [24, 14]]) { c.fillStyle = '#c4b082'; c.strokeStyle = '#6b5c3b'; c.lineWidth = 1.5; c.beginPath(); c.ellipse(x, y, 9.500, 6.500, 0, 0, 7); c.fill(); c.stroke(); }
    } else if (kind === 'barrel') {
      shadow(16, 8, 40); c.fillStyle = '#a8351f'; c.strokeStyle = '#3e130b'; c.lineWidth = 1.5; c.beginPath(); c.ellipse(m, 38, 14, 6, 0, 0, 7); c.fill(); c.stroke(); c.fillRect(10, 12, 28, 26); c.beginPath(); c.moveTo(10, 12); c.lineTo(10, 38); c.moveTo(38, 12); c.lineTo(38, 38); c.stroke();
      c.fillStyle = '#d2553a'; c.beginPath(); c.ellipse(m, 12, 14, 6, 0, 0, 7); c.fill(); c.stroke(); c.fillStyle = '#f2c84b'; c.beginPath(); c.moveTo(m, 20); c.lineTo(m + 8, 33); c.lineTo(m - 8, 33); c.closePath(); c.fill();
    }
    cache.set(key, cv);
    return cv;
  }
  function drawObj(c, kind, x, y, B, biome) {
    c.drawImage(sprite(kind, (hash(x, y, 5) * 4) | 0, B, biome), x * T - PAD, y * T - PAD, T + PAD * 2, T + PAD * 2);
  }

  root.CDArt = { T, SIDE, BIOMES, piece, groundTile, drawObj, hash };
})(window);
