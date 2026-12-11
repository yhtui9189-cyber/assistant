// iPad 앱(PWA) 전용: 오프라인용 저장(Service Worker) 등록, 새 버전 적용
'use strict';
(() => {
  // 화면 확대 막기: 두 번 탭(버튼·입력 칸이 아닌 곳), 두 손가락 확대
  let lastTouch = 0;
  document.addEventListener('touchend', (e) => {
    const now = Date.now();
    if (now - lastTouch < 350 && e.changedTouches.length === 1 && !e.target.closest('button, a, input, select, textarea, label, [contenteditable]')) e.preventDefault();
    lastTouch = now;
  }, { passive: false });
  ['gesturestart', 'gesturechange'].forEach((t) => document.addEventListener(t, (e) => e.preventDefault(), { passive: false }));
  document.addEventListener('dblclick', (e) => e.preventDefault(), { passive: false });
})();
(() => {
  if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    // 새 버전 설치됨: 입력 창이 열려 있지 않을 때 다시 불러오기
    const tryReload = () => {
      if (reloading) return;
      const sheet = document.getElementById('sheetBack');
      if (sheet && !sheet.hidden) { setTimeout(tryReload, 5000); return; }
      reloading = true; location.reload();
    };
    if (navigator.serviceWorker.controller) tryReload();
  });
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').then((reg) => {
      setInterval(() => reg.update().catch(() => {}), 60 * 60 * 1000);
      document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
    }).catch(() => {});
  });
})();
