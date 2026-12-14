// 개인 비서 — 할 일 관리 (목록 · 캘린더 · 칸반)
'use strict';
(() => {
  const { $, $$, esc } = A;
  const S = () => A.store;
  const st = { mode: 'list', filter: 'open', category: '', month: A.today().slice(0, 7) };

  A.isDone = (t) => t.status === 'done';
  A.taskDate = (t) => t.due_date || t.start_date || '';
  A.isOverdue = (t) => !A.isDone(t) && t.status !== 'hold' && t.due_date && t.due_date < A.today();
  A.categories = () => [...new Set(S().list('tasks').map((t) => t.category).concat(S().list('recurring_rules').map((r) => r.category)).filter(Boolean))].sort();

  A.toggleTask = (id) => {
    const t = S().get('tasks', id); if (!t) return;
    const done = !A.isDone(t);
    S().update('tasks', id, { status: done ? 'done' : 'todo', completed_at: done ? new Date().toISOString() : null });
  };

  // 할 일 한 줄
  A.taskRow = (t) => {
    const over = A.isOverdue(t);
    const due = t.due_date ? `<span class="${over ? 'red' : ''}">마감 ${A.fmtDate(t.due_date, false)} · ${A.relDay(t.due_date)}</span>` : '';
    return `<div class="item task ${A.isDone(t) ? 'done' : ''}" data-task="${t.id}">
      <button class="check ${A.isDone(t) ? 'on' : ''}" data-toggle="${t.id}" title="완료 표시">${A.isDone(t) ? A.I('check', 14) : ''}</button>
      <div class="body"><div class="tt">${esc(t.title)}${t.recurring_rule_id ? ` <span class="muted" title="반복 업무에서 생성">${A.I('repeat', 13)}</span>` : ''}</div>
        <div class="meta">${due}
          ${t.priority === 'high' ? '<span class="chip high">높음</span>' : t.priority === 'low' ? '<span class="chip low">낮음</span>' : ''}
          ${t.status === 'doing' ? '<span class="chip doing">진행 중</span>' : t.status === 'hold' ? '<span class="chip">보류</span>' : ''}
          ${t.category ? `<span class="chip cat">${esc(t.category)}</span>` : ''}
          ${t.reminder_at ? `<span class="mi" title="알림">${A.I('bell', 13)}${A.fmtDate(t.reminder_at, false)} ${A.fmtTime(t.reminder_at)}</span>` : ''}</div></div>
    </div>`;
  };
  // 목록 안의 체크/클릭 공통 처리
  A.bindTaskClicks = (root) => {
    root.addEventListener('click', (e) => {
      const tg = e.target.closest('[data-toggle]');
      if (tg) { e.stopPropagation(); A.toggleTask(tg.dataset.toggle); A.refresh(); return; }
      const row = e.target.closest('[data-task]');
      if (row) A.taskDialog(S().get('tasks', row.dataset.task));
    });
  };

  // ── 할 일 추가/수정
  A.taskDialog = (t, preset = {}) => {
    const isNew = !t;
    t = t || { title: '', description: '', memo: '', category: '', start_date: preset.date || '', due_date: preset.date || '', priority: 'normal', status: 'todo', reminder_at: '' };
    const set = S().db.settings;
    A.sheet(`<h3>${isNew ? '할 일 추가' : '할 일 수정'}</h3>
      ${A.field('업무 제목', `<input type="text" id="fTitle" value="${esc(t.title)}" placeholder="예: 월간 인사자료 확인">`, A.SENSITIVE_HINT)}
      ${A.field('상세 내용', `<textarea id="fDesc" rows="3">${esc(t.description)}</textarea>`)}
      <div class="grid2">
        ${A.field('시작일', `<input type="date" id="fStart" value="${esc(t.start_date)}">`)}
        ${A.field('마감일', `<input type="date" id="fDue" value="${esc(t.due_date)}">`)}
        ${A.field('우선순위', A.select('fPri', A.PRIORITY, t.priority))}
        ${A.field('진행 상태', A.select('fStatus', A.STATUS, t.status))}
        ${A.field('카테고리', `<input type="text" id="fCat" list="catList" value="${esc(t.category)}" placeholder="예: 급여, 채용"><datalist id="catList">${A.categories().map((c) => `<option value="${esc(c)}">`).join('')}</datalist>`)}
        ${A.field('알림', `<div class="row"><input type="date" id="fRemindD" value="${esc((t.reminder_at || '').slice(0, 10))}" style="width:auto">${A.timePick('fRemindT', (t.reminder_at || '').slice(11, 16) || set.task_reminder_time)}</div>`, `<a href="#" id="remindDef">마감 ${set.task_reminder_days_before}일 전 ${set.task_reminder_time}로 설정</a>`)}
      </div>
      ${A.field('메모', `<textarea id="fMemo" rows="2">${esc(t.memo)}</textarea>`)}
      ${isNew ? A.field('반복', A.repeatInput(''), '반복을 고르면 <b>반복 업무</b>로 등록되어 시작일 기준으로 회차마다 할 일이 자동으로 만들어집니다.')
        : t.recurring_rule_id ? '<p class="hint">반복 업무에서 만들어진 할 일입니다. 반복 설정은 <b>반복 업무</b> 화면에서 바꿉니다.</p>' : ''}
      <div class="actions">${isNew ? '' : '<button class="danger-t" id="del">삭제</button>'}<span class="sp"></span>
        <button data-close>취소</button><button class="primary" id="ok">저장</button></div>`, (el) => {
      $('#remindDef', el).onclick = (e) => {
        e.preventDefault();
        const due = A.val('fDue'); if (!due) return A.toast('마감일을 먼저 입력하세요.', true);
        $('#fRemindD').value = A.addDays(due, -set.task_reminder_days_before); A.setTime('fRemindT', set.task_reminder_time);
      };
      if (!isNew) $('#del', el).onclick = async () => {
        if (!(await A.confirm('이 할 일을 삭제할까요?', '삭제', true))) return;
        S().remove('tasks', t.id); A.closeSheet(); A.toast('삭제했습니다.'); A.refresh();
      };
      $('#ok', el).onclick = async () => {
        const d = {
          title: A.val('fTitle'), description: A.val('fDesc'), memo: A.val('fMemo'), category: A.val('fCat'),
          start_date: A.val('fStart'), due_date: A.val('fDue'), priority: A.val('fPri'), status: A.val('fStatus'), reminder_at: A.val('fRemindD') ? `${A.val('fRemindD')}T${A.val('fRemindT')}` : '',
        };
        if (!d.title) return A.toast('업무 제목을 입력하세요.', true);
        if (d.start_date && d.due_date && d.due_date < d.start_date) return A.toast('마감일이 시작일보다 빠릅니다.', true);
        if (!(await A.okToSave(d.title, d.description, d.memo))) return;
        d.completed_at = d.status === 'done' ? (t.completed_at || new Date().toISOString()) : null;
        const rule = isNew ? A.repeatValue() : '';
        if (rule) {
          const start = d.start_date || d.due_date || A.today();
          A.createRule({ title: d.title, description: d.description, category: d.category, priority: d.priority,
            recurrence_rule: rule, start_date: start, due_offset_days: d.due_date && d.start_date ? A.diffDays(d.start_date, d.due_date) : 0, lead_days: 0 });
          A.toast(`반복 업무로 등록했습니다 (${A.ruleLabel(rule)}).`);
        } else if (isNew) { S().create('tasks', { ...d, recurrence_rule: '', recurring_rule_id: null, occurrence_date: null }); A.toast('추가했습니다.'); }
        else { S().update('tasks', t.id, d); A.toast('저장했습니다.'); }
        A.closeSheet(); A.refresh();
      };
    });
  };

  // ── 화면
  A.views.tasks = {
    render(el) {
      const all = S().list('tasks').filter((t) => !st.category || t.category === st.category);
      const cats = A.categories();
      el.innerHTML = `<header class="head"><h1>할 일</h1><span class="sp"></span>
          <div class="seg" id="mode">${[['list', '목록'], ['calendar', '캘린더'], ['kanban', '칸반']].map(([k, t]) => `<button data-m="${k}" class="${st.mode === k ? 'on' : ''}">${t}</button>`).join('')}</div>
          <button class="primary" id="add">${A.I('plus', 15)}할 일</button></header>
        <div class="filters">
          ${st.mode === 'list' ? `<div class="seg small" id="flt">${[['open', '남은 일'], ['all', '전체'], ['done', '완료']].map(([k, t]) => `<button data-f="${k}" class="${st.filter === k ? 'on' : ''}">${t}</button>`).join('')}</div>` : ''}
          ${cats.length ? A.select('catF', { '': '모든 카테고리', ...Object.fromEntries(cats.map((c) => [c, c])) }, st.category) : ''}
        </div>
        <div id="tbody"></div>`;
      $('#add', el).onclick = () => A.taskDialog(null);
      $('#mode', el).onclick = (e) => { if (e.target.dataset.m) { st.mode = e.target.dataset.m; A.refresh(); } };
      const flt = $('#flt', el); if (flt) flt.onclick = (e) => { if (e.target.dataset.f) { st.filter = e.target.dataset.f; A.refresh(); } };
      const cf = $('#catF', el); if (cf) cf.onchange = async () => { st.category = cf.value; A.refresh(); };
      const body = $('#tbody', el);
      if (st.mode === 'list') renderList(body, all);
      else if (st.mode === 'kanban') renderKanban(body, all);
      else renderCalendar(body, all);
    },
  };

  function renderList(body, all) {
    const today = A.today();
    const list = all.filter((t) => (st.filter === 'all' ? true : st.filter === 'done' ? A.isDone(t) : !A.isDone(t)));
    const by = (a, b) => (A.taskDate(a) || '9999').localeCompare(A.taskDate(b) || '9999') || ({ high: 0, normal: 1, low: 2 }[a.priority] - { high: 0, normal: 1, low: 2 }[b.priority]);
    const groups = st.filter === 'done'
      ? [['완료한 일', list.sort((a, b) => (b.completed_at || '').localeCompare(a.completed_at || ''))]]
      : [
        ['지연', list.filter((t) => A.isOverdue(t)).sort(by)],
        ['오늘', list.filter((t) => !A.isOverdue(t) && A.taskDate(t) === today).sort(by)],
        ['예정', list.filter((t) => !A.isOverdue(t) && A.taskDate(t) > today).sort(by)],
        ['날짜 없음', list.filter((t) => !A.taskDate(t)).sort(by)],
        ['지난 날짜', list.filter((t) => !A.isOverdue(t) && A.taskDate(t) && A.taskDate(t) < today).sort(by)],
      ];
    const html = groups.filter(([, g]) => g.length).map(([n, g]) => `<section class="card"><h2>${n} <span class="cnt">${g.length}</span></h2>${g.map(A.taskRow).join('')}</section>`).join('');
    body.innerHTML = html || A.empty(st.filter === 'done' ? '완료한 할 일이 없습니다.' : '남은 할 일이 없습니다. 오른쪽 위 할 일 버튼으로 추가하세요.');
    A.bindTaskClicks(body);
  }

  function renderKanban(body, all) {
    body.innerHTML = `<div class="kanban">${Object.entries(A.STATUS).map(([k, n]) => {
      const list = all.filter((t) => t.status === k).sort((a, b) => (A.taskDate(a) || '9999').localeCompare(A.taskDate(b) || '9999'));
      return `<div class="col" data-col="${k}"><h2>${n} <span class="cnt">${list.length}</span></h2>
        ${list.map((t) => `<div class="kcard ${A.isOverdue(t) ? 'over' : ''}" draggable="true" data-task="${t.id}">
          <div class="tt">${esc(t.title)}</div>
          <div class="meta">${t.due_date ? `마감 ${A.fmtDate(t.due_date, false)}` : ''}${t.priority === 'high' ? ' <span class="chip high">높음</span>' : ''}${t.category ? ` <span class="chip cat">${esc(t.category)}</span>` : ''}</div>
          <div class="kmove">${Object.keys(A.STATUS).filter((s) => s !== k).map((s) => `<button data-mv="${s}" title="${A.STATUS[s]}(으)로 이동">${A.STATUS[s]}</button>`).join('')}</div>
        </div>`).join('')}</div>`;
    }).join('')}</div>`;
    body.addEventListener('click', (e) => {
      const mv = e.target.closest('[data-mv]');
      const card = e.target.closest('[data-task]');
      if (!card) return;
      if (mv) { setStatus(card.dataset.task, mv.dataset.mv); return; }
      A.taskDialog(S().get('tasks', card.dataset.task));
    });
    body.addEventListener('dragstart', (e) => { const c = e.target.closest('[data-task]'); if (c) e.dataTransfer.setData('text/plain', c.dataset.task); });
    $$('.col', body).forEach((col) => {
      col.addEventListener('dragover', (e) => { e.preventDefault(); col.classList.add('over'); });
      col.addEventListener('dragleave', () => col.classList.remove('over'));
      col.addEventListener('drop', (e) => { e.preventDefault(); setStatus(e.dataTransfer.getData('text/plain'), col.dataset.col); });
    });
  }
  function setStatus(id, status) {
    S().update('tasks', id, { status, completed_at: status === 'done' ? new Date().toISOString() : null });
    A.refresh();
  }

  function renderCalendar(body, all) {
    body.innerHTML = A.monthGrid(st.month, (d) => all.filter((t) => A.taskDate(t) === d)
      .map((t) => `<div class="ev small ${A.isDone(t) ? 'done' : ''} ${A.isOverdue(t) ? 'over' : ''}" data-task="${t.id}">${esc(t.title)}</div>`).join(''));
    A.bindMonthNav(body, st, (d) => A.taskDialog(null, { date: d }));
    A.bindTaskClicks(body);
  }
})();
