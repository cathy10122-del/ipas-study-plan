// ===== 進度追蹤（本週、倒數、各週分數）和考前清單 =====
// 要在 app.js 之前載入。考試日期改了，只要改 EXAM_DATES 和 app.js 裡 weeks 的 range。

const EXAM_DATES = {
  regStart: new Date(2027, 3, 1),
  regEnd: new Date(2027, 3, 21, 12, 0),
  exam: new Date(2027, 4, 22)
};
let quizHistory = [];
let checklistDone = [];

const CHECKLISTS = {
  checkWeek: [
    ['w-exam', '寫完 115 年第四次兩科歷屆考卷（各計時 75 分鐘）'],
    ['w-wrong', '錯題本「未掌握」再重做一輪'],
    ['w-sheet', '看過一次指引速查表'],
    ['w-notes', '便利貼「只看還沒搞懂」逐張清掉'],
    ['w-notice', '到官網查考試通知：考場、座位與時間'],
    ['w-id', '確認身分證件正本在手邊、可以使用']
  ],
  checkDay: [
    ['d-id', '帶身分證件正本（有照片和身分證字號）'],
    ['d-early', '提早到場（開考 20 分鐘後不得入場）'],
    ['d-phone', '進場前手機關機'],
    ['d-food', '飲水和食物不帶進考場']
  ]
};

function daysUntil(date) {
  const day = d => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  return Math.round((day(date) - day(new Date())) / 86400000);
}

function weekSpan(w) {
  const [a, b] = w.range.split('-').map(s => s.split('/').map(Number));
  return { start: new Date(2027, a[0] - 1, a[1]), end: new Date(2027, b[0] - 1, b[1], 23, 59, 59) };
}

function weekName(w) {
  if (w.id === 'w1') return '第1-2週';
  return w.id === 'wfinal' ? '考前週' : `第${w.id.slice(1)}週`;
}

function currentWeekId() {
  const now = new Date();
  const w = weeks.find(x => now >= weekSpan(x).start && now <= weekSpan(x).end);
  return w ? w.id : null;
}

function renderPlanStatus() {
  const box = document.getElementById('planStatus');
  if (!box) return;
  const now = new Date();
  const first = weekSpan(weeks[0]).start;
  const current = weeks.find(w => w.id === currentWeekId());
  const next = weeks.find(w => weekSpan(w).start > now);
  const late = weeks.filter(w => weekSpan(w).end < now && !completedWeeks.includes(w.id)).length;
  const early = weeks.filter(w => weekSpan(w).start > now && completedWeeks.includes(w.id)).length;

  let main, sub = '';
  if (now < first) main = `計畫 1/4 開始，還有 ${daysUntil(first)} 天`;
  else if (current) main = `本週：${weekName(current)}　${current.title}`;
  else if (next) { const s = weekSpan(next).start; main = `本週是休息週，${s.getMonth() + 1}/${s.getDate()} 接${weekName(next)}`; }
  else main = '17 週計畫已走完';
  if (now >= first) sub = late ? `有 ${late} 週已過期還沒勾選` : early ? `超前 ${early} 週` : '進度跟上了';

  let reg;
  if (now < EXAM_DATES.regStart) reg = `報名 4/1 開始（還有 ${daysUntil(EXAM_DATES.regStart)} 天），4/21 中午截止`;
  else if (now < EXAM_DATES.regEnd) reg = `<strong>報名中</strong>，4/21 中午截止（剩 ${daysUntil(EXAM_DATES.regEnd)} 天）`;
  else reg = '報名已在 4/21 中午截止';
  const left = daysUntil(EXAM_DATES.exam);
  const exam = left > 0 ? `距離 5/22 考試 <strong>${left}</strong> 天` : left === 0 ? '<strong>今天考試，加油</strong>' : '5/22 考試已結束';

  box.innerHTML = `<div class="plan-main">${main}</div>${sub ? `<div class="plan-sub${late ? ' late' : ''}">${sub}</div>` : ''}
    <div class="plan-dates"><span>${exam}</span><span>${reg}</span></div>`;
}

// 每週右側顯示最近一次作答分數
function weekScores(id) {
  const sources = {
    w8: [['week8', '小考'], ['mock1', '小模考']],
    w16: [['mock2', '科目一'], ['mock4', '科目二']],
    w17: [['mock5', '科目一'], ['mock3', '科目二']],
    wfinal: [['e1154_1', '科目一'], ['e1154_2', '科目二']]
  }[id] || [['week' + id.slice(1), '小考']];
  return sources.map(([quiz, label]) => {
    const last = quizHistory.filter(r => r.id === quiz).sort((a, b) => String(a.date).localeCompare(String(b.date))).pop();
    return last ? `<span class="tracker-score${last.pct < 70 ? ' low' : ''}">${label} ${last.pct}%</span>` : '';
  }).join('');
}

// ---------- 考前清單 ----------
async function loadChecklist() {
  try {
    const r = await appStorage.get('ipas_checklist', false);
    checklistDone = r && r.value ? JSON.parse(r.value) : [];
  } catch (e) { checklistDone = []; }
  renderChecklist();
}

