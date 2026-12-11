// 개인 비서 — 시작
'use strict';
(async () => {
  document.querySelectorAll('[data-ic]').forEach((el) => (el.innerHTML = A.I(el.dataset.ic, 17)));
  await A.store.load();
  A.store.runRecurring();
  A.store.on(A.renderSyncState);
  A.renderSyncState();
  window.addEventListener('hashchange', A.route);
  A.route();
  A.sync.start();
  A.notify.start();
  // 날짜가 바뀌면(자정) 반복 업무 생성 + 화면 갱신. 입력 창이 열려 있으면 건드리지 않음
  let day = A.today();
  setInterval(() => {
    if (A.today() === day) return;
    day = A.today();
    A.store.runRecurring();
    if (document.getElementById('sheetBack').hidden) A.refresh();
  }, 60 * 1000);
  window.addEventListener('beforeunload', () => A.store.saveNow());
})();
