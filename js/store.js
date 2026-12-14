// 개인 비서 — 데이터 저장소
// PC: 통합 프로그램이 "개인비서_데이터\assistant.json"에 저장 (기존 인사 데이터와 분리)
// 브라우저(시험·향후 iPad PWA): 이 기기의 브라우저 저장소에 저장
'use strict';
(() => {
  const COLLECTIONS = ['events', 'tasks', 'roadmap_templates', 'roadmap_instances', 'recurring_rules', 'memos', 'contacts'];
  const LS_KEY = 'pief-assistant-db';

  // iPad·웹: 이 기기의 IndexedDB에 저장 (예전 시험판의 브라우저 저장소 내용은 처음 한 번 옮겨 옴)
  const nav = typeof navigator !== 'undefined' ? navigator : {};
  const isIpad = /iPad/.test(nav.userAgent || '') || (nav.platform === 'MacIntel' && nav.maxTouchPoints > 1);
  const idb = () => new Promise((res, rej) => {
    const r = indexedDB.open('pief-assistant', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
  const idbDo = async (mode, fn) => {
    const db = await idb();
    return new Promise((res, rej) => {
      const tx = db.transaction('kv', mode), st = tx.objectStore('kv'), req = fn(st);
      tx.oncomplete = () => { db.close(); res(req && req.result); }; tx.onerror = tx.onabort = () => { db.close(); rej(tx.error); };
    });
  };
  const webHost = {
    platform: isIpad ? 'ipad' : 'web',
    load: async () => {
      try {
        let data = await idbDo('readonly', (st) => st.get('db'));
        if (!data && window.localStorage && localStorage.getItem(LS_KEY)) data = localStorage.getItem(LS_KEY);
        if (nav.storage && nav.storage.persist) nav.storage.persist().catch(() => {});
        return { data: data || null };
      } catch (e) {
        // IndexedDB를 쓸 수 없는 환경(일부 사생활 보호 모드)에서는 브라우저 저장소 사용
        return { data: localStorage.getItem(LS_KEY), fallback: true };
      }
    },
    save: async (text) => {
      try { await idbDo('readwrite', (st) => st.put(text, 'db')); return {}; }
      catch (e) { try { localStorage.setItem(LS_KEY, text); return {}; } catch (e2) { return { error: '이 기기에 저장할 수 없습니다: ' + e2.message }; } }
    },
    openFolder: null,
  };
  const host = window.assistantHost || webHost;

  function emptyDb() {
    return {
      schema: 1,
      meta: { device_id: A.uuid(), device_type: host.platform, created_at: new Date().toISOString() },
      settings: { notify_pc: true, notify_ipad: true, event_reminder_default: 10, task_reminder_time: '09:00', task_reminder_days_before: 1 },
      events: [], tasks: [], roadmap_templates: [], roadmap_instances: [], recurring_rules: [], memos: [], contacts: [],
    };
  }

  const S = A.store = { db: null, loadError: null, saving: false, lastSaved: null, saveError: null, listeners: [] };
  S.platform = host.platform;
  S.canOpenFolder = !!host.openFolder;
  S.openFolder = () => host.openFolder && host.openFolder();

  S.load = async () => {
    const r = await host.load();
    if (r.error) { S.loadError = r.error; S.db = emptyDb(); return; }
    if (!r.data) { S.db = emptyDb(); seed(); await S.saveNow(); return; }
    try {
      const db = JSON.parse(r.data);
      const base = emptyDb();
      S.db = { ...base, ...db, meta: { ...base.meta, ...db.meta }, settings: { ...base.settings, ...db.settings } };
      for (const c of COLLECTIONS) if (!Array.isArray(S.db[c])) S.db[c] = [];
    } catch (e) {
      // 파일이 깨졌으면 덮어쓰지 않도록 저장을 막음
      S.loadError = '데이터 파일을 읽을 수 없습니다: ' + e.message;
      S.db = emptyDb();
    }
  };

  // 바뀌면 바로 저장 (같은 순간의 여러 변경은 한 번에, 저장이 겹치지 않게 순서대로)
  let queued = false, writing = null, again = false;
  S.save = () => {
    S.emit();
    if (queued) return;
    queued = true;
    queueMicrotask(() => { queued = false; S.saveNow(); });
  };
  S.saveNow = async () => {
    if (S.loadError) return; // 읽기 실패 상태에서는 원본 보호
    if (writing) { again = true; return writing; }
    S.saving = true;
    writing = (async () => {
      do {
        again = false;
        let r;
        try { r = await host.save(JSON.stringify(S.db, null, 1)); } catch (e) { r = { error: e.message }; }
        S.saveError = r && r.error ? r.error : null;
        if (!S.saveError) S.lastSaved = new Date();
      } while (again);
    })();
    await writing;
    writing = null; S.saving = false;
    S.emit();
  };
  S.on = (fn) => S.listeners.push(fn);
  S.emit = () => S.listeners.forEach((fn) => fn());

  // ── 공통 필드 (향후 Supabase 동기화용: version, updated_by_device, deleted_at, sync_status)
  const stamp = (o) => {
    o.updated_at = new Date().toISOString();
    o.updated_by_device = S.db.meta.device_id;
    o.sync_status = 'pending';
    return o;
  };
  S.list = (coll) => S.db[coll].filter((x) => !x.deleted_at);
  S.get = (coll, id) => S.db[coll].find((x) => x.id === id && !x.deleted_at);
  S.create = (coll, data) => {
    const o = stamp({ id: A.uuid(), created_at: new Date().toISOString(), version: 1, deleted_at: null, ...data });
    S.db[coll].push(o); S.save(); return o;
  };
  S.update = (coll, id, data) => {
    const o = S.db[coll].find((x) => x.id === id);
    if (!o) return null;
    Object.assign(o, data); o.version = (o.version || 1) + 1; stamp(o); S.save(); return o;
  };
  // 삭제는 표시만 (동기화 시 다른 기기에도 삭제가 전달되도록)
  S.remove = (coll, id) => {
    const o = S.db[coll].find((x) => x.id === id);
    if (o) { o.deleted_at = new Date().toISOString(); o.version = (o.version || 1) + 1; stamp(o); S.save(); }
  };
  S.pendingCount = () => COLLECTIONS.reduce((n, c) => n + S.db[c].filter((x) => x.sync_status === 'pending').length, 0);

  // ── 반복 업무 자동 생성: 규칙 ID + 회차 날짜로 중복 생성 방지
  S.runRecurring = () => {
    const today = A.today();
    let made = 0;
    for (const r of S.list('recurring_rules')) {
      if (!r.is_active || r.target_type !== 'task') continue;
      const lead = Math.max(0, Number(r.lead_days) || 0);
      const from = r.last_generated_at ? A.addDays(r.last_generated_at, 1) : r.start_date;
      const to = A.addDays(today, lead);
      const dates = from <= to ? A.occurrences(r.start_date, r.recurrence_rule, from, to, 60) : [];
      for (const d of dates) {
        // 사용자가 지운 회차(deleted_at)도 있는 것으로 보고 다시 만들지 않음
        const exists = S.db.tasks.some((t) => t.recurring_rule_id === r.id && t.occurrence_date === d);
        if (!exists) {
          S.create('tasks', {
            id: A.stableId(`task:${r.id}:${d}`),
            title: r.title, description: r.description || '', memo: '', category: r.category || '',
            priority: r.priority || 'normal', status: 'todo',
            start_date: d, due_date: A.addDays(d, Math.max(0, Number(r.due_offset_days) || 0)),
            reminder_at: '', recurrence_rule: '', recurring_rule_id: r.id, occurrence_date: d, completed_at: null,
          });
          made++;
        }
      }
      const last = dates.length ? dates[dates.length - 1] : r.last_generated_at;
      const next = A.nextOccurrence(r.start_date, r.recurrence_rule, last || A.addDays(r.start_date, -1));
      if (last !== r.last_generated_at || next !== r.next_run_at) {
        Object.assign(r, { last_generated_at: last || null, next_run_at: next }); stamp(r); S.save();
      }
    }
    return made;
  };

  // ── 로드맵 진행률
  S.progressOf = (inst) => {
    const n = inst.steps.length;
    return n ? Math.round((inst.steps.filter((s) => s.is_completed).length / n) * 100) : 0;
  };

  // ── 첫 실행: 업무 로드맵 예시 템플릿 1개 (명세서 예시, 실제 인물 정보 없음)
  function seed() {
    const steps = ['육아휴직 신청서 접수', '휴직 시작일 확인', '4대보험 관련 신고사항 확인', '건강보험 관련 업무 처리', '국민연금 관련 업무 처리',
      '고용보험 관련 업무 처리', '산재보험 관련 업무 처리', '처리 결과 확인', '관련 자료 보관', '업무 완료 처리'];
    const now = new Date().toISOString();
    S.db.roadmap_templates.push({
      id: A.stableId('seed:template:parental-leave'), created_at: now, updated_at: '2026-01-01T00:00:00.000Z', version: 1, deleted_at: null, sync_status: 'pending', updated_by_device: S.db.meta.device_id,
      title: '육아휴직 관련 4대보험 처리', category: '복무', description: '육아휴직 발생 시 4대보험 신고·처리 표준 절차 (예시 템플릿 — 자유롭게 수정하세요)',
      estimated_days: 14, notes: '',
      steps: steps.map((t, i) => ({ id: A.stableId('seed:step:' + i), title: t, description: '', sort_order: i })),
    });
  }
})();
