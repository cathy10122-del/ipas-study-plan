// ===== 複習（錯題本、便利貼標籤與篩選）和筆記分類 =====
// 這個檔要在 app.js 之前載入；裡面只宣告函式與狀態，執行時才會用到 app.js 的東西。

const NOTE_TAGS = { q: '❓不懂', key: '⭐重點', mix: '⚠️易混淆' };
const NOTE_CATS = { s1: '科目一', s2: '科目二', other: '其他' };
const reviewFilter = { tab: 'wrong', wSubj: 'all', wDone: false, nSubj: 'all', nTag: 'all', hideDone: true };
let wrongList = [];
let wrongQueue = Promise.resolve();
let notebookCat = 'all';
let notebookQuery = '';

function chipsHtml(options, current, handler) {
  return options.map(([value, text]) =>
    `<button type="button" class="filter-chip${value === current ? ' active' : ''}" onclick="${handler}('${value}')">${text}</button>`).join('');
}

// ---------- 科目判斷 ----------
function quizSubject(id) {
  const week = id.match(/^week(\d+)/);
  if (week) return Number(week[1]) <= 12 ? '1' : '2';
  return (/_1$/.test(id) || id === 'mock1' || id === 'mock2' || id === 'mock5') ? '1' : '2';
}
function sectionSubject(id) {
  const week = id.match(/^week(\d+)/);
  if (!week || Number(week[1]) > 15) return '0';
  return Number(week[1]) <= 12 ? '1' : '2';
}

// ---------- 錯題本 ----------
// 用題目文字（不含題號）認題，題號重排也找得到
function questionKey(q) {
  const text = q.replace(/^\d+\.\s*/, '').replace(/\s+/g, '');
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36) + '-' + text.length;
}

async function readWrong() {
  try {
    const r = await appStorage.get('ipas_wrong', false);
    return r && r.value ? JSON.parse(r.value) : [];
  } catch (e) { return []; }
}

// 答錯就收進錯題本；之後答對就標記已掌握
function recordAnswer(quizId, k, correct) {
  wrongQueue = wrongQueue.then(async () => {
    const list = await readWrong();
    const id = quizId + ':' + k;
    let entry = list.find(x => x.id === id);
    if (!correct) {
      if (!entry) { entry = { id, quiz: quizId, k, wrong: 0 }; list.push(entry); }
      entry.wrong += 1;
      entry.done = false;
    } else {
      if (!entry || entry.done) return;
      entry.done = true;
    }
    entry.ts = new Date().toISOString();
    wrongList = list;
    await appStorage.set('ipas_wrong', JSON.stringify(list), false);
  }).catch(e => console.error('錯題儲存失敗', e));
  return wrongQueue;
}

function findQuestion(entry) {
  const own = quizRegistry[entry.quiz];
  const pools = own ? [own, ...Object.values(quizRegistry)] : Object.values(quizRegistry);
  for (const qz of pools) {
    const item = qz.data.find(x => questionKey(x.q) === entry.k);
    if (item) return { item, label: qz.label };
  }
  return null;
}

async function loadWrong() {
  wrongList = await readWrong();
  renderWrongBoard();
}

function setWrongSubject(v) { reviewFilter.wSubj = v; renderWrongBoard(); }
function setWrongDone(v) { reviewFilter.wDone = v === 'done'; renderWrongBoard(); }

function renderWrongBoard() {
  const board = document.getElementById('wrongBoard');
  if (!board) return;
  const known = wrongList.map(e => ({ e, found: findQuestion(e) })).filter(x => x.found);
  const open = known.filter(x => !x.e.done);
  const count = s => open.filter(x => quizSubject(x.e.quiz) === s).length;
  document.getElementById('wrongSummary').textContent =
    `未掌握 ${open.length} 題（科目一 ${count('1')}・科目二 ${count('2')}），已掌握 ${known.length - open.length} 題`;
  document.getElementById('wrongSubjectChips').innerHTML =
    chipsHtml([['all', '全部'], ['1', '科目一'], ['2', '科目二']], reviewFilter.wSubj, 'setWrongSubject');
  document.getElementById('wrongStateChips').innerHTML =
    chipsHtml([['open', '未掌握'], ['done', '已掌握']], reviewFilter.wDone ? 'done' : 'open', 'setWrongDone');

  const list = known
    .filter(x => !!x.e.done === reviewFilter.wDone)
    .filter(x => reviewFilter.wSubj === 'all' || quizSubject(x.e.quiz) === reviewFilter.wSubj)
    .sort((a, b) => b.e.wrong - a.e.wrong || String(b.e.ts).localeCompare(String(a.e.ts)));
  board.innerHTML = list.length ? '' :
    `<div class="review-empty">${reviewFilter.wDone ? '還沒有已掌握的題目。' : '目前沒有要複習的錯題。小考、模考、歷屆真題答錯的題目會自動收到這裡。'}</div>`;
  list.forEach(({ e, found }) => {
    const { item, label } = found;
    const box = document.createElement('div');
    box.className = 'quiz-box wrong-card';
    box.dataset.id = e.id;
    box.innerHTML = `
      <div class="wrong-meta"><span>${label}　<span class="wrong-count">錯 ${e.wrong} 次</span></span>
        <button type="button" class="wrong-remove">移除</button></div>
      <div class="quiz-q">${item.q.replace(/^\d+\.\s*/, '')}</div>` +
      item.opts.map((opt, i) => `<button type="button" class="quiz-opt">${String.fromCharCode(65 + i)}. ${opt}</button><div class="opt-note">${item.notes[i]}</div>`).join('');
    let answered = false;
    box.querySelectorAll('.quiz-opt').forEach((btn, i) => {
      btn.onclick = () => {
        const notes = box.querySelectorAll('.opt-note');
        if (answered) { notes[i].classList.toggle('show'); return; }
        answered = true;
        const ok = i === item.ans;
        const right = box.querySelectorAll('.quiz-opt')[item.ans];
        right.classList.add('correct');
        notes[item.ans].classList.add('show', 'correct-note');
        if (!ok) { btn.classList.add('wrong'); notes[i].classList.add('show', 'wrong-note'); }
        box.querySelector('.wrong-count').textContent = ok ? '✓ 已掌握' : `錯 ${e.wrong + 1} 次`;
        recordAnswer(e.quiz, e.k, ok);
      };
    });
    box.querySelector('.wrong-remove').onclick = async () => {
      wrongList = (await readWrong()).filter(x => x.id !== e.id);
      await appStorage.set('ipas_wrong', JSON.stringify(wrongList), false);
      renderWrongBoard();
    };
    board.appendChild(box);
  });
}

