// ===== 儲存抽象層：優先使用 Claude.ai 的 window.storage，若偵測不到（例如下載後直接用瀏覽器開啟本機檔案），
// 自動改用瀏覽器內建的 localStorage，確保無論怎麼打開這份檔案，資料都不會消失 =====
const appStorage = {
  async get(key, shared) {
    if (typeof window.storage !== 'undefined' && typeof window.storage.get === 'function') {
      try { return await window.storage.get(key, shared); } catch (e) { /* fall through */ }
    }
    try {
      const raw = localStorage.getItem('ipas_local_' + key);
      return raw !== null ? { key, value: raw, shared: !!shared } : null;
    } catch (e) { return null; }
  },
  async set(key, value, shared) {
    if (typeof window.storage !== 'undefined' && typeof window.storage.set === 'function') {
      try { return await window.storage.set(key, value, shared); } catch (e) { /* fall through */ }
    }
    try {
      localStorage.setItem('ipas_local_' + key, value);
      if (typeof window.ipasQueueSync === 'function') window.ipasQueueSync('ipas_local_' + key);
      return { key, value, shared: !!shared };
    } catch (e) { return null; }
  }
};

// ===== 備份匯出/匯入：把便利貼、進度、答題紀錄打包成一個檔案，
// 讓資料不再依賴「檔案路徑要完全相同」這件事 =====
function exportBackup() {
  const msg = document.getElementById('backupMsg');
  try {
    const data = {};
    let count = 0;
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.indexOf('ipas_local_') === 0) {
        data[key] = localStorage.getItem(key);
        count++;
      }
    }
    if (count === 0) {
      if (msg) { msg.textContent = '⚠️ 目前瀏覽器裡沒有找到任何資料可以匯出。'; msg.style.color = '#c0614a'; }
      return;
    }
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const dateStr = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `ipas-backup-${dateStr}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    if (msg) { msg.textContent = `✅ 已匯出 ${count} 筆資料，請把下載的檔案存好（例如跟教材放在同一個資料夾）。`; msg.style.color = '#2e7d52'; }
  } catch (e) {
    console.error('匯出備份失敗', e);
    if (msg) { msg.textContent = '❌ 匯出失敗，請稍後再試一次。'; msg.style.color = '#c0614a'; }
  }
}

function importBackup(event) {
  const file = event.target.files && event.target.files[0];
  const msg = document.getElementById('backupMsg');
  if (!file) return;
  const reader = new FileReader();
  reader.onload = function (e) {
    try {
      const data = JSON.parse(e.target.result);
      let count = 0;
      if (typeof window.ipasPauseSync === 'function') window.ipasPauseSync();
      for (const key in data) {
        if (Object.prototype.hasOwnProperty.call(data, key) && key.indexOf('ipas_local_') === 0) {
          localStorage.setItem(key, data[key]);
          count++;
        }
      }
      // 清掉同步紀錄，讓匯入的內容與雲端「合併」，而不是整份蓋掉雲端
      Object.keys(localStorage).filter(k => k.indexOf('ipas_sync_base_') === 0).forEach(k => localStorage.removeItem(k));
      if (msg) { msg.textContent = `✅ 已匯入 ${count} 筆資料，2秒後自動重新整理頁面...`; msg.style.color = '#2e7d52'; }
      setTimeout(() => location.reload(), 2000);
    } catch (err) {
      console.error('匯入備份失敗', err);
      if (msg) { msg.textContent = '❌ 匯入失敗，請確認選擇的是正確的備份檔案（.json）。'; msg.style.color = '#c0614a'; }
    }
  };
  reader.onerror = function () {
    if (msg) { msg.textContent = '❌ 讀取檔案失敗，請再試一次。'; msg.style.color = '#c0614a'; }
  };
  reader.readAsText(file);
  event.target.value = '';
}

const sections = ['cover','overview','roadmap','content','pastexams','analysis','notebook','review','tracker','examday'];

// 每週教材清單——之後新增週次只要在這裡加一筆，不用動上方導覽列
const weekPages = [
  { id:'week1', chip:'第1-2週', label:'第1-2週教材' },
  { id:'week3', chip:'第3週', label:'第3週教材' },
  { id:'week4', chip:'第4週', label:'第4週教材' },
  { id:'week5', chip:'第5週', label:'第5週教材' },
  { id:'week6', chip:'第6週', label:'第6週教材' },
  { id:'week7', chip:'第7週', label:'第7週教材' },
  { id:'week8', chip:'第8週', label:'第8週教材' },
  { id:'week9', chip:'第9週', label:'第9週教材' },
  { id:'week10', chip:'第10週', label:'第10週教材' },
  { id:'week11', chip:'第11週', label:'第11週教材' },
  { id:'week12', chip:'第12週', label:'第12週教材' },
  { id:'week13', chip:'第13週', label:'第13週教材' },
  { id:'week14', chip:'第14週', label:'第14週教材' },
  { id:'week15', chip:'第15週', label:'第15週教材' },
  { id:'week16', chip:'第16週模考·回合一', label:'第16週：模考回合一（科目一＋科目二）' },
  { id:'week17', chip:'第17週模考·回合二', label:'第17週：模考回合二（科目一＋科目二）＋總複習' },
  { id:'cheatsheet', chip:'指引速查表', label:'指引名詞速查表' }
];

const sectionTitles = { cover:'封面', overview:'總覽', roadmap:'17週地圖', content:'每週教材', analysis:'答題分析', review:'複習', tracker:'進度追蹤', examday:'考前衝刺' };
weekPages.forEach(w => { sectionTitles[w.id] = w.label; });

// 便利貼複習便利貼彙整用的清單：所有可以貼便利貼的頁面（不含content本身與review自己）
const allNoteableIds = sections.filter(id => id !== 'content' && id !== 'review').concat(weekPages.map(w => w.id));

let currentSectionId = 'cover';
let lastActiveWeek = weekPages[0].id;

function showSection(id, btn) {
  document.querySelectorAll('.section').forEach(s => s.classList.remove('active'));
  document.getElementById('section-' + id).classList.add('active');
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
  if (btn) btn.classList.add('active');
  window.scrollTo({ top: 0, behavior: 'smooth' });
  const idx = sections.indexOf(id);
  const pct = Math.round(((idx + 1) / sections.length) * 100);
  document.getElementById('progressBar').style.width = pct + '%';

  if (id === 'content') {
    showWeekPage(lastActiveWeek);
  } else if (id === 'pastexams') {
    showPastExamPage(lastActiveExam);
  } else {
    currentSectionId = id;
    loadNoteForSection(id);
  }
  if (id === 'review') { setReviewTab(reviewFilter.tab); loadWrong(); loadAllNotesForReview(); }
  if (id === 'notebook') loadNotebook();
  if (id === 'tracker') renderTracker();
}

// ===== 週次選單（每週教材集中在一個頁籤內切換） =====
function renderWeekChipBar() {
  const bar = document.getElementById('weekChipBar');
  bar.innerHTML = weekPages.map(w =>
    `<button class="week-chip" onclick="showWeekPage('${w.id}', this)">${w.chip}</button>`
  ).join('');
}

function showWeekPage(weekId, btn) {
  document.querySelectorAll('.week-page').forEach(p => p.classList.remove('active'));
  document.getElementById('weekpage-' + weekId).classList.add('active');
  document.querySelectorAll('.week-chip').forEach(c => c.classList.remove('active'));
  if (btn) {
    btn.classList.add('active');
  } else {
    const idx = weekPages.findIndex(w => w.id === weekId);
    const chipBtns = document.querySelectorAll('.week-chip');
    if (chipBtns[idx]) chipBtns[idx].classList.add('active');
  }
  lastActiveWeek = weekId;
  currentSectionId = weekId;
  loadNoteForSection(weekId);
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

renderWeekChipBar();

const pastExamPages = [];   // 由 data/exam-*.js 登記
let lastActiveExam = '';

function renderPastExamChipBar() {
  const bar = document.getElementById('pastExamChipBar');
  bar.innerHTML = pastExamPages.map(w =>
    `<button class="exam-chip" onclick="showPastExamPage('${w.id}', this)">${w.chip}</button>`
  ).join('');
}

function showPastExamPage(examId, btn) {
  document.querySelectorAll('.exam-page').forEach(p => p.classList.remove('active'));
  document.getElementById('exampage-' + examId).classList.add('active');
  document.querySelectorAll('.exam-chip').forEach(c => c.classList.remove('active'));
  if (btn) {
    btn.classList.add('active');
  } else {
    const idx = pastExamPages.findIndex(w => w.id === examId);
    const chipBtns = document.querySelectorAll('.exam-chip');
    if (chipBtns[idx]) chipBtns[idx].classList.add('active');
  }
  lastActiveExam = examId;
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

renderPastExamChipBar();



// ===== Sticky Notes（便利貼牆，每頁可貼多張，各自獨立儲存） =====
const stickyColors = ['#ffe98a','#ffc7db','#b8e6c9','#b8d8f0','#ffd3a8','#d8c8f0'];
let currentNotes = [];

function toggleNotePanel(forceState) {
  const panel = document.getElementById('notePanel');
  const overlay = document.getElementById('noteOverlay');
  const shouldOpen = forceState !== undefined ? forceState : !panel.classList.contains('open');
  panel.classList.toggle('open', shouldOpen);
  overlay.classList.toggle('open', shouldOpen);
}

async function loadNoteForSection(id) {
  document.getElementById('notePanelTitle').textContent = sectionTitles[id] || id;
  let notes = [];
  try {
    const result = await appStorage.get('ipas_notes_' + id, false);
    notes = result && result.value ? JSON.parse(result.value) : [];
  } catch (e) { notes = []; }
  currentNotes = notes;
  renderNoteBoard();
}

function escapeHtml(str) {
  return str.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

function renderNoteBoard() {
  const board = document.getElementById('noteBoard');
  board.innerHTML = '';
  if (currentNotes.length === 0) {
    board.innerHTML = '<div class="note-board-empty">這一頁還沒有便利貼，點右上角「＋ 新增」貼第一張吧。</div>';
  } else {
    currentNotes.forEach(note => {
      const card = document.createElement('div');
      card.className = 'sticky-note';
      card.style.background = note.color;
      const timeStr = new Date(note.ts).toLocaleDateString('zh-TW', { month:'numeric', day:'numeric' });
      card.innerHTML = `
        <input class="sticky-title" type="text" placeholder="標題（選填）" value="${escapeHtml(note.title || '')}" oninput="updateStickyTitle('${note.id}', this.value)" />
        <textarea placeholder="寫點什麼…" oninput="updateStickyText('${note.id}', this.value)">${escapeHtml(note.text)}</textarea>
        ${noteMetaHtml(note, '')}
        <div class="sticky-foot">
          <span class="sticky-time">${timeStr}</span>
          <button class="sticky-delete" onclick="deleteStickyNote('${note.id}')">🗑</button>
        </div>
      `;
      board.appendChild(card);
    });
  }
  updateNoteFabDot();
}

function updateNoteFabDot() {
  const fab = document.getElementById('noteFab');
  const dot = document.getElementById('noteDot');
  const count = currentNotes.length;
  fab.classList.toggle('has-note', count > 0);
  dot.textContent = count > 0 ? count : '';
}

async function persistCurrentNotes() {
  try {
    await appStorage.set('ipas_notes_' + currentSectionId, JSON.stringify(currentNotes), false);
  } catch (e) { console.error('便利貼儲存失敗', e); }
}

function addStickyNote() {
  const note = {
    id: 'n' + Date.now() + Math.random().toString(36).slice(2, 7),
    title: '',
    text: '',
    color: stickyColors[currentNotes.length % stickyColors.length],
    ts: new Date().toISOString()
  };
  currentNotes.push(note);
  renderNoteBoard();
  persistCurrentNotes();
  setTimeout(() => {
    const titles = document.querySelectorAll('#noteBoard input.sticky-title');
    if (titles.length) titles[titles.length - 1].focus();
  }, 50);
}

let stickySaveTimer = null;
function updateStickyTitle(id, title) {
  const note = currentNotes.find(n => n.id === id);
  if (note) note.title = title;
  persistCurrentNotes();
}
function updateStickyText(id, text) {
  const note = currentNotes.find(n => n.id === id);
  if (note) note.text = text;
  persistCurrentNotes();
  updateNoteFabDot();
}

function deleteStickyNote(id) {
  currentNotes = currentNotes.filter(n => n.id !== id);
  renderNoteBoard();
  persistCurrentNotes();
}

loadNoteForSection('cover');

// 舊的 B／C 補充頁已併入本週，原本貼在那些頁面的便利貼搬到本週
const MERGED_WEEKS = { week4b:'week4', week8b:'week8', week12b:'week12', week13b:'week13', week15b:'week15', week15c:'week15' };
let mergeQueue = Promise.resolve();
function migrateMergedNotes() {
  mergeQueue = mergeQueue.then(async () => {
    const read = async id => {
      try { const r = await appStorage.get('ipas_notes_' + id, false); return r && r.value ? JSON.parse(r.value) : []; }
      catch (e) { return []; }
    };
    for (const [from, to] of Object.entries(MERGED_WEEKS)) {
      const old = await read(from);
      if (!old.length) continue;
      const target = await read(to);
      old.forEach(n => {
        const same = target.find(t => t.id === n.id);
        if (!same) target.push(n);
        else if (same.text !== n.text || same.title !== n.title) target.push({ ...n, id: n.id + '_m' });
      });
      await appStorage.set('ipas_notes_' + to, JSON.stringify(target), false);
      await appStorage.set('ipas_notes_' + from, '[]', false);
      if (currentSectionId === to) await loadNoteForSection(to);
    }
  }).catch(e => console.error('便利貼搬移失敗', e));
  return mergeQueue;
}
migrateMergedNotes();

// ===== 我的筆記（獨立於便利貼，自由格式的筆記本） =====
let notebookEntries = [];
let notebookSaveTimers = {};
let currentNotebookId = null;

async function loadNotebook() {
  const list = document.getElementById('notebookList');
  list.innerHTML = '<div class="empty-state">載入中…</div>';
  try {
    const result = await appStorage.get('ipas_notebook', false);
    notebookEntries = result && result.value ? JSON.parse(result.value) : [];
  } catch (e) {
    console.error('讀取筆記失敗', e);
    notebookEntries = [];
  }
  renderNotebook();
}

function renderNotebook() {
  const list = document.getElementById('notebookList');
  const empty = document.getElementById('notebookEmpty');
  list.innerHTML = '';
  renderNotebookFilters();
  const shown = notebookEntries.filter(notebookVisible);
  empty.textContent = notebookEntries.length ? '沒有符合條件的筆記。' : '還沒有任何筆記，點上面的按鈕新增第一則吧。';
  if (shown.length === 0) {
    empty.style.display = 'block';
    return;
  }
  empty.style.display = 'none';
  // 新的筆記顯示在最上面，列表只顯示標題＋前兩行預覽，點擊才展開完整內容
  [...shown].reverse().forEach(entry => {
    const card = document.createElement('div');
    card.className = 'notebook-preview-card';
    card.onclick = () => openNotebookModal(entry.id);
    const timeStr = new Date(entry.ts).toLocaleString('zh-TW', { year:'numeric', month:'numeric', day:'numeric', hour:'2-digit', minute:'2-digit' });
    const hasTitle = !!(entry.title && entry.title.trim());
    const hasContent = !!(entry.content && entry.content.trim());
    const source = entry.source || '';
    const looksLikeUrl = /^https?:\/\//i.test(source.trim());
    const badge = looksLikeUrl ? `<span class="notebook-preview-badge">🔗 有連結</span>` : '';
    card.innerHTML = `
      <div class="notebook-preview-title${hasTitle ? '' : ' untitled'}">${hasTitle ? escapeHtml(entry.title) : '（未命名筆記）'}</div>
      <div class="notebook-preview-snippet${hasContent ? '' : ' empty'}">${hasContent ? escapeHtml(entry.content) : '尚未寫入內容，點擊開始編輯…'}</div>
      <div class="notebook-preview-foot">
        <span class="notebook-preview-time"><span class="notebook-preview-badge">${NOTE_CATS[entry.cat || 'other']}</span>${badge}${timeStr}</span>
      </div>
    `;
    list.appendChild(card);
  });
}

function autoResizeTextarea(el) {
  el.style.height = 'auto';
  el.style.height = (el.scrollHeight + 2) + 'px';
}

function openNotebookModal(id) {
  currentNotebookId = id;
  const entry = notebookEntries.find(n => n.id === id);
  if (!entry) return;
  const body = document.getElementById('notebookModalBody');
  const source = entry.source || '';
  const looksLikeUrl = /^https?:\/\//i.test(source.trim());
  const linkBtn = looksLikeUrl
    ? `<a class="notebook-source-link" href="${escapeHtml(source.trim())}" target="_blank" rel="noopener noreferrer">🔗 開啟</a>`
    : '';
  const timeStr = new Date(entry.ts).toLocaleString('zh-TW', { year:'numeric', month:'numeric', day:'numeric', hour:'2-digit', minute:'2-digit' });
  body.innerHTML = `
    <input class="notebook-title" type="text" placeholder="標題" value="${escapeHtml(entry.title || '')}" oninput="updateNotebookField('${entry.id}', 'title', this.value)" />
    <select class="notebook-cat" onchange="updateNotebookField('${entry.id}', 'cat', this.value)">
      ${Object.entries(NOTE_CATS).map(([k, t]) => `<option value="${k}"${(entry.cat || 'other') === k ? ' selected' : ''}>${t}</option>`).join('')}
    </select>
    <div class="notebook-source-row">
      <input class="notebook-source" type="text" placeholder="外部來源連結（選填，例如網址或出處）" value="${escapeHtml(source)}" oninput="updateNotebookField('${entry.id}', 'source', this.value)" />
      ${linkBtn}
    </div>
    <textarea class="notebook-content" placeholder="筆記內容…" oninput="updateNotebookField('${entry.id}', 'content', this.value); autoResizeTextarea(this);">${escapeHtml(entry.content || '')}</textarea>
    <div class="notebook-foot">
      <span class="notebook-time">${timeStr}</span>
      <button class="sticky-delete" onclick="deleteNotebookEntry('${entry.id}')">🗑 刪除</button>
    </div>
  `;
  document.getElementById('notebookOverlay').classList.add('open');
  document.getElementById('notebookModal').classList.add('open');
  setTimeout(() => {
    const ta = body.querySelector('.notebook-content');
    if (ta) autoResizeTextarea(ta);
    const titleInput = body.querySelector('.notebook-title');
    if (titleInput && !entry.title) titleInput.focus();
  }, 30);
}

function closeNotebookModal() {
  document.getElementById('notebookOverlay').classList.remove('open');
  document.getElementById('notebookModal').classList.remove('open');
  currentNotebookId = null;
  renderNotebook(); // 關閉時刷新列表預覽，反映剛剛編輯的內容
}

function addNotebookEntry(preset = {}) {
  const entry = {
    id: 'nb' + Date.now() + Math.random().toString(36).slice(2, 7),
    title: '',
    source: '',
    content: '',
    cat: notebookCat === 'all' ? 'other' : notebookCat,
    ts: new Date().toISOString(),
    ...preset
  };
  notebookEntries.push(entry);
  persistNotebook();
  openNotebookModal(entry.id);
}

function updateNotebookField(id, field, value) {
  const entry = notebookEntries.find(n => n.id === id);
  if (entry) entry[field] = value;
  persistNotebook();
}

function deleteNotebookEntry(id) {
  notebookEntries = notebookEntries.filter(n => n.id !== id);
  closeNotebookModal();
  persistNotebook();
}

async function persistNotebook() {
  try {
    await appStorage.set('ipas_notebook', JSON.stringify(notebookEntries), false);
  } catch (e) {
    console.error('儲存筆記失敗', e);
  }
}

// ===== Review Wall（彙整所有頁面的便利貼） =====
let reviewData = {};

async function loadAllNotesForReview() {
  const board = document.getElementById('reviewBoard');
  board.innerHTML = '<div class="review-empty">載入中…</div>';
  reviewData = {};
  const targetIds = allNoteableIds;
  await Promise.all(targetIds.map(async (id) => {
    try {
      const result = await appStorage.get('ipas_notes_' + id, false);
      reviewData[id] = result && result.value ? JSON.parse(result.value) : [];
    } catch (e) { reviewData[id] = []; }
  }));
  renderReviewBoard();
}

function renderReviewBoard() {
  const board = document.getElementById('reviewBoard');
  board.innerHTML = '';
  const targetIds = allNoteableIds;
  let totalCount = 0;
  renderNoteFilters();

  targetIds.forEach(id => {
    const notes = (reviewData[id] || []).filter(n => noteMatches(n, id));
    if (notes.length === 0) return;
    totalCount += notes.length;

    const group = document.createElement('div');
    group.className = 'review-group';
    const grid = document.createElement('div');
    grid.className = 'review-grid';

    notes.forEach(note => {
      const card = document.createElement('div');
      card.className = 'sticky-note';
      card.style.background = note.color;
      const timeStr = new Date(note.ts).toLocaleDateString('zh-TW', { month:'numeric', day:'numeric' });
      card.innerHTML = `
        <input class="sticky-title" type="text" placeholder="標題（選填）" value="${escapeHtml(note.title || '')}" oninput="updateReviewStickyTitle('${id}', '${note.id}', this.value)" />
        <textarea placeholder="寫點什麼…" oninput="updateReviewStickyText('${id}', '${note.id}', this.value)">${escapeHtml(note.text)}</textarea>
        ${noteMetaHtml(note, id)}
        <div class="sticky-foot">
          <span class="sticky-time">${timeStr}</span>
          <button class="sticky-delete" onclick="deleteReviewStickyNote('${id}', '${note.id}')">🗑</button>
        </div>
      `;
      grid.appendChild(card);
    });

    group.innerHTML = `<div class="review-group-title">${sectionTitles[id] || id} <span class="review-count">${notes.length}張</span><button type="button" class="review-go" onclick="goToNoteSection('${id}')">回到該頁 →</button></div>`;
    group.appendChild(grid);
    board.appendChild(group);
  });

  if (totalCount === 0) {
    board.innerHTML = '<div class="review-empty">沒有符合條件的便利貼。到各個頁面點左下角「📝 便利貼」新增後，會彙整到這裡。</div>';
  }
}

let reviewSaveTimers = {};
function saveReviewNotes(sectionId) {
  appStorage.set('ipas_notes_' + sectionId, JSON.stringify(reviewData[sectionId]), false)
    .catch(e => console.error('複習便利貼儲存失敗', e));
}
function updateReviewStickyTitle(sectionId, noteId, title) {
  const note = (reviewData[sectionId] || []).find(n => n.id === noteId);
  if (note) { note.title = title; saveReviewNotes(sectionId); }
}
function updateReviewStickyText(sectionId, noteId, text) {
  const note = (reviewData[sectionId] || []).find(n => n.id === noteId);
  if (note) { note.text = text; saveReviewNotes(sectionId); }
}

async function deleteReviewStickyNote(sectionId, noteId) {
  reviewData[sectionId] = (reviewData[sectionId] || []).filter(n => n.id !== noteId);
  try {
    await appStorage.set('ipas_notes_' + sectionId, JSON.stringify(reviewData[sectionId]), false);
  } catch (e) { console.error('複習便利貼刪除失敗', e); }
  renderReviewBoard();
}

function toggleChallenge(head) {
  const body = head.nextElementSibling;
  const arrow = head.querySelector('.challenge-arrow');
  const isOpen = body.classList.contains('open');
  body.classList.toggle('open', !isOpen);
  arrow.classList.toggle('open', !isOpen);
}

// ===== Roadmap data =====
const weeks = [
  {id:'w1',range:'1/4-1/17',subj:'科目一',title:'AI定義與分類、鑑別式vs生成式AI',detail:'AI/ML/深度學習包含關係、規則式系統vs資料驅動、監督/非監督/強化學習骨架、鑑別式與生成式AI比較。'},
  {id:'w3',range:'1/18-1/24',subj:'科目一',title:'AI治理與法規 I',detail:'歐盟AI Act四級風險分類、台灣人工智慧基本法七大原則（永人隱資透公問）、AI倫理基本概念。'},
  {id:'w4',range:'1/25-1/31',subj:'科目一',title:'AI治理與法規 II',detail:'資料隱私與安全（去識別化、加密、差分隱私、零信任架構）、聯邦學習、金管會金融業AI指引重點；另含AI架構三層次與專家系統、線性/二分搜尋與DFS/BFS、統計測量數優缺點比較、假設檢定完整流程（H0/Ha/p值/α/Type I&II錯誤）、EDA vs CDA。'},
  {id:'w5',range:'2/15-2/21',subj:'科目一',title:'資料處理概念 I',detail:'大數據5V特性、資料型態與結構（結構化/半結構化/非結構化）、資料收集來源與方法。'},
  {id:'w6',range:'2/22-2/28',subj:'科目一',title:'資料處理概念 II',detail:'資料前處理管線、缺失值處理策略、特徵工程基礎（選、變、交）。'},
  {id:'w7',range:'3/1-3/7',subj:'科目一',title:'正規化/標準化與編碼',detail:'Normalization vs Standardization差異、One-Hot與Label Encoding適用情境判斷。'},
  {id:'w8',range:'3/8-3/14',subj:'科目一',title:'離群值、資料分割與資料洩漏',detail:'Z-score/IQR/Robust Scaling、Train/Test split正確流程、Data Leakage常見錯誤（★歷屆常考）＋科目一小模考15題；指引補充：特徵選擇三法、資料離散化、基因演算法。歷屆考卷：115年第二次科目一。'},
  {id:'w9',range:'3/15-3/21',subj:'科目一',title:'機器學習原理 I：監督式學習',detail:'迴歸與分類演算法（決策樹、隨機森林、SVM、邏輯迴歸、KNN）適用情境。'},
  {id:'w10',range:'3/22-3/28',subj:'科目一',title:'機器學習原理 II：非監督式學習',detail:'分群（K-means）、降維（PCA）概念、與監督式學習的應用場景區辨。'},
  {id:'w11',range:'3/29-4/4',subj:'科目一',title:'強化學習與五種學習方式綜合比較',detail:'監督/非監督/半監督/強化/自監督五種學習方式情境題綜合練習。'},
  {id:'w12',range:'4/5-4/11',subj:'科目一',title:'模型評估與過擬合',detail:'過擬合/欠擬合、L1/L2正則化、Dropout、Early Stopping、精確率/召回率、交叉驗證＋科目一完整複習；另含CNN/RNN/LSTM/GRU、自編碼器異常檢測、GAN/VAE/Diffusion Model生成機制、Batch Normalization、AI Agent（ReAct/Task Planner/Tool Executor）、CLIP、差異隱私、提示詞注入多層防禦。歷屆考卷：115年第三次科目一。'},
  {id:'w13',range:'4/12-4/18',subj:'科目二',title:'No Code/Low Code與常見工具',detail:'No-Code/Low-Code/AutoML判斷原則、常見生成式AI工具地圖、TAIDE、多產業實務應用情境；另含Transformer/自注意力機制、Tokenization/Embedding、Temperature參數、AdamW/LAMB優化器、模型剪枝與量化、遷移學習、BLEU/ROUGE/Perplexity評估指標。'},
  {id:'w14',range:'4/19-4/25',subj:'科目二',title:'提示工程與RAG',detail:'RAG vs Fine-tuning、PEFT/LoRA、知識蒸餾、Guardrails、提示工程框架。'},
  {id:'w15',range:'4/26-5/2',subj:'科目二',title:'企業導入評估與風險管理',detail:'AI導入正確順序、資料層面風險源頭處理、TCO/ROI/Token Economics、C2PA/SynthID；另含Agent運作迴圈、工具呼叫與記憶、ReAct與Plan-and-Execute、多代理協作、MCP與A2A、代理風險控管與導入評估；指引補充：導入四階段、RLHF、生成模型、市民開發者。歷屆考卷：115年第二、三次科目二。'},
  {id:'w16',range:'5/3-5/9',subj:'模考',title:'模考回合一：科目一＋科目二',detail:'兩份50題完整模擬卷（比照正式考試題量），科目一涵蓋週1-12，科目二涵蓋週13-15，各建議計時75分鐘＋逐題檢討。'},
  {id:'w17',range:'5/10-5/16',subj:'模考',title:'模考回合二：科目一＋科目二＋總複習',detail:'第二組兩份50題完整模擬卷（比照正式考試題量），各建議計時75分鐘＋逐題檢討＋兩科合併總複習提醒。'},
  {id:'wfinal',range:'5/17-5/22',subj:'考前',title:'考前衝刺與考場準備',detail:'錯題複盤、考場須知確認、心態調整。歷屆考卷：115年第四次兩科。'}
];

// 從 17 週地圖跳到對應的教材
function openFromRoadmap(id) {
  const navBtn = section => document.querySelector(`.nav-btn[onclick*="'${section}'"]`);
  if (id === 'wfinal') { showSection('examday', navBtn('examday')); return; }
  lastActiveWeek = 'week' + id.slice(1);
  showSection('content', navBtn('content'));
}

const roadmapList = document.getElementById('roadmapList');
weeks.forEach((w, i) => {
  const div = document.createElement('div');
  div.className = 'challenge';
  div.innerHTML = `
    <div class="challenge-head" onclick="toggleChallenge(this)">
      <span class="challenge-badge week">${w.range}</span>
      <span class="challenge-badge">${w.subj}</span>
      <span class="challenge-title">${w.title}</span>
      <span class="challenge-arrow">▶</span>
    </div>
    <div class="challenge-body"><p>${w.detail}</p>
      <button type="button" class="challenge-go" onclick="openFromRoadmap('${w.id}')">${w.id === 'wfinal' ? '前往考前衝刺' : '前往教材'} →</button>
    </div>
  `;
  roadmapList.appendChild(div);
});

// ===== Quiz engine (支援多份小考，共用同一套邏輯) =====
const quizRegistry = {};

// 把多組題目併成一份小考，題號重新編排
function mergeQuiz(...sets) {
  return sets.flat().map((x, i) => ({ ...x, q: x.q.replace(/^\d+\.\s*/, (i + 1) + '. ') }));
}

// ===== 模考與歷屆真題的計分 =====
const MOCK_PAIR = { mock2:'mock4', mock4:'mock2', mock5:'mock3', mock3:'mock5' };
const isExamQuiz = id => /^e\d+_[12]$/.test(id) || id in MOCK_PAIR;
const pairOf = id => MOCK_PAIR[id] || id.replace(/_([12])$/, (m, n) => '_' + (3 - n));
const subjectOf = id => (/_1$/.test(id) || id === 'mock2' || id === 'mock5') ? '科目一' : '科目二';
let lastHistory = [];

function setupScoreUI(id) {
  const qz = quizRegistry[id];
  const container = document.getElementById(qz.containerId);
  if (!document.getElementById('examStatus-' + id)) {
    const status = document.createElement('div');
    status.className = 'exam-status';
    status.id = 'examStatus-' + id;
    container.before(status);
  }
  const bar = document.createElement('div');
  bar.className = 'score-bar';
  bar.innerHTML = `<span id="scoreText-${id}"></span><button type="button" class="score-submit" id="scoreSubmit-${id}" onclick="submitExam('${id}')">交卷計分</button>`;
  container.prepend(bar);
  updateScoreBar(id);
  renderExamStatus(lastHistory);
}

function updateScoreBar(id) {
  const qz = quizRegistry[id];
  const total = qz.data.length;
  const answers = Object.values(qz.answered);
  const correct = answers.filter(v => v).length;
  const done = qz.submitted ? total - qz.skipped : answers.length;
  const text = document.getElementById('scoreText-' + id);
  if (!text) return;
  text.innerHTML = `已答 ${done}/${total}　答對 ${correct}　<strong>${Math.round(correct / total * 100)} 分</strong>`;
  const btn = document.getElementById('scoreSubmit-' + id);
  btn.disabled = qz.submitted;
  if (qz.submitted) btn.textContent = '已交卷';
}

function submitExam(id) {
  const qz = quizRegistry[id];
  if (qz.submitted) return;
  const btn = document.getElementById('scoreSubmit-' + id);
  const left = qz.data.length - Object.keys(qz.answered).length;
  // 還有沒答的題目時，要按兩次才交卷，避免誤觸
  if (left > 0 && !btn.dataset.armed) {
    btn.dataset.armed = '1';
    btn.textContent = `${left} 題未答算錯，再按一次交卷`;
    setTimeout(() => { if (!qz.submitted && btn.isConnected) { delete btn.dataset.armed; btn.textContent = '交卷計分'; } }, 5000);
    return;
  }
  qz.data.forEach((item, qi) => {
    if (qz.answered[qi] !== undefined) return;
    qz.answered[qi] = false;
    const box = document.getElementById(`note-${id}-${qi}-0`).closest('.quiz-box');
    box.querySelectorAll('.quiz-opt')[item.ans].classList.add('correct');
    document.getElementById(`note-${id}-${qi}-${item.ans}`).classList.add('show', 'correct-note');
  });
  finishQuiz(id, left);
  document.getElementById(qz.summaryId).scrollIntoView({ behavior: 'smooth', block: 'center' });
}

function examVerdict(pct) {
  if (pct >= 70) return '達到單科 70 分。';
  if (pct >= 60) return `兩科一起報時，另一科要 ${140 - pct} 分以上，平均才到 70。`;
  return '低於單科 60 分門檻。';
}

function renderExamStatus(history) {
  lastHistory = history || [];
  Object.keys(quizRegistry).filter(isExamQuiz).forEach(id => {
    const el = document.getElementById('examStatus-' + id);
    if (!el) return;
    const mine = lastHistory.filter(r => r.id === id);
    if (!mine.length) {
      el.innerHTML = '<div>還沒有分數。答完全部題目，或按「交卷計分」就會記下來。</div>';
      return;
    }
    const last = mine[mine.length - 1];
    const best = Math.max(...mine.map(r => r.pct));
    const date = new Date(last.date).toLocaleDateString('zh-TW', { month: 'numeric', day: 'numeric' });
    const otherId = pairOf(id);
    const other = lastHistory.filter(r => r.id === otherId).pop();
    let pair = `${subjectOf(otherId)}完成後，這裡會算兩科平均。`;
    if (other) {
      const avg = (last.pct + other.pct) / 2;
      const ok = avg >= 70 && Math.min(last.pct, other.pct) >= 60;
      pair = `和${subjectOf(otherId)}最新的 ${other.pct} 分平均 ${avg} 分：<strong class="${ok ? 'ok' : 'ng'}">${ok ? '達合格標準' : '未達合格標準'}</strong>`;
    }
    el.innerHTML = `<div>上次 <strong>${last.pct} 分</strong>（${date}）　最高 ${best} 分　共 ${mine.length} 次</div><div>${pair}</div>`;
  });
}

function registerQuiz(id, label, data, containerId, summaryId, pctId, msgId) {
  quizRegistry[id] = { label, data, containerId, summaryId, pctId, msgId, answered: {} };
  renderQuizById(id);
}

function renderQuizById(id) {
  const qz = quizRegistry[id];
  const container = document.getElementById(qz.containerId);
  container.innerHTML = '';
  qz.answered = {};
  qz.data.forEach((item, qi) => {
    const box = document.createElement('div');
    box.className = 'quiz-box';
    let optsHtml = '';
    item.opts.forEach((opt, oi) => {
      optsHtml += `<button class="quiz-opt" onclick="answerQuiz('${id}', ${qi}, ${oi}, this)">${String.fromCharCode(65+oi)}. ${opt}</button>
      <div class="opt-note" id="note-${id}-${qi}-${oi}">${item.notes[oi]}</div>`;
    });
    optsHtml += `<div class="quiz-hint" id="hint-${id}-${qi}">💡 每個選項都可以點來看解析，不限對錯，可以重複點開/收起</div>`;
    box.innerHTML = `<div class="quiz-q">${item.q}</div>${optsHtml}`;
    container.appendChild(box);
  });
  qz.submitted = false;
  qz.skipped = 0;
  if (isExamQuiz(id)) setupScoreUI(id);
  const summaryEl = document.getElementById(qz.summaryId);
  if (summaryEl) summaryEl.classList.remove('show','pass','warn','fail');
}

function answerQuiz(id, qi, oi, btn) {
  const qz = quizRegistry[id];
  const box = btn.closest('.quiz-box');
  const correctIdx = qz.data[qi].ans;

  // If this question has already been answered, clicking any option now just
  // toggles that option's explanation open/closed — works for every option,
  // including the correct one, regardless of whether the person got it right.
  if (qz.answered[qi] !== undefined) {
    document.getElementById(`note-${id}-${qi}-${oi}`).classList.toggle('show');
    return;
  }

  const allOpts = box.querySelectorAll('.quiz-opt');
  allOpts.forEach((b, i) => {
    if (i === correctIdx) b.classList.add('correct');
    else if (i === oi) b.classList.add('wrong');
  });
  document.getElementById(`note-${id}-${qi}-${oi}`).classList.add('show', oi === correctIdx ? 'correct-note' : 'wrong-note');
  if (oi !== correctIdx) {
    document.getElementById(`note-${id}-${qi}-${correctIdx}`).classList.add('show', 'correct-note');
  }
  const hint = document.getElementById(`hint-${id}-${qi}`);
  if (hint) hint.classList.add('show');
  qz.answered[qi] = (oi === correctIdx);
  if (isExamQuiz(id)) updateScoreBar(id);
  recordAnswer(id, questionKey(qz.data[qi].q), oi === correctIdx);

  if (Object.keys(qz.answered).length === qz.data.length) {
    finishQuiz(id);
  }
}

function finishQuiz(id, skipped = 0) {
  const qz = quizRegistry[id];
  if (qz.submitted) return;
  qz.submitted = true;
  qz.skipped = skipped;
  const total = qz.data.length;
  const correct = Object.values(qz.answered).filter(v => v).length;
  const pct = Math.round((correct / total) * 100);
  const summary = document.getElementById(qz.summaryId);
  summary.classList.add('show');
  summary.classList.remove('pass','warn','fail');
  let msg = '';
  if (pct >= 80) {
    summary.classList.add('pass');
    msg = `答對 ${correct}/${total} 題，已經超過你的目標水準（70-80%）。這個主題可以少花時間，把心力挪去下一週。`;
  } else if (pct >= 70) {
    summary.classList.add('warn');
    msg = `答對 ${correct}/${total} 題，剛好落在目標區間，維持這個水準就好，不用為了衝更高分再重讀一遍。`;
  } else {
    summary.classList.add('fail');
    msg = `答對 ${correct}/${total} 題，低於70%目標，建議回頭看一下本週教材的「陷阱」區塊，抓一下判斷情境題的邏輯後再重考一次。`;
  }
  if (isExamQuiz(id)) {
    msg = `答對 ${correct}/${total} 題${skipped ? `（${skipped} 題未答）` : ''}。${examVerdict(pct)}`;
    updateScoreBar(id);
  }
  document.getElementById(qz.pctId).textContent = isExamQuiz(id) ? pct + ' 分' : pct + '%';
  document.getElementById(qz.msgId).textContent = msg;
  saveAttempt({ id, label: qz.label, correct, total, pct, date: new Date().toISOString() });
}

function resetQuizById(id) {
  renderQuizById(id);
  const qz = quizRegistry[id];
  window.scrollTo({ top: document.getElementById(qz.containerId).offsetTop - 80, behavior: 'smooth' });
}



// ===== Attempt history (答題分析) with persistent storage =====
async function saveAttempt(record) {
  let history = [];
  try {
    const result = await appStorage.get('ipas_quiz_history', false);
    history = result && result.value ? JSON.parse(result.value) : [];
  } catch (e) { history = []; }
  history.push(record);
  try {
    await appStorage.set('ipas_quiz_history', JSON.stringify(history), false);
  } catch (e) { console.error('儲存作答紀錄失敗', e); }
  renderAttempts(history);
}

async function loadAttempts() {
  let history = [];
  try {
    const result = await appStorage.get('ipas_quiz_history', false);
    history = result && result.value ? JSON.parse(result.value) : [];
  } catch (e) { history = []; }
  renderAttempts(history);
}

function renderAttempts(history) {
  const list = document.getElementById('attemptList');
  renderBigExamSummary(history);
  renderExamStatus(history);
  quizHistory = history || [];
  renderTracker();
  if (!history || history.length === 0) {
    list.innerHTML = '<div class="empty-state">還沒有作答紀錄，完成上方小考後會自動出現在這裡。</div>';
    return;
  }
  list.innerHTML = '';
  history.slice().reverse().forEach(r => {
    const color = r.pct >= 80 ? '#2e7d52' : (r.pct >= 70 ? '#c99a2e' : '#c0614a');
    const dateStr = new Date(r.date).toLocaleDateString('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
    const row = document.createElement('div');
    row.className = 'attempt-row';
    row.innerHTML = `
      <div class="attempt-info">
        <div class="attempt-title">${r.label}</div>
        <div class="attempt-date">${dateStr} · 答對 ${r.correct}/${r.total}</div>
      </div>
      <div class="attempt-bar-outer"><div class="attempt-bar-inner" style="width:${r.pct}%;background:${color};"></div></div>
      <div class="attempt-pct" style="color:${color};">${r.pct}%</div>
    `;
    list.appendChild(row);
  });
}

const BIG_EXAM_GROUPS = [
  { title: '📚 歷屆真題', ids: []},
  { title: '📝 週16/17 模考回合（4份50題模擬考）', ids: [
    { id: 'mock2', label: '科目一完整模擬考·回合一' },
    { id: 'mock4', label: '科目二完整模擬考·回合一' },
    { id: 'mock5', label: '科目一完整模擬考·回合二' },
    { id: 'mock3', label: '科目二完整模擬考·回合二' },
  ]}
];

function renderBigExamSummary(history) {
  const container = document.getElementById('bigExamSummary');
  if (!container) return;
  // 針對每個quiz id，找出最新一次與最佳一次的作答結果
  const byId = {};
  (history || []).forEach(r => {
    if (!byId[r.id]) byId[r.id] = [];
    byId[r.id].push(r);
  });

  let html = '';
  BIG_EXAM_GROUPS.forEach(group => {
    html += `<h4 style="font-size:.85rem;color:#888;margin:1.4rem 0 .7rem;font-family:'Chiron GoRound TC',sans-serif;">${group.title}</h4>`;
    group.ids.forEach(item => {
      const attempts = byId[item.id] || [];
      if (attempts.length === 0) {
        html += `
          <div class="attempt-row" style="opacity:.55;">
            <div class="attempt-info">
              <div class="attempt-title">${item.label}</div>
              <div class="attempt-date">尚未作答</div>
            </div>
            <div class="attempt-bar-outer"><div class="attempt-bar-inner" style="width:0%;"></div></div>
            <div class="attempt-pct" style="color:#ccc;">—</div>
          </div>`;
        return;
      }
      const latest = attempts[attempts.length - 1];
      const best = attempts.reduce((a, b) => (b.pct > a.pct ? b : a), attempts[0]);
      const color = latest.pct >= 80 ? '#2e7d52' : (latest.pct >= 70 ? '#c99a2e' : '#c0614a');
      const dateStr = new Date(latest.date).toLocaleDateString('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
      const bestNote = best.pct !== latest.pct ? `　最佳 ${best.pct}%` : '';
      html += `
        <div class="attempt-row">
          <div class="attempt-info">
            <div class="attempt-title">${item.label}</div>
            <div class="attempt-date">最新 ${dateStr} · 答對 ${latest.correct}/${latest.total}　共作答${attempts.length}次${bestNote}</div>
          </div>
          <div class="attempt-bar-outer"><div class="attempt-bar-inner" style="width:${latest.pct}%;background:${color};"></div></div>
          <div class="attempt-pct" style="color:${color};">${latest.pct}%</div>
        </div>`;
    });
  });
  container.innerHTML = html;
}


loadAttempts();

// ===== Progress Tracker with persistent storage =====
const trackerList = document.getElementById('trackerList');
let completedWeeks = [];

async function loadProgress() {
  try {
    const result = await appStorage.get('ipas_week_progress', false);
    completedWeeks = result && result.value ? JSON.parse(result.value) : [];
  } catch (e) {
    completedWeeks = [];
  }
  renderTracker();
}

function renderTracker() {
  renderPlanStatus();
  trackerList.innerHTML = '';
  const nowId = currentWeekId();
  weeks.forEach(w => {
    const isDone = completedWeeks.includes(w.id);
    const item = document.createElement('div');
    item.className = 'tracker-item' + (isDone ? ' done' : '') + (w.id === nowId ? ' current' : '');
    item.innerHTML = `
      <div class="tracker-check" onclick="toggleWeek('${w.id}')">${isDone ? '✓' : ''}</div>
      <button type="button" class="tracker-label" onclick="openFromRoadmap('${w.id}')">${w.title}
        <span class="tracker-week">${weekName(w)} · ${w.range} · ${w.subj}${w.id === nowId ? ' · <b>本週</b>' : ''}</span>
        <span class="tracker-scores">${weekScores(w.id)}</span></button>
      <span class="tracker-arrow">›</span>
    `;
    trackerList.appendChild(item);
  });
  const pct = Math.round((weeks.filter(w => completedWeeks.includes(w.id)).length / weeks.length) * 100);
  document.getElementById('pctText').textContent = pct + '%';
  document.getElementById('pctBar').style.width = pct + '%';
}

async function toggleWeek(id) {
  if (completedWeeks.includes(id)) {
    completedWeeks = completedWeeks.filter(w => w !== id);
  } else {
    completedWeeks.push(id);
  }
  renderTracker();
  try {
    await appStorage.set('ipas_week_progress', JSON.stringify(completedWeeks), false);
  } catch (e) {
    console.error('儲存進度失敗', e);
  }
}

loadProgress();
loadChecklist();

// ===== 新增一份歷屆考卷（data/exam-*.js 呼叫這個函式） =====
let attemptRefreshTimer = null;
function addPastExam(exam) {
  const { id, chip, label, title, date, questions } = exam;
  const pageId = id.replace('_', '-');
  const page = document.createElement('div');
  page.className = 'exam-page';
  page.id = 'exampage-' + pageId;
  page.innerHTML = `
    <div class="content">
      <h3 class="section-h">${title}（${questions.length}題）</h3>
      <p class="body">${date ? '考試日期：' + date + '。' : ''}以下為官方公告試題，逐題附詳解。</p>
      <div id="quizContainer_${id}"></div>
      <div class="quiz-summary" id="quizSummary_${id}">
        <div class="qs-label">本次作答結果</div>
        <div class="qs-pct" id="qsPct_${id}">0%</div>
        <div id="qsMsg_${id}" class="qs-msg"></div>
        <button class="quiz-reset" onclick="resetQuizById('${id}')">重新作答一次</button>
      </div>
    </div>`;
  document.getElementById('section-pastexams').appendChild(page);
  registerQuiz(id, label, questions, 'quizContainer_' + id, 'quizSummary_' + id, 'qsPct_' + id, 'qsMsg_' + id);
  pastExamPages.push({ id: pageId, chip });
  if (!lastActiveExam) lastActiveExam = pageId;
  renderPastExamChipBar();
  BIG_EXAM_GROUPS[0].ids.push({ id, label });
  document.getElementById('pastExamCount').textContent = pastExamPages.length;
  clearTimeout(attemptRefreshTimer);
  attemptRefreshTimer = setTimeout(loadAttempts, 0);
}
