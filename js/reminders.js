// 개인 비서 — 알림 시각 계산 (PC 알림과 서버의 iPad 푸시가 같이 씀; 화면·저장소와 무관한 순수 계산)
// 시각은 모두 현지(한국) 시각 문자열 'YYYY-MM-DDTHH:mm' 로 다룸
'use strict';
(function (root) {
  const pad = (n) => String(n).padStart(2, '0');
  // 시간대와 상관없이 같은 결과가 나오도록 UTC 기준으로 날짜 계산
  const toMs = (s) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10), +(s.slice(11, 13) || 0), +(s.slice(14, 16) || 0));
  const fromMs = (ms) => { const d = new Date(ms); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`; };
  const addMin = (s, m) => fromMs(toMs(s) + m * 60000);
  const addDays = (d, n) => fromMs(toMs(d) + n * 86400000).slice(0, 10);
  const addMonths = (d, n) => {
    const y = +d.slice(0, 4), m = +d.slice(5, 7) - 1 + n, day = +d.slice(8, 10);
    const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    return fromMs(Date.UTC(y, m, Math.min(day, last))).slice(0, 10);
  };
  const parseRule = (r) => {
    if (!r) return null;
    const o = Object.fromEntries(String(r).split(';').map((p) => p.split('=')));
    return { freq: o.FREQ, interval: Math.max(1, Number(o.INTERVAL) || 1) };
  };
  const nth = (start, p, k) => {
    const n = k * p.interval;
    return p.freq === 'DAILY' ? addDays(start, n) : p.freq === 'WEEKLY' ? addDays(start, 7 * n)
      : p.freq === 'MONTHLY' ? addMonths(start, n) : p.freq === 'YEARLY' ? addMonths(start, 12 * n) : start;
  };
  // 반복 일정의 [from, to] 날짜 구간 회차 (화면의 A.occurrences 와 같은 규칙)
  const occurrences = (start, rule, from, to) => {
    const p = parseRule(rule);
    if (!p) return start >= from && start <= to ? [start] : [];
    const out = []; let k = 0;
    if (from > start && (p.freq === 'DAILY' || p.freq === 'WEEKLY')) {
      const step = (p.freq === 'DAILY' ? 1 : 7) * p.interval;
      k = Math.max(0, Math.floor((toMs(from) - toMs(start)) / 86400000 / step) - 1);
    }
    for (let g = 0; g < 5000 && out.length < 50; g++, k++) { const d = nth(start, p, k); if (d > to) break; if (d >= from) out.push(d); }
    return out;
  };
  const remLabel = (m) => (m === 0 ? '지금 시작' : m < 60 ? `${m}분 후 시작` : m < 1440 ? `${m / 60}시간 후 시작` : m === 1440 ? '내일' : `${Math.round(m / 1440)}일 후`);
  const md = (d) => `${+d.slice(5, 7)}월 ${+d.slice(8, 10)}일`;

  // (from, to] 사이에 울려야 할 알림 목록
  function due(events, tasks, from, to) {
    const out = [];
    for (const ev of events || []) {
      if (ev.deleted_at || ev.reminder_minutes == null || ev.reminder_minutes === '' || !ev.start_at) continue;
      const m = Number(ev.reminder_minutes); if (!(m >= 0)) continue;
      const allDay = ev.all_day || ev.start_at.length <= 10;
      const time = allDay ? '09:00' : ev.start_at.slice(11, 16);
      const ex = new Set([...(ev.exdates || []), ...(ev.done_dates || [])]);
      const lo = addMin(from, m).slice(0, 10), hi = addMin(to, m).slice(0, 10);
      for (const d of occurrences(ev.start_at.slice(0, 10), ev.recurrence_rule, lo, hi)) {
        if (ex.has(d)) continue;
        const fire = addMin(`${d}T${time}`, -m);
        if (fire > from && fire <= to) {
          out.push({ type: 'event', id: ev.id, occ: d, fire, title: ev.title || '일정',
            body: allDay ? `${md(d)} 종일 일정` + (m ? ` · ${remLabel(m)}` : '') : `${md(d)} ${time} · ${remLabel(m)}` + (ev.location ? ` · ${ev.location}` : ''), url: '#/calendar' });
        }
      }
    }
    for (const t of tasks || []) {
      if (t.deleted_at || !t.reminder_at || t.status === 'done') continue;
      const fire = t.reminder_at.length <= 10 ? t.reminder_at + 'T09:00' : t.reminder_at.slice(0, 16);
      if (fire > from && fire <= to) out.push({ type: 'task', id: t.id, occ: t.occurrence_date || '', fire, title: t.title || '할 일',
        body: t.due_date ? `마감 ${md(t.due_date)}` : '할 일 알림', url: '#/tasks' });
    }
    return out.sort((a, b) => (a.fire < b.fire ? -1 : 1));
  }
  // 한국 시각(UTC+9, 서머타임 없음)
  const kstNow = (ms = Date.now()) => fromMs(ms + 9 * 3600000);
  root.Reminders = { due, kstNow, addMin, occurrences };
})(typeof window !== 'undefined' ? window : globalThis);
