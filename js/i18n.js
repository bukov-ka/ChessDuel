// Языки. Исходные строки в коде английские, русский — словарь. Язык берётся из локали браузера, выбор в меню запоминается.
(function (root) {
  'use strict';
  const RU = {
    'Grass': 'Трава',
    'Road': 'Дорога',
    'Floor': 'Пол',
    'Bog': 'Топь',
    'Rubble': 'Обломки',
    'Bridge': 'Мост',
    'Water': 'Вода',
    'Tree': 'Дерево',
    'Bush': 'Куст',
    'Rock': 'Скала',
    'Fallen statue': 'Павшая статуя',
    'Wall': 'Стена',
    'Window': 'Окно',
    'Crates': 'Ящики',
    'Sandbags': 'Мешки с песком',
    'Fuel barrel': 'Бочка с горючим',
    'Snap shot': 'Навскидку',
    'Aimed shot': 'Прицельно',
    'Burst': 'Очередь',
    'Grenade': 'Граната',
    'Minigun': 'Пулемёт',
    'Rocket': 'Ракета',
    'Quick shot': 'Быстрый выстрел',
    'Precise shot': 'Точный выстрел',
    'Medkit': 'Аптечка',
    'Shotgun': 'Дробовик',
    'Sabre': 'Сабля',
    'Plasma': 'Плазма',
    'Plasma volley': 'Залп плазмы',
    'Pistol': 'Пистолет',
    'Pawn': 'Пешка',
    'Knight': 'Конь',
    'Bishop': 'Слон',
    'Rook': 'Ладья',
    'Queen': 'Ферзь',
    'King': 'Король',
    'Rifleman': 'Стрелок',
    'Assault': 'Штурмовик',
    'Sniper': 'Снайпер',
    'Heavy': 'Тяжёлый',
    'Elite': 'Элита',
    'Commander': 'Командир',
    'Cheap and mortal. Reaches the last row and becomes a queen.': 'Дешёвая и смертная. Дошла до последнего ряда — становится ферзём.',
    'Leaps in an L over walls, water and heads. Only good up close.': 'Скачет буквой «Г» через стены, воду и чужие головы. Хорош только вблизи.',
    'Long range. +20 accuracy along diagonals. Carries two medkits.': 'Дальнобойный. По диагонали +20 к точности. Носит две аптечки.',
    'Armour, a minigun and two rockets. +20 accuracy along ranks and files.': 'Броня, пулемёт и две ракеты. По вертикали и горизонтали +20 к точности.',
    'The best you have. +20 accuracy along any rank, file or diagonal.': 'Лучшее, что у вас есть. +20 к точности по любой прямой и диагонали.',
    'If he dies, you lose. Takes at most 40 damage per turn. Allies within 5 tiles get +10 accuracy.': 'Погиб — партия проиграна. За один ход теряет не больше 40 HP. Свои в радиусе 5 клеток стреляют на 10 точнее.',
    'Distance': 'Дистанция',
    'Too close': 'Слишком близко',
    'Foliage': 'Листва',
    'Full cover': 'Полное укрытие',
    'Cover': 'Укрытие',
    'Target in a bush': 'Цель в кустах',
    'Power line': 'Линия силы',
    'King nearby': 'Король рядом',
    'Target leaping': 'Цель в прыжке',
    'Overwatch': 'Дозор',
    'White': 'Белые',
    'Black': 'Чёрные',
    'Black pawns promote here': 'Превращение чёрных пешек',
    'White pawns promote here': 'Превращение белых пешек',
    '−{0} AP, {1} left': '−{0} ОД, останется {1}',
    'Accuracy {0}%': 'Точность {0}%',
    'Out of reach': 'Не достать',
    'Spotted!': 'Замечен!',
    'Spotted: ': 'Замечены: ',
    'A pawn becomes a queen!': 'Пешка стала ферзём!',
    'Promotion to queen at {0}': 'Превращение в ферзя на {0}',
    'Overwatch!': 'Дозор!',
    '{0} fires from overwatch': '{0} стреляет из дозора',
    'Miss': 'Мимо',
    'Crit −': 'Крит −',
    'Bodyguards shield the king': 'Телохранители закрыли короля',
    '{0}: {1} is out ({2})': '{0}: {1} выбывает ({2})',
    'Castling': 'Рокировка',
    '{0}: castling': '{0}: рокировка',
    'Map no. {0}': 'Карта № {0}',
    'White to move': 'Ход: белые',
    'Black to move': 'Ход: чёрные',
    'Check!': 'Шах!',
    'Check! In their sights: ': 'Шах! На прицеле: ',
    'Your turn': 'Ваш ход',
    'The enemy king is in check': 'Вражеский король под шахом',
    'Checkmate. You win!': 'Мат. Победа!',
    'Your king has fallen': 'Ваш король пал',
    'White wins': 'Победили белые',
    'Black wins': 'Победили чёрные',
    'Turns played: {0}. Map no. {1}.': 'Сделано ходов: {0}. Карта № {1}.',
    'Pieces left': 'Уцелело фигур',
    'Kills': 'Сбито фигур',
    'Damage': 'Урон',
    'Accuracy': 'Точность',
    'Here': 'Сюда',
    'Full cover: −42 to hit a piece right behind it': 'Полное укрытие: −42 к попаданию по фигуре вплотную за ним',
    'Half cover: −22 to hit a piece right behind it': 'Половинчатое укрытие: −22 к попаданию по фигуре вплотную за ним',
    'Conceals whoever stands in it, −12': 'Скрывает стоящего, −12',
    '. Explodes': '. Взрывается',
    'Click to shoot the barrel': 'Щелчок: выстрелить в бочку',
    ', armour ': ', броня ',
    ', on overwatch': ', в дозоре',
    'crit': 'крит',
    'Not enough AP': 'Не хватает ОД',
    'Too far for this weapon': 'Слишком далеко для этого оружия',
    'No line of fire': 'Нет линии огня',
    'No charges left': 'Заряды кончились',
    'Already acting this turn: {0}': 'В этот ход уже действует {0}',
    'No line of fire or too far': 'Нет линии огня или слишком далеко',
    'Game over': 'Партия окончена',
    'Opponent\'s turn': 'Ход противника',
    'Turn ': 'Ход ',
    ', king in check': ', король под шахом',
    '{0}: HP {1}, AP {2}': '{0}: HP {1}, ОД {2}',
    '{0}: whereabouts unknown': '{0}: местоположение неизвестно',
    'Choose a piece': 'Выберите фигуру',
    'Only one acts per turn. Click it on the field or in the list above.': 'За ход действует только одна. Щёлкните по ней на поле или в списке сверху.',
    'White is thinking': 'Белые думают',
    'Black is thinking': 'Чёрные думают',
    'You can move the map meanwhile.': 'Карту можно двигать и сейчас.',
    ', kills ': ', сбито ',
    'AP': 'ОД',
    ', left: ': ', осталось ',
    'Heals {0} HP, self or adjacent ally': 'Лечит {0} HP себе или соседу',
    'accuracy': 'точность',
    'range': 'дальность',
    ', radius ': ', радиус ',
    ', ignores armour': ', игнорирует броню',
    'Fires once at the first enemy that moves in sight. Paid for now, stays on until it fires or the piece acts': 'Один выстрел по первому врагу, который двинется на виду. ОД тратятся сразу; дозор держится, пока не сработает или пока фигура не начнёт действовать',
    'Not enough AP, you can only aim': 'Не хватает ОД, можно только прицелиться',
    'Click the wounded piece': 'Щёлкните раненую фигуру',
    'Nobody wounded within reach': 'Рядом нет раненых',
    'already used': 'уже была',
    'not while in check': 'нельзя под шахом',
    'Swap places with your rook': 'Поменяться местами со своей ладьёй',
    'Sound: on': 'Звук: вкл',
    'Sound: off': 'Звук: выкл',
    'Chess Duel': 'Шахматная дуэль',
    'Battlefield': 'Поле боя',
    'Minimap': 'Миникарта',
    'Animation speed': 'Скорость анимации',
    'Sound (M)': 'Звук (M)',
    'Rules (H)': 'Правила (H)',
    'Rules': 'Правила',
    'New game': 'Новая партия',
    'Menu': 'Меню',
    'End turn': 'Завершить ход',
    'Sixteen pieces, one map, guns instead of good manners. One piece acts per turn. The game lasts until a king dies.': 'Шестнадцать фигур, одна карта, стволы вместо правил вежливости. За ход действует одна фигура. Партия длится до гибели короля.',
    'Opponent': 'Противник',
    'Computer': 'Компьютер',
    'Two players': 'Вдвоём',
    'Watch the AI': 'Смотреть ИИ',
    'Difficulty': 'Сложность',
    'Easy': 'Лёгкая',
    'Normal': 'Средняя',
    'Hard': 'Высокая',
    'Map': 'Карта',
    'Terrain': 'Местность',
    'Any': 'Любая',
    'Meadow': 'Луга',
    'Desert': 'Пустыня',
    'Winter': 'Зима',
    'Conditions': 'Условия',
    'Fog of war': 'Туман войны',
    'Mirrored map': 'Зеркальная карта',
    'Map number': 'Номер карты',
    'random': 'случайный',
    'Start game': 'Начать партию',
    'Back to game': 'Вернуться в игру',
    'Got it': 'Понятно',
    'Pass the device to your opponent. The field is hidden.': 'Передайте устройство сопернику. Поле скрыто.',
    'Start turn': 'Начать ход',
    'View the field': 'Осмотреть поле',
  };

  function initial() {
    let v = null;
    try { v = localStorage.getItem('chessduel.lang'); } catch (e) { /* хранилище недоступно */ }
    if (v === 'en' || v === 'ru') return v;
    return /^ru\b/i.test(navigator.language || '') ? 'ru' : 'en';
  }

  const api = {
    RU, lang: initial(),
    // t('Hits {0}', 5): перевод с подстановкой
    t(s, ...args) {
      const v = api.lang === 'ru' && Object.hasOwn(RU, s) ? RU[s] : s;
      return args.length ? v.replace(/\{(\d)\}/g, (m, i) => args[i]) : v;
    },
    set(lang) {
      api.lang = lang;
      try { localStorage.setItem('chessduel.lang', lang); } catch (e) { /* то же */ }
      api.apply();
    },
    // Переводит статичную разметку; исходные английские строки запоминаются при первом вызове
    apply() {
      if (!nodes) collect();
      document.documentElement.lang = api.lang;
      for (const n of nodes) n.set(api.t(n.key));
    },
  };
  let nodes = null;
  function collect() {
    nodes = [];
    const w = document.createTreeWalker(document.documentElement, NodeFilter.SHOW_TEXT);
    while (w.nextNode()) {
      const n = w.currentNode, key = n.nodeValue.trim();
      if (Object.hasOwn(RU, key) && n.parentElement.id !== 'bSound') { const [a, b] = n.nodeValue.split(key); nodes.push({ key, set: v => (n.nodeValue = a + v + b) }); }
    }
    for (const attr of ['title', 'aria-label', 'placeholder']) for (const el of document.querySelectorAll(`[${attr}]`)) {
      const key = el.getAttribute(attr);
      if (Object.hasOwn(RU, key)) nodes.push({ key, set: v => el.setAttribute(attr, v) });
    }
  }
  root.CDI18n = api;
})(window);
