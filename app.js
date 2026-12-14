'use strict';
/* ══════════════════════════════════════════════════════════════
   برنامج العمل والتركيز — JavaScript صافي (بدون مكتبات)
   كل البيانات في localStorage
   ══════════════════════════════════════════════════════════════ */

const K = {
  settings: 'fd.settings.v1',
  sessions: 'fd.sessions.v1',
  tasks: 'fd.tasks.v1',
  adhkar: 'fd.adhkar.v1',
  farm: 'fd.farm.v1',
  day: 'fd.day.v1',
  timer: 'fd.timer.v1',
  seeded: 'fd.seeded.v1'
};

const PLOT_CAPACITY = 50;   // دقيقة تركيز لإنضاج المحصول
const MAX_PLOTS = 9;
const RING_LEN = 603.19;    // 2πr حيث r = 96

/* ── أدوات تخزين ─────────────────────────────────────────── */
function load(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return fallback;
    const val = JSON.parse(raw);
    return (val === null || val === undefined) ? fallback : val;
  } catch (e) { return fallback; }
}
function save(key, val) {
  try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) {}
}
function uid() { return Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-3); }

/* ── تواريخ ──────────────────────────────────────────────── */
function dateKey(d) {
  const x = d ? new Date(d) : new Date();
  const m = String(x.getMonth() + 1).padStart(2, '0');
  const day = String(x.getDate()).padStart(2, '0');
  return x.getFullYear() + '-' + m + '-' + day;
}
function dayStart(dk) {
  const parts = dk.split('-').map(Number);
  return new Date(parts[0], parts[1] - 1, parts[2], 0, 0, 0, 0);
}
function shiftDay(dk, delta) {
  const d = dayStart(dk);
  d.setDate(d.getDate() + delta);
  return dateKey(d);
}
const AR_DAYS = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const AR_MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو',
  'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
function dayName(dk) { return AR_DAYS[dayStart(dk).getDay()]; }
function shortDate(dk) {
  const d = dayStart(dk);
  return d.getDate() + ' ' + AR_MONTHS[d.getMonth()];
}
function longDate(dk) {
  const d = dayStart(dk);
  return dayName(dk) + ' ' + d.getDate() + ' ' + AR_MONTHS[d.getMonth()] + ' ' + d.getFullYear();
}
function clockLabel(ts) {
  const d = new Date(ts);
  let h = d.getHours();
  const m = String(d.getMinutes()).padStart(2, '0');
  const suffix = h < 12 ? 'ص' : 'م';
  h = h % 12; if (h === 0) h = 12;
  return h + ':' + m + ' ' + suffix;
}

/* ── صياغة أرقام ─────────────────────────────────────────── */
function fmtClock(ms) {
  if (ms < 0) ms = 0;
  const total = Math.round(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const p = n => String(n).padStart(2, '0');
  return h > 0 ? h + ':' + p(m) + ':' + p(s) : p(m) + ':' + p(s);
}
function fmtMinutes(mins) {
  const m = Math.round(mins);
  if (m === 1) return 'دقيقة واحدة';
  if (m === 2) return 'دقيقتين';
  if (m < 60) return (m >= 3 && m <= 10) ? m + ' دقايق' : m + ' دقيقة';
  const h = Math.floor(m / 60), r = m % 60;
  const hs = h === 1 ? 'ساعة' : h === 2 ? 'ساعتين' : (h <= 10 ? h + ' ساعات' : h + ' ساعة');
  if (!r) return hs;
  const rs = r === 1 ? 'دقيقة' : r === 2 ? 'دقيقتين' : (r <= 10 ? r + ' دقايق' : r + ' دقيقة');
  return hs + ' و' + rs;
}
function fmtHours(mins) {
  const h = mins / 60;
  return (Math.round(h * 10) / 10).toString();
}

/* ── الأذكار الافتراضية (6) ──────────────────────────────── */
const DEFAULT_ADHKAR = [
  'أَصْبَحْنَا وَأَصْبَحَ الْمُلْكُ لِلَّهِ، وَالْحَمْدُ لِلَّهِ، لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ.',
  'اللَّهُمَّ بِكَ أَصْبَحْنَا، وَبِكَ أَمْسَيْنَا، وَبِكَ نَحْيَا، وَبِكَ نَمُوتُ، وَإِلَيْكَ النُّشُورُ.',
  'اللَّهُمَّ أَنْتَ رَبِّي لَا إِلَهَ إِلَّا أَنْتَ، خَلَقْتَنِي وَأَنَا عَبْدُكَ، وَأَنَا عَلَى عَهْدِكَ وَوَعْدِكَ مَا اسْتَطَعْتُ، أَعُوذُ بِكَ مِنْ شَرِّ مَا صَنَعْتُ، أَبُوءُ لَكَ بِنِعْمَتِكَ عَلَيَّ، وَأَبُوءُ بِذَنْبِي فَاغْفِرْ لِي، فَإِنَّهُ لَا يَغْفِرُ الذُّنُوبَ إِلَّا أَنْتَ.',
  'سُبْحَانَ اللَّهِ وَبِحَمْدِهِ، عَدَدَ خَلْقِهِ، وَرِضَا نَفْسِهِ، وَزِنَةَ عَرْشِهِ، وَمِدَادَ كَلِمَاتِهِ.',
  'اللَّهُمَّ عَافِنِي فِي بَدَنِي، اللَّهُمَّ عَافِنِي فِي سَمْعِي، اللَّهُمَّ عَافِنِي فِي بَصَرِي، لَا إِلَهَ إِلَّا أَنْتَ.',
  'اللَّهُمَّ انْفَعْنِي بِمَا عَلَّمْتَنِي، وَعَلِّمْنِي مَا يَنْفَعُنِي، وَزِدْنِي عِلْمًا، وَارْزُقْنِي فَهْمًا وَعَمَلًا بِمَا أَعْلَمُ.'
];
function defaultAdhkarItems() {
  return DEFAULT_ADHKAR.map((text, i) => ({ id: 'd' + i, text: text, checked: false }));
}

/* ── الحالة ──────────────────────────────────────────────── */
const state = {
  settings: Object.assign({ sound: true, snow: true }, load(K.settings, {})),
  sessions: load(K.sessions, []),
  tasks: load(K.tasks, {}),
  adhkar: load(K.adhkar, null),
  farm: load(K.farm, { plots: [], harvest: 0 }),
  day: load(K.day, null),
  timer: load(K.timer, null)
};
if (!state.adhkar || !Array.isArray(state.adhkar.items) || !state.adhkar.items.length) {
  state.adhkar = { items: defaultAdhkarItems() };
}
if (!state.day || !state.day.key) {
  state.day = { key: dateKey(), adhkarDone: false };
}
if (!Array.isArray(state.farm.plots)) state.farm.plots = [];
if (typeof state.farm.harvest !== 'number') state.farm.harvest = 0;

const persist = {
  settings: () => save(K.settings, state.settings),
  sessions: () => save(K.sessions, state.sessions),
  tasks: () => save(K.tasks, state.tasks),
  adhkar: () => save(K.adhkar, state.adhkar),
  farm: () => save(K.farm, state.farm),
  day: () => save(K.day, state.day),
  timer: () => save(K.timer, state.timer)
};

/* ── DOM ─────────────────────────────────────────────────── */
const $ = id => document.getElementById(id);
const el = {};

function cacheDom() {
  [
    'todayLabel', 'sessionTitle', 'timeDisplay', 'statusLine', 'progressBar', 'ringFg',
    'btnStart', 'btnPause', 'btnResume', 'btnReset', 'btnFinish', 'btnAdhkarQuick',
    'lastDurHint', 'quickDurations', 'inpHours', 'inpMins', 'btnSetDur',
    'statSessions', 'statMinutes', 'statTotal',
    'taskForm', 'taskInput', 'taskList', 'taskEmpty', 'taskCount', 'sessionLog', 'logEmpty', 'logTotal',
    'archiveList', 'archiveBox',
    'farmCanvas', 'farmLevel', 'farmHours', 'farmHarvest', 'farmPlots',
    'reportRange', 'reportKpis', 'reportChart', 'reportTasks', 'reportSessions', 'reportFoot', 'btnPrint',
    'adhkarSheet', 'adhkarList', 'adhkarProgressText', 'adhkarBar', 'btnAdhkarDone', 'btnAdhkarSkip',
    'btnAdhkarEdit', 'adhkarEditPanel', 'newAdhkarText', 'btnAddAdhkar', 'btnRestoreAdhkar', 'adhkarTitle',
    'gateHint', 'farmMilestones', 'farmNextHint',
    'settingsSheet', 'optSound', 'optSnow', 'btnExport', 'btnWipe', 'btnSettings',
    'toast', 'snow', 'tabbar'
  ].forEach(id => { el[id] = $(id); });
}

/* ── Toast ───────────────────────────────────────────────── */
let toastTimer = null;
function toast(msg) {
  el.toast.textContent = msg;
  el.toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.toast.classList.remove('show'), 2400);
}

