// 개인 비서 — 알림
// PC: 프로그램이 켜져 있는 동안 30초마다 확인해서 Windows 알림 (이 PC 안에서만 계산)
// iPad: 서버(Supabase)가 1분마다 확인해서 푸시 → 앱이 꺼져 있어도 알림. 여기서는 구독(켜기)·시험만 담당
'use strict';
(() => {
  const S = () => A.store, N = A.notify = {};
  const vapidKey = () => (window.ASSISTANT_CONFIG && window.ASSISTANT_CONFIG.vapidPublicKey) || '';
  const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const standalone = () => (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;

  // ── PC 알림
  let lastShown = '';
  const showPc = (n) => {
    const key = `${n.type}:${n.id}:${n.occ}:${n.fire}`;
    if (key === lastShown) return; lastShown = key;
    try {
      const w = new Notification(n.title, { body: n.body, tag: key, silent: false });
      w.onclick = () => { window.focus(); location.hash = n.url; };
    } catch (e) { /* 알림을 못 띄우면 화면 안내만 */ }
    A.toast(`${n.title} — ${n.body}`);
  };
  function checkPc() {
    const loc = S().db.local = S().db.local || {};
    const now = A.nowLocal();
    // 마지막 확인 이후 ~ 지금 (최대 15분 전까지만: 프로그램을 오래 꺼 둔 뒤 켜도 몰아서 울리지 않음)
    let from = loc.notify_checked_at && loc.notify_checked_at < now ? loc.notify_checked_at : Reminders.addMin(now, -1);
    if (from < Reminders.addMin(now, -15)) from = Reminders.addMin(now, -15);
    if (from === now) return;
    if (S().db.settings.notify_pc) {
      for (const n of Reminders.due(S().list('events'), S().list('tasks'), from, now)) showPc(n);
    }
    loc.notify_checked_at = now; S().db.local = loc;   // 기기 설정이라 동기화 대상 아님
  }
  N.start = () => {
    if (S().platform !== 'pc') return;
    checkPc(); setInterval(checkPc, 30000);
  };
  N.testPc = () => showPc({ type: 'test', id: String(Date.now()), occ: '', fire: '', title: '개인 비서 알림 시험', body: '이 알림이 보이면 PC 알림이 정상입니다.', url: '#/settings' });

  // ── iPad 푸시
  async function currentSub() {
    if (!pushSupported()) return null;
    const reg = await navigator.serviceWorker.getRegistration(); if (!reg) return null;
    return reg.pushManager.getSubscription();
  }
  N.state = async () => {
    if (!pushSupported()) return standalone() ? 'unsupported' : 'need-install';
    if (Notification.permission === 'denied') return 'denied';
    return (await currentSub()) ? 'on' : 'off';
  };
  N.enablePush = async () => {
    if (!A.sync.loggedIn()) throw new Error('먼저 아래 클라우드 동기화에서 로그인하세요');
    if (!vapidKey()) throw new Error('알림 설정이 들어 있지 않은 버전입니다');
    if (!pushSupported()) throw new Error(standalone() ? '이 기기에서는 알림을 지원하지 않습니다 (iPadOS 16.4 이상 필요)' : '홈 화면에 추가한 "개인 비서" 앱에서 열어야 알림을 켤 수 있습니다');
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') throw new Error('알림이 허용되지 않았습니다. iPad 설정 → 알림 → 개인 비서에서 허용하세요');
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: vapidKey() });
    const j = sub.toJSON();
    await A.sync.syncNow();   // 기기 등록이 먼저 되어 있어야 함
    await A.sync.call('/rest/v1/push_subscriptions?on_conflict=endpoint', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: [{ device_id: S().db.meta.device_id, endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, is_active: true, updated_at: new Date().toISOString() }] });
  };
  N.disablePush = async () => {
    const sub = await currentSub(); if (!sub) return;
    try { await A.sync.call('/rest/v1/push_subscriptions?endpoint=eq.' + encodeURIComponent(sub.endpoint), { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: { is_active: false, updated_at: new Date().toISOString() } }); } catch (e) { /* 서버에 못 알려도 기기 구독은 해제 */ }
    await sub.unsubscribe();
  };
  N.testPush = () => A.sync.call('/functions/v1/send-reminders', { method: 'POST', body: { test: true } });

  const STATE = { on: '켜짐', off: '꺼짐', denied: '차단됨 (iPad 설정에서 허용 필요)', 'need-install': '홈 화면 앱에서만 사용 가능', unsupported: '이 기기에서 지원 안 함' };
  N.label = () => (S().platform === 'pc' ? (S().db.settings.notify_pc ? 'PC 알림 켜짐 (프로그램이 켜져 있을 때)' : 'PC 알림 꺼짐') : 'iPad 푸시 — 설정에서 확인');
  N.pushCard = () => `<p class="hint">켜 두면 앱을 닫아 두어도 일정·할 일 알림 시각에 이 iPad로 알림이 옵니다. (홈 화면에 추가한 앱, iPadOS 16.4 이상)</p>
          <div class="kv"><span>이 기기 알림</span><b id="pushState">확인 중…</b></div>
          <div class="row"><button class="primary" id="pushOn">${A.I('bell', 15)}이 iPad에서 알림 켜기</button><button id="pushTest" hidden>시험 알림 보내기</button><button id="pushOff" hidden>끄기</button></div>`;
  N.bind = (el) => {
    const $ = (s) => el.querySelector(s);
    const tp = $('#nTestPc'); if (tp) tp.onclick = () => N.testPc();
    if (!$('#pushState')) return;
    const show = async () => {
      const st = await N.state();
      $('#pushState').textContent = STATE[st] || st;
      $('#pushOn').hidden = st === 'on'; $('#pushTest').hidden = $('#pushOff').hidden = st !== 'on';
    };
    const run = (btn, fn, done) => async () => {
      btn.disabled = true;
      try { const r = await fn(); A.toast(done(r)); } catch (e) { A.toast(e.message || String(e), 'err'); }
      btn.disabled = false; show();
    };
    $('#pushOn').onclick = run($('#pushOn'), N.enablePush, () => '알림을 켰습니다. "시험 알림 보내기"로 확인해 보세요.');
    $('#pushOff').onclick = run($('#pushOff'), N.disablePush, () => '이 iPad 알림을 껐습니다.');
    $('#pushTest').onclick = run($('#pushTest'), N.testPush, (r) => (r && r.sent ? '시험 알림을 보냈습니다. 몇 초 안에 도착합니다.' : '보낼 기기를 찾지 못했습니다. 알림을 껐다가 다시 켜 보세요.'));
    show();
  };
})();
