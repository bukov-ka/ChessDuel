// Игровые данные: местность, фигуры, оружие. Весь баланс — здесь.
(function (root) {
  'use strict';

  // Покрытие земли: mul — множитель стоимости шага
  const GROUND = {
    grass:  { name: 'Трава', mul: 1 },
    road:   { name: 'Дорога', mul: 0.75 },
    floor:  { name: 'Пол', mul: 1 },
    mud:    { name: 'Топь', mul: 1.5 },
    rubble: { name: 'Обломки', mul: 1.5 },
    bridge: { name: 'Мост', mul: 1 },
    water:  { name: 'Вода', mul: 1, block: true },
  };

  // Объекты. cover: 1 — половинчатое, 2 — полное. opacity: 9 — глухая преграда.
  const OBJ = {
    tree:    { name: 'Дерево', block: true, cover: 1, opacity: 1, hp: 40 },
    bush:    { name: 'Куст', block: false, cover: 0, opacity: 0.5, hp: 5, mul: 1.5 },
    rock:    { name: 'Скала', block: true, cover: 2, opacity: 9, hp: 160 },
    statue:  { name: 'Павшая статуя', block: true, cover: 2, opacity: 9, hp: 90 },
    wall:    { name: 'Стена', block: true, cover: 2, opacity: 9, hp: 60 },
    window:  { name: 'Окно', block: true, cover: 1, opacity: 0, hp: 25 },
    crate:   { name: 'Ящики', block: true, cover: 1, opacity: 0, hp: 35 },
    sandbag: { name: 'Мешки с песком', block: true, cover: 1, opacity: 0, hp: 55 },
    barrel:  { name: 'Бочка с горючим', block: true, cover: 1, opacity: 0, hp: 10, explosive: true },
  };

  // kind: gun | melee | blast | heal
  // opt — дистанция без штрафа, fall — штраф точности за клетку дальше, max — предел
  const M = {
    rifleSnap:  { kind: 'gun', name: 'Навскидку', tu: 14, acc: 64, shots: 1, dmg: [18, 28], opt: 7, fall: 3.5, max: 18, tdmg: 8, snd: 'rifle' },
    rifleAim:   { kind: 'gun', name: 'Прицельно', tu: 24, acc: 88, shots: 1, dmg: [20, 30], opt: 10, fall: 3, max: 20, tdmg: 8, snd: 'rifle' },
    rifleBurst: { kind: 'gun', name: 'Очередь', tu: 28, acc: 46, shots: 3, dmg: [17, 26], opt: 5, fall: 4.5, max: 14, tdmg: 8, snd: 'rifle' },
    grenade:    { kind: 'blast', name: 'Граната', tu: 18, acc: 90, dmg: [26, 38], radius: 1.5, opt: 5, fall: 6, max: 9, ammo: 1, tdmg: 60, arc: true, snd: 'boom' },
    minigun:    { kind: 'gun', name: 'Пулемёт', tu: 22, acc: 50, shots: 5, dmg: [14, 21], opt: 6, fall: 3.5, max: 16, tdmg: 14, snd: 'mg' },
    rocket:     { kind: 'blast', name: 'Ракета', tu: 32, acc: 88, dmg: [42, 60], radius: 2, opt: 9, fall: 3, max: 20, ammo: 2, tdmg: 130, snd: 'boom' },
    sniperSnap: { kind: 'gun', name: 'Быстрый выстрел', tu: 24, acc: 70, shots: 1, dmg: [30, 42], opt: 13, fall: 2.5, max: 20, close: 5, tdmg: 20, snd: 'sniper' },
    sniperAim:  { kind: 'gun', name: 'Точный выстрел', tu: 38, acc: 98, shots: 1, dmg: [36, 52], opt: 17, fall: 2, max: 25, close: 5, tdmg: 20, snd: 'sniper' },
    medkit:     { kind: 'heal', name: 'Аптечка', tu: 18, heal: 35, max: 1.5, ammo: 2, snd: 'heal' },
    shotgun:    { kind: 'gun', name: 'Дробовик', tu: 18, acc: 92, shots: 1, dmg: [30, 46], opt: 3, fall: 9, max: 9, tdmg: 25, snd: 'shotgun' },
    sabre:      { kind: 'melee', name: 'Сабля', tu: 14, acc: 90, shots: 1, dmg: [34, 48], max: 1.5, pierce: true, snd: 'blade' },
    plasma:     { kind: 'gun', name: 'Плазма', tu: 18, acc: 76, shots: 1, dmg: [28, 40], opt: 9, fall: 3, max: 20, tdmg: 30, snd: 'plasma' },
    plasmaBurst:{ kind: 'gun', name: 'Залп плазмы', tu: 34, acc: 56, shots: 3, dmg: [26, 36], opt: 7, fall: 4, max: 16, tdmg: 30, snd: 'plasma' },
    pistol:     { kind: 'gun', name: 'Пистолет', tu: 13, acc: 70, shots: 1, dmg: [15, 23], opt: 5, fall: 5, max: 12, tdmg: 5, snd: 'pistol' },
  };
  for (const k in M) M[k].key = k;

  // line: 'ortho' | 'diag' | 'both' — «линия силы»: +20 к точности строго вдоль линии
  const PIECES = {
    P: { name: 'Пешка', role: 'Стрелок', hp: 45, armor: 0, tu: 48, step: 4, vision: 15, value: 1, modes: ['rifleSnap', 'rifleAim', 'rifleBurst', 'grenade'],
         info: 'Дешёвая и смертная. Дошла до последнего ряда — становится ферзём.' },
    N: { name: 'Конь', role: 'Штурмовик', hp: 75, armor: 3, tu: 60, step: 4, vision: 15, value: 3, jump: 8, modes: ['shotgun', 'sabre'],
         info: 'Скачет буквой «Г» через стены, воду и чужие головы. Хорош только вблизи.' },
    B: { name: 'Слон', role: 'Снайпер', hp: 50, armor: 0, tu: 50, step: 4, vision: 21, value: 3, line: 'diag', modes: ['sniperSnap', 'sniperAim', 'medkit'],
         info: 'Дальнобойный. По диагонали +20 к точности. Носит две аптечки.' },
    R: { name: 'Ладья', role: 'Тяжёлый', hp: 110, armor: 6, tu: 50, step: 5, vision: 15, value: 5, line: 'ortho', modes: ['minigun', 'rocket'],
         info: 'Броня, пулемёт и две ракеты. По вертикали и горизонтали +20 к точности.' },
    Q: { name: 'Ферзь', role: 'Элита', hp: 100, armor: 4, tu: 66, step: 4, vision: 17, value: 9, line: 'both', modes: ['plasma', 'plasmaBurst', 'sabre', 'grenade'],
         info: 'Лучшее, что у вас есть. +20 к точности по любой прямой и диагонали.' },
    K: { name: 'Король', role: 'Командир', hp: 100, armor: 2, tu: 40, step: 5, vision: 14, value: 40, modes: ['pistol'],
         info: 'Погиб — партия проиграна. За один ход теряет не больше 40 HP. Свои в радиусе 5 клеток стреляют на 10 точнее.' },
  };

  const RULES = { regen: 0.5, lineBonus: 20, auraBonus: 10, auraRadius: 5, owAcc: 0.75, owMin: 20, coverHalf: 22, coverFull: 42, bushCover: 12, castleTU: 20, jumpDodge: 15, kingCap: 40 };

  const api = { GROUND, OBJ, MODES: M, PIECES, RULES, BACK_ROW: ['R', 'N', 'B', 'Q', 'K', 'B', 'N', 'R'] };
  if (typeof module !== 'undefined') module.exports = api;
  root.CDData = api;
})(typeof window !== 'undefined' ? window : globalThis);