/* ── صوت (WebAudio — مولّد داخل المتصفح) ─────────────────── */
let audioCtx = null;
function ensureAudio() {
  if (!state.settings.sound) return null;
  try {
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      audioCtx = new AC();
    }
    if (audioCtx.state === 'suspended') audioCtx.resume();
    return audioCtx;
  } catch (e) { return null; }
}
function playNotes(notes, opts) {
  const ctx = ensureAudio();
  if (!ctx) return;
  const o = opts || {};
  const now = ctx.currentTime + 0.02;
  notes.forEach(function (n, i) {
    const t = now + i * (o.gap || 0.24);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(n, t);
    const peak = (o.volume || 0.22);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(peak, t + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + (o.len || 1.5));
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + (o.len || 1.5) + 0.05);
  });
}
function chimeStart() {
  playNotes([523.25, 659.25, 783.99], { gap: 0.16, len: 1.6, volume: 0.16 });
}
function chimeEnd() {
  playNotes([880, 659.25, 523.25, 392], { gap: 0.26, len: 2.0, volume: 0.2 });
  setTimeout(function () { playNotes([523.25, 659.25, 783.99], { gap: 0.2, len: 2.2, volume: 0.14 }); }, 1400);
}

/* ══════════════════════════════════════════════════════════
   بيانات تجريبية أول مرة (بتتمسح من الإعدادات)
   ══════════════════════════════════════════════════════════ */
function seedDemoData() {
  if (load(K.seeded, false)) return;
  const today = dateKey();
  const plan = [
    { back: 5, sessions: [[9, 50, 'قراءة'], [14, 25, 'مراجعة كود'], [20, 50, 'برمجة']], tasks: ['مراجعة الفصل الثالث', 'تمرين كتابة', 'تجهيز خطة الأسبوع'] },
    { back: 4, sessions: [[10, 25, 'برمجة'], [19, 50, 'تصميم واجهة']], tasks: ['تحسين شاشة الدخول', 'قراءة مقال عن CSS Grid'] },
    { back: 3, sessions: [[8, 50, 'برمجة'], [13, 25, 'مراجعة كود'], [17, 50, 'قراءة'], [21, 25, 'حل مسائل']], tasks: ['إصلاح bug السلة', 'كتابة اختبارات', 'مراجعة PR'] },
    { back: 2, sessions: [[11, 50, 'برمجة'], [16, 25, 'قراءة']], tasks: ['تجهيز عرض العميل', 'قراءة 20 صفحة'] },
    { back: 1, sessions: [[9, 25, 'مراجعة كود'], [12, 50, 'برمجة'], [18, 50, 'تصميم واجهة']], tasks: ['تحديث الخطة', 'مراجعة تصميم المزرعة', 'تمرين رياضي'] }
  ];
  plan.forEach(function (p) {
    const dk = shiftDay(today, -p.back);
    p.sessions.forEach(function (s) {
      const d = dayStart(dk); d.setHours(s[0], Math.floor(Math.random() * 50), 0, 0);
      state.sessions.push({ id: uid(), title: s[2], minutes: s[1], ts: d.getTime(), day: dk });
    });
    state.tasks[dk] = p.tasks.map(function (t, i) {
      const d = dayStart(dk); d.setHours(8 + i, 15, 0, 0);
      return { id: uid(), title: t, done: i !== p.tasks.length - 1, ts: d.getTime() };
    });
  });
  state.tasks[today] = [
    { id: uid(), title: 'مراجعة العرض بتاع العميل', done: false, ts: Date.now() - 3600000 },
    { id: uid(), title: 'قراءة 20 صفحة', done: true, ts: Date.now() - 7200000 }
  ];
  state.farm.plots = [{ id: uid(), minutes: PLOT_CAPACITY }, { id: uid(), minutes: PLOT_CAPACITY }, { id: uid(), minutes: 32 }];
  state.farm.harvest = 2;
  save(K.seeded, true);
  persist.sessions(); persist.tasks(); persist.farm();
}

