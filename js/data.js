// Игровые данные: местность, фигуры, оружие. Весь баланс — здесь.
(function (root) {
  'use strict';

  // Покрытие земли: mul — множитель стоимости шага
  const GROUND = {
    grass:  { name: 'Grass', mul: 1 },
    road:   { name: 'Road', mul: 0.75 },
    floor:  { name: 'Floor', mul: 1 },
    mud:    { name: 'Bog', mul: 1.5 },
    rubble: { name: 'Rubble', mul: 1.5 },
    bridge: { name: 'Bridge', mul: 1 },
    water:  { name: 'Water', mul: 1, block: true },
  };

  // Объекты. cover: 1 — половинчатое, 2 — полное. opacity: 9 — глухая преграда.
  const OBJ = {
    tree:    { name: 'Tree', block: true, cover: 1, opacity: 1, hp: 40 },
    bush:    { name: 'Bush', block: false, cover: 0, opacity: 0.5, hp: 5, mul: 1.5 },
    rock:    { name: 'Rock', block: true, cover: 2, opacity: 9, hp: 160 },
    statue:  { name: 'Fallen statue', block: true, cover: 2, opacity: 9, hp: 90 },
    wall:    { name: 'Wall', block: true, cover: 2, opacity: 9, hp: 60 },
    window:  { name: 'Window', block: true, cover: 1, opacity: 0, hp: 25 },
    crate:   { name: 'Crates', block: true, cover: 1, opacity: 0, hp: 35 },
    sandbag: { name: 'Sandbags', block: true, cover: 1, opacity: 0, hp: 55 },
    barrel:  { name: 'Fuel barrel', block: true, cover: 1, opacity: 0, hp: 10, explosive: true },
  };

  // kind: gun | melee | blast | heal
  // opt — дистанция без штрафа, fall — штраф точности за клетку дальше, max — предел
  const M = {
    rifleSnap:  { kind: 'gun', name: 'Snap shot', tu: 14, acc: 64, shots: 1, dmg: [18, 28], opt: 7, fall: 3.5, max: 18, tdmg: 8, snd: 'rifle' },
    rifleAim:   { kind: 'gun', name: 'Aimed shot', tu: 24, acc: 88, shots: 1, dmg: [20, 30], opt: 10, fall: 3, max: 20, tdmg: 8, snd: 'rifle' },
    rifleBurst: { kind: 'gun', name: 'Burst', tu: 28, acc: 46, shots: 3, dmg: [17, 26], opt: 5, fall: 4.5, max: 14, tdmg: 8, snd: 'rifle' },
    grenade:    { kind: 'blast', name: 'Grenade', tu: 18, acc: 90, dmg: [26, 38], radius: 1.5, opt: 5, fall: 6, max: 9, ammo: 1, tdmg: 60, arc: true, snd: 'boom' },
    minigun:    { kind: 'gun', name: 'Minigun', tu: 22, acc: 50, shots: 5, dmg: [14, 21], opt: 6, fall: 3.5, max: 16, tdmg: 14, snd: 'mg' },
    rocket:     { kind: 'blast', name: 'Rocket', tu: 32, acc: 88, dmg: [42, 60], radius: 2, opt: 9, fall: 3, max: 20, ammo: 2, tdmg: 130, snd: 'boom' },
    sniperSnap: { kind: 'gun', name: 'Quick shot', tu: 24, acc: 70, shots: 1, dmg: [30, 42], opt: 13, fall: 2.5, max: 20, close: 5, tdmg: 20, snd: 'sniper' },
    sniperAim:  { kind: 'gun', name: 'Precise shot', tu: 38, acc: 98, shots: 1, dmg: [36, 52], opt: 17, fall: 2, max: 25, close: 5, tdmg: 20, snd: 'sniper' },
    medkit:     { kind: 'heal', name: 'Medkit', tu: 18, heal: 35, max: 1.5, ammo: 2, snd: 'heal' },
    shotgun:    { kind: 'gun', name: 'Shotgun', tu: 18, acc: 92, shots: 1, dmg: [30, 46], opt: 3, fall: 9, max: 9, tdmg: 25, snd: 'shotgun' },
    sabre:      { kind: 'melee', name: 'Sabre', tu: 14, acc: 90, shots: 1, dmg: [34, 48], max: 1.5, pierce: true, snd: 'blade' },
    plasma:     { kind: 'gun', name: 'Plasma', tu: 18, acc: 76, shots: 1, dmg: [28, 40], opt: 9, fall: 3, max: 20, tdmg: 30, snd: 'plasma' },
    plasmaBurst:{ kind: 'gun', name: 'Plasma volley', tu: 34, acc: 56, shots: 3, dmg: [26, 36], opt: 7, fall: 4, max: 16, tdmg: 30, snd: 'plasma' },
    pistol:     { kind: 'gun', name: 'Pistol', tu: 13, acc: 70, shots: 1, dmg: [15, 23], opt: 5, fall: 5, max: 12, tdmg: 5, snd: 'pistol' },
  };
  for (const k in M) M[k].key = k;

  // line: 'ortho' | 'diag' | 'both' — «линия силы»: +20 к точности строго вдоль линии
  const PIECES = {
    P: { name: 'Pawn', role: 'Rifleman', hp: 45, armor: 0, tu: 48, step: 4, vision: 15, value: 1, modes: ['rifleSnap', 'rifleAim', 'rifleBurst', 'grenade'],
         info: 'Cheap and mortal. Reaches the last row and becomes a queen.' },
    N: { name: 'Knight', role: 'Assault', hp: 75, armor: 3, tu: 60, step: 4, vision: 15, value: 3, jump: 8, modes: ['shotgun', 'sabre'],
         info: 'Leaps in an L over walls, water and heads. Only good up close.' },
    B: { name: 'Bishop', role: 'Sniper', hp: 50, armor: 0, tu: 50, step: 4, vision: 21, value: 3, line: 'diag', modes: ['sniperSnap', 'sniperAim', 'medkit'],
         info: 'Long range. +20 accuracy along diagonals. Carries two medkits.' },
    R: { name: 'Rook', role: 'Heavy', hp: 110, armor: 6, tu: 50, step: 5, vision: 15, value: 5, line: 'ortho', modes: ['minigun', 'rocket'],
         info: 'Armour, a minigun and two rockets. +20 accuracy along ranks and files.' },
    Q: { name: 'Queen', role: 'Elite', hp: 100, armor: 4, tu: 66, step: 4, vision: 17, value: 9, line: 'both', modes: ['plasma', 'plasmaBurst', 'sabre', 'grenade'],
         info: 'The best you have. +20 accuracy along any rank, file or diagonal.' },
    K: { name: 'King', role: 'Commander', hp: 100, armor: 2, tu: 40, step: 5, vision: 14, value: 40, modes: ['pistol'],
         info: 'If he dies, you lose. Takes at most 40 damage per turn. Allies within 5 tiles get +10 accuracy.' },
  };

  const RULES = { regen: 0.5, lineBonus: 20, auraBonus: 10, auraRadius: 5, owAcc: 0.75, owMin: 20, coverHalf: 22, coverFull: 42, bushCover: 12, castleTU: 20, jumpDodge: 15, kingCap: 40 };

  const api = { GROUND, OBJ, MODES: M, PIECES, RULES, BACK_ROW: ['R', 'N', 'B', 'Q', 'K', 'B', 'N', 'R'] };
  if (typeof module !== 'undefined') module.exports = api;
  root.CDData = api;
})(typeof window !== 'undefined' ? window : globalThis);
