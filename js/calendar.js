// 개인 비서 — 일정 관리 (월간 · 주간 · 일간)
'use strict';
(() => {
  const { $, esc } = A;
  const S = () => A.store;
  const st = { mode: 'month', month: A.today().slice(0, 7), date: A.today() };

  // ── 월 달력 공통 (할 일 캘린더에서도 사용)
  A.monthGrid = (month, cellFn) => {
    const first = A.parse(month + '-01');
    const start = A.addDays(month + '-01', -first.getDay());
    const today = A.today();
    let cells = '';
    for (let i = 0; i < 42; i++) {
      const d = A.addDays(start, i);
      if (i === 35 && d.slice(0, 7) !== month) break; // 5주로 끝나는 달
      const dow = i % 7;
      cells += `<div class="day ${d.slice(0, 7) !== month ? 'out' : ''} ${d === today ? 'today' : ''} ${dow === 0 ? 'sun' : dow === 6 ? 'sat' : ''}" data-day="${d}">
        <div class="dn">${A.parse(d).getDate()}</div>${cellFn(d)}</div>`;
    }
    return `<div class="calnav"><button data-mon="-1" class="icon" title="이전 달">${A.I('chevLeft')}</button><b>${first.getFullYear()}년 ${first.getMonth() + 1}월</b><button data-mon="1" class="icon" title="다음 달">${A.I('chevRight')}</button><button data-mon="0" class="small">오늘</button></div>
      <div class="month"><div class="wk">${A.WEEK.map((w) => `<div>${w}</div>`).join('')}</div><div class="days">${cells}</div></div>`;
  };
  A.bindMonthNav = (root, state, onDay) => {
    root.addEventListener('click', (e) => {
      const m = e.target.closest('[data-mon]');
      if (m) { const n = Number(m.dataset.mon); state.month = n ? A.addMonths(state.month + '-01', n).slice(0, 7) : A.today().slice(0, 7); A.refresh(); return; }
      if (e.target.closest('[data-task],[data-ev]')) return;
      const day = e.target.closest('[data-day]');
      if (day && onDay) onDay(day.dataset.day);
    });
  };

  // ── 일정 회차 계산 (반복·여러 날 일정 포함)
  const dateOf = (dt) => (dt || '').slice(0, 10);
  A.eventOccurrences = (from, to) => {
    const out = [];
    for (const ev of S().list('events')) {
      const s = dateOf(ev.start_at), e = dateOf(ev.end_at) || s;
      const span = Math.max(0, A.diffDays(s, e));
      for (const d of A.occurrences(s, ev.recurrence_rule, A.addDays(from, -span), to)) {
        if ((ev.exdates || []).includes(d)) continue;
        out.push({ ev, date: d, end: A.addDays(d, span), done: (ev.done_dates || []).includes(d) });
      }
    }
    return out.sort((a, b) => a.date.localeCompare(b.date) || (a.ev.all_day ? -1 : b.ev.all_day ? 1 : A.fmtTime(a.ev.start_at).localeCompare(A.fmtTime(b.ev.start_at))));
  };
  A.eventsOn = (day, occ) => (occ || A.eventOccurrences(day, day)).filter((o) => o.date <= day && o.end >= day);
  A.eventTime = (o) => (o.ev.all_day ? '종일' : `${A.fmtTime(o.ev.start_at)}${o.ev.end_at ? '–' + A.fmtTime(o.ev.end_at) : ''}`);

  A.eventRow = (o) => `<div class="item ev-row ${o.done ? 'done' : ''}" data-ev="${o.ev.id}" data-occ="${o.date}">
      <span class="bar" style="background:${esc(o.ev.color || A.COLORS[0])}"></span>
      <div class="when">${A.eventTime(o)}</div>
      <div class="body"><div class="tt">${esc(o.ev.title)}${o.ev.recurrence_rule ? ' <span class="muted" title="' + A.ruleLabel(o.ev.recurrence_rule) + '">' + A.I('repeat', 13) + '</span>' : ''}</div>
        <div class="meta">${o.ev.location ? '<span class="mi">' + A.I('mapPin', 13) + esc(o.ev.location) + '</span>' : ''}${o.ev.reminder_minutes != null && o.ev.reminder_minutes !== '' ? ` <span class="mi">${A.I('bell', 13)}${remLabel(o.ev.reminder_minutes)}</span>` : ''}${o.done ? ' <span class="chip">완료</span>' : ''}</div></div>
    </div>`;
  A.bindEventClicks = (root) => root.addEventListener('click', (e) => {
    const r = e.target.closest('[data-ev]');
    if (r) A.eventDialog(S().get('events', r.dataset.ev), { occ: r.dataset.occ });
  });

  const REMIND = { '': '알림 없음', 0: '시작 시각', 5: '5분 전', 10: '10분 전', 30: '30분 전', 60: '1시간 전', 180: '3시간 전', 1440: '하루 전' };
  const remLabel = (m) => REMIND[m] || `${m}분 전`;

  // ── 일정 추가/수정
  A.eventDialog = (ev, { occ, date } = {}) => {
    const isNew = !ev;
    const d0 = date || A.today();
    ev = ev || { title: '', description: '', location: '', all_day: false, start_at: `${d0}T09:00`, end_at: `${d0}T10:00`, color: A.COLORS[0],
      reminder_minutes: S().db.settings.event_reminder_default, recurrence_rule: '', done_dates: [], exdates: [] };
    const occDate = occ || dateOf(ev.start_at);
    const done = (ev.done_dates || []).includes(occDate);
    const t = (dt) => A.fmtTime(dt) || '09:00';
    A.sheet(`<h3>${isNew ? '일정 추가' : '일정 수정'}</h3>
      ${A.field('제목', `<input type="text" id="fTitle" value="${esc(ev.title)}" placeholder="예: 인사 업무 계획회의">`, A.SENSITIVE_HINT)}
      <label class="check"><input type="checkbox" id="fAll" ${ev.all_day ? 'checked' : ''}> 종일 일정</label>
      <div class="when-grid">
        <span class="lb">시작</span><input type="date" id="fSD" value="${dateOf(ev.start_at)}"><input type="time" id="fST" class="tm" value="${t(ev.start_at)}">
        <span class="lb">종료</span><input type="date" id="fED" value="${dateOf(ev.end_at) || dateOf(ev.start_at)}"><input type="time" id="fET" class="tm" value="${A.fmtTime(ev.end_at) || '10:00'}">
      </div>
      <div class="grid2">
        ${A.field('장소', `<input type="text" id="fLoc" value="${esc(ev.location)}">`)}
        ${A.field('알림', A.select('fRem', REMIND, ev.reminder_minutes ?? ''))}
      </div>
      ${A.field('메모', `<textarea id="fDesc" rows="3">${esc(ev.description)}</textarea>`)}
      ${A.field('색상', `<div class="colors">${A.COLORS.map((c) => `<span data-c="${c}" style="background:${c}" class="${c === ev.color ? 'sel' : ''}"></span>`).join('')}</div>`)}
      ${A.field('반복', A.repeatInput(ev.recurrence_rule), ev.recurrence_rule && !isNew ? '반복 설정을 바꾸면 반복 일정 전체가 바뀝니다.' : '')}
      ${isNew ? '' : `<label class="check"><input type="checkbox" id="fDone" ${done ? 'checked' : ''}> 완료${ev.recurrence_rule ? ` (${A.fmtDate(occDate)} 회차)` : ''}</label>`}
      <div class="actions">${isNew ? '' : '<button class="danger-t" id="del">삭제</button>'}<span class="sp"></span>
        <button data-close>취소</button><button class="primary" id="ok">저장</button></div>`, (el) => {
      let color = ev.color || A.COLORS[0];
      const allDay = () => el.querySelectorAll('.tm').forEach((x) => (x.disabled = $('#fAll').checked));
      $('#fAll').onchange = allDay; allDay();
      $('.colors', el).onclick = (e) => { if (!e.target.dataset.c) return; color = e.target.dataset.c; el.querySelectorAll('.colors span').forEach((s) => s.classList.toggle('sel', s === e.target)); };
      $('#fSD').onchange = async () => { if (!$('#fED').value || $('#fED').value < $('#fSD').value) $('#fED').value = $('#fSD').value; };
      // 시작 시각을 바꿨는데 종료가 같거나 빠르면 1시간 뒤로 맞춤
      $('#fST').onchange = async () => {
        const st = $('#fST').value; if (!st || $('#fED').value !== $('#fSD').value || $('#fET').value > st) return;
        const [h, m] = st.split(':').map(Number);
        $('#fET').value = h >= 23 ? '23:59' : `${String(h + 1).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
      };
      if (!isNew) $('#del', el).onclick = async () => {
        if (ev.recurrence_rule) {
          const c = await A.choose('반복 일정을 삭제합니다. 어느 범위를 삭제할까요?', [['one', `${A.fmtDate(occDate)} 회차만`], ['all', '반복 일정 전체', 'danger']]);
          if (!c) return;
          if (c === 'one') { S().update('events', ev.id, { exdates: [...(ev.exdates || []), occDate] }); A.closeSheet(); A.toast('이 회차를 삭제했습니다.'); A.refresh(); return; }
        } else if (!(await A.confirm('이 일정을 삭제할까요?', '삭제', true))) return;
        S().remove('events', ev.id); A.closeSheet(); A.toast('삭제했습니다.'); A.refresh();
      };
      $('#ok', el).onclick = async () => {
        const all = A.val('fAll');
        const sd = A.val('fSD'), ed = A.val('fED') || sd;
        const d = {
          title: A.val('fTitle'), description: A.val('fDesc'), location: A.val('fLoc'), all_day: all, color,
          start_at: all ? sd : `${sd}T${A.val('fST') || '09:00'}`, end_at: all ? ed : `${ed}T${A.val('fET') || A.val('fST') || '10:00'}`,
          reminder_minutes: A.val('fRem') === '' ? null : Number(A.val('fRem')), recurrence_rule: A.repeatValue(),
        };
        if (!d.title) return A.toast('제목을 입력하세요.', true);
        if (!sd) return A.toast('시작 날짜를 입력하세요.', true);
        if (d.end_at < d.start_at) return A.toast('종료가 시작보다 빠릅니다.', true);
        if (!(await A.okToSave(d.title, d.description, d.location))) return;
        if (isNew) { S().create('events', { ...d, done_dates: [], exdates: [] }); A.toast('추가했습니다.'); }
        else {
          const dd = new Set(ev.done_dates || []);
          if (A.val('fDone')) dd.add(occDate); else dd.delete(occDate);
          S().update('events', ev.id, { ...d, done_dates: [...dd] }); A.toast('저장했습니다.');
        }
        A.closeSheet(); A.refresh();
      };
    });
  };

  // ── 화면
  A.views.calendar = {
    render(el) {
      el.innerHTML = `<header class="head"><h1>일정</h1><span class="sp"></span>
          <div class="seg" id="mode">${[['month', '월간'], ['week', '주간'], ['day', '일간']].map(([k, t]) => `<button data-m="${k}" class="${st.mode === k ? 'on' : ''}">${t}</button>`).join('')}</div>
          <button class="primary" id="add">${A.I('plus', 15)}일정</button></header><div id="cbody"></div>`;
      $('#add', el).onclick = () => A.eventDialog(null, { date: st.mode === 'month' ? A.today() : st.date });
      $('#mode', el).onclick = (e) => { if (e.target.dataset.m) { st.mode = e.target.dataset.m; if (st.mode === 'month') st.month = st.date.slice(0, 7); A.refresh(); } };
      const body = $('#cbody', el);
      if (st.mode === 'month') month(body); else if (st.mode === 'week') week(body); else day(body);
      A.bindEventClicks(body);
    },
  };

  function month(body) {
    const from = A.addDays(st.month + '-01', -7), to = A.addDays(st.month + '-01', 42);
    const occ = A.eventOccurrences(from, to);
    body.innerHTML = A.monthGrid(st.month, (d) => {
      const list = A.eventsOn(d, occ);
      return list.slice(0, 4).map((o) => `<div class="ev ${o.done ? 'done' : ''}" data-ev="${o.ev.id}" data-occ="${o.date}" style="--c:${esc(o.ev.color || A.COLORS[0])}">${o.ev.all_day ? '' : A.fmtTime(o.ev.start_at) + ' '}${esc(o.ev.title)}</div>`).join('')
        + (list.length > 4 ? `<div class="more">+${list.length - 4}</div>` : '');
    });
    A.bindMonthNav(body, st, (d) => { st.date = d; st.mode = 'day'; A.refresh(); });
  }

  function nav(label) {
    return `<div class="calnav"><button data-step="-1" class="icon" title="이전">${A.I('chevLeft')}</button><b>${label}</b><button data-step="1" class="icon" title="다음">${A.I('chevRight')}</button><button data-step="0" class="small">오늘</button></div>`;
  }
  function bindStep(body, days) {
    body.addEventListener('click', (e) => {
      const s = e.target.closest('[data-step]'); if (!s) return;
      const n = Number(s.dataset.step);
      st.date = n ? A.addDays(st.date, n * days) : A.today(); A.refresh();
    });
  }

  function week(body) {
    const start = A.addDays(st.date, -A.parse(st.date).getDay());
    const end = A.addDays(start, 6);
    const occ = A.eventOccurrences(start, end);
    let cols = '';
    for (let i = 0; i < 7; i++) {
      const d = A.addDays(start, i);
      const list = A.eventsOn(d, occ);
      cols += `<div class="wcol ${d === A.today() ? 'today' : ''}" data-wday="${d}"><div class="wh">${A.WEEK[i]} <b>${A.parse(d).getDate()}</b></div>
        ${list.map((o) => `<div class="ev ${o.done ? 'done' : ''}" data-ev="${o.ev.id}" data-occ="${o.date}" style="--c:${esc(o.ev.color || A.COLORS[0])}"><small>${A.eventTime(o)}</small><br>${esc(o.ev.title)}</div>`).join('')}</div>`;
    }
    body.innerHTML = nav(`${A.fmtDate(start, false)} – ${A.fmtDate(end, false)}`) + `<div class="week">${cols}</div>`;
    bindStep(body, 7);
    body.addEventListener('click', (e) => {
      if (e.target.closest('[data-ev],[data-step]')) return;
      const c = e.target.closest('[data-wday]'); if (c) { st.date = c.dataset.wday; st.mode = 'day'; A.refresh(); }
    });
  }

  function day(body) {
    const list = A.eventsOn(st.date);
    const tasks = S().list('tasks').filter((t) => A.taskDate(t) === st.date);
    body.innerHTML = nav(`${A.parse(st.date).getFullYear()}년 ${A.fmtDate(st.date)}`)
      + `<section class="card"><h2>일정 <span class="cnt">${list.length}</span><span class="sp"></span><button class="small" id="addHere">${A.I('plus', 14)}이 날 일정</button></h2>
        ${list.map(A.eventRow).join('') || A.empty('일정이 없습니다.')}</section>
        <section class="card" id="dayTasks"><h2>이 날 마감·시작 할 일 <span class="cnt">${tasks.length}</span></h2>${tasks.map(A.taskRow).join('') || A.empty('할 일이 없습니다.')}</section>`;
    bindStep(body, 1);
    $('#addHere', body).onclick = () => A.eventDialog(null, { date: st.date });
    A.bindTaskClicks($('#dayTasks', body));
  }
})();