/* ══════════════════════════════════════════════════════════
   المؤقت — محسوب من الطوابع الزمنية الفعلية للجهاز
   ══════════════════════════════════════════════════════════ */
let pendingStart = false;
let tickHandle = null;

function lastDurMs() {
  const d = state.settings.lastDurMs;
  return (typeof d === 'number' && d >= 60000) ? d : 25 * 60000;
}
function setSelectedDuration(ms) {
  ms = Math.max(60000, Math.min(23 * 3600000 + 59 * 60000, ms));
  state.settings.lastDurMs = ms;
  persist.settings();
  if (!state.timer) updateTimerUI();
  renderDurationControls();
}
function timerRemaining() {
  const t = state.timer;
  if (!t) return lastDurMs();
  if (t.running) return t.endsAt - Date.now();
  if (t.paused) return t.endsAt - t.pausedAt;
  return t.durMs;
}
function timerElapsed() {
  const t = state.timer;
  if (!t) return 0;
  const ref = t.paused ? t.pausedAt : Date.now();
  return Math.max(0, Math.min(t.durMs, ref - t.startedAt));
}

function beginTimer() {
  const durMs = lastDurMs();
  const title = (el.sessionTitle.value || '').trim();
  state.timer = {
    durMs: durMs, startedAt: Date.now(), endsAt: Date.now() + durMs,
    running: true, paused: false, pausedAt: 0, title: title
  };
  persist.timer();
  if (!state.day.openedToday) {
    state.day.openedToday = true;
    persist.day();
    chimeStart();                       // الصوت الافتتاحي اليومي
    toast('يوم جديد — نبدأ بالتركيز');
  }
  startTicking();
  updateTimerUI();
}

function startTicking() {
  if (tickHandle) return;
  tickHandle = setInterval(tick, 250);
}
function stopTicking() {
  if (tickHandle) { clearInterval(tickHandle); tickHandle = null; }
}

function tick() {
  const t = state.timer;
  if (!t) { stopTicking(); updateTimerUI(); return; }
  if (t.running && Date.now() >= t.endsAt) {
    completeSession();
    return;
  }
  updateTimerUI();
}

function completeSession() {
  const t = state.timer;
  if (!t) return;
  const minutes = Math.max(1, Math.round(t.durMs / 60000));
  logSession(minutes, t.title, true);
  state.timer = null;
  persist.timer();
  stopTicking();
  chimeEnd();
  toast('خلصت الجلسة — اتسجلت ' + minutes + ' دقيقة ✓');
  updateTimerUI();
  renderAll();
}

function logSession(minutes, title, completed) {
  const now = new Date();
  state.sessions.push({
    id: uid(),
    title: (title || '').trim() || 'جلسة تركيز',
    minutes: minutes,
    ts: now.getTime(),
    day: dateKey(now),
    completed: !!completed
  });
  persist.sessions();
  plantFromSession(minutes);
}

function onStart() {
  if (state.timer && (state.timer.running || state.timer.paused)) return;
  if (!state.day.adhkarDone) {           // بوابة الأذكار أول جلسة في اليوم
    pendingStart = true;
    openAdhkar(true);
    return;
  }
  beginTimer();
}
function onPause() {
  const t = state.timer;
  if (!t || !t.running) return;
  t.pausedAt = Date.now();
  t.running = false;
  t.paused = true;
  persist.timer();
  stopTicking();
  updateTimerUI();
  toast('اتوقف مؤقتًا — كمّل لما تكون جاهز');
}
function onResume() {
  const t = state.timer;
  if (!t || !t.paused) return;
  const delta = Date.now() - t.pausedAt;
  t.endsAt += delta;
  t.startedAt += 0;
  t.paused = false;
  t.running = true;
  t.pausedAt = 0;
  persist.timer();
  startTicking();
  updateTimerUI();
}
function onReset() {
  state.timer = null;
  persist.timer();
  stopTicking();
  updateTimerUI();
  toast('اتضبط من الأول');
}
function onFinishEarly() {
  const t = state.timer;
  if (!t) return;
  const elapsed = timerElapsed();
  if (elapsed < 60000) { toast('الجلسة أقل من دقيقة — مش هتتسجل'); return; }
  const minutes = Math.max(1, Math.round(elapsed / 60000));
  logSession(minutes, t.title, false);
  state.timer = null;
  persist.timer();
  stopTicking();
  toast('اتسجلت ' + minutes + ' دقيقة من التركيز ✓');
  updateTimerUI();
  renderAll();
}

function updateTimerUI() {
  const t = state.timer;
  const remaining = timerRemaining();
  const dur = t ? t.durMs : lastDurMs();
  const progress = dur > 0 ? Math.min(1, Math.max(0, 1 - remaining / dur)) : 0;

  el.timeDisplay.textContent = fmtClock(remaining);
  el.ringFg.style.strokeDashoffset = String(RING_LEN * (1 - progress));
  el.progressBar.style.width = (progress * 100).toFixed(1) + '%';

  let status = 'جاهز للتركيز';
  if (t && t.running) status = 'شغال — سيب الموبايل وابدأ';
  else if (t && t.paused) status = 'متوقف مؤقتًا — اضغط استئناف';
  el.statusLine.textContent = status;

  el.btnStart.disabled = !!(t && (t.running || t.paused));
  el.btnPause.disabled = !(t && t.running);
  el.btnResume.disabled = !(t && t.paused);
  el.btnFinish.disabled = !t;
  el.btnReset.disabled = !t;

  const busy = !!(t && (t.running || t.paused));
  el.sessionTitle.disabled = busy;
  el.inpHours.disabled = busy;
  el.inpMins.disabled = busy;

  document.title = (t && t.running)
    ? '⏱ ' + fmtClock(remaining) + ' — ' + (t.title || 'تركيز')
    : 'برنامج العمل والتركيز';
}

function renderDurationControls() {
  const ms = lastDurMs();
  const mins = Math.round(ms / 60000);
  Array.prototype.forEach.call(el.quickDurations.querySelectorAll('.chip'), function (c) {
    c.classList.toggle('is-on', Number(c.dataset.min) === mins);
  });
  if (!(state.timer)) {
    el.inpHours.value = Math.floor(mins / 60);
    el.inpMins.value = mins % 60;
  }
  el.lastDurHint.textContent = 'آخر مدة: ' + fmtMinutes(mins);
}

