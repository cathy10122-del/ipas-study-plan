// ===== 每一頁有自己的網址（網址後面的 #名稱）=====
// 要放在所有 data/*.js 之後載入，歷屆考卷的頁面才找得到。
// 例：#tracker、#review、#week8、#cheatsheet、#e1154-1（115年第四次科目一）
(function () {
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  const baseTitle = document.title;
  const navBtn = id => document.querySelector(`.nav-btn[onclick*="'${id}'"]`);
  let applying = false;

  // 依畫面上現在顯示的頁面，算出對應的網址名稱
  function currentRoute() {
    const id = document.querySelector('.section.active').id.replace('section-', '');
    if (id === 'content') return lastActiveWeek;
    if (id === 'pastexams') return lastActiveExam || 'pastexams';
    return id === 'cover' ? '' : id;
  }

  function updateUrl(replace) {
    if (applying) return;
    const route = currentRoute();
    const url = route ? '#' + route : location.pathname + location.search;
    if (location.hash !== (route ? '#' + route : '')) history[replace ? 'replaceState' : 'pushState'](null, '', url);
    updateTitle();
  }

  function updateTitle() {
    const route = currentRoute();
    const exam = pastExamPages.find(p => p.id === route);
    const name = exam ? exam.chip : route === 'pastexams' ? '歷屆真題' : route === 'notebook' ? '我的筆記' : sectionTitles[route];
    document.title = name && route ? `${name}｜${baseTitle}` : baseTitle;
  }

  // 手機導覽列是橫向捲動的，讓目前分頁的按鈕看得到
  function revealNav() {
    const btn = document.querySelector('.nav-btn.active');
    if (!btn) return;
    const bar = btn.parentElement;
    bar.scrollLeft += btn.getBoundingClientRect().left - bar.getBoundingClientRect().left - (bar.clientWidth - btn.offsetWidth) / 2;
  }

  // 依網址顯示頁面（開網站、重新整理、按上一頁時）
  function applyRoute() {
    let route = decodeURIComponent(location.hash.slice(1));
    route = MERGED_WEEKS[route] || route;
    applying = true;
    try {
      toggleNotePanel(false);
      closeNotebookModal();
      if (weekPages.some(w => w.id === route)) { lastActiveWeek = route; showSection('content', navBtn('content')); }
      else if (pastExamPages.some(p => p.id === route)) { lastActiveExam = route; showSection('pastexams', navBtn('pastexams')); }
      else showSection(sections.includes(route) ? route : 'cover', navBtn(sections.includes(route) ? route : 'cover'));
    } finally { applying = false; }
    updateUrl(true);
    revealNav();
  }

  const wrap = fn => function (...args) { const result = fn.apply(this, args); updateUrl(); return result; };
  showSection = wrap(showSection);
  showWeekPage = wrap(showWeekPage);
  showPastExamPage = wrap(showPastExamPage);
  // 登入完成、內容出現後再捲一次導覽列（內容隱藏時量不到位置）
  new MutationObserver(revealNav).observe(document.getElementById('appContent'), { attributes: true, attributeFilter: ['class'] });

  window.addEventListener('popstate', applyRoute);
  if (location.hash) applyRoute();
})();
