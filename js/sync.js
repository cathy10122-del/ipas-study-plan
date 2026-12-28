// ===== 雲端同步（Firestore）=====
// 資料路徑：users/{uid}/data/{localStorage 的 key}，每份文件存一個字串 value。
// 用「上次同步的版本」做三方比對：只有一邊改過就採用那一邊；兩邊都改過就逐筆合併，不整份覆蓋。
(function () {
  if (!firebase.firestore) return;
  const db = firebase.firestore();
  const PREFIX = 'ipas_local_';
  let col = null, baseKey = '', base = {}, unsubscribe = null, retryTimer = null;
  const timers = {}, pending = new Set(), running = {};
  let needRender = new Set();

  const parse = (s) => { try { const v = JSON.parse(s); return Array.isArray(v) ? v : null; } catch (e) { return null; } };
  const idOf = (x) => typeof x === 'string' ? x : (x.id && x.date ? x.id + '|' + x.date : x.id);
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

  function merge(key, baseStr, local, remote) {
    if (remote === null) return local;
    if (local === null || local === remote || local === baseStr) return remote;
    if (remote === baseStr) return local;
    const b = parse(baseStr) || [], l = parse(local), r = parse(remote);
    if (!l || !r) return local;
    const map = (arr) => new Map(arr.map(x => [idOf(x), x]));
    const B = map(b), L = map(l), R = map(r);
    const out = [];
    new Set([...R.keys(), ...L.keys()]).forEach(id => {
      const bv = B.get(id), lv = L.get(id), rv = R.get(id);
      if (lv !== undefined && rv !== undefined) {
        if (same(lv, rv) || same(rv, bv)) out.push(lv);
        else if (same(lv, bv)) out.push(rv);
        else if (key.indexOf('ipas_wrong') !== -1) out.push(String(lv.ts) >= String(rv.ts) ? lv : rv); // 錯題以較新的為準
        else {
          out.push(lv);
          // 兩台都改了同一張便利貼／筆記：另一版另存一份，避免內容遺失
          const copyId = id + '_copy';
          if (typeof rv === 'object' && !L.has(copyId) && !R.has(copyId)) {
            out.push(Object.assign({}, rv, { id: copyId, title: (rv.title || '') + '（另一台的版本）' }));
          }
        }
      } else {
        const v = lv !== undefined ? lv : rv;
        // 另一邊已刪除、這邊沒改過 → 跟著刪除；其他情況保留
        if (!(bv !== undefined && same(v, bv))) out.push(v);
      }
    });
    if (key.indexOf('ipas_notes_') !== -1 || key.indexOf('ipas_notebook') !== -1) out.sort((x, y) => String(x.ts).localeCompare(String(y.ts)));
    if (key.indexOf('quiz_history') !== -1) out.sort((x, y) => String(x.date).localeCompare(String(y.date)));
    return JSON.stringify(out);
  }

  function status(state, detail) {
    const el = document.getElementById('syncPill');
    if (!el) return;
    clearTimeout(el._t);
    el.dataset.state = state;
    el.title = detail || '';
    el.textContent = state === 'ok' ? '☁️ 已同步' : state === 'busy' ? '☁️ 同步中…' : '⚠️ 尚未同步';
    el.classList.remove('faded');
    if (state === 'ok') el._t = setTimeout(() => el.classList.add('faded'), 2500);
  }

  function saveBase(key, value) {
    base[key] = value;
    try { localStorage.setItem(baseKey, JSON.stringify(base)); } catch (e) {}
  }

  // 把雲端帶下來的資料更新到畫面用的變數（先更新資料，正在打字時延後重畫）
  function applyToPage(key) {
    const name = key.slice(PREFIX.length);
    const value = parse(localStorage.getItem(key)) || [];
    if (name === 'ipas_week_progress') { completedWeeks = value; renderTracker(); return; }
    if (name === 'ipas_quiz_history') { renderAttempts(value); return; }
    if (name === 'ipas_checklist') { checklistDone = value; renderChecklist(); return; }
    if (name === 'ipas_wrong') {
      wrongList = value;
      if (document.getElementById('section-review').classList.contains('active')) renderWrongBoard();
      return;
    }
    if (name === 'ipas_notebook') { notebookEntries = value; needRender.add('notebook'); }
    else if (name.indexOf('ipas_notes_') === 0) {
      const id = name.slice('ipas_notes_'.length);
      if (MERGED_WEEKS[id]) migrateMergedNotes();
      if (id === currentSectionId) { currentNotes = value; needRender.add('notes'); }
      if (allNoteableIds.indexOf(id) !== -1) { reviewData[id] = value; needRender.add('review'); }
    }
    render();
  }

  function typingIn(id) {
    const a = document.activeElement, box = document.getElementById(id);
    return !!(a && box && box.contains(a) && /INPUT|TEXTAREA/.test(a.tagName));
  }

  function render() {
    if (needRender.has('notes') && !typingIn('noteBoard')) { renderNoteBoard(); needRender.delete('notes'); }
    if (needRender.has('review') && !typingIn('reviewBoard')) {
      if (document.getElementById('section-review').classList.contains('active')) renderReviewBoard();
      needRender.delete('review');
    }
    if (needRender.has('notebook') && !typingIn('notebookModalBody')) {
      if (currentNotebookId) {
        if (notebookEntries.some(n => n.id === currentNotebookId)) openNotebookModal(currentNotebookId);
        else closeNotebookModal();
      }
      renderNotebook();
      needRender.delete('notebook');
    }
  }
  document.addEventListener('focusout', () => setTimeout(render, 0));

  async function syncKey(key) {
    if (!col) return;
    if (running[key]) { pending.add(key); return running[key]; }
    pending.delete(key);
    status('busy');
    running[key] = (async () => {
      const ref = col.doc(key);
      let seen, merged;
      await db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        const remote = snap.exists ? snap.data().value : null;
        seen = localStorage.getItem(key);
        merged = merge(key, key in base ? base[key] : null, seen, remote);
        if (merged !== null && merged !== remote) tx.set(ref, { value: merged, updatedAt: firebase.firestore.FieldValue.serverTimestamp() });
      });
      if (merged === null || !col) return;
      // 同步期間本機又改了資料：再併一次，稍後補傳
      const now = localStorage.getItem(key);
      const next = now === seen ? merged : merge(key, seen, now, merged);
      saveBase(key, merged);
      if (next !== now) { localStorage.setItem(key, next); applyToPage(key); }
      if (next !== merged) pending.add(key);
    })();
    try {
      await running[key];
      delete running[key];
      if (pending.has(key)) queue(key);
      if (!pending.size && !Object.keys(running).length) status('ok');
    } catch (e) {
      delete running[key];
      pending.add(key);
      console.warn('雲端同步失敗', key, e);
      fail(e);
    }
  }

  function fail(e) {
    status('error', e && e.code === 'permission-denied' ? '權限被拒：請確認 Firestore 規則已發布' : '連不上雲端（' + ((e && e.code) || '未知原因') + '），資料已先存在這台裝置');
    clearTimeout(retryTimer);
    retryTimer = setTimeout(retry, 30000);
  }

  function retry() {
    if (!col) return;
    if (!unsubscribe) listen();
    [...pending].forEach(syncKey);
  }

  function queue(key) {
    pending.add(key);
    clearTimeout(timers[key]);
    if (col) { status('busy'); timers[key] = setTimeout(() => syncKey(key), 1200); }
  }

  function localKeys() {
    const keys = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.indexOf(PREFIX) === 0) keys.push(k);
    }
    return keys;
  }

  function listen() {
    let first = true;
    setTimeout(() => { if (first && col) status('error', '還沒連上雲端資料庫：請確認網路，以及 Firestore 已建立'); }, 12000);
    unsubscribe = col.onSnapshot({ includeMetadataChanges: true }, (snap) => {
      if (snap.metadata.fromCache) return;
      const inCloud = new Set();
      snap.docs.forEach(d => {
        inCloud.add(d.id);
        const v = d.data().value;
        if (!d.metadata.hasPendingWrites && (v !== localStorage.getItem(d.id) || v !== base[d.id])) syncKey(d.id);
      });
      if (first) {
        first = false;
        localKeys().filter(k => !inCloud.has(k)).forEach(syncKey);
        if (!pending.size && !Object.keys(running).length) status('ok');
      }
    }, (e) => { unsubscribe = null; fail(e); });
  }

  window.ipasQueueSync = queue;
  // 匯入備份前先停掉同步，重新整理後再合併
  window.ipasPauseSync = () => {
    if (unsubscribe) { unsubscribe(); unsubscribe = null; }
    col = null;
    pending.clear();
    clearTimeout(retryTimer);
    Object.keys(timers).forEach(k => clearTimeout(timers[k]));
  };
  window.addEventListener('online', retry);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') [...pending].forEach(syncKey); else retry();
  });

  firebase.auth().onAuthStateChanged((user) => {
    if (unsubscribe) { unsubscribe(); unsubscribe = null; }
    col = null;
    const pill = document.getElementById('syncPill');
    const allowed = user && ALLOWED_EMAILS.map(e => e.toLowerCase()).includes((user.email || '').toLowerCase());
    if (pill) pill.style.display = allowed ? 'block' : 'none';
    if (!allowed) return;
    baseKey = 'ipas_sync_base_' + user.uid;
    try { base = JSON.parse(localStorage.getItem(baseKey)) || {}; } catch (e) { base = {}; }
    col = db.collection('users').doc(user.uid).collection('data');
    status('busy');
    listen();
  });

  const pill = document.getElementById('syncPill');
  if (pill) pill.onclick = () => { if (pill.dataset.state === 'error') { alert(pill.title); retry(); } };
})();