function applyCustomDuration() {
  let h = parseInt(el.inpHours.value, 10);
  let m = parseInt(el.inpMins.value, 10);
  if (isNaN(h)) h = 0;
  if (isNaN(m)) m = 0;
  h = Math.max(0, Math.min(23, h));
  m = Math.max(0, Math.min(59, m));
  el.inpHours.value = h;
  el.inpMins.value = m;
  const total = h * 3600000 + m * 60000;
  if (total < 60000) { toast('اختار دقيقة واحدة على الأقل'); return; }
  if (state.timer) { toast('المؤقت شغال — اضغط إعادة ضبط الأول'); return; }
  setSelectedDuration(total);
  toast('اتظبطت المدة: ' + fmtMinutes(h * 60 + m));
}

/* ══════════════════════════════════════════════════════════
   المهام + السجل اليومي
   ══════════════════════════════════════════════════════════ */
function tasksToday() {
  const k = dateKey();
  if (!Array.isArray(state.tasks[k])) state.tasks[k] = [];
  return state.tasks[k];
}
function sessionsOfDay(dk) {
  return state.sessions.filter(s => s.day === dk).sort((a, b) => a.ts - b.ts);
}
function minutesOfDay(dk) {
  return sessionsOfDay(dk).reduce((a, s) => a + s.minutes, 0);
}

function addTask(title) {
  const t = (title || '').trim();
  if (!t) return;
  tasksToday().push({ id: uid(), title: t, done: false, ts: Date.now() });
  persist.tasks();
  renderTasks();
  toast('اتضافت المهمة ✓');
}
function toggleTask(id) {
  const list = tasksToday();
  const item = list.find(x => x.id === id);
  if (!item) return;
  item.done = !item.done;
  persist.tasks();
  renderTasks();
  if (item.done) toast('تمام — مهمة خلصت ✓');
}
function deleteTask(id) {
  const k = dateKey();
  state.tasks[k] = tasksToday().filter(x => x.id !== id);
  persist.tasks();
  renderTasks();
}

function renderTasks() {
  const list = tasksToday();
  const done = list.filter(t => t.done).length;
  el.taskCount.textContent = done + ' من ' + list.length;
  el.taskEmpty.hidden = list.length > 0;
  el.taskList.innerHTML = '';
  list.forEach(function (t) {
    const li = document.createElement('li');
    if (t.done) li.className = 'done';
    const btn = document.createElement('button');
    btn.className = 'check';
    btn.type = 'button';
    btn.textContent = '✓';
    btn.setAttribute('aria-label', t.done ? 'إلغاء الإنجاز' : 'تم');
    btn.addEventListener('click', () => toggleTask(t.id));
    const span = document.createElement('span');
    span.className = 'task-title';
    span.textContent = t.title;
    const del = document.createElement('button');
    del.className = 'del';
    del.type = 'button';
    del.textContent = '✕';
    del.setAttribute('aria-label', 'حذف المهمة');
    del.addEventListener('click', () => deleteTask(t.id));
    li.appendChild(btn); li.appendChild(span); li.appendChild(del);
    el.taskList.appendChild(li);
  });
  renderSessionLog();
  renderArchive();
  renderStats();
}

function renderSessionLog() {
  const dk = dateKey();
  const items = sessionsOfDay(dk).slice().reverse();
  const total = minutesOfDay(dk);
  el.logTotal.textContent = total ? fmtMinutes(total) : '';
  el.logEmpty.hidden = items.length > 0;
  el.sessionLog.innerHTML = '';
  items.forEach(function (s) {
    const li = document.createElement('li');
    const main = document.createElement('div');
    main.className = 'log-main';
    const title = document.createElement('span');
    title.className = 'log-title';
    title.textContent = s.title;
    const meta = document.createElement('span');
    meta.className = 'log-meta';
    meta.textContent = clockLabel(s.ts) + (s.completed === false ? ' · جلسة مختصرة' : '');
    main.appendChild(title); main.appendChild(meta);
    const min = document.createElement('span');
    min.className = 'log-min';
    min.textContent = fmtMinutes(s.minutes);
    li.appendChild(main); li.appendChild(min);
    el.sessionLog.appendChild(li);
  });
}

function renderArchive() {
  const today = dateKey();
  const days = Object.keys(state.tasks).filter(k => k !== today).sort().reverse().slice(0, 7);
  el.archiveList.innerHTML = '';
  if (!days.length) {
    const p = document.createElement('p');
    p.className = 'empty';
    p.textContent = 'مفيش أيام سابقة لسه.';
    el.archiveList.appendChild(p);
    return;
  }
  days.forEach(function (dk) {
    const wrap = document.createElement('div');
    wrap.className = 'archive-day';
    const h = document.createElement('h4');
    h.textContent = longDate(dk) + ' — ' + fmtMinutes(minutesOfDay(dk));
    const p = document.createElement('p');
    const ts = state.tasks[dk] || [];
    p.textContent = ts.length
      ? ts.map(t => (t.done ? '✓ ' : '• ') + t.title).join('   ')
      : 'مفيش مهام مسجلة.';
    wrap.appendChild(h); wrap.appendChild(p);
    el.archiveList.appendChild(wrap);
  });
}

function renderStats() {
  const dk = dateKey();
  const todaySessions = sessionsOfDay(dk);
  el.statSessions.textContent = todaySessions.length;
  el.statMinutes.textContent = minutesOfDay(dk);
  const all = state.sessions.reduce((a, s) => a + s.minutes, 0);
  el.statTotal.textContent = fmtHours(all);
}

/* ══════════════════════════════════════════════════════════
   الأذكار والأدعية
   ══════════════════════════════════════════════════════════ */
let adhkarGate = false;

function resetAdhkarChecks() {
  state.adhkar.items.forEach(i => { i.checked = false; });
  persist.adhkar();
}

