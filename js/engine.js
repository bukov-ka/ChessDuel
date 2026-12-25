// Правила игры. Не знает о DOM: всё зрелищное уходит в асинхронный хук fx(type, data).
(function (root) {
  'use strict';
  const D = root.CDData || require('./data.js');
  const MapGen = root.CDMap || require('./map.js');
  const { GROUND, OBJ, MODES, PIECES, RULES } = D;
  const UNKNOWN = 255, BLOCKED = 254;

  class Game {
    constructor(o) {
      this.opts = Object.assign({ w: 40, h: 36, seed: 1, fog: true, mirror: false }, o);
      this.map = MapGen.generate(this.opts);
      this.w = this.map.w; this.h = this.map.h; this.N = this.w * this.h;
      this.rand = MapGen.rng((this.opts.seed ^ 0x5bd1e995) >>> 0);
      this.fx = o.fx || (async () => {});
      this.turn = 0; this.turnNo = 1; this.lastFight = 1; this.active = null; this.winner = null;
      this.castled = [false, false];
      this.stats = [{ dmg: 0, shots: 0, hits: 0, kills: 0 }, { dmg: 0, shots: 0, hits: 0, kills: 0 }];
      this.at = new Array(this.N).fill(null);
      this.los = new Uint8Array(this.N * this.N).fill(UNKNOWN);
      this.units = this.map.spots.map((s, id) => this.makeUnit(id, s));
      for (const u of this.units) this.at[this.i(u.x, u.y)] = u;
      this.seen = [new Uint8Array(this.N), new Uint8Array(this.N)];
      this.lastSeen = [new Int32Array(this.N), new Int32Array(this.N)];
      this.vis = [new Set(), new Set()];
      this.mem = [new Map(), new Map()];
      this.updateVis();
    }
    makeUnit(id, s) {
      const p = PIECES[s.type];
      const u = { id, side: s.side, type: s.type, x: s.x, y: s.y, rx: s.x, ry: s.y, face: s.side ? Math.PI / 2 : -Math.PI / 2, ow: false, reveal: 0, kills: 0, alive: true };
      this.setType(u, s.type);
      return u;
    }
    setType(u, type) {
      const p = PIECES[type];
      Object.assign(u, { type, p, hp: p.hp, maxHp: p.hp, tu: p.tu, maxTu: p.tu, armor: p.armor, ammo: {} });
      for (const k of p.modes) if (MODES[k].ammo) u.ammo[k] = MODES[k].ammo + (type === 'Q' && k === 'grenade' ? 1 : 0);
    }

    // ---- Сетка -------------------------------------------------------------
    i(x, y) { return y * this.w + x; }
    inside(x, y) { return x >= 0 && y >= 0 && x < this.w && y < this.h; }
    objAt(x, y) { return this.inside(x, y) ? this.map.obj[this.i(x, y)] : null; }
    unitAt(x, y) { return this.inside(x, y) ? this.at[this.i(x, y)] : null; }
    solid(i) { const o = this.map.obj[i]; return GROUND[this.map.ground[i]].block || (o !== null && OBJ[o].block); }
    team(side) { return this.units.filter(u => u.alive && u.side === side); }
    king(side) { return this.units.find(u => u.side === side && u.type === 'K'); }
    static dist(ax, ay, bx, by) { return Math.hypot(ax - bx, ay - by); }

    // ---- Линия огня --------------------------------------------------------
    // Возвращает помехи (0, 0.5, 1…) или -1, если линия перекрыта
    trace(ax, ay, bx, by) {
      if (ay > by || (ay === by && ax > bx)) { let t = ax; ax = bx; bx = t; t = ay; ay = by; by = t; }
      const n = Math.max(Math.abs(bx - ax), Math.abs(by - ay));
      let sum = 0;
      for (let k = 1; k < n; k++) {
        const x = Math.round(ax + (bx - ax) * k / n), y = Math.round(ay + (by - ay) * k / n);
        const o = this.map.obj[this.i(x, y)];
        if (!o) continue;
        const op = OBJ[o].opacity;
        if (op >= 9) return -1;
        if (k > 1 && k < n - 1) sum += op;
        if (sum > 2) return -1;
      }
      return sum;
    }
    // Точки, из которых можно высунуться из-за высокого укрытия
    leans(ax, ay, bx, by) {
      const out = [[ax, ay]], sx = Math.sign(bx - ax), sy = Math.sign(by - ay);
      const tall = (x, y) => { const o = this.objAt(x, y); return o && OBJ[o].opacity >= 9; };
      const open = (x, y) => this.inside(x, y) && !(this.map.obj[this.i(x, y)] && OBJ[this.map.obj[this.i(x, y)]].block);
      if (sx && tall(ax + sx, ay)) for (const d of [-1, 1]) if (open(ax, ay + d)) out.push([ax, ay + d]);
      if (sy && tall(ax, ay + sy)) for (const d of [-1, 1]) if (open(ax + d, ay)) out.push([ax + d, ay]);
      return out;
    }
    sight(ax, ay, bx, by) {
      const a = this.i(ax, ay), b = this.i(bx, by), c = this.los[a * this.N + b];
      if (c !== UNKNOWN) return c === BLOCKED ? -1 : c / 2;
      let best = -1;
      if (a === b) best = 0;
      else {
        const A = this.leans(ax, ay, bx, by), B = this.leans(bx, by, ax, ay);
        for (let p = 0; p < A.length && best !== 0; p++) for (const q of B) {
          const s = this.trace(A[p][0], A[p][1], q[0], q[1]);
          if (s >= 0 && (best < 0 || s < best)) best = s;
          if (best === 0) break;
        }
      }
      const v = best < 0 ? BLOCKED : best * 2;
      this.los[a * this.N + b] = this.los[b * this.N + a] = v;
      return best;
    }

    // Напрямую закрыто, но кто-то из двоих выглядывает из-за угла
    peek(ax, ay, bx, by) { return this.sight(ax, ay, bx, by) >= 0 && this.trace(ax, ay, bx, by) < 0; }

    // ---- Обзор -------------------------------------------------------------
    updateVis() { this.updateSide(0); this.updateSide(1); }
    updateSide(s) {
      const seen = this.seen[s], last = this.lastSeen[s];
      if (!this.opts.fog) { seen.fill(1); last.fill(this.turnNo); }
      else {
        seen.fill(0);
        for (const u of this.units) {
          if (!u.alive || u.side !== s) continue;
          const r = u.p.vision;
          for (let y = Math.max(0, u.y - r); y <= Math.min(this.h - 1, u.y + r); y++)
            for (let x = Math.max(0, u.x - r); x <= Math.min(this.w - 1, u.x + r); x++) {
              const j = this.i(x, y);
              if (seen[j] || (x - u.x) ** 2 + (y - u.y) ** 2 > r * r + 1) continue;
              if (this.sight(u.x, u.y, x, y) >= 0) { seen[j] = 1; last[j] = this.turnNo; }
            }
        }
      }
      const vis = new Set(), mem = this.mem[s];
      for (const e of this.units) {
        if (e.side === s) continue;
        if (!e.alive) { mem.delete(e.id); continue; }
        if (seen[this.i(e.x, e.y)] || e.reveal >= this.turnNo) { vis.add(e); mem.set(e.id, { x: e.x, y: e.y, turn: this.turnNo, u: e }); }
        else { const m = mem.get(e.id); if (m && seen[this.i(m.x, m.y)]) mem.delete(e.id); }
      }
      this.vis[s] = vis;
    }
    visible(side, u) { return u.side === side || this.vis[side].has(u); }

    // ---- Движение ----------------------------------------------------------
    reach(u, limit) {
      const m = this.map, w = this.w, base = u.p.step;
      const occupied = j => { const o = this.at[j]; return o && o !== u && this.visible(u.side, o); };
      const enter = j => GROUND[m.ground[j]].mul * (m.obj[j] ? OBJ[m.obj[j]].mul || 1 : 1);
      const cost = (a, b, diag) => {
        if (this.solid(b) || occupied(b)) return -1;
        if (diag) {
          const p = ((a / w) | 0) * w + (b % w), q = ((b / w) | 0) * w + (a % w);
          if (this.solid(p) && this.solid(q)) return -1;
        }
        return Math.max(1, Math.round(base * enter(b) * (diag ? 1.5 : 1)));
      };
      const extra = !u.p.jump ? null : (i, x, y, push) => {
        for (const [dx, dy] of Game.L) {
          const nx = x + dx, ny = y + dy;
          if (!this.inside(nx, ny)) continue;
          const j = this.i(nx, ny);
          if (!this.solid(j) && !occupied(j)) push(j, u.p.jump);
        }
      };
      return MapGen.flood(w, this.h, this.i(u.x, u.y), limit === undefined ? u.tu : limit, cost, extra);
    }
    static path(r, to) {
      if (r.cost[to] < 0) return null;
      const out = [];
      for (let i = to; r.prev[i] >= 0; i = r.prev[i]) out.push(i);
      return out.reverse();
    }

    canUse(u) { return this.winner === null && u.alive && u.side === this.turn && (!this.active || this.active === u); }
    claim(u) { this.active = u; u.ow = false; }

    async move(u, to) {
      if (!this.canUse(u)) return false;
      const r = this.reach(u), path = Game.path(r, to);
      if (!path || !path.length) return false;
      this.claim(u);
      for (const j of path) {
        if (this.at[j]) break; // наткнулись на невидимого
        const px = u.x, py = u.y, before = this.vis[u.side];
        u.tu -= r.cost[j] - r.cost[this.i(px, py)];
        this.at[this.i(px, py)] = null;
        u.x = j % this.w; u.y = (j / this.w) | 0;
        this.at[j] = u;
        const jump = Math.max(Math.abs(u.x - px), Math.abs(u.y - py)) > 1;
        u.face = Math.atan2(u.y - py, u.x - px);
        this.updateVis();
        await this.fx('step', { u, px, py, jump });
        if (u.type === 'P' && u.y === (u.side ? this.h - 1 : 0)) {
          const tu = u.tu;
          this.setType(u, 'Q'); u.tu = tu;
          this.updateVis();
          await this.fx('promo', { u });
        }
        await this.react(u, jump);
        if (!u.alive || this.winner !== null) return true;
        const fresh = [...this.vis[u.side]].filter(e => !before.has(e));
        if (fresh.length) { await this.fx('spotted', { u, fresh }); break; }
      }
      return true;
    }
    async react(u, jump) {
      for (const e of this.units) {
        if (!u.alive) return;
        if (!e.alive || e.side === u.side || !e.ow || !this.visible(e.side, u)) continue;
        const m = MODES[e.p.modes[0]];
        const p = this.chance(e, m, e.x, e.y, u, u.x, u.y, null, { react: true, jump });
        if (p < RULES.owMin) continue;
        e.ow = false;
        await this.fx('react', { u: e, target: u });
        await this.fire(e, m, u, { react: true, jump });
      }
    }

    // ---- Стрельба ----------------------------------------------------------
    coverVs(tx, ty, sx, sy) {
      const dx = sx - tx, dy = sy - ty, ax = Math.abs(dx), ay = Math.abs(dy);
      if (ax <= 1 && ay <= 1) return 0;
      let c = 0;
      const look = (x, y) => { const o = this.objAt(x, y); if (o) c = Math.max(c, OBJ[o].cover); };
      if (ax && ax * 2 >= ay) look(tx + Math.sign(dx), ty);
      if (ay && ay * 2 >= ax) look(tx, ty + Math.sign(dy));
      return c;
    }
    onLine(u, fx, fy, tx, ty) {
      const l = u.p.line, dx = Math.abs(fx - tx), dy = Math.abs(fy - ty);
      return !!l && ((l !== 'diag' && (!dx || !dy)) || (l !== 'ortho' && dx === dy));
    }
    // Шанс попадания в %, 0 — стрелять нельзя. parts собирает расшифровку для подсказки.
    chance(u, m, fx, fy, t, tx, ty, parts, o) {
      const d = Game.dist(fx, fy, tx, ty);
      if (d > m.max) return 0;
      const s = this.sight(fx, fy, tx, ty);
      if (s < 0) return 0;
      let p = m.acc;
      const add = (label, v) => { if (v) { p += v; if (parts) parts.push([label, Math.round(v)]); } };
      if (parts) parts.push([m.name, m.acc]);
      if (m.kind === 'gun') {
        if (d > m.opt) add('Distance', -(d - m.opt) * m.fall);
        if (m.close && d < m.close) add('Too close', -(m.close - d) * 9);
        if (s) add('Foliage', -s * 10);
        const c = this.coverVs(tx, ty, fx, fy);
        if (c) add(c === 2 ? 'Full cover' : 'Cover', c === 2 ? -RULES.coverFull : -RULES.coverHalf);
        else if (d > 1.5 && this.map.obj[this.i(tx, ty)] === 'bush') add('Target in a bush', -RULES.bushCover);
        if (d > 1.5 && this.onLine(u, fx, fy, tx, ty)) add('Power line', RULES.lineBonus);
      }
      const k = this.king(u.side);
      if (k && k !== u && k.alive && Game.dist(k.x, k.y, fx, fy) <= RULES.auraRadius) add('King nearby', RULES.auraBonus);
      if (o && o.jump) add('Target leaping', -RULES.jumpDodge);
      if (o && o.react) add('Overwatch', -p * (1 - RULES.owAcc));
      return Math.max(3, Math.min(97, Math.round(p)));
    }
    critChance(m, tx, ty, fx, fy) { return m.kind === 'gun' || m.kind === 'melee' ? (this.coverVs(tx, ty, fx, fy) ? 5 : 25) : 0; }
    blastChance(u, m, tx, ty) {
      const d = Game.dist(u.x, u.y, tx, ty);
      if (d > m.max || (!m.arc && this.sight(u.x, u.y, tx, ty) < 0)) return 0;
      return Math.max(20, Math.min(95, Math.round(m.acc - Math.max(0, d - m.opt) * m.fall)));
    }
    usable(u, m) { return u.tu >= m.tu && (!m.ammo || u.ammo[m.key] > 0); }
    roll(a, b) { return a + Math.floor(this.rand() * (b - a + 1)); }

    async attack(u, key, tx, ty) {
      const m = MODES[key];
      if (!this.canUse(u) || !u.p.modes.includes(key) || !this.usable(u, m)) return false;
      const t = this.unitAt(tx, ty);
      if (m.kind === 'heal') {
        if (!t || t.side !== u.side || t.hp >= t.maxHp || Game.dist(u.x, u.y, tx, ty) > m.max) return false;
        this.claim(u); u.tu -= m.tu; u.ammo[key]--;
        const v = Math.min(m.heal, t.maxHp - t.hp);
        t.hp += v;
        await this.fx('heal', { u, t, v });
        return true;
      }
      if (m.kind === 'blast') {
        const p = this.blastChance(u, m, tx, ty);
        if (!p) return false;
        this.claim(u); u.tu -= m.tu; u.ammo[key]--;
        u.face = Math.atan2(ty - u.y, tx - u.x);
        u.reveal = this.turnNo + 1; this.updateVis();
        const hit = this.rand() * 100 < p;
        if (!hit) for (let k = 0; k < 20; k++) {
          const x = tx + this.roll(-2, 2), y = ty + this.roll(-2, 2);
          if (this.inside(x, y) && (x !== tx || y !== ty) && Game.dist(x, y, u.x, u.y) > 1.5) { tx = x; ty = y; break; }
        }
        await this.fx('lob', { u, m, tx, ty, hit });
        await this.explode(tx, ty, m.radius, m.dmg, m.tdmg, u);
        return true;
      }
      if (t && t.side !== u.side && this.visible(u.side, t)) {
        if (!this.chance(u, m, u.x, u.y, t, tx, ty)) return false;
        this.claim(u); u.tu -= m.tu;
        await this.fire(u, m, t);
        return true;
      }
      if (m.kind === 'gun' && this.target(tx, ty)) {
        const p = this.chance(u, m, u.x, u.y, null, tx, ty);
        if (!p) return false;
        this.claim(u); u.tu -= m.tu;
        u.face = Math.atan2(ty - u.y, tx - u.x);
        u.reveal = this.turnNo + 1; this.updateVis();
        for (let k = 0; k < m.shots; k++) {
          const hit = this.rand() * 100 < p;
          await this.fx('shot', { u, m, tx, ty, hit, first: !k, last: k === m.shots - 1 });
          if (hit) await this.hurtObj(tx, ty, this.objDmg(m, tx, ty), u);
          if (!this.target(tx, ty)) break;
        }
        return true;
      }
      return false;
    }
    // Препятствие, по которому можно стрелять (кусты проходимы и не в счёт)
    target(x, y) { const o = this.objAt(x, y); return !!o && !!OBJ[o].block; }
    objDmg(m, x, y) { return OBJ[this.objAt(x, y)].explosive ? 99 : m.tdmg; }
    async fire(u, m, t, o) {
      u.face = Math.atan2(t.y - u.y, t.x - u.x);
      u.reveal = this.turnNo + 1; this.updateVis();
      const st = this.stats[u.side];
      for (let k = 0; k < m.shots && t.alive && this.winner === null; k++) {
        const p = this.chance(u, m, u.x, u.y, t, t.x, t.y, null, o), hit = this.rand() * 100 < p;
        st.shots++;
        await this.fx('shot', { u, m, t, tx: t.x, ty: t.y, hit, first: !k, last: k === m.shots - 1 });
        if (hit) {
          st.hits++;
          const crit = this.rand() * 100 < this.critChance(m, t.x, t.y, u.x, u.y);
          const v = Math.max(1, Math.round(this.roll(m.dmg[0], m.dmg[1]) * (crit ? 1.5 : 1)) - (m.pierce ? 0 : t.armor));
          await this.hurt(t, v, u, crit);
        } else {
          await this.fx('miss', { t, u });
          // промах часто принимает на себя укрытие
          if (this.rand() < 0.6) {
            const dx = u.x - t.x, dy = u.y - t.y, c = [];
            if (Math.abs(dx) * 2 >= Math.abs(dy)) c.push([t.x + Math.sign(dx), t.y]);
            if (Math.abs(dy) * 2 >= Math.abs(dx)) c.push([t.x, t.y + Math.sign(dy)]);
            const q = c.find(([x, y]) => { const b = this.objAt(x, y); return b && OBJ[b].cover; });
            if (q) await this.hurtObj(q[0], q[1], m.tdmg, u);
          }
        }
      }
    }
    // Телохранители: за один ход король теряет не больше kingCap — на «шах» всегда есть время ответить
    guardLeft(t) {
      if (t.type !== 'K') return Infinity;
      return RULES.kingCap - (t.lost && t.lost.turn === this.turnNo ? t.lost.v : 0);
    }
    async hurt(t, v, by, crit) {
      if (!t.alive) return;
      const guard = this.guardLeft(t);
      if (v >= guard) { v = guard; if (v <= 0) { await this.fx('guard', { t }); return; } }
      if (t.type === 'K') t.lost = { turn: this.turnNo, v: (t.lost && t.lost.turn === this.turnNo ? t.lost.v : 0) + v };
      this.lastFight = this.turnNo;
      const real = Math.min(v, t.hp);
      t.hp -= v;
      if (by && by.side !== t.side) this.stats[by.side].dmg += real;
      await this.fx('dmg', { t, v, crit });
      if (t.hp > 0) return;
      t.hp = 0; t.alive = false; t.ow = false;
      this.at[this.i(t.x, t.y)] = null;
      if (by && by.side !== t.side) { this.stats[by.side].kills++; by.kills++; }
      const ends = t.type === 'K' && this.winner === null;
      if (ends) this.winner = 1 - t.side;
      await this.fx('death', { t, by });
      this.updateVis();
    }
    async hurtObj(x, y, v, by) {
      const j = this.i(x, y), o = this.map.obj[j];
      if (!o) return;
      this.map.hp[j] -= v;
      if (this.map.hp[j] > 0) return;
      this.map.obj[j] = null;
      if (o !== 'bush' && !['bridge', 'water'].includes(this.map.ground[j])) this.map.ground[j] = 'rubble';
      this.los.fill(UNKNOWN);
      this.updateVis();
      await this.fx('destroy', { x, y, o });
      if (OBJ[o].explosive) await this.explode(x, y, 1.5, [28, 42], 50, by);
    }
    async explode(cx, cy, r, dmg, tdmg, by) {
      const units = [], objs = [];
      for (let y = Math.ceil(cy - r); y <= cy + r; y++) for (let x = Math.ceil(cx - r); x <= cx + r; x++) {
        const d = Game.dist(x, y, cx, cy);
        if (!this.inside(x, y) || d > r) continue;
        const k = (1 - 0.45 * d / r) * (this.trace(cx, cy, x, y) < 0 ? 0.4 : 1);
        const t = this.unitAt(x, y);
        if (t) units.push([t, k]);
        if (this.objAt(x, y)) objs.push([x, y, k]);
      }
      await this.fx('boom', { x: cx, y: cy, r });
      for (const [t, k] of units) await this.hurt(t, Math.max(1, Math.round(this.roll(dmg[0], dmg[1]) * k) - t.armor), by, false);
      for (const [x, y, k] of objs) await this.hurtObj(x, y, tdmg * k, by);
    }

    // ---- Прочие действия ---------------------------------------------------
    owCost(u) { return MODES[u.p.modes[0]].tu; }
    async overwatch(u) {
      if (!this.canUse(u) || u.ow || u.tu < this.owCost(u)) return false;
      this.claim(u);
      u.tu -= this.owCost(u); u.ow = true;
      await this.fx('ow', { u });
      return true;
    }
    // Кто из видимых врагов держит короля на прицеле
    checkers(side) {
      const k = this.king(side), out = [];
      if (!k.alive) return out;
      for (const e of this.vis[side]) {
        if (!e.alive) continue;
        const max = Math.max(...e.p.modes.map(q => MODES[q]).filter(m => m.kind === 'gun').map(m => m.max));
        if (Game.dist(e.x, e.y, k.x, k.y) <= max && this.sight(e.x, e.y, k.x, k.y) >= 0) out.push(e);
      }
      return out;
    }
    castleRooks(side) {
      const k = this.king(side);
      if (this.castled[side] || !k.alive || k.tu < RULES.castleTU || !this.canUse(k) || this.checkers(side).length) return [];
      return this.team(side).filter(u => u.type === 'R');
    }
    async castle(side, rook) {
      if (!this.castleRooks(side).includes(rook)) return false;
      const k = this.king(side), ax = k.x, ay = k.y;
      this.claim(k); k.tu -= RULES.castleTU; this.castled[side] = true;
      k.x = rook.x; k.y = rook.y; rook.x = ax; rook.y = ay;
      this.at[this.i(k.x, k.y)] = k; this.at[this.i(ax, ay)] = rook;
      this.updateVis();
      await this.fx('castle', { k, rook });
      return true;
    }
    async endTurn() {
      if (this.winner !== null) return;
      this.active = null;
      this.turn = 1 - this.turn;
      this.turnNo++;
      for (const u of this.units) if (u.alive && u.side === this.turn) u.tu = Math.min(u.maxTu, u.tu + Math.ceil(u.maxTu * RULES.regen));
      this.updateVis();
      await this.fx('turn', { side: this.turn });
    }
  }
  Game.L = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];

  if (typeof module !== 'undefined') module.exports = Game;
  root.CDGame = Game;
})(typeof window !== 'undefined' ? window : globalThis);
