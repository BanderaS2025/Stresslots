/* ═══════════════════════════════════════════════════════════
   STRESS SLOTS — app.js
   Механика слотов: символы, выплаты, анимации, статистика
═══════════════════════════════════════════════════════════ */

const tg = window.Telegram?.WebApp;
if (tg) { tg.ready(); tg.expand(); }


// ══════════════════════════════════════════════════════════
// СИМВОЛЫ И ВЫПЛАТЫ
// ══════════════════════════════════════════════════════════

const SYMBOLS = [
  { emoji: '💎', name: 'Diamond',  weight: 1,  mult: 50  }, // самый редкий
  { emoji: '7️⃣',  name: 'Seven',   weight: 2,  mult: 30  },
  { emoji: '🎰', name: 'Slots',   weight: 3,  mult: 20  },
  { emoji: '⭐', name: 'Star',    weight: 5,  mult: 10  },
  { emoji: '🍋', name: 'Lemon',   weight: 8,  mult: 5   },
  { emoji: '🍒', name: 'Cherry',  weight: 10, mult: 3   },
  { emoji: '🍊', name: 'Orange',  weight: 10, mult: 2   },
  { emoji: '🫐', name: 'Berry',   weight: 12, mult: 1.5 },
];

// Специальные комбинации
const SPECIAL_COMBOS = [
  { symbols: ['💎','💎','💎'], mult: 50,  label: 'JACKPOT! 💎',     big: true  },
  { symbols: ['7️⃣','7️⃣','7️⃣'],  mult: 30,  label: 'LUCKY SEVEN! 7', big: true  },
  { symbols: ['🎰','🎰','🎰'], mult: 20,  label: 'SLOTS! 🎰',        big: true  },
  { symbols: ['⭐','⭐','⭐'], mult: 10,  label: 'TRIPLE STAR! ⭐',   big: false },
];

// Начальный баланс и ставка
const START_BALANCE = 1000;
const SPIN_DURATION = 1800; // мс — полная анимация


// ══════════════════════════════════════════════════════════
// СОСТОЯНИЕ
// ══════════════════════════════════════════════════════════
let state = loadState();

function loadState() {
  try {
    const s = localStorage.getItem('ss_state');
    return s ? JSON.parse(s) : defaultState();
  } catch(e) { return defaultState(); }
}
function defaultState() {
  return { balance: START_BALANCE, bet: 10, spins: 0, wins: 0, bestWin: 0 };
}
function save() {
  localStorage.setItem('ss_state', JSON.stringify(state));
}


// ══════════════════════════════════════════════════════════
// ВЗВЕШЕННЫЙ СЛУЧАЙНЫЙ ВЫБОР СИМВОЛА
// ══════════════════════════════════════════════════════════
function weightedRandom() {
  const totalWeight = SYMBOLS.reduce((s, sym) => s + sym.weight, 0);
  let rand = Math.random() * totalWeight;
  for (const sym of SYMBOLS) {
    rand -= sym.weight;
    if (rand <= 0) return sym;
  }
  return SYMBOLS[SYMBOLS.length - 1];
}


// ══════════════════════════════════════════════════════════
// ИНИЦИАЛИЗАЦИЯ БАРАБАНОВ
// ══════════════════════════════════════════════════════════
function initReels() {
  for (let i = 0; i < 3; i++) {
    const inner = document.getElementById('reel-inner-' + i);
    inner.innerHTML = '';
    // Заполняем барабан случайными символами (минимум 20 для анимации)
    const count = 24;
    for (let j = 0; j < count; j++) {
      const sym = weightedRandom();
      const div = document.createElement('div');
      div.className = 'symbol';
      div.textContent = sym.emoji;
      inner.appendChild(div);
    }
  }
}


// ══════════════════════════════════════════════════════════
// ОГНИ
// ══════════════════════════════════════════════════════════
function initLights() {
  const container = document.getElementById('lights');
  container.innerHTML = '';
  for (let i = 0; i < 12; i++) {
    const d = document.createElement('div');
    d.className = 'light';
    d.style.animationDelay = (-i * 0.1) + 's';
    container.appendChild(d);
  }
}