function openAdhkar(gate) {
  adhkarGate = !!gate;
  el.adhkarTitle.textContent = gate ? 'أذكار بداية اليوم' : 'الأذكار والأدعية';
  el.btnAdhkarDone.textContent = gate ? 'أتممت القراءة — ابدأ التايمر' : 'تم';
  el.btnAdhkarSkip.hidden = !gate;
  el.adhkarSheet.hidden = false;
  document.body.style.overflow = 'hidden';
  document.body.classList.add('sheet-open');
  renderAdhkar();
}
function closeAdhkar() {
  el.adhkarSheet.hidden = true;
  document.body.style.overflow = '';
  document.body.classList.remove('sheet-open');
  el.btnAdhkarEdit.classList.remove('is-on');
  el.adhkarEditPanel.hidden = true;
  adhkarGate = false;
}
function toggleAdhkarRead(id) {
  const item = state.adhkar.items.find(i => i.id === id);
  if (!item) return;
  item.checked = !item.checked;
  persist.adhkar();
  renderAdhkar();
}
function addAdhkar(text) {
  const t = (text || '').trim();
  if (!t) { toast('اكتب الذكر الأول'); return; }
  state.adhkar.items.push({ id: uid(), text: t, checked: false });
  persist.adhkar();
  renderAdhkar();
  toast('اتضاف الذكر ✓');
}
function deleteAdhkar(id) {
  state.adhkar.items = state.adhkar.items.filter(i => i.id !== id);
  persist.adhkar();
  renderAdhkar();
}
function restoreAdhkar() {
  if (!window.confirm('هترجع الأذكار الافتراضية وتتمسح الإضافات؟')) return;
  state.adhkar.items = defaultAdhkarItems();
  persist.adhkar();
  renderAdhkar();
  toast('رجعت الأذكار الافتراضية');
}

function renderAdhkar() {
  const items = state.adhkar.items;
  const done = items.filter(i => i.checked).length;
  el.adhkarProgressText.textContent = done + ' من ' + items.length;
  el.adhkarBar.style.width = (items.length ? (done / items.length * 100) : 0) + '%';
  el.btnAdhkarDone.disabled = adhkarGate && done < items.length;
  el.btnAdhkarDone.title = el.btnAdhkarDone.disabled ? 'حدّد كل الأذكار الأول' : '';
  el.gateHint.hidden = !el.btnAdhkarDone.disabled;

  const editing = el.btnAdhkarEdit.classList.contains('is-on');
  el.adhkarList.innerHTML = '';
  items.forEach(function (item, idx) {
    const card = document.createElement('div');
    card.className = 'adhkar-card' + (item.checked ? ' is-read' : '');
    card.setAttribute('role', 'button');
    card.setAttribute('tabindex', '0');
    card.setAttribute('aria-pressed', item.checked ? 'true' : 'false');
    const top = document.createElement('div');
    top.className = 'adhkar-top';
    const num = document.createElement('span');
    num.className = 'adhkar-num';
    num.textContent = item.checked ? '✓' : (idx + 1);
    const label = document.createElement('span');
    label.className = 'adhkar-label';
    label.textContent = item.checked ? 'تمت القراءة' : 'ذكر';
    top.appendChild(num); top.appendChild(label);
    const p = document.createElement('p');
    p.className = 'adhkar-text';
    p.textContent = item.text;
    card.appendChild(top); card.appendChild(p);
    card.addEventListener('click', function (e) {
      if (e.target.classList.contains('adhkar-del')) return;
      toggleAdhkarRead(item.id);
    });
    if (editing) {
      const del = document.createElement('button');
      del.className = 'adhkar-del';
      del.type = 'button';
      del.textContent = 'حذف';
      del.addEventListener('click', function (e) { e.stopPropagation(); deleteAdhkar(item.id); });
      card.appendChild(del);
    }
    el.adhkarList.appendChild(card);
  });
  if (!items.length) {
    const p = document.createElement('p');
    p.className = 'empty';
    p.textContent = 'مفيش أذكار — أضف ذكر من وضع التعديل.';
    el.adhkarList.appendChild(p);
  }
}

/* ══════════════════════════════════════════════════════════
   مزرعة البكسل (Canvas — رسم بكسل يدوي)
   ══════════════════════════════════════════════════════════ */
const FARM = { W: 60, H: 40, PIX: 6 };
let plotRects = [];

function totalFocusMinutes() {
  return state.sessions.reduce((a, s) => a + s.minutes, 0);
}
function farmLevel() {
  return 1 + Math.floor(totalFocusMinutes() / 180);
}
function plantFromSession(minutes) {
  let left = minutes;
  state.farm.plots.forEach(function (p) {
    if (left <= 0 || p.minutes >= PLOT_CAPACITY) return;
    const add = Math.min(PLOT_CAPACITY - p.minutes, left);
    p.minutes += add; left -= add;
  });
  while (left > 0 && state.farm.plots.length < MAX_PLOTS) {
    const add = Math.min(PLOT_CAPACITY, left);
    state.farm.plots.push({ id: uid(), minutes: add });
    left -= add;
  }
  persist.farm();
  renderFarm();
}

