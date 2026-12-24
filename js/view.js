// Камера, отрисовка поля, миникарта, эффекты.
(function (root) {
  'use strict';
  const { T, SIDE, BIOMES, piece, groundTile, drawObj } = root.CDArt;
  const { OBJ } = root.CDData, { t } = root.CDI18n;

  class View {
    constructor(cv, mini) {
      this.cv = cv; this.c = cv.getContext('2d'); this.mini = mini; this.mc = mini.getContext('2d');
      this.cam = { x: 0, y: 0, z: 1 }; this.goal = null; this.parts = []; this.floats = []; this.shots = []; this.shake = 0; this.S = null; this.time = 0;
      this.resize(); addEventListener('resize', () => this.resize());
    }
    resize() {
      this.dpr = Math.min(2, devicePixelRatio || 1); this.W = innerWidth; this.H = innerHeight;
      this.cv.width = this.W * this.dpr; this.cv.height = this.H * this.dpr; this.clamp();
    }
    load(G, biome) {
      this.G = G; this.biome = biome; this.B = BIOMES[biome];
      this.ground = document.createElement('canvas'); this.ground.width = G.w * T; this.ground.height = G.h * T;
      this.gc = this.ground.getContext('2d');
      for (let y = 0; y < G.h; y++) for (let x = 0; x < G.w; x++) groundTile(this.gc, G.map, this.B, x, y);
      this.fogCv = document.createElement('canvas'); this.fogCv.width = G.w; this.fogCv.height = G.h;
      this.fog = new Float32Array(G.N).fill(0.5); this.fogImg = new ImageData(G.w, G.h);
      this.miniBase = document.createElement('canvas'); this.miniBase.width = G.w; this.miniBase.height = G.h; this.paintMini();
      this.mini.width = 428; this.mini.height = Math.round(428 * G.h / G.w); this.mini.style.height = 'auto';
      this.parts = []; this.floats = []; this.shots = [];
      const k = G.king(0); this.cam.z = Math.max(0.6, Math.min(1.1, this.W / 1300)); this.center(k.x, k.y - 4);
    }
    paintMini() {
      const { G, B } = this, c = this.miniBase.getContext('2d');
      const col = { grass: B.mini, road: B.road, floor: '#a39885', mud: B.mud, rubble: '#7a7468', bridge: '#8c6c45', water: B.water[0] };
      for (let j = 0; j < G.N; j++) {
        const o = G.map.obj[j];
        c.fillStyle = !o ? col[G.map.ground[j]] : o === 'tree' || o === 'bush' ? B.tree[1] : o === 'rock' || o === 'statue' ? '#5d5e58' : o === 'wall' || o === 'window' ? '#4f3f2d' : o === 'barrel' ? '#c2452b' : '#7a5a30';
        c.fillRect(j % G.w, (j / G.w) | 0, 1, 1);
      }
    }
    dirty(x, y) { groundTile(this.gc, this.G.map, this.B, x, y); this.paintMini(); }

    // ---- камера
    clamp() {
      if (!this.G) return;
      const { cam } = this, vw = this.W / cam.z, vh = this.H / cam.z, mw = this.G.w * T, mh = this.G.h * T, p = this.inset(), z = cam.z;
      // запас по краям — чтобы крайние клетки можно было вывести из-под панелей
      const f = (v, view, size, a, b) => (view > size + (a + b) / z ? (size - view + (b - a) / z) / 2 : Math.max(-a / z, Math.min(size - view + b / z, v)));
      cam.x = f(cam.x, vw, mw, p.l + 30, p.r + 30); cam.y = f(cam.y, vh, mh, p.t + 30, p.b + 30);
    }
    // Поля экрана, занятые панелями
    inset() {
      const p = { ...(this.pads || { l: 90, t: 110, r: 250, b: 170 }) }, k = (this.H - 160) / (p.t + p.b);
      if (k < 1) { p.t *= k; p.b *= k; } // низкий экран: оставляем хоть полосу поля
      return p;
    }
    inZone(x, y) { const [sx, sy] = this.screen(x, y), p = this.inset(); return sx >= p.l && sy >= p.t && sx <= this.W - p.r && sy <= this.H - p.b; }
    // Поместятся ли обе точки в свободную зону при текущем масштабе
    fits(ax, ay, bx, by) { const p = this.inset(), k = T * this.cam.z; return Math.abs(ax - bx) * k <= this.W - p.l - p.r - 20 && Math.abs(ay - by) * k <= this.H - p.t - p.b - 20; }
    // Положение камеры, при котором точка стоит посреди свободной зоны
    focus(x, y) { const p = this.inset(), z = this.cam.z; return { x: (x + 0.5) * T - (p.l + this.W - p.r) / 2 / z, y: (y + 0.5) * T - (p.t + this.H - p.b) / 2 / z }; }
    center(x, y) { this.goal = null; this.cam.x = (x + 0.5) * T - this.W / 2 / this.cam.z; this.cam.y = (y + 0.5) * T - this.H / 2 / this.cam.z; this.clamp(); }
    glide(x, y) { this.goal = { x: (x + 0.5) * T, y: (y + 0.5) * T }; }
    // Подвести камеру, если точка вне удобной зоны
    keep(x, y) {
      if (this.inZone(x, y)) return false;
      this.glide(x, y); return true;
    }
    pan(dx, dy) { this.goal = null; this.cam.x += dx / this.cam.z; this.cam.y += dy / this.cam.z; this.clamp(); }
    zoom(k, sx, sy) {
      const c = this.cam, z = Math.max(0.32, Math.min(2.2, c.z * k)), wx = c.x + sx / c.z, wy = c.y + sy / c.z;
      this.goal = null; c.z = z; c.x = wx - sx / z; c.y = wy - sy / z; this.clamp();
    }
    tile(sx, sy) { const x = Math.floor((this.cam.x + sx / this.cam.z) / T), y = Math.floor((this.cam.y + sy / this.cam.z) / T); return this.G && this.G.inside(x, y) ? { x, y } : null; }
    screen(x, y) { return [((x + 0.5) * T - this.cam.x) * this.cam.z, ((y + 0.5) * T - this.cam.y) * this.cam.z]; }

    // ---- эффекты
    float(x, y, text, color, big) { this.floats.push({ x, y, text, color, big, t: 0 }); }
    burst(x, y, n, colors, sp) { for (let k = 0; k < n; k++) { const a = Math.random() * 6.28, v = (0.3 + Math.random()) * sp; this.parts.push({ x: (x + 0.5) * T, y: (y + 0.5) * T, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: 2 + Math.random() * 4, t: 0, life: 0.35 + Math.random() * 0.5, color: colors[k % colors.length] }); } }

    canSee(u) { return !this.S || this.S.viewer < 0 || this.G.visible(this.S.viewer, u); }

    frame(dt) {
      const { c, G, cam, S } = this;
      if (!G) return;
      this.time += dt; this.dt = dt;
      if (this.goal) {
        const gx = this.goal.x - this.W / 2 / cam.z, gy = this.goal.y - this.H / 2 / cam.z, k = 1 - Math.exp(-dt * 9), ox = cam.x, oy = cam.y;
        cam.x += (gx - cam.x) * k; cam.y += (gy - cam.y) * k; this.clamp();
        if (Math.hypot(cam.x - ox, cam.y - oy) < 0.4) this.goal = null;
      }
      this.shake = Math.max(0, this.shake - dt * 22);
      const jx = (Math.random() - 0.5) * this.shake, jy = (Math.random() - 0.5) * this.shake, z = cam.z * this.dpr;
      c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#17201d'; c.fillRect(0, 0, this.cv.width, this.cv.height);
      c.setTransform(z, 0, 0, z, (-cam.x + jx) * z, (-cam.y + jy) * z);
      c.drawImage(this.ground, 0, 0);
      const x0 = Math.max(0, Math.floor(cam.x / T) - 1), y0 = Math.max(0, Math.floor(cam.y / T) - 1), x1 = Math.min(G.w - 1, Math.ceil((cam.x + this.W / cam.z) / T) + 1), y1 = Math.min(G.h - 1, Math.ceil((cam.y + this.H / cam.z) / T) + 1);

      // линии превращения
      for (const [y, col] of [[0, SIDE[0].ring], [G.h - 1, SIDE[1].ring]]) { c.fillStyle = col; c.globalAlpha = 0.28; c.fillRect(0, y * T, G.w * T, T); c.globalAlpha = 0.6; c.fillStyle = '#fff'; c.font = '600 20px Bahnschrift, Segoe UI, sans-serif'; c.textAlign = 'center'; for (let x = 4; x < G.w; x += 12) c.fillText(y ? t('Black pawns promote here') : t('White pawns promote here'), x * T, y * T + 31); c.globalAlpha = 1; }
      this.drawReach(x0, y0, x1, y1);

      const rows = new Map();
      for (const u of G.units) if (u.alive && this.canSee(u)) { const r = u.air ? 9999 : Math.round(u.ry); (rows.get(r) || rows.set(r, []).get(r)).push(u); }
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) { const o = G.map.obj[y * G.w + x]; if (o) drawObj(c, o, x, y, this.B, this.biome); }
        for (const u of rows.get(y) || []) this.drawUnit(u);
      }
      this.drawFog(dt);
      if (S && S.viewer >= 0) this.drawGhosts(S.viewer);
      for (const u of rows.get(9999) || []) this.drawUnit(u);
      this.drawHints();
      this.drawFx(dt);
      this.drawMini();
    }

    drawReach(x0, y0, x1, y1) {
      const { c, G, S } = this;
      if (!S || !S.reach || S.busy) return;
      const r = S.range || S.reach.cost, keep = S.sel.tu - S.shotCost;
      const zone = (lim, fill, line) => {
        const ok = (x, y) => G.inside(x, y) && r[y * G.w + x] >= 0 && r[y * G.w + x] <= lim;
        c.fillStyle = fill; c.strokeStyle = line; c.lineWidth = 2.5; c.beginPath();
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (ok(x, y)) {
          const X = x * T, Y = y * T; c.fillRect(X, Y, T, T);
          if (!ok(x, y - 1)) { c.moveTo(X, Y); c.lineTo(X + T, Y); } if (!ok(x, y + 1)) { c.moveTo(X, Y + T); c.lineTo(X + T, Y + T); }
          if (!ok(x - 1, y)) { c.moveTo(X, Y); c.lineTo(X, Y + T); } if (!ok(x + 1, y)) { c.moveTo(X + T, Y); c.lineTo(X + T, Y + T); }
        }
        c.stroke();
      };
      if (S.range) return zone(1, 'rgba(255,120,60,.13)', 'rgba(255,150,90,.9)');
      zone(S.sel.tu, 'rgba(240,190,70,.13)', 'rgba(240,196,90,.9)');
      if (keep >= 0) zone(keep, 'rgba(80,170,230,.2)', 'rgba(130,205,250,.95)');
    }

    drawUnit(u) {
      const { c, S } = this, X = (u.rx + 0.5) * T, Y = (u.ry + 0.5) * T, s = SIDE[u.side], lift = (u.air || 0) * 34, sel = S && S.sel === u;
      c.fillStyle = 'rgba(10,14,8,.4)'; c.beginPath(); c.ellipse(X + 2, Y + 14, 19, 9, 0, 0, 7); c.fill();
      if (sel) { c.strokeStyle = '#ffd772'; c.lineWidth = 3; c.setLineDash([9, 6]); c.lineDashOffset = -this.time * 22; c.beginPath(); c.arc(X, Y, 25, 0, 7); c.stroke(); c.setLineDash([]); }
      c.save(); c.translate(X, Y - lift);
      c.fillStyle = s.disc; c.strokeStyle = s.ring; c.lineWidth = 3; c.beginPath(); c.arc(0, 0, 20, 0, 7); c.fill(); c.stroke();
      // оружие смотрит туда, куда смотрит фигура
      const L = { P: [15, 4], N: [11, 6], B: [22, 3], R: [16, 8], Q: [17, 5], K: [9, 4] }[u.type];
      c.save(); c.rotate(u.face); c.fillStyle = '#1c1f1d'; c.strokeStyle = s.ring; c.lineWidth = 1; c.fillRect(14, -L[1] / 2, L[0], L[1]); c.strokeRect(14, -L[1] / 2, L[0], L[1]); c.restore();
      piece(c, u.type, u.side, 0, -5, 40);
      if (u.flash > 0) { c.globalAlpha = Math.min(1, u.flash); c.fillStyle = '#fff'; c.beginPath(); c.arc(0, 0, 21, 0, 7); c.fill(); c.globalAlpha = 1; u.flash -= this.dt * 5.4; }
      const w = 36, h = u.hp / u.maxHp;
      c.fillStyle = '#101512'; c.fillRect(-w / 2 - 1, 17, w + 2, 6); c.fillStyle = h > 0.6 ? '#8fc65a' : h > 0.3 ? '#e8b23e' : '#ea5236'; c.fillRect(-w / 2, 18, w * h, 4);
      if (u.ow) { c.fillStyle = '#ffd772'; c.strokeStyle = '#1c1f1d'; c.lineWidth = 2; c.beginPath(); c.moveTo(9, -20); c.quadraticCurveTo(18, -29, 27, -20); c.quadraticCurveTo(18, -11, 9, -20); c.fill(); c.stroke(); c.fillStyle = '#1c1f1d'; c.beginPath(); c.arc(18, -20, 3, 0, 7); c.fill(); }
      c.restore();
    }

    drawFog(dt) {
      const { c, G, S } = this, v = S ? S.viewer : -1, d = this.fogImg.data, k = Math.min(1, dt * 7);
      for (let j = 0; j < G.N; j++) {
        const want = v === -2 ? 1 : v < 0 || G.seen[v][j] ? 0 : 0.5;
        this.fog[j] += (want - this.fog[j]) * k;
        d[j * 4] = 14; d[j * 4 + 1] = 20; d[j * 4 + 2] = 26; d[j * 4 + 3] = this.fog[j] * 255;
      }
      this.fogCv.getContext('2d').putImageData(this.fogImg, 0, 0);
      c.imageSmoothingEnabled = true; c.drawImage(this.fogCv, 0, 0, G.w * T, G.h * T);
    }
    drawGhosts(v) {
      const { c, G } = this;
      for (const m of G.mem[v].values()) {
        if (!m.u.alive || G.vis[v].has(m.u)) continue;
        const X = (m.x + 0.5) * T, Y = (m.y + 0.5) * T;
        c.globalAlpha = 0.45; piece(c, m.u.type, m.u.side, X, Y - 4, 36); c.globalAlpha = 0.9;
        c.fillStyle = '#ffd0c2'; c.font = '700 15px Segoe UI, sans-serif'; c.textAlign = 'center'; c.fillText('?', X + 16, Y - 10); c.globalAlpha = 1;
      }
    }

    chip(x, y, text, bg, fg) {
      const { c } = this, k = 1 / Math.min(1.15, Math.max(0.55, this.cam.z)); // подписи читаемы на любом масштабе
      c.save(); c.translate(x, y); c.scale(k, k); c.font = '700 13px Segoe UI, sans-serif'; c.textAlign = 'center';
      const w = c.measureText(text).width + 10; c.fillStyle = bg; c.beginPath(); c.roundRect(-w / 2, -10, w, 18, 4); c.fill(); c.fillStyle = fg; c.fillText(text, 0, 4); c.restore();
    }
    drawHints() {
      const { c, G, S } = this;
      if (!S) return;
      if (S.viewer >= 0 && G.winner === null) for (const e of S.check || []) {
        const k = G.king(S.viewer); if (!e.alive || !k.alive) continue;
        c.strokeStyle = 'rgba(255,90,60,.75)'; c.lineWidth = 2.5; c.setLineDash([4, 9]); c.lineDashOffset = -this.time * 30; c.beginPath(); c.moveTo((e.rx + 0.5) * T, (e.ry + 0.5) * T); c.lineTo((k.rx + 0.5) * T, (k.ry + 0.5) * T); c.stroke(); c.setLineDash([]);
      }
      const h = S.hover;
      if (h && !S.busy) { c.strokeStyle = 'rgba(255,255,255,.75)'; c.lineWidth = 2; c.strokeRect(h.x * T + 1, h.y * T + 1, T - 2, T - 2); }
      if (!S.sel || S.busy) return;
      const from = S.path && S.path.length ? { x: S.path[S.path.length - 1] % G.w, y: (S.path[S.path.length - 1] / G.w) | 0 } : S.sel;
      // линии силы из точки, где фигура окажется
      const l = S.sel.p.line;
      if (l) {
        c.strokeStyle = 'rgba(255,215,114,.38)'; c.lineWidth = 3; c.beginPath();
        const dirs = [...(l !== 'diag' ? [[1, 0], [-1, 0], [0, 1], [0, -1]] : []), ...(l !== 'ortho' ? [[1, 1], [-1, 1], [1, -1], [-1, -1]] : [])];
        for (const [dx, dy] of dirs) {
          let x = from.x, y = from.y, n = 0;
          while (n < 20 && G.inside(x + dx, y + dy) && !(G.map.obj[G.i(x + dx, y + dy)] && OBJ[G.map.obj[G.i(x + dx, y + dy)]].opacity >= 9)) { x += dx; y += dy; n++; }
          if (n) { c.moveTo((from.x + 0.5) * T, (from.y + 0.5) * T); c.lineTo((x + 0.5) * T, (y + 0.5) * T); }
        }
        c.stroke();
      }
      // щиты укрытий: у конечной клетки пути или у самой фигуры
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const o = G.objAt(from.x + dx, from.y + dy), cv = o ? OBJ[o].cover : 0; if (!cv) continue;
        const X = (from.x + 0.5 + dx * 0.42) * T, Y = (from.y + 0.5 + dy * 0.42) * T;
        c.fillStyle = cv === 2 ? '#7fd0ff' : '#ffd772'; c.strokeStyle = '#14201c'; c.lineWidth = 2; c.beginPath(); c.moveTo(X - 7, Y - 7); c.lineTo(X + 7, Y - 7); c.lineTo(X + 7, Y + 1); c.quadraticCurveTo(X + 5, Y + 7, X, Y + 9); c.quadraticCurveTo(X - 5, Y + 7, X - 7, Y + 1); c.closePath(); c.fill(); c.stroke();
      }
      if (S.path && S.path.length) {
        let px = S.sel.x, py = S.sel.y;
        c.lineCap = 'round'; c.lineJoin = 'round';
        for (const [w, col] of [[7, 'rgba(20,24,20,.7)'], [3.5, '#fff3cf']]) {
          c.strokeStyle = col; c.lineWidth = w; c.beginPath(); px = S.sel.x; py = S.sel.y; c.moveTo((px + 0.5) * T, (py + 0.5) * T);
          for (const j of S.path) { const x = j % G.w, y = (j / G.w) | 0, X = (x + 0.5) * T, Y = (y + 0.5) * T; if (Math.max(Math.abs(x - px), Math.abs(y - py)) > 1) c.quadraticCurveTo((px + x + 1) / 2 * T, (py + y + 1) / 2 * T - 34, X, Y); else c.lineTo(X, Y); px = x; py = y; }
          c.stroke();
        }
        const cost = S.reach.cost[S.path[S.path.length - 1]];
        this.chip((from.x + 0.5) * T, from.y * T - 8, t('−{0} AP, {1} left', cost, S.sel.tu - cost), '#14201c', '#fff3cf');
      }
      const blast = (S.ask && S.ask.blast) || S.blast;
      if (S.ask) { c.strokeStyle = '#ffd772'; c.lineWidth = 4; c.strokeRect(S.ask.x * T, S.ask.y * T, T, T); }
      if (blast) {
        const { x, y, r, p } = blast; c.fillStyle = 'rgba(255,110,50,.3)'; c.strokeStyle = '#ff9a5a'; c.lineWidth = 2;
        for (let b = Math.ceil(y - r); b <= y + r; b++) for (let a = Math.ceil(x - r); a <= x + r; a++) if (Math.hypot(a - x, b - y) <= r) { c.fillRect(a * T, b * T, T, T); c.strokeRect(a * T, b * T, T, T); }
        for (const u of G.units) if (u.alive && u.side === S.sel.side && Math.hypot(u.x - x, u.y - y) <= r) { c.fillStyle = 'rgba(70,160,255,.55)'; c.fillRect(u.x * T, u.y * T, T, T); this.chip((u.x + 0.5) * T, (u.y + 1) * T, t('Own piece!'), '#1f5f9a', '#fff'); }
        this.chip((x + 0.5) * T, y * T - 8, p ? t('Accuracy {0}%', p) : t('Out of reach'), p ? '#8a3514' : '#444', '#fff');
      }
      for (const o of S.odds || []) this.chip((o.x + 0.5) * T, o.y * T - 14, o.text, o.bg, '#fff');
    }

    drawFx(dt) {
      const { c } = this;
      for (const s of this.shots) {
        if (s.arc !== undefined) { const x = s.x0 + (s.x1 - s.x0) * s.k, y = s.y0 + (s.y1 - s.y0) * s.k - Math.sin(s.k * Math.PI) * s.arc; c.fillStyle = '#20251f'; c.strokeStyle = '#ffb347'; c.lineWidth = 2; c.beginPath(); c.arc(x, y, 6, 0, 7); c.fill(); c.stroke(); continue; }
        const a = Math.max(0, s.k - s.len), x = k => s.x0 + (s.x1 - s.x0) * k, y = k => s.y0 + (s.y1 - s.y0) * k;
        c.strokeStyle = s.color; c.lineWidth = s.w; c.lineCap = 'round'; c.beginPath(); c.moveTo(x(a), y(a)); c.lineTo(x(s.k), y(s.k)); c.stroke();
        c.strokeStyle = '#fff'; c.lineWidth = s.w / 2.5; c.stroke();
      }
      const drag = Math.pow(0.94, dt * 60); // одинаково при 60 и 120 Гц
      for (const p of this.parts) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= drag; p.vy *= drag; c.globalAlpha = Math.max(0, 1 - p.t / p.life); c.fillStyle = p.color; c.beginPath(); c.arc(p.x, p.y, p.r * (1 + p.t), 0, 7); c.fill(); }
      c.globalAlpha = 1; this.parts = this.parts.filter(p => p.t < p.life);
      for (const f of this.floats) { f.t += dt; const a = Math.min(1, (1.3 - f.t) * 2.5); c.globalAlpha = Math.max(0, a); c.font = `800 ${(f.big ? 24 : 17) / Math.min(1, this.cam.z)}px Bahnschrift, Segoe UI, sans-serif`; c.textAlign = 'center'; c.lineWidth = 4; c.strokeStyle = '#111'; c.lineJoin = 'round'; const X = (f.x + 0.5) * T, Y = f.y * T - f.t * 28; c.strokeText(f.text, X, Y); c.fillStyle = f.color; c.fillText(f.text, X, Y); }
      c.globalAlpha = 1; this.floats = this.floats.filter(f => f.t < 1.3);
    }

    drawMini() {
      const { mc: c, G, S, mini } = this, k = mini.width / G.w;
      c.imageSmoothingEnabled = false; c.drawImage(this.miniBase, 0, 0, mini.width, mini.height);
      c.imageSmoothingEnabled = true; c.drawImage(this.fogCv, 0, 0, mini.width, mini.height);
      for (const u of G.units) if (u.alive && this.canSee(u)) { c.fillStyle = u.side ? '#ff5a3a' : '#fff'; c.strokeStyle = '#10201c'; c.lineWidth = 2; c.beginPath(); c.arc((u.rx + 0.5) * k, (u.ry + 0.5) * k, u.type === 'K' ? 8 : u.type === 'P' ? 4.5 : 6, 0, 7); c.fill(); c.stroke(); if (u.type === 'K') { c.fillStyle = '#d9ac4a'; c.beginPath(); c.arc((u.rx + 0.5) * k, (u.ry + 0.5) * k, 3.5, 0, 7); c.fill(); } }
      c.strokeStyle = '#ffd772'; c.lineWidth = 3; c.strokeRect(this.cam.x / T * k, this.cam.y / T * k, this.W / this.cam.z / T * k, this.H / this.cam.z / T * k);
    }
  }
  root.CDView = View;
})(window);