// ══════════════════════════════════════════════════════════
// ТАБЛИЦА ВЫПЛАТ
// ══════════════════════════════════════════════════════════
function renderPaytable() {
  const grid = document.getElementById('paytable-grid');
  const rows = [
    ...SPECIAL_COMBOS.map(c => ({
      combo: c.symbols.join(''),
      name: c.label,
      mult: c.mult + 'x',
      id: c.symbols[0],
    })),
    ...SYMBOLS.filter(s => !SPECIAL_COMBOS.find(c => c.symbols[0] === s.emoji))
      .map(s => ({
        combo: s.emoji + s.emoji + s.emoji,
        name: s.name,
        mult: s.mult + 'x',
        id: s.emoji,
      })),
  ];

  grid.innerHTML = rows.map(r => `
    <div class="paytable-row" id="pt-${r.id.codePointAt(0)}">
      <span class="pt-combo">${r.combo}</span>
      <span class="pt-name">${r.name}</span>
      <span class="pt-mult">${r.mult}</span>
    </div>
  `).join('');
}


// ══════════════════════════════════════════════════════════
// ОСНОВНОЙ СПИН
// ══════════════════════════════════════════════════════════
let isSpinning = false;

async function spin() {
  if (isSpinning) return;
  if (state.balance < state.bet) {
    showResult('❌ Not enough coins!', '', 'lose');
    tg?.HapticFeedback?.notificationOccurred('error');
    return;
  }

  isSpinning = true;

  // Списываем ставку
  state.balance -= state.bet;
  state.spins++;
  save();
  updateUI();

  // UI — начало спина
  const btn    = document.getElementById('btn-spin');
  const lights = document.getElementById('lights');
  btn.disabled = true;
  btn.classList.add('spinning');
  lights.classList.add('spinning');
  document.getElementById('win-line').classList.remove('glow');
  clearResult();

  // Определяем финальные символы ЗАРАНЕЕ
  const results = [weightedRandom(), weightedRandom(), weightedRandom()];

  // Анимируем барабаны с задержкой
  const promises = results.map((sym, i) =>
    animateReel(i, sym, i * 300)
  );
  await Promise.all(promises);

  // Оцениваем результат
  const winData = evaluateWin(results);

  // Обновляем баланс
  if (winData.amount > 0) {
    state.balance += winData.amount;
    state.wins++;
    if (winData.amount > state.bestWin) state.bestWin = winData.amount;
    save();

    // Подсветка строки в таблице
    highlightPaytableRow(results[0].emoji);

    // Линия выигрыша
    document.getElementById('win-line').classList.add('glow');

    // Haptic
    if (winData.big) {
      tg?.HapticFeedback?.notificationOccurred('success');
      setTimeout(() => showWinOverlay(winData), 200);
    } else {
      tg?.HapticFeedback?.impactOccurred('medium');
    }

    showResult(winData.label, '+' + winData.amount, winData.big ? 'big' : 'win');
  } else {
    tg?.HapticFeedback?.impactOccurred('light');
    showResult(getLoosePhrase(), '', 'lose');
  }

  updateUI();

  // Конец спина
  btn.disabled = false;
  btn.classList.remove('spinning');
  lights.classList.remove('spinning');
  isSpinning = false;

  // Баланс кончился?
  if (state.balance < Math.min(...[10]) && state.balance < state.bet) {
    setTimeout(() => {
      showResult('💸 Out of coins! Reset to continue.', '', 'lose');
    }, 1000);
  }
}