function renderFarm() {
  const cv = el.farmCanvas;
  if (!cv) return;
  const ctx = cv.getContext('2d');
  const P = FARM.PIX, W = FARM.W, H = FARM.H;
  ctx.imageSmoothingEnabled = false;
  const px = function (x, y, w, h, c) { ctx.fillStyle = c; ctx.fillRect(x * P, y * P, w * P, h * P); };

  const lvl = farmLevel();
  el.farmLevel.textContent = 'المستوى ' + lvl;
  el.farmHours.textContent = fmtHours(totalFocusMinutes());
  el.farmHarvest.textContent = state.farm.harvest;
  el.farmPlots.textContent = state.farm.plots.length;

  /* سماء ليلية */
  const sky = ctx.createLinearGradient(0, 0, 0, 15 * P);
  sky.addColorStop(0, '#080f1a');
  sky.addColorStop(.55, '#12213a');
  sky.addColorStop(1, '#1d3050');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W * P, 15 * P);

  /* نجوم */
  [[3, 2], [9, 5], [15, 1], [21, 4], [27, 2], [33, 6], [39, 3], [45, 1], [51, 5], [57, 2], [12, 8], [24, 9], [36, 8], [48, 9], [18, 11], [42, 12]]
    .forEach(function (s, i) { px(s[0], s[1], 1, 1, i % 3 === 0 ? 'rgba(255,255,255,.85)' : 'rgba(255,255,255,.35)'); });

  /* قمر */
  px(19, 1, 3, 1, '#f6e9c6');
  px(18, 2, 1, 3, '#f6e9c6');
  px(22, 2, 1, 3, '#f6e9c6');
  px(19, 5, 3, 1, '#f6e9c6');
  px(19, 2, 3, 3, '#f6e9c6');
  px(20, 3, 1, 1, '#e4d5ad'); px(21, 4, 1, 1, '#e4d5ad');

  /* تلال بعيدة */
  px(0, 13, W, 2, '#16263c');
  px(4, 12, 6, 1, '#16263c'); px(20, 11, 8, 2, '#16263c'); px(38, 12, 7, 1, '#16263c');

  /* أرض + عشب */
  px(0, 15, W, 25, '#241a12');
  px(0, 15, W, 2, '#2c4a30');
  px(0, 17, W, 1, '#1d3222');
  for (let x = 0; x < W; x += 3) px(x, 15, 1, 1, '#3a5f3d');

  /* سور */
  for (let x = 1; x < W; x += 4) px(x, 11, 1, 4, '#4a3a28');
  px(0, 12, W, 1, '#5a4732');
  px(0, 14, W, 1, '#5a4732');

  /* زخارف حسب المستوى */
  if (lvl >= 2) {          /* شجرة */
    px(55, 10, 1, 5, '#3a2a1c');
    px(53, 7, 5, 3, '#2f6b3c'); px(54, 6, 3, 1, '#388047'); px(52, 9, 7, 1, '#2a5e35');
  }
  if (lvl >= 3) {          /* مخزن */
    px(2, 8, 8, 7, '#6b4a2c');
    px(1, 7, 10, 2, '#8a5a34');
    px(5, 11, 2, 4, '#3a2415');
    px(3, 9, 1, 1, '#e8c37a'); px(8, 9, 1, 1, '#e8c37a');
  }
  if (lvl >= 4) {          /* فزاعة */
    px(31, 10, 1, 5, '#6b5236');
    px(29, 11, 5, 1, '#6b5236');
    px(30, 8, 3, 2, '#c8a06a');
    px(30, 8, 3, 1, '#8a5a34');
  }

  /* المزروعات */
  plotRects = [];
  const cols = [6, 23, 40], rows = [20, 26, 32];
  let idx = 0;
  for (let r = 0; r < rows.length; r++) {
    for (let c = 0; c < cols.length; c++) {
      const x = cols[c], y = rows[r], w = 14, h = 5;
      plotRects.push({ x: x, y: y, w: w, h: h, index: idx });
      const plot = state.farm.plots[idx];
      px(x, y, w, h, '#33251a');
      px(x, y, w, 1, '#43301f');
      for (let i = 1; i < w - 1; i += 2) px(x + i, y + 2, 1, 2, '#2b1f16');
      if (plot) {
        const ratio = Math.min(1, plot.minutes / PLOT_CAPACITY);
        px(x + Math.floor(w / 2) - 1, y + h - 1, 3, 1, '#2a1d13');
        drawCrop(px, x + Math.floor(w / 2), y + h - 1, ratio);
      } else {
        px(x + 3, y + 2, 2, 1, '#4a3524'); px(x + 9, y + 3, 2, 1, '#4a3524');
      }
      idx++;
    }
  }
  px(0, 38, W, 2, '#1a120b');
  for (let x = 0; x < W; x += 2) px(x, 39, 1, 1, '#120c07');

  renderMilestones();
}

const MILESTONES = [
  { h: 1, label: 'أول محصول في المزرعة' },
  { h: 3, label: 'شجرة المزرعة' },
  { h: 6, label: 'المخزن' },
  { h: 9, label: 'الفزاعة' },
  { h: 12, label: 'مزرعة كاملة' }
];

function renderMilestones() {
  if (!el.farmMilestones) return;
  const hours = totalFocusMinutes() / 60;
  el.farmMilestones.innerHTML = '';
  let next = null;
  MILESTONES.forEach(function (m) {
    const done = hours >= m.h;
    if (!done && !next) next = m;
    const li = document.createElement('li');
    if (done) li.className = 'is-done';
    const dot = document.createElement('span');
    dot.className = 'ms-dot';
    dot.textContent = done ? '✓' : '•';
    const txt = document.createElement('span');
    txt.textContent = m.label;
    const hrs = document.createElement('span');
    hrs.className = 'ms-hours';
    hrs.textContent = m.h + ' ساعة';
    li.appendChild(dot); li.appendChild(txt); li.appendChild(hrs);
    el.farmMilestones.appendChild(li);
  });
  el.farmNextHint.textContent = next
    ? 'فاضل ' + (Math.round((next.h - hours) * 10) / 10) + ' ساعة'
    : 'وصلت لآخر محطة';
}

function drawCrop(px, cx, by, ratio) {
  const stem = '#3f7a45', leaf = '#57a85c', leaf2 = '#3d8a45';
  if (ratio < 0.25) {
    px(cx - 1, by - 1, 3, 1, '#2f4a33');
    px(cx, by - 2, 1, 1, '#4a7a4d');
    return;
  }
  if (ratio < 0.5) {
    px(cx, by - 3, 1, 3, stem);
    px(cx - 1, by - 3, 1, 1, leaf2);
    px(cx + 1, by - 2, 1, 1, leaf2);
    return;
  }
  if (ratio < 0.75) {
    px(cx, by - 5, 1, 5, stem);
    px(cx - 2, by - 4, 2, 1, leaf);
    px(cx + 1, by - 5, 2, 1, leaf);
    px(cx - 1, by - 2, 1, 1, leaf2);
    px(cx + 1, by - 3, 1, 1, leaf2);
    return;
  }
  if (ratio < 1) {
    px(cx, by - 6, 1, 6, stem);
    px(cx - 2, by - 5, 2, 1, leaf);
    px(cx + 1, by - 6, 2, 1, leaf);
    px(cx - 2, by - 2, 2, 1, leaf2);
    px(cx + 1, by - 3, 2, 1, leaf2);
    px(cx, by - 7, 1, 1, '#d9b45f');
    return;
  }
  /* محصول جاهز للحصاد */
  px(cx, by - 6, 1, 6, stem);
  px(cx - 2, by - 5, 2, 1, leaf);
  px(cx + 1, by - 6, 2, 1, leaf);
  px(cx - 3, by - 2, 2, 1, leaf2);
  px(cx + 2, by - 3, 2, 1, leaf2);
  px(cx - 1, by - 9, 3, 3, '#e8c37a');
  px(cx - 1, by - 9, 1, 1, '#fff0c9');
  px(cx - 2, by - 10, 1, 1, 'rgba(255,240,201,.75)');
  px(cx + 3, by - 9, 1, 1, 'rgba(255,240,201,.55)');
}

