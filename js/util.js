// 개인 비서 — 공통 도구 (날짜, 반복 규칙, 화면 출력)
'use strict';
const A = window.A = {};

A.$ = (s, r = document) => r.querySelector(s);
A.$$ = (s, r = document) => [...r.querySelectorAll(s)];
A.esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
A.uuid = () => (crypto.randomUUID ? crypto.randomUUID()
  : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); }));
// 같은 글자에서 항상 같은 ID (PC와 iPad가 각자 만들어도 같은 항목으로 합쳐지도록: 반복 업무 회차, 예시 템플릿)
A.stableId = (text) => {
  let h = '';
  for (let k = 0; k < 4; k++) {
    let x = 0x811c9dc5 ^ (k * 0x9e3779b1);
    for (let i = 0; i < text.length; i++) { x ^= text.charCodeAt(i); x = Math.imul(x, 0x01000193); }
    h += (x >>> 0).toString(16).padStart(8, '0');
  }
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-${(8 | (parseInt(h[16], 16) & 3)).toString(16)}${h.slice(17, 20)}-${h.slice(20, 32)}`;
};

// ── 날짜: 'YYYY-MM-DD' 문자열(현지 날짜)로 다룸
const pad = (n) => String(n).padStart(2, '0');
A.ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
A.parse = (s) => { const [y, m, d] = s.slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d); };
A.today = () => A.ymd(new Date());
A.nowLocal = () => { const d = new Date(); return `${A.ymd(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`; };
A.addDays = (s, n) => { const d = A.parse(s); d.setDate(d.getDate() + n); return A.ymd(d); };
A.diffDays = (a, b) => Math.round((A.parse(b) - A.parse(a)) / 86400000); // b - a
A.addMonths = (s, n) => {
  const d = A.parse(s), day = d.getDate();
  const t = new Date(d.getFullYear(), d.getMonth() + n, 1);
  const last = new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate();
  t.setDate(Math.min(day, last)); return A.ymd(t);
};
A.WEEK = ['일', '월', '화', '수', '목', '금', '토'];
A.fmtDate = (s, withWeek = true) => {
  if (!s) return '';
  const d = A.parse(s);
  return `${d.getMonth() + 1}월 ${d.getDate()}일` + (withWeek ? ` (${A.WEEK[d.getDay()]})` : '');
};
A.fmtTime = (dt) => (dt && dt.length > 10 ? dt.slice(11, 16) : '');
A.relDay = (s) => {
  const n = A.diffDays(A.today(), s);
  return n === 0 ? '오늘' : n === 1 ? '내일' : n === -1 ? '어제' : n > 0 ? `${n}일 후` : `${-n}일 지남`;
};

// ── 반복 규칙: 'FREQ=DAILY|WEEKLY|MONTHLY|YEARLY;INTERVAL=n' (iCalendar RRULE의 일부)
A.parseRule = (r) => {
  if (!r) return null;
  const o = Object.fromEntries(r.split(';').map((p) => p.split('=')));
  return { freq: o.FREQ, interval: Math.max(1, Number(o.INTERVAL) || 1) };
};
A.makeRule = (freq, interval) => (freq ? `FREQ=${freq};INTERVAL=${Math.max(1, Number(interval) || 1)}` : '');
A.ruleLabel = (r) => {
  const p = A.parseRule(r); if (!p) return '';
  const n = p.interval;
  return { DAILY: n === 1 ? '매일' : `${n}일마다`, WEEKLY: n === 1 ? '매주' : `${n}주마다`, MONTHLY: n === 1 ? '매월' : `${n}개월마다`, YEARLY: n === 1 ? '매년' : `${n}년마다` }[p.freq] || '';
};
// k번째 회차 날짜
A.nthOccurrence = (start, p, k) => {
  const n = k * p.interval;
  if (p.freq === 'DAILY') return A.addDays(start, n);
  if (p.freq === 'WEEKLY') return A.addDays(start, 7 * n);
  if (p.freq === 'MONTHLY') return A.addMonths(start, n);
  if (p.freq === 'YEARLY') return A.addMonths(start, 12 * n);
  return start;
};
// start부터 반복할 때 [from, to] 구간에 드는 회차 날짜들
A.occurrences = (start, rule, from, to, limit = 400) => {
  const p = A.parseRule(rule);
  if (!p) return start >= from && start <= to ? [start] : [];
  const out = [];
  let k = 0;
  // 구간 시작 근처로 건너뛰기 (매일·매주 반복이 오래된 경우)
  if (from > start && (p.freq === 'DAILY' || p.freq === 'WEEKLY')) {
    const step = (p.freq === 'DAILY' ? 1 : 7) * p.interval;
    k = Math.max(0, Math.floor(A.diffDays(start, from) / step) - 1);
  }
  for (let guard = 0; guard < 5000 && out.length < limit; guard++, k++) {
    const d = A.nthOccurrence(start, p, k);
    if (d > to) break;
    if (d >= from) out.push(d);
  }
  return out;
};
A.nextOccurrence = (start, rule, after) => A.occurrences(start, rule, A.addDays(after, 1), A.addDays(after, 3700), 1)[0] || null;

// ── 민감정보로 보이는 내용 확인 (주민번호, 휴대전화 번호)
A.sensitiveHits = (text) => {
  const hits = [];
  if (/\d{6}\s?-\s?[1-4]\d{6}/.test(text)) hits.push('주민등록번호');
  if (/01[016789]\s?-?\s?\d{3,4}\s?-?\s?\d{4}/.test(text)) hits.push('휴대전화 번호');
  return hits;
};

A.PRIORITY = { high: '높음', normal: '보통', low: '낮음' };
A.STATUS = { todo: '예정', doing: '진행 중', done: '완료', hold: '보류' };
A.COLORS = ['#337ea9', '#448361', '#d9730d', '#c14c8a', '#9065b0', '#787774']; // Notion 계열의 차분한 색
A.I = (name, size = 16) => window.Icons.svg(name, size);
