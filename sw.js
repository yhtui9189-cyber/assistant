// 개인 비서 iPad 앱 — 오프라인에서도 화면이 열리도록 앱 파일을 기기에 저장
// 데이터(Supabase) 요청은 저장하지 않고 항상 서버로 보냄
const VERSION = '33fc589793';
const CACHE = 'assistant-' + VERSION;
const FILES = ["./","config.js","css/style.css","icons/apple-touch-icon.png","icons/icon-192.png","icons/icon-512.png","icons/icon-maskable-512.png","index.html","js/calendar.js","js/dashboard.js","js/main.js","js/recurring.js","js/roadmap.js","js/settings.js","js/store.js","js/sync.js","js/tasks.js","js/ui.js","js/util.js","manifest.webmanifest","pwa.js","shared/icons.js"];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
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