function onFarmClick(ev) {
  const cv = el.farmCanvas;
  const rect = cv.getBoundingClientRect();
  const scale = FARM.W * FARM.PIX / rect.width;
  const lx = (ev.clientX - rect.left) * scale / FARM.PIX;
  const ly = (ev.clientY - rect.top) * scale / FARM.PIX;
  const hit = plotRects.find(function (p) {
    return lx >= p.x && lx <= p.x + p.w && ly >= p.y && ly <= p.y + p.h;
  });
  if (!hit) return;
  const plot = state.farm.plots[hit.index];
  if (!plot) { toast('احجز جلسة تركيز عشان تزرع هنا'); return; }
  if (plot.minutes >= PLOT_CAPACITY) {
    state.farm.plots = state.farm.plots.filter(p => p.id !== plot.id);
    state.farm.harvest++;
    persist.farm();
    renderFarm();
    toast('حصاد! +1 محصول');
  } else {
    const left = Math.ceil(PLOT_CAPACITY - plot.minutes);
    toast('فاضل ' + left + ' دقيقة تركيز وينضج المحصول');
  }
}

/* ══════════════════════════════════════════════════════════
   التقرير الأسبوعي
   ══════════════════════════════════════════════════════════ */
function renderReport() {
  const today = dateKey();
  const days = [];
  for (let i = 6; i >= 0; i--) {
    const dk = shiftDay(today, -i);
    days.push({
      dk: dk,
      minutes: minutesOfDay(dk),
      sessions: sessionsOfDay(dk).length,
      tasksDone: (state.tasks[dk] || []).filter(t => t.done).length
    });
  }
  const totalMin = days.reduce((a, d) => a + d.minutes, 0);
  const totalSessions = days.reduce((a, d) => a + d.sessions, 0);
  const totalTasks = days.reduce((a, d) => a + d.tasksDone, 0);
  const activeDays = days.filter(d => d.minutes > 0).length;
  const avg = totalSessions ? Math.round(totalMin / totalSessions) : 0;

  let streak = 0;
  for (let i = 0; i < 60; i++) {
    const dk = shiftDay(today, -i);
    if (minutesOfDay(dk) > 0) streak++;
    else if (i > 0) break;
    else if (minutesOfDay(shiftDay(today, -1)) === 0) break;
  }

  el.reportRange.textContent = shortDate(days[0].dk) + ' – ' + shortDate(days[6].dk) + ' ' + dayStart(today).getFullYear();

  const kpis = [
    ['ساعة تركيز', fmtHours(totalMin)],
    ['جلسة', totalSessions],
    ['متوسط الجلسة', avg + ' د'],
    ['مهمة خلصت', totalTasks],
    ['أيام نشطة', activeDays + ' من 7'],
    ['أطول سلسلة', streak + ' يوم']
  ];
  el.reportKpis.innerHTML = '';
  kpis.forEach(function (k) {
    const d = document.createElement('div');
    d.className = 'kpi';
    const b = document.createElement('b'); b.textContent = k[1];
    const s = document.createElement('span'); s.textContent = k[0];
    d.appendChild(b); d.appendChild(s);
    el.reportKpis.appendChild(d);
  });

  const max = Math.max.apply(null, days.map(d => d.minutes).concat([1]));
  el.reportChart.innerHTML = '';
  days.forEach(function (d) {
    const col = document.createElement('div');
    col.className = 'bar-col' + (d.minutes ? '' : ' is-empty');
    const val = document.createElement('span');
    val.className = 'bar-val';
    val.textContent = d.minutes ? d.minutes : '';
    const bar = document.createElement('div');
    bar.className = 'bar';
    bar.style.height = Math.max(4, Math.round(d.minutes / max * 100)) + '%';
    const day = document.createElement('span');
    day.className = 'bar-day';
    day.textContent = dayName(d.dk);
    col.appendChild(val); col.appendChild(bar); col.appendChild(day);
    el.reportChart.appendChild(col);
  });

  const doneTasks = [];
  days.forEach(function (d) {
    (state.tasks[d.dk] || []).forEach(function (t) { if (t.done) doneTasks.push(t.title); });
  });
  el.reportTasks.innerHTML = '';
  if (!doneTasks.length) {
    const li = document.createElement('li'); li.textContent = 'مفيش مهام متسجلة الأسبوع ده.';
    el.reportTasks.appendChild(li);
  } else {
    doneTasks.slice(0, 6).forEach(function (t) {
      const li = document.createElement('li'); li.textContent = '✓ ' + t;
      el.reportTasks.appendChild(li);
    });
  }

  const recent = state.sessions.slice().sort((a, b) => b.ts - a.ts).slice(0, 6);
  el.reportSessions.innerHTML = '';
  if (!recent.length) {
    const li = document.createElement('li'); li.textContent = 'لسه مفيش جلسات.';
    el.reportSessions.appendChild(li);
  } else {
    recent.forEach(function (s) {
      const li = document.createElement('li');
      li.textContent = s.title + ' — ' + fmtMinutes(s.minutes) + ' · ' + dayName(s.day);
      el.reportSessions.appendChild(li);
    });
  }

  el.reportFoot.textContent = 'تقرير من بيانات المتصفح · آخر تحديث ' + clockLabel(Date.now()) +
    ' · إجمالي ' + fmtHours(state.sessions.reduce((a, s) => a + s.minutes, 0)) + ' ساعة تركيز منذ البداية';
}

/* ══════════════════════════════════════════════════════════
   الثلج + الشاشات + الإعدادات
   ══════════════════════════════════════════════════════════ */
function renderSnow() {
  const box = el.snow;
  box.innerHTML = '';
  if (!state.settings.snow) return;
  const count = 26;
  for (let i = 0; i < count; i++) {
    const f = document.createElement('i');
    const size = 1 + Math.random() * 2.6;
    f.style.width = size + 'px';
    f.style.height = size + 'px';
    f.style.left = (Math.random() * 100).toFixed(2) + '%';
    f.style.animationDuration = (7 + Math.random() * 9).toFixed(1) + 's';
    f.style.animationDelay = (-Math.random() * 12).toFixed(1) + 's';
    f.style.setProperty('--drift', (Math.random() * 40 - 20).toFixed(0) + 'px');
    f.style.opacity = (0.25 + Math.random() * 0.5).toFixed(2);
    box.appendChild(f);
  }
}

