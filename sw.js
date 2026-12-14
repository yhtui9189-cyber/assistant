// 개인 비서 iPad 앱 — 오프라인에서도 화면이 열리도록 앱 파일을 기기에 저장
// 데이터(Supabase) 요청은 저장하지 않고 항상 서버로 보냄
const VERSION = '14f0d81a12';
const CACHE = 'assistant-' + VERSION;
const FILES = ["./","config.js","css/style.css","icons/apple-touch-icon.png","icons/icon-192.png","icons/icon-512.png","icons/icon-maskable-512.png","index.html","js/calendar.js","js/contacts.js","js/dashboard.js","js/main.js","js/memos.js","js/notify.js","js/recurring.js","js/reminders.js","js/roadmap.js","js/settings.js","js/store.js","js/sync.js","js/tasks.js","js/ui.js","js/util.js","manifest.webmanifest","pwa.js","shared/icons.js"];
self.addEventListener('install', (e) => {
  // 브라우저 캐시를 거치지 않고 새 파일을 받음 (업데이트 직후 옛 파일과 섞이지 않도록)
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('assistant-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  if (req.mode === 'navigate') {
    e.respondWith(caches.match('index.html').then((r) => r || fetch(req)));
    return;
  }
  e.respondWith(caches.match(req, { ignoreSearch: true }).then((r) => r || fetch(req)));
});

// 푸시 알림 받기 (서버의 send-reminders 함수가 보냄)
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (err) { d = { title: '개인 비서', body: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(d.title || '개인 비서', {
    body: d.body || '', tag: d.tag || undefined, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', data: { url: d.url || '#/dashboard' },
  }));
});
// 알림을 누르면 앱을 열고 해당 화면으로
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const target = new URL('./index.html' + (e.notification.data && e.notification.data.url || ''), self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    for (const c of list) { if ('focus' in c) { c.navigate ? c.navigate(target).catch(() => {}) : null; return c.focus(); } }
    return self.clients.openWindow(target);
  }));
});