function setReviewTab(tab) {
  reviewFilter.tab = tab;
  document.getElementById('reviewTabs').innerHTML = chipsHtml([['wrong', '📕 錯題'], ['notes', '📝 便利貼']], tab, 'setReviewTab');
  document.getElementById('reviewWrongPanel').hidden = tab !== 'wrong';
  document.getElementById('reviewNotesPanel').hidden = tab !== 'notes';
}

// ---------- 便利貼標籤與篩選 ----------
function noteMetaHtml(note, scope) {
  const tags = Object.entries(NOTE_TAGS).map(([k, text]) =>
    `<button type="button" class="note-tag${note.tag === k ? ' active' : ''}" onclick="setNoteMeta('${scope}','${note.id}','tag','${k}')">${text}</button>`).join('');
  return `<div class="note-meta">${tags}<label class="note-done"><input type="checkbox" ${note.done ? 'checked' : ''} onchange="setNoteMeta('${scope}','${note.id}','done',this.checked)">已搞懂</label></div>`;
}

// scope 空字串＝目前頁面的便利貼板；否則是複習頁裡那一頁的 id
function setNoteMeta(scope, noteId, field, value) {
  const list = scope ? (reviewData[scope] || []) : currentNotes;
  const note = list.find(n => n.id === noteId);
  if (!note) return;
  note[field] = field === 'tag' && note.tag === value ? '' : value;
  if (scope) { saveReviewNotes(scope); renderReviewBoard(); }
  else { persistCurrentNotes(); renderNoteBoard(); }
}

function noteMatches(note, sectionId) {
  const f = reviewFilter;
  return (f.nSubj === 'all' || sectionSubject(sectionId) === f.nSubj)
    && (f.nTag === 'all' || note.tag === f.nTag)
    && !(f.hideDone && note.done);
}
function setNoteSubject(v) { reviewFilter.nSubj = v; renderReviewBoard(); }
function setNoteTag(v) { reviewFilter.nTag = v; renderReviewBoard(); }
function setNoteHideDone(v) { reviewFilter.hideDone = v === 'hide'; renderReviewBoard(); }
function renderNoteFilters() {
  document.getElementById('noteSubjectChips').innerHTML =
    chipsHtml([['all', '全部'], ['1', '科目一'], ['2', '科目二'], ['0', '其他']], reviewFilter.nSubj, 'setNoteSubject');
  document.getElementById('noteTagChips').innerHTML =
    chipsHtml([['all', '所有標籤'], ...Object.entries(NOTE_TAGS)], reviewFilter.nTag, 'setNoteTag');
  document.getElementById('noteDoneChips').innerHTML =
    chipsHtml([['hide', '只看還沒搞懂'], ['show', '含已搞懂']], reviewFilter.hideDone ? 'hide' : 'show', 'setNoteHideDone');
}

function goToNoteSection(id) {
  const navBtn = s => document.querySelector(`.nav-btn[onclick*="'${s}'"]`);
  if (weekPages.some(w => w.id === id)) { lastActiveWeek = id; showSection('content', navBtn('content')); }
  else showSection(id, navBtn(id));
}

// ---------- 筆記分類與搜尋 ----------
function setNotebookCat(v) { notebookCat = v; renderNotebook(); }
function setNotebookQuery(v) { notebookQuery = v.trim().toLowerCase(); renderNotebook(); }
function notebookVisible(entry) {
  if (notebookCat !== 'all' && (entry.cat || 'other') !== notebookCat) return false;
  return !notebookQuery || [entry.title, entry.content, entry.source].join('\n').toLowerCase().includes(notebookQuery);
}
function renderNotebookFilters() {
  document.getElementById('notebookCatChips').innerHTML =
    chipsHtml([['all', '全部'], ...Object.entries(NOTE_CATS)], notebookCat, 'setNotebookCat');
}
function addCompareEntry() {
  addNotebookEntry({
    title: '比較：A vs B',
    content: 'A 是什麼：\n\nB 是什麼：\n\n最大差別：\n\n什麼情境用 A：\n\n什麼情境用 B：\n\n容易混淆的地方：\n'
  });
}