function showScreen(name) {
  Array.prototype.forEach.call(document.querySelectorAll('.screen'), function (s) {
    s.classList.toggle('is-active', s.id === 'screen-' + name);
  });
  Array.prototype.forEach.call(el.tabbar.querySelectorAll('.tab'), function (t) {
    t.classList.toggle('is-active', t.dataset.screen === name);
  });
  if (name === 'farm') renderFarm();
  if (name === 'report') renderReport();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function checkDayChange(quiet) {
  const k = dateKey();
  if (state.day.key === k) return false;
  state.day = { key: k, adhkarDone: false, openedToday: false };
  persist.day();
  resetAdhkarChecks();
  if (state.timer) { state.timer = null; persist.timer(); stopTicking(); }
  renderAll();
  if (!quiet) toast('يوم جديد — المهام والسجل اتجددوا');
  return true;
}

function renderAll() {
  el.todayLabel.textContent = longDate(dateKey());
  renderTasks();
  renderStats();
  renderFarm();
  renderReport();
  renderDurationControls();
  updateTimerUI();
}

function openSettings() {
  el.optSound.checked = !!state.settings.sound;
  el.optSnow.checked = !!state.settings.snow;
  el.settingsSheet.hidden = false;
  document.body.style.overflow = 'hidden';
  document.body.classList.add('sheet-open');
}
function closeSettings() {
  el.settingsSheet.hidden = true;
  document.body.style.overflow = '';
  document.body.classList.remove('sheet-open');
}
function exportData() {
  const blob = new Blob([JSON.stringify({
    settings: state.settings, sessions: state.sessions, tasks: state.tasks,
    adhkar: state.adhkar, farm: state.farm, day: state.day
  }, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'focus-backup-' + dateKey() + '.json';
  document.body.appendChild(a);
  a.click();
  setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  toast('اتنزل ملف النسخة الاحتياطية');
}
function wipeData() {
  if (!window.confirm('هتمسح كل البيانات (الجلسات، المهام، الأذكار، المزرعة)؟ مفيش رجوع.')) return;
  [K.settings, K.sessions, K.tasks, K.adhkar, K.farm, K.day, K.timer, K.seeded].forEach(function (k) {
    localStorage.removeItem(k);
  });
  location.reload();
}

/* ══════════════════════════════════════════════════════════
   ربط الأحداث
   ══════════════════════════════════════════════════════════ */
function wireEvents() {
  el.tabbar.addEventListener('click', function (e) {
    const btn = e.target.closest('.tab');
    if (btn) showScreen(btn.dataset.screen);
  });

  el.quickDurations.addEventListener('click', function (e) {
    const chip = e.target.closest('.chip');
    if (!chip) return;
    if (state.timer) { toast('المؤقت شغال — اضغط إعادة ضبط الأول'); return; }
    setSelectedDuration(Number(chip.dataset.min) * 60000);
  });

  el.btnSetDur.addEventListener('click', applyCustomDuration);
  [el.inpHours, el.inpMins].forEach(function (inp) {
    inp.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); applyCustomDuration(); }
    });
  });

  el.btnStart.addEventListener('click', onStart);
  el.btnPause.addEventListener('click', onPause);
  el.btnResume.addEventListener('click', onResume);
  el.btnReset.addEventListener('click', onReset);
  el.btnFinish.addEventListener('click', onFinishEarly);
  el.btnAdhkarQuick.addEventListener('click', function () { openAdhkar(false); });

  el.taskForm.addEventListener('submit', function (e) {
    e.preventDefault();
    addTask(el.taskInput.value);
    el.taskInput.value = '';
  });

  el.btnAdhkarEdit.addEventListener('click', function () {
    const on = el.btnAdhkarEdit.classList.toggle('is-on');
    el.adhkarEditPanel.hidden = !on;
    el.btnAdhkarEdit.textContent = on ? 'إنهاء التعديل' : 'تعديل';
    renderAdhkar();
  });
  el.btnAddAdhkar.addEventListener('click', function () {
    addAdhkar(el.newAdhkarText.value);
    el.newAdhkarText.value = '';
  });
  el.btnRestoreAdhkar.addEventListener('click', restoreAdhkar);

  el.btnAdhkarDone.addEventListener('click', function () {
    const gate = adhkarGate;
    state.day.adhkarDone = true;
    persist.day();
    closeAdhkar();
    if (gate && pendingStart) { pendingStart = false; beginTimer(); }
    else if (gate) toast('تمت الأذكار — يومك مبارك ☀');
  });
  el.btnAdhkarSkip.addEventListener('click', function () {
    state.day.adhkarDone = true;
    persist.day();
    const wasPending = pendingStart;
    pendingStart = false;
    closeAdhkar();
    if (wasPending) beginTimer();
  });

  Array.prototype.forEach.call(document.querySelectorAll('[data-close]'), function (b) {
    b.addEventListener('click', function () {
      if (b.dataset.close === 'adhkar') {
        if (adhkarGate) { pendingStart = false; }
        closeAdhkar();
      } else closeSettings();
    });
  });

  el.btnSettings.addEventListener('click', openSettings);
  el.optSound.addEventListener('change', function () {
    state.settings.sound = el.optSound.checked;
    persist.settings();
    if (state.settings.sound) chimeStart();
    toast(state.settings.sound ? 'الصوت شغال' : 'الصوت مكتوم');
  });
  el.optSnow.addEventListener('change', function () {
    state.settings.snow = el.optSnow.checked;
    persist.settings();
    renderSnow();
  });
  el.btnExport.addEventListener('click', exportData);
  el.btnWipe.addEventListener('click', wipeData);

  el.btnPrint.addEventListener('click', function () { window.print(); });
  el.farmCanvas.addEventListener('click', onFarmClick);

  el.sessionTitle.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') { e.preventDefault(); el.sessionTitle.blur(); onStart(); }
  });

  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) { checkDayChange(true); updateTimerUI(); }
  });
}

/* ══════════════════════════════════════════════════════════
   التشغيل
   ══════════════════════════════════════════════════════════ */
function boot() {
  cacheDom();
  seedDemoData();
  checkDayChange(true);
  wireEvents();
  renderSnow();
  renderAll();

  if (state.timer) {
    if (state.timer.running && Date.now() >= state.timer.endsAt) {
      completeSession();
    } else {
      if (state.timer.title && el.sessionTitle) el.sessionTitle.value = state.timer.title;
      if (state.timer.running) startTicking();
      updateTimerUI();
    }
  }

  setInterval(function () { checkDayChange(false); }, 30000);
  setInterval(function () { if (!state.timer) renderDurationControls(); }, 60000);
}

document.addEventListener('DOMContentLoaded', boot);