function renderChecklist() {
  Object.entries(CHECKLISTS).forEach(([boxId, items]) => {
    const box = document.getElementById(boxId);
    if (!box) return;
    box.innerHTML = items.map(([id, text]) =>
      `<label class="check-item${checklistDone.includes(id) ? ' done' : ''}"><input type="checkbox" ${checklistDone.includes(id) ? 'checked' : ''} onchange="toggleCheck('${id}')"><span>${text}</span></label>`).join('');
  });
}

async function toggleCheck(id) {
  checklistDone = checklistDone.includes(id) ? checklistDone.filter(x => x !== id) : [...checklistDone, id];
  renderChecklist();
  try { await appStorage.set('ipas_checklist', JSON.stringify(checklistDone), false); }
  catch (e) { console.error('清單儲存失敗', e); }
}

function goToWrongBook() {
  setReviewTab('wrong');
  showSection('review', document.querySelector(`.nav-btn[onclick*="'review'"]`));
}

// ---------- 進度圖表 ----------
const PROGRESS_GROUPS = [
  ['科目一', w => /^w\d+$/.test(w.id) && Number(w.id.slice(1)) <= 12],
  ['科目二', w => ['w13', 'w14', 'w15'].includes(w.id)],
  ['模考與考前', w => ['w16', 'w17', 'wfinal'].includes(w.id)]
];

function weekState(w) {
  if (completedWeeks.includes(w.id)) return 'done';
  if (w.id === currentWeekId()) return 'now';
  return weekSpan(w).end < new Date() ? 'late' : 'todo';
}

function shortWeek(w) {
  if (w.id === 'w1') return '1-2';
  return w.id === 'wfinal' ? '考前' : w.id.slice(1);
}

function renderRing() {
  const done = list => list.filter(w => completedWeeks.includes(w.id)).length;
  const pct = Math.round(done(weeks) / weeks.length * 100);
  const c = 2 * Math.PI * 42;
  document.getElementById('ringChart').innerHTML = `
    <svg viewBox="0 0 100 100" role="img" aria-label="整體完成 ${pct}%">
      <circle cx="50" cy="50" r="42" class="ring-track"/>
      ${pct ? `<circle cx="50" cy="50" r="42" class="ring-fill" stroke-dasharray="${c * pct / 100} ${c}" transform="rotate(-90 50 50)"/>` : ''}
      <text x="50" y="52" class="ring-pct">${pct}%</text><text x="50" y="66" class="ring-sub">${done(weeks)} / ${weeks.length} 項</text>
    </svg>`;
  document.getElementById('groupMeters').innerHTML = PROGRESS_GROUPS.map(([name, match]) => {
    const list = weeks.filter(match);
    return `<div class="meter"><div class="meter-head"><span>${name}</span><span>${done(list)} / ${list.length}</span></div>
      <div class="meter-track"><div style="width:${done(list) / list.length * 100}%"></div></div></div>`;
  }).join('');
}

function renderWeekGrid() {
  const mark = { done: '✓', now: '●', late: '!', todo: '' };
  const text = { done: '已完成', now: '本週', late: '已過期未勾', todo: '未開始' };
  document.getElementById('weekGrid').innerHTML = weeks.map(w =>
    `<button type="button" class="week-tile ${weekState(w)}${w.id === currentWeekId() ? ' this-week' : ''}" onclick="openFromRoadmap('${w.id}')" title="${weekName(w)}：${w.title}（${text[weekState(w)]}）">
      <span>${shortWeek(w)}</span><i>${mark[weekState(w)]}</i></button>`).join('');
}

function latestScore(quiz) {
  return quizHistory.filter(r => r.id === quiz).sort((a, b) => String(a.date).localeCompare(String(b.date))).pop();
}

function showScore(text) { document.getElementById('scoreReadout').textContent = text; }

// 每週小考最近一次分數（第1-15週；模考和歷屆在「答題分析」）
function renderScoreChart() {
  const rows = weeks.filter(w => /^w\d+$/.test(w.id) && Number(w.id.slice(1)) <= 15)
    .map(w => ({ w, r: latestScore('week' + w.id.slice(1)) }));
  const taken = rows.filter(x => x.r);
  const passed = taken.filter(x => x.r.pct >= 70).length;
  document.getElementById('scoreBars').innerHTML = rows.map(({ w, r }) => {
    const info = r ? `${weekName(w)}小考：${r.pct}%（答對 ${r.correct}/${r.total}）` : `${weekName(w)}小考：還沒作答`;
    return `<button type="button" class="score-col" onclick="showScore('${info}')" onmouseenter="showScore('${info}')" aria-label="${info}">
      <span class="score-plot">${r ? `<span class="score-fill${r.pct < 70 ? ' low' : ''}" style="height:${r.pct}%">${r.pct < 70 ? `<em>${r.pct}</em>` : ''}</span>` : ''}</span>
      <span class="score-x">${shortWeek(w)}</span></button>`;
  }).join('');
  showScore(taken.length ? `已作答 ${taken.length} 週，${passed} 週達 70 分。點長條看分數。` : '做完每週小考後，分數會出現在這裡。');
}

function renderCharts() {
  renderRing();
  renderWeekGrid();
  renderScoreChart();
}