// ══════════════════════════════════════════════════════════
// АНИМАЦИЯ БАРАБАНА
// ══════════════════════════════════════════════════════════
function animateReel(reelIndex, finalSymbol, delay) {
  return new Promise(resolve => {
    setTimeout(() => {
      const inner = document.getElementById('reel-inner-' + reelIndex);
      const symbolH = parseInt(getComputedStyle(document.documentElement)
        .getPropertyValue('--symbol-h')) || 80;

      // Добавляем финальный символ в конец
      const finalDiv = document.createElement('div');
      finalDiv.className = 'symbol';
      finalDiv.textContent = finalSymbol.emoji;
      inner.appendChild(finalDiv);

      const totalSymbols = inner.children.length;
      const spinSymbols  = totalSymbols - 1; // все кроме последнего
      const totalDist    = spinSymbols * symbolH;
      const spinDuration = SPIN_DURATION - delay;

      // Резкий старт без easing, финиш с bounce
      inner.style.transition = `transform ${spinDuration}ms cubic-bezier(0.1, 0.0, 0.3, 1.0)`;
      inner.style.transform  = `translateY(-${totalDist}px)`;

      setTimeout(() => {
        // Сброс без анимации — показываем финальный символ
        inner.style.transition = 'none';
        inner.style.transform  = `translateY(-${(totalSymbols - 1) * symbolH}px)`;

        // Маленький bounce
        setTimeout(() => {
          inner.style.transition = 'transform 0.15s ease-out';
          inner.style.transform  = `translateY(-${(totalSymbols - 1) * symbolH - 4}px)`;
          setTimeout(() => {
            inner.style.transform = `translateY(-${(totalSymbols - 1) * symbolH}px)`;
            resolve();
          }, 150);
        }, 20);
      }, spinDuration);

    }, delay);
  });
}


// ══════════════════════════════════════════════════════════
// ОЦЕНКА РЕЗУЛЬТАТА
// ══════════════════════════════════════════════════════════
function evaluateWin(results) {
  const emojis = results.map(r => r.emoji);

  // Проверяем специальные комбинации
  for (const combo of SPECIAL_COMBOS) {
    if (emojis[0] === combo.symbols[0] &&
        emojis[1] === combo.symbols[1] &&
        emojis[2] === combo.symbols[2]) {
      return {
        amount: Math.floor(state.bet * combo.mult),
        label:  combo.label,
        big:    combo.big,
      };
    }
  }

  // Три одинаковых
  if (emojis[0] === emojis[1] && emojis[1] === emojis[2]) {
    const sym = results[0];
    return {
      amount: Math.floor(state.bet * sym.mult),
      label:  'THREE ' + sym.name.toUpperCase() + 'S! ' + sym.emoji,
      big:    sym.mult >= 10,
    };
  }

  // Два одинаковых (малый выигрыш — возврат ставки)
  if (emojis[0] === emojis[1] || emojis[1] === emojis[2] || emojis[0] === emojis[2]) {
    return {
      amount: Math.floor(state.bet * 0.5),
      label:  'PAIR ' + emojis[0],
      big:    false,
    };
  }

  return { amount: 0, label: '', big: false };
}


// ══════════════════════════════════════════════════════════
// UI ОБНОВЛЕНИЯ
// ══════════════════════════════════════════════════════════
function updateUI() {
  // Баланс
  const balEl = document.getElementById('balance');
  balEl.textContent = state.balance;
  balEl.classList.remove('bump');
  void balEl.offsetWidth;
  balEl.classList.add('bump');

  // Ставка
  document.getElementById('bet-value').textContent = state.bet;

  // Статистика
  document.getElementById('stat-spins').textContent = state.spins;
  document.getElementById('stat-wins').textContent  = state.wins;
  document.getElementById('stat-best').textContent  = state.bestWin;
}

function showResult(text, amount, type) {
  const textEl   = document.getElementById('result-text');
  const amountEl = document.getElementById('result-amount');

  textEl.textContent = text;
  textEl.className   = 'result-text ' + type;

  amountEl.classList.remove('show');
  if (amount) {
    void amountEl.offsetWidth;
    amountEl.textContent = amount;
    amountEl.className   = 'result-amount show';
    amountEl.style.color = type === 'lose' ? 'var(--red)' : 'var(--gold2)';
  } else {
    amountEl.textContent = '';
  }
}

function clearResult() {
  document.getElementById('result-text').textContent  = '';
  document.getElementById('result-amount').textContent = '';
  document.getElementById('result-amount').classList.remove('show');
}

