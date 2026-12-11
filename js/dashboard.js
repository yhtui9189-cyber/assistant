// 개인 비서 — 홈 대시보드
'use strict';
(() => {
  const { $, esc } = A;
  const S = () => A.store;

  A.views.dashboard = {
    render(el) {
      const today = A.today(), d = new Date();
      const tasks = S().list('tasks');
      const open = tasks.filter((t) => !A.isDone(t) && t.status !== 'hold');
      const todayTasks = open.filter((t) => !A.isOverdue(t) && (t.due_date === today || t.start_date === today || (t.start_date && t.start_date <= today && t.due_date && t.due_date >= today)));
      const soon = open.filter((t) => t.due_date && t.due_date > today && t.due_date <= A.addDays(today, 3) && !todayTasks.includes(t));
      const late = open.filter(A.isOverdue);
      const events = A.eventsOn(today);
      const roads = S().list('roadmap_instances').filter((r) => r.status !== 'done');
      const set = S().db.settings;
      const pending = S().pendingCount();
      const sortDue = (a, b) => (a.due_date || '9999').localeCompare(b.due_date || '9999');

      el.innerHTML = `<header class="head dash"><div><div class="date">${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일 ${A.WEEK[d.getDay()]}요일</div>
          <h1>오늘의 업무</h1></div><span class="sp"></span>
          <button id="addEv">${A.I('plus', 15)}일정</button><button class="primary" id="addTask">${A.I('plus', 15)}할 일</button></header>
        ${A.sync.preset() && !A.sync.loggedIn() ? `<a class="banner info" href="#/settings">${A.I('cloud', 16)}<span><b>PC와 연결하려면 로그인하세요.</b> 설정에서 PC와 같은 이메일·비밀번호로 로그인하면 일정과 할 일이 함께 보입니다.</span></a>` : ''}
        ${S().loadError ? `<div class="banner err">데이터 파일을 읽지 못해 저장을 멈췄습니다. 기존 파일은 그대로 보존됩니다.<br><small>${esc(S().loadError)}</small></div>` : ''}
        <div class="stats">
          ${stat('오늘 일정', events.length, '#/calendar')}${stat('오늘 할 일', todayTasks.length, '#/tasks')}
          ${stat('마감 임박', soon.length, '#/tasks', soon.length ? 'warn' : '')}${stat('지연', late.length, '#/tasks', late.length ? 'red' : '')}
        </div>
        <div class="dash-grid">
          <section class="card"><h2>${A.I('calendar')}오늘 일정</h2>${events.map(A.eventRow).join('') || A.empty('오늘 일정이 없습니다.')}</section>
          <section class="card tasks"><h2>${A.I('checkSquare')}오늘 해야 할 일</h2>${todayTasks.sort(sortDue).map(A.taskRow).join('') || A.empty('오늘 할 일이 없습니다.')}</section>
          ${late.length ? `<section class="card tasks"><h2 class="red">${A.I('clock')}지연 업무 <span class="cnt">${late.length}</span></h2>${late.sort(sortDue).map(A.taskRow).join('')}</section>` : ''}
          <section class="card tasks"><h2>${A.I('alert')}마감 임박 (3일 이내)</h2>${soon.sort(sortDue).map(A.taskRow).join('') || A.empty('마감 임박 업무가 없습니다.')}</section>
          <section class="card"><h2>${A.I('route')}진행 중인 업무 로드맵</h2>${roads.map((r) => {
            const p = S().progressOf(r);
            return `<a class="item road" href="#/roadmap/${r.id}"><div class="body"><div class="tt">${esc(r.title)}</div>
              <div class="prog"><span style="width:${p}%"></span></div>
              <div class="meta">${p}% · ${r.steps.filter((s) => s.is_completed).length}/${r.steps.length}단계${r.due_date ? ` · 목표 ${A.fmtDate(r.due_date, false)} (${A.relDay(r.due_date)})` : ''}</div></div></a>`;
          }).join('') || A.empty('진행 중인 로드맵이 없습니다. 업무 로드맵에서 템플릿으로 시작하세요.')}</section>
          <section class="card"><h2>${A.I('cloud')}상태</h2>
            <div class="kv"><span>저장</span><b>${S().saveError ? '<span class="red">저장 실패</span>' : '이 기기에 저장됨'}</b></div>
            <div class="kv"><span>클라우드 동기화</span><b>${esc(A.sync.label())}</b></div>
            <div class="kv"><span>동기화 대기</span><b>${pending}건</b></div>
            <div class="kv"><span>PC 알림</span><b>${set.notify_pc ? '켜짐' : '꺼짐'} <small class="muted">(발송은 6단계에서 연결)</small></b></div>
          </section>
        </div>`;
      $('#addTask', el).onclick = () => A.taskDialog(null, { date: today });
      $('#addEv', el).onclick = () => A.eventDialog(null, { date: today });
      A.$$('.card.tasks', el).forEach(A.bindTaskClicks);
      A.bindEventClicks(el.querySelector('.dash-grid .card'));
    },
  };
  const stat = (label, n, href, cls = '') => `<a class="stat ${cls}" href="${href}"><b>${n}</b><span>${label}</span></a>`;
})();
