// 개인 비서 — 클라우드 동기화 (Supabase). 개인 비서 데이터만 주고받음, 인사 데이터는 다루지 않음
// 방식: 받아오기(서버 변경분) → 합치기(나중에 고친 쪽 우선) → 보내기(이 기기의 대기 변경분)
// 연결 정보(주소·공개 키)와 로그인 토큰은 이 기기의 개인 비서 데이터에만 저장. 비밀번호는 저장하지 않음
'use strict';
(() => {
  const S = () => A.store;
  const TABLES = {
    events: ['id', 'title', 'description', 'location', 'all_day', 'start_at', 'end_at', 'color', 'reminder_minutes', 'recurrence_rule', 'exdates', 'done_dates'],
    tasks: ['id', 'title', 'description', 'memo', 'category', 'start_date', 'due_date', 'priority', 'status', 'reminder_at', 'recurrence_rule', 'recurring_rule_id', 'occurrence_date', 'completed_at'],
    roadmap_templates: ['id', 'title', 'description', 'category', 'notes', 'estimated_days', 'steps'],
    roadmap_instances: ['id', 'template_id', 'title', 'category', 'notes', 'memo', 'status', 'start_date', 'due_date', 'progress', 'completed_at', 'steps'],
    recurring_rules: ['id', 'target_type', 'target_id', 'title', 'description', 'category', 'priority', 'recurrence_rule', 'start_date', 'due_offset_days', 'lead_days', 'is_active', 'last_generated_at', 'next_run_at'],
    memos: ['id', 'title', 'body', 'category', 'pinned'],
    contacts: ['id', 'name', 'company', 'department', 'position', 'phone', 'mobile', 'email', 'category', 'memo', 'favorite'],
  };
  const COMMON = ['created_at', 'updated_at', 'version', 'updated_by_device', 'deleted_at'];
  const INTS = new Set(['reminder_minutes', 'estimated_days', 'progress', 'due_offset_days', 'lead_days', 'version']);
  const NULLABLE = new Set(['end_at', 'recurring_rule_id', 'occurrence_date', 'completed_at', 'template_id', 'target_id', 'last_generated_at', 'next_run_at', 'deleted_at', 'updated_by_device']);
  const UUIDS = new Set(['recurring_rule_id', 'template_id', 'target_id']);
  const isUuid = (v) => typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

  const Y = A.sync = { busy: false, error: null, lastSync: null, online: navigator.onLine };
  // iPad 앱(PWA)은 서버 주소·공개 키가 미리 들어 있음(config.js). PC는 설정 화면에서 입력
  const cfg = () => {
    const l = (S().db.local = S().db.local || {}), c = (l.sync = l.sync || {}), pre = window.ASSISTANT_CONFIG;
    if (!c.url && pre && pre.url && pre.key) { c.url = pre.url; c.key = pre.key; }
    return c;
  };
  Y.preset = () => !!(window.ASSISTANT_CONFIG && window.ASSISTANT_CONFIG.url);
  Y.configured = () => !!(cfg().url && cfg().key);
  Y.loggedIn = () => !!(Y.configured() && cfg().refresh_token);
  Y.email = () => cfg().email || '';

  // ── 서버 요청
  const base = () => cfg().url.replace(/\/+$/, '');
  const online = () => typeof navigator === 'undefined' || navigator.onLine !== false;
  const fail = (msg, kind, status) => { const e = new Error(msg); e.kind = kind; e.status = status; return e; };
  async function call(path, { method = 'GET', body, headers = {}, auth = true, retried = false } = {}) {
    const h = { apikey: cfg().key, 'Content-Type': 'application/json', ...headers };
    if (auth) h.Authorization = 'Bearer ' + (await token());
    let r;
    try { r = await fetch(base() + path, { method, headers: h, body: body == null ? undefined : JSON.stringify(body) }); }
    catch (e) {
      throw online() ? fail('서버에 연결할 수 없습니다. 인터넷이 되는데도 계속되면 Supabase 서버가 일시 정지되었을 수 있습니다', 'server')
        : fail('서버에 연결할 수 없습니다 (인터넷 연결 확인)', 'network');
    }
    const text = await r.text();
    let data = null; try { data = text ? JSON.parse(text) : null; } catch (e) { data = text; }
    if (!r.ok) {
      // 로그인 정보가 서버에서 거절됨 → 새 토큰으로 한 번만 다시 시도
      if (r.status === 401 && auth && !retried && cfg().refresh_token) { cfg().expires_at = 0; return call(path, { method, body, headers, auth, retried: true }); }
      if (r.status === 540 || /paused/i.test(text)) throw fail('Supabase 서버가 일시 정지되었습니다. supabase.com에서 Resume project를 눌러 주세요', 'paused', r.status);
      if (r.status >= 500) throw fail('서버에 일시적인 문제가 있습니다 (' + r.status + '). 잠시 뒤 자동으로 다시 시도합니다', 'server', r.status);
      const msg = (data && (data.msg || data.message || data.error_description || data.error)) || r.status + ' ' + r.statusText;
      throw fail(msg, r.status === 401 || r.status === 403 ? 'auth' : 'other', r.status);
    }
    return data;
  }
  Y.call = call;
  function keepSession(d) {
    delete cfg().manual_logout;
    Object.assign(cfg(), {
      access_token: d.access_token, refresh_token: d.refresh_token,
      expires_at: Date.now() + (Number(d.expires_in) || 3600) * 1000, user_id: d.user && d.user.id, email: (d.user && d.user.email) || cfg().email,
    });
    S().save();
  }
  let refreshing = null;
  async function token() {
    const c = cfg();
    if (c.access_token && c.expires_at - Date.now() > 60000) return c.access_token;
    if (!c.refresh_token) throw new Error('로그인이 필요합니다');
    refreshing = refreshing || call('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: c.refresh_token }, auth: false })
      .then(keepSession)
      .catch((e) => { if (e.status === 400 || e.status === 401) { delete c.refresh_token; delete c.access_token; S().save(); throw fail('로그인이 만료되었습니다. 설정에서 다시 로그인하세요', 'auth', e.status); } throw e; })
      .finally(() => { refreshing = null; });
    await refreshing;
    return cfg().access_token;
  }

  Y.setServer = (url, key) => {
    url = String(url || '').trim(); key = String(key || '').trim();
    if (!/^https:\/\/[a-z0-9-]+\.supabase\.(co|in)\/?$/i.test(url)) throw new Error('Project URL 형식이 아닙니다. 예: https://abcd1234.supabase.co');
    if (/^sb_secret_/i.test(key) || /service_role/i.test(atobSafe(key.split('.')[1] || ''))) throw new Error('비밀 키(secret / service_role)는 넣으면 안 됩니다. Publishable(또는 anon) 키를 넣어 주세요');
    if (key.length < 20) throw new Error('Publishable key를 확인해 주세요');
    const c = cfg();
    if (c.url && c.url.replace(/\/+$/, '') !== url.replace(/\/+$/, '')) { Y.logout(); c.cursors = {}; delete c.user_id; resendAll(); }   // 새 서버: 이 기기 내용을 모두 다시 올림
    Object.assign(c, { url: url.replace(/\/+$/, ''), key });
    S().save();
  };
  // 서버를 바꾸거나 계정이 바뀌면 이 기기의 모든 항목(삭제 기록 포함)을 다시 보낼 대상으로 표시 (서버 복구용)
  function resendAll() { for (const coll of Object.keys(TABLES)) for (const o of S().db[coll] || []) o.sync_status = 'pending'; }
  function atobSafe(s) { try { return atob(s.replace(/-/g, '+').replace(/_/g, '/')); } catch (e) { return ''; } }

  Y.login = async (email, password) => {
    const d = await call('/auth/v1/token?grant_type=password', { method: 'POST', body: { email, password }, auth: false })
      .catch((e) => { throw new Error(/invalid/i.test(e.message) ? '이메일 또는 비밀번호가 맞지 않습니다' : e.message); });
    if (cfg().user_id && d.user && cfg().user_id !== d.user.id) { cfg().cursors = {}; resendAll(); }   // 다른 계정이면 처음부터 받고, 이 기기 내용도 다시 올림
    keepSession(d);
    await registerDevice().catch(() => {});
    return Y.syncNow();
  };
  // 다시 로그인: 지금 계정으로 비밀번호만 다시 확인 (이 기기 데이터 그대로)
  Y.relogin = (password) => Y.login(cfg().email, password);
  Y.logout = () => {
    const c = cfg();
    if (c.access_token) fetch(base() + '/auth/v1/logout', { method: 'POST', headers: { apikey: c.key, Authorization: 'Bearer ' + c.access_token } }).catch(() => {});
    ['access_token', 'refresh_token', 'expires_at'].forEach((k) => delete c[k]);
    c.manual_logout = true;   // 직접 로그아웃 (만료와 구분)
    S().save(); emit();
  };
  async function registerDevice() {
    const m = S().db.meta;
    await call('/rest/v1/devices?on_conflict=id', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: [{ id: m.device_id, device_type: ['pc', 'ipad'].includes(S().platform) ? S().platform : 'web', device_name: { pc: 'PC (인사 업무 통합 프로그램)', ipad: 'iPad' }[S().platform] || '웹 브라우저', last_seen_at: new Date().toISOString() }] });
  }

  // ── 로컬 ↔ 서버 변환
  function toRow(coll, o) {
    const row = {};
    for (const k of [...TABLES[coll], ...COMMON]) {
      let v = o[k];
      if (v === undefined) continue;
      if (INTS.has(k)) v = v === '' || v == null || isNaN(Number(v)) ? (k === 'version' ? 1 : null) : Math.round(Number(v));
      else if (UUIDS.has(k)) v = isUuid(v) ? v : null;
      else if (NULLABLE.has(k) && v === '') v = null;
      row[k] = v;
    }
    if (coll === 'events' && !row.start_at) row.start_at = (o.start_at || A.today());
    if (coll === 'recurring_rules') { row.start_date = row.start_date || A.today(); row.recurrence_rule = row.recurrence_rule || 'FREQ=DAILY;INTERVAL=1'; }
    return row;
  }
  function fromRow(row) {
    const o = { ...row, sync_status: 'synced' };
    delete o.user_id;
    return o;
  }
  const newer = (a, b) => (a.updated_at || '') > (b.updated_at || '') || ((a.updated_at || '') === (b.updated_at || '') && (a.version || 0) > (b.version || 0));

  // ── 받아오기: 서버 기준 변경 시각 순서로, 마지막으로 받은 지점 다음부터
  async function pull(coll) {
    const c = cfg(); c.cursors = c.cursors || {};
    let got = 0;
    for (let page = 0; page < 50; page++) {
      const cur = c.cursors[coll];
      let q = `/rest/v1/${coll}?select=*&order=server_updated_at.asc,id.asc&limit=500`;
      if (cur) q += `&or=(server_updated_at.gt.${encodeURIComponent(cur.at)},and(server_updated_at.eq.${encodeURIComponent(cur.at)},id.gt.${cur.id}))`;
      const rows = await call(q);
      for (const row of rows) {
        const list = S().db[coll];
        const i = list.findIndex((x) => x.id === row.id);
        const remote = fromRow(row);
        if (i < 0) list.push(remote);
        else {
          const local = list[i];
          // 이 기기에서 아직 안 보낸 변경이 더 나중이면 이 기기 내용을 유지(곧 보냄)
          if (local.sync_status === 'pending' && newer(local, remote)) { local.server_updated_at = remote.server_updated_at; continue; }
          list[i] = { ...local, ...remote };
        }
        got++;
      }
      if (rows.length) { const last = rows[rows.length - 1]; c.cursors[coll] = { at: last.server_updated_at, id: last.id }; }
      if (rows.length < 500) break;
    }
    return got;
  }

  // ── 보내기: 대기 중인 변경을 서버에 저장(같은 ID면 덮어씀)
  async function push(coll) {
    const pending = S().db[coll].filter((x) => x.sync_status === 'pending');
    let sent = 0;
    for (let i = 0; i < pending.length; i += 200) {
      const batch = pending.slice(i, i + 200);
      const snap = new Map(batch.map((o) => [o.id, o.updated_at + '|' + o.version]));
      const rows = await call(`/rest/v1/${coll}?on_conflict=id`, { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=representation' }, body: batch.map((o) => toRow(coll, o)) });
      for (const row of rows || []) {
        const o = S().db[coll].find((x) => x.id === row.id);
        // 보내는 사이에 다시 고쳤으면 다음 번에 또 보냄
        if (o && snap.get(o.id) === o.updated_at + '|' + o.version) { o.sync_status = 'synced'; o.server_updated_at = row.server_updated_at; }
      }
      sent += batch.length;
    }
    return sent;
  }

  let again = false;
  Y.syncNow = async () => {
    if (!Y.loggedIn() || S().loadError) return;
    if (Y.busy) { again = true; return; }
    Y.busy = true; Y.error = null; Y.errorKind = null; emit();
    let got = 0, sent = 0;
    try {
      do {
        again = false;
        for (const coll of Object.keys(TABLES)) got += await pull(coll);
        for (const coll of Object.keys(TABLES)) sent += await push(coll);
      } while (again);
      Y.lastSync = new Date();
      S().runRecurring();
      S().save();
    } catch (e) {
      Y.error = e.message; Y.errorKind = e.kind || 'other';
    } finally {
      Y.busy = false; emit();
      if (got) A.refresh();
    }
    return { got, sent };
  };

  // ── 자동 동기화: 변경 2초 뒤, 1분마다, 인터넷 다시 연결 시, 화면으로 돌아올 때
  let t = null;
  Y.schedule = (ms = 2000) => { if (!Y.loggedIn()) return; clearTimeout(t); t = setTimeout(Y.syncNow, ms); };
  function emit() { if (A.renderSyncState) A.renderSyncState(); }
  Y.start = () => {
    let lastPending = S().pendingCount();
    S().on(() => { const p = S().pendingCount(); if (p && p !== lastPending && !Y.busy) Y.schedule(); lastPending = p; });
    setInterval(() => Y.syncNow(), 60000);
    window.addEventListener('online', () => { Y.online = true; Y.syncNow(); });
    window.addEventListener('offline', () => { Y.online = false; emit(); });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) Y.syncNow(); });
    Y.syncNow();
  };

  // 상태 문구 (메뉴 아래, 대시보드, 설정에서 사용)
  Y.label = () => {
    if (!Y.configured()) return '미연결';
    if (!Y.loggedIn()) return '로그인 필요';
    if (!Y.online) return '오프라인 (연결되면 자동 동기화)';
    if (Y.busy) return '동기화 중…';
    if (Y.error) return '오류: ' + Y.error;
    return Y.lastSync ? '연결됨 · ' + Y.lastSync.toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' }) : '연결됨';
  };

  // 서버 데이터를 처음부터 다시 받기 (문제가 생겼을 때 복구용). 이 기기의 안 보낸 변경은 유지
  Y.fullResync = async () => { cfg().cursors = {}; S().save(); return Y.syncNow(); };
})();