function highlightPaytableRow(emoji) {
  // Убираем прошлую подсветку
  document.querySelectorAll('.paytable-row').forEach(r => r.classList.remove('highlight'));
  // Ищем нужную строку
  const id = emoji.codePointAt(0);
  const row = document.getElementById('pt-' + id);
  if (row) {
    row.classList.add('highlight');
    setTimeout(() => row.classList.remove('highlight'), 3000);
  }
}

// Случайные фразы при проигрыше
const LOSE_PHRASES = [
  'No luck this time...',
  'Almost! Try again 🎲',
  'The house always wins... or does it?',
  'Spin again! 🔄',
  'So close...',
  'Fortune favors the bold. Spin!',
  'Not today. Maybe next spin!',
];
function getLoosePhrase() {
  return LOSE_PHRASES[Math.floor(Math.random() * LOSE_PHRASES.length)];
}


// ══════════════════════════════════════════════════════════
// WIN OVERLAY (большой выигрыш)
// ══════════════════════════════════════════════════════════
function showWinOverlay(winData) {
  const overlay = document.getElementById('win-overlay');

  const emojis = { 'JACKPOT': '💎', 'LUCKY': '7️⃣', 'SLOTS': '🎰', 'TRIPLE': '⭐' };
  const key = Object.keys(emojis).find(k => winData.label.includes(k));
  document.getElementById('win-overlay-emoji').textContent  = key ? emojis[key] : '🏆';
  document.getElementById('win-overlay-title').textContent  = winData.label;
  document.getElementById('win-overlay-amount').textContent = '+' + winData.amount;

  overlay.classList.add('show');
  launchConfetti();

  // Убираем оверлей через 2.5 сек
  setTimeout(() => overlay.classList.remove('show'), 2500);
}

// Конфетти
function launchConfetti() {
  const colors = ['#F59E0B','#FCD34D','#10B981','#EF4444','#818CF8','#F472B6'];
  for (let i = 0; i < 50; i++) {
    const el = document.createElement('div');
    el.className = 'confetti-piece';
    el.style.background = colors[Math.floor(Math.random() * colors.length)];
    el.style.left   = Math.random() * 100 + 'vw';
    el.style.top    = '-10px';
    el.style.width  = (6 + Math.random() * 8) + 'px';
    el.style.height = (6 + Math.random() * 8) + 'px';
    el.style.animationDuration  = (1.2 + Math.random() * 1.5) + 's';
    el.style.animationDelay     = (Math.random() * 0.5) + 's';
    el.style.transform = `rotate(${Math.random()*360}deg)`;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 3000);
  }
}


// ══════════════════════════════════════════════════════════
// СТАВКА
// ══════════════════════════════════════════════════════════
function changeBet(delta) {
  if (isSpinning) return;
  const newBet = state.bet + delta;
  if (newBet < 10 || newBet > state.balance) return;
  state.bet = newBet;
  save();
  updateUI();
  tg?.HapticFeedback?.selectionChanged();
}

function setMaxBet() {
  if (isSpinning) return;
  // MAX = 20% от баланса, но не меньше 10 и не больше 500
  const max = Math.min(500, Math.max(10, Math.floor(state.balance * 0.2 / 10) * 10));
  state.bet = max;
  save();
  updateUI();
  tg?.HapticFeedback?.impactOccurred('medium');
}


// ══════════════════════════════════════════════════════════
// СБРОС
// ══════════════════════════════════════════════════════════
function resetGame() {
  if (isSpinning) return;
  state = defaultState();
  save();
  initReels();
  updateUI();
  clearResult();
  document.getElementById('win-line').classList.remove('glow');
  document.querySelectorAll('.paytable-row').forEach(r => r.classList.remove('highlight'));
  tg?.HapticFeedback?.impactOccurred('heavy');
}


// ══════════════════════════════════════════════════════════
// ИНИЦИАЛИЗАЦИЯ
// ══════════════════════════════════════════════════════════
document.addEventListener('DOMContentLoaded', () => {
  initLights();
  initReels();
  renderPaytable();
  updateUI();

  // Если баланс ниже минимальной ставки — сбрасываем ставку
  if (state.bet > state.balance) {
    state.bet = 10;
    save();
  }
});
