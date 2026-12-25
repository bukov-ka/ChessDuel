// Управление, интерфейс, анимации событий, звук.
(function () {
  'use strict';
  const { MODES, PIECES, RULES } = CDData, Game = CDGame, { T, SIDE, piece } = CDArt, { t } = CDI18n;
  const $ = id => document.getElementById(id);
  const view = new CDView($('cv'), $('mini'));
  // viewer: чья сторона смотрит (-1 — видно всё, -2 — ничего)
  const S = { viewer: -1, sel: null, mode: null, hover: null, reach: null, path: null, odds: [], blast: null, busy: true, check: [], shotCost: 0 };
  view.S = S;
  let G = null, cfg = null, gameId = 0, speed = 1, sound = true, tap = null;

  // ---- Время и звук ----------------------------------------------------------
  const tick = () => new Promise(r => { let f = false; const d = () => { if (!f) { f = true; r(); } }; requestAnimationFrame(d); setTimeout(d, 90); });
  async function anim(ms, fn) { const t0 = performance.now(), d = ms / speed; for (;;) { const k = Math.min(1, (performance.now() - t0) / d); fn(k); if (k >= 1) return; await tick(); } }
  const wait = ms => anim(ms, () => {});

  let ac = null;
  function play(kind) {
    if (!sound) return;
    try {
      ac = ac || new AudioContext(); if (ac.state === 'suspended') ac.resume();
      const t = ac.currentTime, out = ac.createGain(); out.connect(ac.destination);
      const noise = (d, f, v, type) => { const b = ac.createBuffer(1, ac.sampleRate * d, ac.sampleRate), a = b.getChannelData(0); for (let i = 0; i < a.length; i++) a[i] = (Math.random() * 2 - 1) * (1 - i / a.length) ** 2; const s = ac.createBufferSource(), q = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = b; q.type = type || 'lowpass'; q.frequency.value = f; g.gain.value = v; s.connect(q).connect(g).connect(out); s.start(t); };
      const tone = (f0, f1, d, v, type, at) => { const o = ac.createOscillator(), g = ac.createGain(), s = t + (at || 0); o.type = type || 'sine'; o.frequency.setValueAtTime(f0, s); o.frequency.exponentialRampToValueAtTime(f1, s + d); g.gain.setValueAtTime(v, s); g.gain.exponentialRampToValueAtTime(0.001, s + d); o.connect(g).connect(out); o.start(s); o.stop(s + d); };
      ({
        rifle: () => noise(0.16, 2600, 0.28), mg: () => noise(0.1, 1700, 0.26), pistol: () => noise(0.12, 3400, 0.2),
        sniper: () => { noise(0.45, 1900, 0.4); tone(160, 50, 0.2, 0.25); }, shotgun: () => { noise(0.3, 1100, 0.5); tone(120, 45, 0.18, 0.3); },
        plasma: () => tone(1100, 170, 0.2, 0.12, 'sawtooth'), blade: () => noise(0.14, 4200, 0.25, 'bandpass'),
        boom: () => { noise(0.8, 520, 0.8); tone(95, 28, 0.6, 0.5); }, step: () => noise(0.04, 700, 0.07), jump: () => tone(240, 480, 0.14, 0.06, 'triangle'),
        hit: () => tone(210, 80, 0.09, 0.16, 'square'), death: () => tone(330, 55, 0.5, 0.16, 'triangle'), heal: () => { tone(520, 700, 0.14, 0.1); tone(700, 1040, 0.2, 0.1, 'sine', 0.12); },
        check: () => { tone(440, 430, 0.16, 0.13, 'square'); tone(330, 325, 0.3, 0.13, 'square', 0.17); }, good: () => [392, 494, 587, 784].forEach((f, i) => tone(f, f, 0.24, 0.1, 'triangle', i * 0.1)), ow: () => tone(620, 620, 0.07, 0.08, 'square'),
      })[kind]();
    } catch (e) { /* звук необязателен */ }
  }

  // ---- Сообщения -------------------------------------------------------------
  const colName = x => (x >= 26 ? 'A' : '') + String.fromCharCode(65 + x % 26);
  const cell = (x, y) => colName(x) + (G.h - y);
  const own = u => S.viewer >= 0 && u.side === S.viewer;
  function log(text, cls) { const d = document.createElement('div'); d.textContent = text; if (cls) d.className = cls; $('log').prepend(d); while ($('log').children.length > 9) $('log').lastChild.remove(); }
  let bt = 0;
  function banner(text, cls, ms) { const b = $('banner'); b.textContent = text; b.className = 'show ' + (cls || ''); clearTimeout(bt); bt = setTimeout(() => (b.className = cls || ''), ms || 1300); }
  function toast(text) { banner(text, '', 1100); }

  // ---- Анимации событий движка -----------------------------------------------
  const see = u => view.canSee(u);
  const seeTile = (x, y) => S.viewer === -1 || (S.viewer >= 0 && G.seen[S.viewer][G.i(x, y)]);
  // Камера следит за выстрелом: оба конца в кадр, а если не помещаются — едет за снарядом
  let linger = 0; // до этого времени камера не уходит от места попадания
  const settle = async () => { const d = linger - performance.now(); if (d > 0) await wait(d * speed); };
  const ease = k => k * k * (3 - 2 * k);
  function camPath(x, y) { view.goal = null; const a = { x: view.cam.x, y: view.cam.y }, b = view.focus(x, y); return k => { view.goal = null; view.cam.x = a.x + (b.x - a.x) * ease(k); view.cam.y = a.y + (b.y - a.y) * ease(k); view.clamp(); }; }
  async function camTo(x, y) { await settle(); await anim(300, camPath(x, y)); }
  // Возвращает true, если во время полёта камеру надо вести к цели
  async function aim(u, tx, ty, both) {
    const from = see(u), to = seeTile(tx, ty), A = view.inZone(u.x, u.y), B = view.inZone(tx, ty);
    if (!from || !to) { if (from && !A) await camTo(u.x, u.y); else if (to && !B) await camTo(tx, ty); return false; }
    if (B && (A || (own(u) && !both))) return false;
    if (view.fits(u.x, u.y, tx, ty)) { await camTo((u.x + tx) / 2, (u.y + ty) / 2); return false; }
    if (!A) await camTo(u.x, u.y);
    return true;
  }
  const flight = d => Math.max(550, Math.min(1100, d * 45));
  function makeFx(id) {
    const FX = {
      async step({ u, px, py, jump }) {
        if (!see(u)) { u.rx = u.x; u.ry = u.y; return; }
        if (!own(u) && !view.inZone(u.x, u.y)) { await settle(); view.keep(u.x, u.y); await wait(140); } else if (own(u)) view.keep(u.x, u.y);
        play(jump ? 'jump' : 'step');
        await anim(jump ? 380 : 150, k => { u.rx = px + (u.x - px) * k; u.ry = py + (u.y - py) * k; u.air = jump && k < 1 ? Math.sin(k * Math.PI) : 0; });
        refreshPanel();
      },
      async spotted({ u, fresh }) { if (own(u)) { for (const e of fresh) view.float(e.x, e.y, t('Spotted!'), '#ffd772'); log(t('Spotted: ') + fresh.map(e => t(e.p.name) + ' ' + cell(e.x, e.y)).join(', ')); await wait(250); } },
      async promo({ u }) { if (!see(u)) return; play('good'); view.burst(u.x, u.y, 40, ['#ffd772', '#fff', '#d9ac4a'], 190); banner(t('A pawn becomes a queen!'), own(u) ? 'good' : 'bad'); log(t('Promotion to queen at {0}', cell(u.x, u.y)), own(u) ? 'good' : 'bad'); rosters(); await wait(700); },
      async react({ u, target }) { if (!see(u) && !see(target)) return; await aim(u, target.x, target.y, true); if (see(u)) view.float(u.x, u.y, t('Overwatch!'), '#ffd772', true); log(t('{0} fires from overwatch', t(u.p.name)), own(u) ? 'good' : 'bad'); await wait(380); },
      async shot({ u, m, tx, ty, hit, first, last }) {
        if (!see(u) && !seeTile(tx, ty)) return;
        const chase = first && await aim(u, tx, ty);
        play(m.snd);
        const a = Math.atan2(ty - u.y, tx - u.x), off = hit ? 0.12 : 0.75, ex = tx + (Math.random() - 0.5) * off * 2 + (hit ? 0 : Math.cos(a) * 1.6), ey = ty + (Math.random() - 0.5) * off * 2 + (hit ? 0 : Math.sin(a) * 1.6);
        if (m.kind === 'melee') { const X = u.x, Y = u.y; await anim(270, k => { const q = Math.sin(k * Math.PI) * 0.55; u.rx = X + Math.cos(a) * q; u.ry = Y + Math.sin(a) * q; }); u.rx = u.x; u.ry = u.y; return; }
        const n = m.snd === 'shotgun' ? 6 : 1, d = Math.hypot(tx - u.x, ty - u.y), list = [];
        for (let k = 0; k < n; k++) list.push({ x0: (u.x + 0.5 + Math.cos(a) * 0.6) * T, y0: (u.y + 0.5 + Math.sin(a) * 0.6) * T, x1: (ex + 0.5 + (n > 1 ? (Math.random() - 0.5) * 1.1 : 0)) * T, y1: (ey + 0.5 + (n > 1 ? (Math.random() - 0.5) * 1.1 : 0)) * T, k: 0, len: chase ? 0.12 : 0.35, w: m.snd === 'plasma' ? 7 : m.snd === 'sniper' ? 5 : 3.5, color: m.snd === 'plasma' ? '#6ff0c0' : '#ffca57' });
        view.shots.push(...list); view.burst(u.x + Math.cos(a) * 0.6, u.y + Math.sin(a) * 0.6, 4, ['#ffe9a0', '#ffb347'], 60);
        const cam = chase && camPath(tx, ty);
        await anim(chase ? flight(d) : Math.min(380, 100 + d * 18), k => { list.forEach(s => (s.k = k)); if (cam) cam(k); });
        if (!own(u)) linger = performance.now() + 700 / speed;
        view.shots = view.shots.filter(s => !list.includes(s));
        if (last) await wait(200);
      },
      async miss({ t: v }) { if (see(v)) view.float(v.x, v.y, t('Miss'), '#d6dbd0'); await wait(110); },
      async dmg({ t: q, v, crit }) { if (!see(q)) return; q.flash = 1; play('hit'); view.float(q.x, q.y, (crit ? t('Crit −') : '−') + v, crit ? '#ffb02e' : '#ff7a5c', crit || v > 35); view.burst(q.x, q.y, 9, ['#ff7a5c', '#ffd0a0'], 110); refreshPanel(); rosters(); await wait(200); },
      async guard({ t: v }) { if (see(v)) view.float(v.x, v.y, t('Bodyguards shield the king'), '#9fd8ff'); await wait(80); },
      async death({ t: v }) {
        rosters();
        if (see(v) || own(v)) { play('death'); view.burst(v.x, v.y, 32, [SIDE[v.side].fill, SIDE[v.side].ring, '#777'], 170); log(t('{0}: {1} is out ({2})', t(SIDE[v.side].name), t(v.p.name), cell(v.x, v.y)), own(v) ? 'bad' : 'good'); await wait(420); }
      },
      async heal({ t, v }) { if (!see(t)) return; play('heal'); view.float(t.x, t.y, '+' + v, '#a5e070', true); view.burst(t.x, t.y, 14, ['#a5e070', '#fff'], 70); rosters(); await wait(380); },
      async ow({ u }) { if (!see(u)) return; play('ow'); view.float(u.x, u.y, t('Overwatch'), '#ffd772'); await wait(260); },
      async castle({ k, rook }) { for (const u of [k, rook]) if (see(u)) view.burst(u.x, u.y, 26, ['#ffd772', '#fff'], 130); k.rx = k.x; k.ry = k.y; rook.rx = rook.x; rook.ry = rook.y; if (see(k)) { view.keep(k.x, k.y); play('good'); banner(t('Castling'), own(k) ? 'good' : 'bad'); log(t('{0}: castling', t(SIDE[k.side].name))); await wait(650); } },
      async lob({ u, m, tx, ty }) {
        if (!see(u) && !seeTile(tx, ty)) return;
        const chase = await aim(u, tx, ty);
        const s = { x0: (u.x + 0.5) * T, y0: (u.y + 0.5) * T, x1: (tx + 0.5) * T, y1: (ty + 0.5) * T, k: 0, arc: m.arc ? 85 : 0 }; view.shots.push(s); play('jump');
        const cam = chase && camPath(tx, ty);
        await anim(chase ? flight(Math.hypot(tx - u.x, ty - u.y)) : m.arc ? 650 : 480, k => { s.k = k; if (cam) cam(k); }); view.shots = view.shots.filter(q => q !== s);
        if (!own(u)) linger = performance.now() + 900 / speed;
      },
      async boom({ x, y, r }) { if (!seeTile(x, y)) return; play('boom'); view.shake = 14; view.burst(x, y, 60 * r, ['#ffdf80', '#ff8a3c', '#c2452b', '#4b4640'], 230 * r); await wait(260); },
      async destroy({ x, y }) { view.dirty(x, y); if (seeTile(x, y)) view.burst(x, y, 10, ['#8f887a', '#544f47'], 90); },
      async turn() {},
    };
    // Брошенная партия (начали новую) навсегда замирает на ближайшем событии
    return async (type, data) => { if (id !== gameId) return new Promise(() => {}); await FX[type](data); if (id !== gameId) return new Promise(() => {}); };
  }

  // ---- Партия ----------------------------------------------------------------
  function start(c) {
    cfg = c; gameId++;
    const [w, h] = c.size.split('x').map(Number), names = ['meadow', 'desert', 'winter'];
    G = new Game({ w, h, seed: c.seed, fog: c.fog, mirror: c.mirror, fx: makeFx(gameId) });
    Object.assign(S, { sel: null, reach: null, path: null, odds: [], blast: null, check: [], hover: null, busy: true });
    S.viewer = c.mode === 'watch' ? -1 : 0;
    view.load(G, c.biome === 'any' ? names[c.seed % 3] : c.biome);
    $('hud').hidden = false; for (const m of ['menu', 'over', 'curtain', 'help', 'lost']) $(m).hidden = true; closeAsk();
    $('mBack').hidden = false; $('log').textContent = '';
    log(t('Map no. {0}', c.seed));
    CDCoach.start(G, !!c.tips && c.mode === 'ai');
    beginTurn();
  }
  const human = side => cfg.mode === 'hot' || (cfg.mode === 'ai' && side === 0);

  async function beginTurn() {
    const id = gameId;
    select(null);
    if (G.winner !== null) return finish();
    if (cfg.mode === 'hot' && G.opts.fog && G.turnNo > 1) {
      S.busy = true; S.viewer = -2; $('log').textContent = ''; rosters();
      $('cuT').textContent = t(G.turn ? 'Black to move' : 'White to move'); $('curtain').hidden = false; $('cuGo').focus();
      await new Promise(r => ($('cuGo').onclick = r));
      if (id !== gameId) return;
      $('curtain').hidden = true; view.floats = [];
    }
    if (cfg.mode === 'hot') { S.viewer = G.turn; const k = G.king(G.turn); view.center(k.x, k.y + (G.turn ? 4 : -4)); }
    if (S.viewer >= 0) S.check = G.checkers(S.viewer);
    rosters(); header();
    if (S.viewer >= 0 && G.turn === S.viewer) {
      if (S.check.length) { banner(t('Check!'), 'bad', 1800); play('check'); log(t('Check! In their sights: ') + S.check.map(e => t(e.p.name) + ' ' + cell(e.x, e.y)).join(', '), 'bad'); }
      else if (cfg.mode === 'ai') banner(t('Your turn'), '', 900);
    }
    if (human(G.turn)) { S.busy = false; refreshPanel(); return; }
    S.busy = true; refreshPanel();
    await wait(250);
    if (id !== gameId) return;
    await CDAI.takeTurn(G, cfg.level, tick);
    if (id !== gameId) return;
    if (G.winner !== null) return finish();
    await wait(cfg.mode === 'watch' ? 250 : 120);
    await G.endTurn(); beginTurn();
  }
  async function endTurn() {
    if (S.busy || !human(G.turn) || G.winner !== null) return;
    closeAsk(); S.busy = true;
    if (S.viewer >= 0 && !!G.checkers(1 - G.turn).length && G.visible(G.turn, G.king(1 - G.turn))) { log(t('The enemy king is in check'), 'good'); }
    await G.endTurn(); beginTurn();
  }
  async function act(fn) {
    if (S.busy) return;
    const id = gameId; S.busy = true; closeAsk(); hideTip(); S.path = null; S.blast = null; refreshPanel();
    const ok = await fn();
    if (id !== gameId) return;
    S.busy = false;
    if (S.viewer >= 0) S.check = G.checkers(S.viewer);
    if (G.winner !== null) return finish();
    if (G.active && !G.active.alive) {
      const dead = G.active; S.busy = true; select(null); rosters(); header(); await wait(700);
      if (id !== gameId) return;
      $('loP').textContent = t('{0} died while acting, so the turn passes to the opponent.', t(dead.p.name));
      $('lost').hidden = false; $('loGo').focus();
      return;
    }
    if (S.sel && !S.sel.alive) select(null);
    else if (S.sel) { const m = MODES[S.mode]; if (S.mode === 'castle' || (m && m.ammo)) S.mode = S.sel.p.modes[0]; if (!S.sel.p.modes.includes(S.mode)) S.mode = S.sel.p.modes[0]; recalc(); }
    rosters(); header(); refreshPanel();
    return ok;
  }
  $('loGo').onclick = () => { $('lost').hidden = true; S.busy = false; endTurn(); };
  function finish() {
    S.busy = true; S.viewer = -1; select(null); rosters(); header();
    const w = G.winner, k = G.king(1 - w); view.glide(k.x, k.y);
    const win = cfg.mode !== 'ai' || w === 0;
    play(win ? 'good' : 'death');
    $('ovT').textContent = cfg.mode === 'ai' ? t(w === 0 ? 'Checkmate. You win!' : 'Your king has fallen') : t(w ? 'Black wins' : 'White wins');
    $('ovP').textContent = t('Turns played: {0}. Map no. {1}.', Math.ceil(G.turnNo / 2), cfg.seed);
    const row = (n, f) => `<tr><td>${n}</td><td>${f(0)}</td><td>${f(1)}</td></tr>`, st = G.stats;
    $('ovS').innerHTML = `<tr><th></th><th>${t('White')}</th><th>${t('Black')}</th></tr>` + row(t('Pieces left'), s => G.team(s).length) + row(t('Kills'), s => st[s].kills) + row(t('Damage'), s => st[s].dmg) + row(t('Accuracy'), s => (st[s].shots ? Math.round(100 * st[s].hits / st[s].shots) : 0) + '%');
    setTimeout(() => { if (G.winner !== null) $('over').hidden = false; }, 1300);
  }

  // ---- Выбор и подсказки -----------------------------------------------------
  function select(u) {
    closeAsk(); tap = null;
    S.sel = u; S.mode = u ? u.p.modes[0] : null; S.path = null; S.blast = null; recalc(); refreshPanel(); hideTip();
    if (G) rosters();
  }
  function recalc() {
    const u = S.sel; S.odds = []; S.range = null;
    if (!u) { S.reach = null; return; }
    S.shotCost = MODES[u.p.modes[0]].tu; S.reach = G.reach(u);
    if (S.mode === 'castle') { S.odds = G.castleRooks(u.side).map(r => ({ x: r.x, y: r.y, text: t('Here'), bg: '#7a5c14' })); return; }
    const m = MODES[S.mode];
    if (m.kind === 'heal') { S.odds = G.team(u.side).filter(a => a.hp < a.maxHp && Game.dist(a.x, a.y, u.x, u.y) <= m.max).map(a => ({ x: a.x, y: a.y, text: '+' + Math.min(m.heal, a.maxHp - a.hp), bg: '#3f7a2c' })); return; }
    if (m.kind === 'blast') { S.range = new Int8Array(G.N).fill(-1); for (let j = 0; j < G.N; j++) if (G.blastChance(u, m, j % G.w, (j / G.w) | 0)) S.range[j] = 1; return; }
    for (const e of G.vis[u.side]) {
      if (!e.alive) continue;
      const p = G.chance(u, m, u.x, u.y, e, e.x, e.y);
      if (p) S.odds.push({ x: e.x, y: e.y, text: p + '%', bg: p >= 65 ? '#3f7a2c' : p >= 35 ? '#946a12' : '#8a3420' });
    }
  }
  function hoverAt(at, sx, sy) {
    S.hover = at; S.path = null; S.blast = null;
    if (!G || !at || S.busy) { hideTip(); return paintCost(); }
    const u = S.sel, m = u && MODES[S.mode], e = G.unitAt(at.x, at.y), seenE = e && view.canSee(e) ? e : null;
    if (m && m.kind === 'blast') { const p = G.blastChance(u, m, at.x, at.y); S.blast = { x: at.x, y: at.y, r: m.radius, p }; hideTip(); return paintCost(p ? m.tu : 0); }
    if (seenE) { tipUnit(seenE, sx, sy); return paintCost(u && seenE.side !== u.side && m ? m.tu : 0); }
    const o = G.objAt(at.x, at.y);
    if (u && S.reach && S.reach.cost[G.i(at.x, at.y)] > 0) {
      S.path = Game.path(S.reach, G.i(at.x, at.y)); hideTip();
      return paintCost(S.reach.cost[G.i(at.x, at.y)]);
    }
    if (o) {
      const q = CDData.OBJ[o], p = objChance(at);
      showTip(`<b>${t(q.name)}</b><br><em>${t(q.cover === 2 ? 'Full cover: −42 to hit a piece right behind it' : q.cover ? 'Half cover: −22 to hit a piece right behind it' : 'Conceals whoever stands in it, −12')}${q.explosive ? t('. Explodes') : ''}</em>${p ? `<div class="big">${p}%</div>${t('HP')} ${G.map.hp[G.i(at.x, at.y)]}, ${t('Click to shoot at it')}${peekNote(u, at.x, at.y)}` : ''}`, sx, sy);
    } else hideTip();
    paintCost();
  }
  // Шанс попасть в препятствие из выбранного оружия, 0 — нельзя
  function objChance(at) { const u = S.sel, m = u && MODES[S.mode]; return m && m.kind === 'gun' && G.target(at.x, at.y) ? G.chance(u, m, u.x, u.y, null, at.x, at.y) : 0; }
  // Карточка подтверждения: выстрел не во врага. Повторный щелчок по той же клетке — тоже «Огонь».
  function closeAsk() { S.ask = null; $('ask').hidden = true; }
  function ask(at, title, text, blast) {
    const u = S.sel, key = S.mode;
    S.ask = { x: at.x, y: at.y, blast, go: () => act(() => G.attack(u, key, at.x, at.y)) };
    hideTip(); $('asT').textContent = title; $('asP').textContent = text; $('ask').hidden = false;
    $('ask').style.bottom = innerHeight - $('panel').getBoundingClientRect().top + 8 + 'px';
    const [sx, sy] = view.screen(at.x, at.y), r = $('ask').getBoundingClientRect();
    if (sy > r.top - 50 && sx > r.left - 30 && sx < r.right + 30) view.pan(0, sy - r.top + 90); // цель не под карточкой
  }
  const peekNote = (u, x, y) => (G.peek(u.x, u.y, x, y) ? `<div class="peek">${t('Around the corner')}</div>` : '');
  function tipUnit(e, sx, sy) {
    const u = S.sel, m = u && MODES[S.mode];
    let h = `<b>${t(e.p.name)}</b> <em>${t(e.p.role)}, ${cell(e.x, e.y)}</em><br>HP ${e.hp}/${e.maxHp}${e.armor ? t(', armour ') + e.armor : ''}${e.ow ? t(', on overwatch') : ''}`;
    if (u && m && e.side !== u.side && (m.kind === 'gun' || m.kind === 'melee')) {
      const parts = [], p = G.chance(u, m, u.x, u.y, e, e.x, e.y, parts), a = m.pierce ? 0 : e.armor;
      if (p) h += `<div class="big">${p}%${m.shots > 1 ? ' × ' + m.shots : ''}</div>${t('Damage')} ${Math.max(1, m.dmg[0] - a)}–${Math.max(1, m.dmg[1] - a)}, ${t('crit')} ${G.critChance(m, e.x, e.y, u.x, u.y)}%<dl>` + parts.map(([l, v], i) => `<dt>${t(l)}</dt><dd class="${i ? (v < 0 ? 'm' : 'p') : ''}">${i && v > 0 ? '+' : ''}${String(v).replace('-', '−')}</dd>`).join('') + '</dl>' + peekNote(u, e.x, e.y) + (u.tu < m.tu ? `<em>${t('Not enough AP')}</em>` : '');
      else h += `<br><em>${Game.dist(u.x, u.y, e.x, e.y) > m.max ? t('Too far for this weapon') : t('No line of fire')}</em>`;
    }
    showTip(h, sx, sy);
  }
  function showTip(html, sx, sy) { const t = $('tip'); t.innerHTML = html; t.hidden = false; const r = t.getBoundingClientRect(); t.style.left = Math.max(4, Math.min(innerWidth - r.width - 8, sx + 18)) + 'px'; t.style.top = Math.max(4, sy + 18 + r.height > innerHeight ? sy - r.height - 12 : sy + 18) + 'px'; }
  function hideTip() { $('tip').hidden = true; }

  async function click(at, touch) {
    if (!at || !G || S.busy || !human(G.turn)) return;
    if (S.ask) { if (S.ask.x === at.x && S.ask.y === at.y) return S.ask.go(); closeAsk(); }
    const u = S.sel, e = G.unitAt(at.x, at.y), vis = e && G.visible(G.turn, e) ? e : null, m = u && MODES[S.mode];
    if (S.mode === 'castle' && vis && vis.side === G.turn && vis.type === 'R') return act(() => G.castle(G.turn, vis));
    if (m && m.kind === 'heal' && vis && vis.side === G.turn && S.odds.some(o => o.x === at.x && o.y === at.y)) return G.usable(u, m) ? act(() => G.attack(u, S.mode, at.x, at.y)) : toast(t('Not enough AP'));
    if (m && m.kind === 'blast' && !(vis && vis.side === G.turn)) {
      if (!G.usable(u, m)) return toast(t(u.tu < m.tu ? 'Not enough AP' : 'No charges left'));
      if (!G.blastChance(u, m, at.x, at.y)) return toast(t('Out of reach'));
      const near = q => Game.dist(q.x, q.y, at.x, at.y) <= m.radius, foes = [...G.vis[u.side]].filter(q => q.alive && near(q)).length, own = G.team(u.side).filter(near).length;
      if (touch || !foes || own) return ask(at, `${t(m.name)}: ${G.blastChance(u, m, at.x, at.y)}%`, t('In the blast: enemies {0}, own pieces {1}', foes, own) + `. ${m.tu} ${t('AP')}`, { x: at.x, y: at.y, r: m.radius, p: G.blastChance(u, m, at.x, at.y) });
      return act(() => G.attack(u, S.mode, at.x, at.y));
    }
    if (vis && vis.side === G.turn) {
      if (vis === u) return;
      if (G.active && G.active !== vis) return toast(t('Already acting this turn: {0}', t(G.active.p.name)));
      return select(vis);
    }
    if (!u) return;
    const obj = !vis && G.target(at.x, at.y);
    if (vis || obj) {
      if (!m || m.kind === 'heal' || (obj && m.kind !== 'gun')) return;
      if (!G.chance(u, m, u.x, u.y, vis, at.x, at.y)) return toast(t('No line of fire or too far'));
      if (!G.usable(u, m)) return toast(t('Not enough AP'));
      if (obj) {
        const o = CDData.OBJ[G.objAt(at.x, at.y)], hp = Math.ceil(G.map.hp[G.i(at.x, at.y)]);
        return ask(at, t('Shoot: {0}', t(o.name)), `${t('Hit chance')} ${objChance(at)}%. ` + (o.explosive ? t('One hit and it explodes') : t('Durability {0}, damage {1}', hp, m.tdmg + (m.shots > 1 ? ' × ' + m.shots : ''))) + `. ${m.tu} ${t('AP')}`);
      }
      return act(() => G.attack(u, S.mode, at.x, at.y));
    }
    const j = G.i(at.x, at.y);
    if (S.reach && S.reach.cost[j] > 0) return act(() => G.move(u, j));
  }

  // ---- Панели ----------------------------------------------------------------
  function header() {
    $('turnName').textContent = G.winner !== null ? t('Game over') : cfg.mode === 'ai' ? t(G.turn ? "Opponent's turn" : 'Your turn') : t(G.turn ? 'Black to move' : 'White to move');
    $('turnSub').textContent = t('Turn ') + Math.ceil(G.turnNo / 2) + (S.check.length && G.winner === null ? t(', king in check') : '');
  }
  const icons = {};
  function icon(type, side) {
    const k = type + side; if (!icons[k]) { const c = document.createElement('canvas'); c.width = c.height = 48; piece(c.getContext('2d'), type, side, 24, 24, 46); icons[k] = c; }
    const c = document.createElement('canvas'); c.width = c.height = 48; c.getContext('2d').drawImage(icons[k], 0, 0); return c;
  }
  function rosters() {
    if (!G) return;
    for (const s of [0, 1]) {
      const box = $('ros' + s); box.textContent = '';
      const list = G.units.filter(u => u.side === s), ord = [...list.filter(u => u.id % 4 === (s ? 0 : 2)), ...list.filter(u => u.id % 4 === (s ? 1 : 3))];
      for (const u of ord) {
        // о скрытых туманом врагах известны только потери
        const known = S.viewer === -1 || (S.viewer >= 0 && G.visible(S.viewer, u)), b = document.createElement('button');
        b.className = 'pc' + (u.alive ? '' : ' dead') + (u === S.sel ? ' on' : '') + (u.hp < u.maxHp * 0.35 ? ' low' : '') + (known && u.alive && u.tu < u.maxTu * 0.5 && u.side === S.viewer ? ' spent' : '');
        b.append(icon(u.type, s)); b.title = known || !u.alive ? t('{0}: HP {1}, AP {2}', t(u.p.name), u.hp + '/' + u.maxHp, u.tu + '/' + u.maxTu) : t('{0}: whereabouts unknown', t(u.p.name));
        if (u.alive && known) { const i = document.createElement('i'); i.style.width = 22 * u.hp / u.maxHp + 'px'; b.append(i); }
        b.disabled = !u.alive || !known;
        b.onclick = () => { view.glide(u.x, u.y); if (!S.busy && human(G.turn) && u.side === G.turn) click({ x: u.x, y: u.y }); };
        box.append(b);
      }
    }
  }
  function paintCost(cost) { const q = document.querySelector('#card u.cost'); if (!q || !S.sel) return; const u = S.sel, c = Math.min(cost || 0, u.tu); q.style.left = 100 * (u.tu - c) / u.maxTu + '%'; q.style.width = 100 * c / u.maxTu + '%'; q.style.right = 'auto'; }
  // Сколько поля закрыто панелями: от этого зависят запас прокрутки и зона обзора камеры
  function measure() {
    if (!G || $('hud').hidden) return;
    const b = id => $(id).getBoundingClientRect().bottom, small = innerWidth <= 760;
    view.pads = { l: small ? 30 : 90, r: small ? 30 : 250, t: Math.max(100, b('ros0'), b('ros1'), small ? b('bMore') : 0) + 10, b: Math.max(small ? 0 : 160, innerHeight - $('panel').getBoundingClientRect().top) + 10 };
  }
  addEventListener('resize', measure);
  function refreshPanel() { paintPanel(); measure(); }
  function paintPanel() {
    if (!G) return;
    const u = S.sel, f = $('face').getContext('2d'), mine = human(G.turn) && !S.busy; f.clearRect(0, 0, 128, 128);
    const acts = $('acts'); acts.textContent = '';
    $('bEnd').disabled = !mine; $('bEnd').classList.toggle('ready', !!(mine && G.active && G.active.tu < 14));
    if (!u) {
      $('face').style.display = 'none';
      $('card').innerHTML = human(G.turn) ? `<h4>${t('Choose a piece')}</h4><p>${t('Only one acts per turn. Click it on the field or in the list above.')}</p>` : `<h4>${t(G.turn ? 'Black is thinking' : 'White is thinking')}</h4><p>${t('You can move the map meanwhile.')}</p>`;
      return;
    }
    $('face').style.display = ''; f.fillStyle = SIDE[u.side].disc; f.beginPath(); f.arc(64, 64, 61, 0, 7); f.fill(); f.lineWidth = 5; f.strokeStyle = SIDE[u.side].ring; f.stroke(); piece(f, u.type, u.side, 64, 60, 92);
    $('card').innerHTML = `<h4>${t(u.p.name)} <span>${t(u.p.role)}${u.armor ? t(', armour ') + u.armor : ''}${u.kills ? t(', kills ') + u.kills : ''}</span></h4><div class="bar"><u style="width:${100 * u.hp / u.maxHp}%"></u><span>HP ${u.hp}/${u.maxHp}</span></div><div class="bar tu"><u style="width:${100 * u.tu / u.maxTu}%"></u><u class="cost" style="width:0"></u><span>${t('AP')} ${u.tu}/${u.maxTu}</span></div><p>${t(u.p.info)}</p>`;
    const btn = (name, sub, on, off, fn, title, short) => { const b = document.createElement('button'); b.innerHTML = `${name}<small>${sub}</small>`; b.className = (on ? 'on' : '') + (short ? ' short' : ''); b.disabled = off || !mine; b.title = title || ''; b.onclick = () => { fn(); b.blur(); }; acts.append(b); };
    u.p.modes.forEach((k, i) => {
      const m = MODES[k], n = u.ammo[k];
      btn(`${i + 1}. ${t(m.name)}`, `${m.tu} ${t('AP')}${m.ammo ? t(', left: ') + n : ''}`, S.mode === k, m.ammo && !n, () => setMode(k), (m.kind === 'heal' ? t('Heals {0} HP, self or adjacent ally', m.heal) : `${t('Damage')} ${m.dmg[0]}–${m.dmg[1]}${m.shots > 1 ? ' × ' + m.shots : ''}, ${t('accuracy')} ${m.acc}, ${t('range')} ${Math.floor(m.max)}${m.radius ? t(', radius ') + m.radius : ''}${m.pierce ? t(', ignores armour') : ''}`) + (u.tu < m.tu ? '. ' + t('Not enough AP, you can only aim') : ''), u.tu < m.tu);
    });
    btn(`<span class="ow">${t('Overwatch')}</span>`, G.owCost(u) + ' ' + t('AP') + ', O', u.ow, u.ow || u.tu < G.owCost(u), () => doOw(), t('Fires once at the first enemy that moves in sight. Paid for now, stays on until it fires or the piece acts'), !u.ow && u.tu < G.owCost(u));
    if (u.type === 'K') { const r = G.castleRooks(u.side); btn(t('Castling'), G.castled[u.side] ? t('already used') : S.check.length ? t('not while in check') : RULES.castleTU + ' ' + t('AP'), S.mode === 'castle', !r.length, () => setMode('castle'), t('Swap places with your rook')); }
  }
  function setMode(k) { if (!S.sel || S.busy) return; closeAsk(); tap = null; S.mode = S.mode === k && k !== S.sel.p.modes[0] ? S.sel.p.modes[0] : k; S.path = null; S.blast = null; recalc(); refreshPanel(); if (MODES[S.mode] && MODES[S.mode].kind === 'heal') toast(t(S.odds.length ? 'Click the wounded piece' : 'Nobody wounded within reach')); }
  function doOw() { const u = S.sel; if (!u || S.busy) return; if (u.tu < G.owCost(u)) return toast(t('Not enough AP')); act(() => G.overwatch(u)); }
  function next(d) {
    if (S.busy || !human(G.turn)) return;
    if (G.active) { select(G.active); return view.glide(G.active.x, G.active.y); }
    const l = G.team(G.turn), i = l.indexOf(S.sel), u = l[(i + d + l.length) % l.length] || l[0]; select(u); view.glide(u.x, u.y);
  }

  // ---- Ввод ------------------------------------------------------------------
  const cv = $('cv'), ptr = new Map(); let drag = null, pinch = 0;
  cv.addEventListener('pointerdown', e => { ptr.set(e.pointerId, e); try { cv.setPointerCapture(e.pointerId); } catch (_) { /* синтетическое событие */ } drag = { x: e.clientX, y: e.clientY, moved: ptr.size > 1, button: e.button }; pinch = 0; });
  cv.addEventListener('pointermove', e => {
    if (ptr.has(e.pointerId) && drag) {
      const p = ptr.get(e.pointerId), dx = e.clientX - p.clientX, dy = e.clientY - p.clientY; ptr.set(e.pointerId, e);
      if (ptr.size === 2) { const [a, b] = [...ptr.values()], d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); if (pinch) view.zoom(d / pinch, (a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2); pinch = d; drag.moved = true; return; }
      if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 7) { drag.moved = true; hideTip(); view.pan(drag.x - p.clientX, drag.y - p.clientY); }
      if (drag.moved) view.pan(-dx, -dy);
      return;
    }
    if (e.pointerType !== 'touch') hoverAt(view.tile(e.clientX, e.clientY), e.clientX, e.clientY);
  });
  const up = e => {
    if (!ptr.delete(e.pointerId) || !drag) return;
    const d = drag; if (!ptr.size) drag = null;
    if (d.moved || e.type === 'pointercancel') return;
    if (d.button === 2) return cancel();
    if (d.button !== 0) return;
    const t = view.tile(e.clientX, e.clientY);
    if (e.pointerType === 'touch' && t && S.sel) {
      const q = G.unitAt(t.x, t.y), same = tap && tap.x === t.x && tap.y === t.y;
      if (!same && !(q && q.side === G.turn)) {
        tap = t; hoverAt(t, e.clientX, e.clientY);
        // для гранат и препятствий вместо второго касания — карточка с кнопкой
        const m = MODES[S.mode]; if (m && (m.kind === 'blast' ? S.blast && S.blast.p : objChance(t))) click(t, true);
        return;
      }
    }
    tap = null; click(t);
  };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  // после касания браузер тоже шлёт pointerleave — подсказку при этом не трогаем
  cv.addEventListener('pointerleave', e => { if (!drag && e.pointerType !== 'touch') { S.hover = null; S.path = null; S.blast = null; hideTip(); } });
  cv.addEventListener('contextmenu', e => e.preventDefault());
  cv.addEventListener('wheel', e => { e.preventDefault(); view.zoom(Math.exp(-e.deltaY * 0.0013), e.clientX, e.clientY); }, { passive: false });
  function cancel() { if (S.ask) return closeAsk(); if (!S.sel || S.busy) return; if (S.mode !== S.sel.p.modes[0]) setMode(S.sel.p.modes[0]); else if (!G.active) select(null); }
  const jump = e => { const r = $('mini').getBoundingClientRect(); view.center((e.clientX - r.left) / r.width * G.w - 0.5, (e.clientY - r.top) / r.height * G.h - 0.5); };
  $('mini').addEventListener('pointerdown', e => { try { $('mini').setPointerCapture(e.pointerId); } catch (_) { /* то же */ } jump(e); });
  $('mini').addEventListener('pointermove', e => { if (e.buttons) jump(e); });

  // Скролл у края окна: над полем полоса шире, над панелями — самая кромка, над кнопками не работает
  let mouse = null, edgeT = 0;
  addEventListener('pointermove', e => { mouse = e.pointerType === 'mouse' ? { x: e.clientX, y: e.clientY, on: e.target } : null; });
  document.documentElement.addEventListener('pointerleave', () => { mouse = null; });
  addEventListener('blur', () => { mouse = null; });
  function edge(dt) {
    if (!mouse || !G || drag || modal() || (mouse.on.closest && mouse.on.closest('button, #mini'))) { edgeT = 0; return [0, 0]; }
    const w = mouse.on === cv ? 32 : 8, f = (v, size) => (v < w ? -(1 - v / w) : v > size - 1 - w ? 1 - (size - 1 - v) / w : 0), g = v => v && Math.sign(v) * (0.35 + 0.65 * Math.min(1, Math.abs(v) * 1.3));
    const x = g(f(mouse.x, innerWidth)), y = g(f(mouse.y, innerHeight));
    edgeT = x || y ? edgeT + dt : 0;
    return edgeT > 0.12 ? [x, y] : [0, 0]; // короткая задержка от случайных касаний края
  }

  const keys = new Set(), modal = () => ['menu', 'help', 'curtain', 'over', 'lost'].some(m => !$(m).hidden);
  addEventListener('keydown', e => {
    if (!$('help').hidden && e.code === 'Escape') { $('help').hidden = true; return; }
    if (!G || modal() || e.ctrlKey || e.metaKey || e.altKey) return;
    keys.add(e.code);
    const n = /^(?:Digit|Numpad)([1-9])$/.exec(e.code);
    if (n && S.sel) { const k = S.sel.p.modes[n[1] - 1]; if (k && !(MODES[k].ammo && !S.sel.ammo[k])) setMode(k); }
    else if (e.code === 'Tab') { e.preventDefault(); next(e.shiftKey ? -1 : 1); }
    else if (e.code === 'Enter' && !e.repeat) { e.preventDefault(); if (S.ask) S.ask.go(); else endTurn(); }
    else if (e.code === 'KeyO') doOw();
    else if (e.code === 'KeyC') { const u = S.sel || G.king(Math.max(0, S.viewer)); view.glide(u.x, u.y); }
    else if (e.code === 'Escape') cancel();
    else if (e.code === 'KeyM') $('bSound').click();
    else if (e.code === 'KeyH') $('help').hidden = false;
  });
  addEventListener('keyup', e => keys.delete(e.code)); addEventListener('blur', () => keys.clear());

  $('asGo').onclick = () => { if (S.ask) S.ask.go(); }; $('asNo').onclick = closeAsk;
  $('bMore').onclick = () => { $('tools').classList.toggle('open'); $('bMore').blur(); };
  cv.addEventListener('pointerdown', () => $('tools').classList.remove('open'));
  $('bEnd').onclick = () => { $('bEnd').blur(); endTurn(); };
  $('bSpeed').onclick = e => { speed = speed === 1 ? 2 : speed === 2 ? 4 : 1; e.target.textContent = '×' + speed; e.target.blur(); };
  $('bSound').onclick = e => { sound = !sound; soundLabel(); $('bSound').blur(); };
  $('bHelp').onclick = $('mHelp').onclick = () => { $('help').hidden = false; }; $('hClose').onclick = () => { $('help').hidden = true; };
  $('bMenu').onclick = $('ovNew').onclick = () => { $('over').hidden = true; $('menu').hidden = false; };
  $('mBack').onclick = () => { $('menu').hidden = true; }; $('ovLook').onclick = () => { $('over').hidden = true; };
  $('help').style.zIndex = 11;
  $('setup').onsubmit = e => {
    e.preventDefault(); const d = new FormData(e.target), s = parseInt(d.get('seed'), 10);
    start({ mode: d.get('mode'), level: d.get('level'), size: d.get('size'), biome: d.get('biome'), fog: !!d.get('fog'), mirror: !!d.get('mirror'), tips: !!d.get('tips'), seed: s > 0 ? s : 1 + Math.floor(Math.random() * 999999) });
  };

  // ---- Язык ------------------------------------------------------------------
  function soundLabel() { $('bSound').textContent = t(sound ? 'Sound: on' : 'Sound: off'); }
  function relabel() {
    soundLabel();
    $('setup').elements.lang.value = CDI18n.lang;
    if (!G) return;
    closeAsk(); header(); rosters(); refreshPanel(); if (S.sel) recalc();
  }
  for (const r of $('setup').elements.lang) r.onchange = () => { CDI18n.set(r.value); relabel(); };
  CDI18n.apply(); relabel();

  // ---- Главный цикл ----------------------------------------------------------
  let last = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, Math.max(0, now - last) / 1000); last = now;
    const v = 900 * dt, k = (a, b) => (keys.has(a) || keys.has(b) ? v : 0);
    const dx = k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft'), dy = k('KeyS', 'ArrowDown') - k('KeyW', 'ArrowUp');
    const [ex, ey] = edge(dt), mx = dx + ex * v, my = dy + ey * v;
    if (mx || my) {
      view.pan(mx, my);
      if (mouse && mouse.on === cv && !drag && !modal()) { const a = view.tile(mouse.x, mouse.y), h = S.hover; if (!a !== !h || (a && (a.x !== h.x || a.y !== h.y))) hoverAt(a, mouse.x, mouse.y); }
    }
    if (G) CDCoach.update(S, modal());
    view.frame(dt); requestAnimationFrame(loop);
  }
  // Фон меню — случайная карта
  { const g = new Game({ w: 44, h: 42, seed: 1 + Math.floor(Math.random() * 999999), fog: false }); view.load(g, ['meadow', 'desert', 'winter'][g.opts.seed % 3]); view.center(22, 21); }
  requestAnimationFrame(loop);
  window.CD = { get G() { return G; }, S, view, start, click, endTurn, hoverAt };
})();
