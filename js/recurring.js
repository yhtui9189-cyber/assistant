// 개인 비서 — 반복 업무 (규칙에 따라 할 일을 회차마다 자동 생성)
'use strict';
(() => {
  const { $, esc } = A;
  const S = () => A.store;

  // 새 규칙: 오늘 이전의 지난 회차는 만들지 않음 (시작일이 과거여도 오늘 회차부터)
  A.createRule = (d) => {
    const r = S().create('recurring_rules', { target_type: 'task', target_id: null, is_active: true, ...d, last_generated_at: startMarker(d.start_date), next_run_at: null });
    S().runRecurring();
    return r;
  };
  const startMarker = (start) => { const y = A.addDays(A.today(), -1); return start > y ? null : y; };

  A.views.recurring = {
    render(el) {
      const rules = S().list('recurring_rules').sort((a, b) => (a.next_run_at || '9999').localeCompare(b.next_run_at || '9999'));
      el.innerHTML = `<header class="head"><h1>반복 업무</h1><span class="sp"></span><button class="primary" id="add">${A.I('plus', 15)}반복 업무</button></header>
        <p class="hint page">규칙에 맞춰 회차마다 <b>할 일</b>이 자동으로 만들어집니다. 이전 회차를 끝내지 않았어도 다음 회차는 따로 만들어지고, 같은 회차가 두 번 만들어지지 않습니다.</p>
        ${rules.length ? `<section class="card">${rules.map((r) => {
          const made = S().list('tasks').filter((t) => t.recurring_rule_id === r.id);
          return `<div class="item rule ${r.is_active ? '' : 'off'}" data-rule="${r.id}">
            <div class="body"><div class="tt">${esc(r.title)}</div>
              <div class="meta"><span class="chip">${A.ruleLabel(r.recurrence_rule)}</span> 기준일 ${A.fmtDate(r.start_date, false)}
                ${r.is_active ? (r.next_run_at ? ` · 다음 회차 ${A.fmtDate(r.next_run_at)}` : '') : ' · <b>일시 중지</b>'}
                · 생성 ${made.length}건 (완료 ${made.filter(A.isDone).length})${r.category ? ` <span class="chip cat">${esc(r.category)}</span>` : ''}</div></div>
            <label class="switch" title="사용/중지"><input type="checkbox" data-act="${r.id}" ${r.is_active ? 'checked' : ''}><span></span></label></div>`;
        }).join('')}</section>` : A.empty('반복 업무가 없습니다. 예: 매월 급여 관련 점검, 분기별 인사제도 점검, 매년 채용계획 수립')}`;
      $('#add', el).onclick = () => ruleDialog(null);
      el.querySelector('section')?.addEventListener('click', (e) => {
        const sw = e.target.closest('[data-act]');
        if (sw) {
          const r = S().get('recurring_rules', sw.dataset.act);
          // 다시 켤 때는 쉬는 동안 지난 회차를 몰아서 만들지 않음
          S().update('recurring_rules', r.id, { is_active: sw.checked, ...(sw.checked ? { last_generated_at: maxDate(r.last_generated_at, startMarker(r.start_date)) } : {}) });
          if (sw.checked) S().runRecurring();
          A.refresh(); return;
        }
        if (e.target.closest('.switch')) return;
        const row = e.target.closest('[data-rule]');
        if (row) ruleDialog(S().get('recurring_rules', row.dataset.rule));
      });
    },
  };
  const maxDate = (a, b) => (!a ? b : !b ? a : a > b ? a : b);

  function ruleDialog(r) {
    const isNew = !r;
    r = r || { title: '', description: '', category: '', priority: 'normal', recurrence_rule: 'FREQ=MONTHLY;INTERVAL=1', start_date: A.today(), due_offset_days: 0, lead_days: 0 };
    A.sheet(`<h3>${isNew ? '반복 업무 추가' : '반복 업무 수정'}</h3>
      ${A.field('업무 제목', `<input type="text" id="fTitle" value="${esc(r.title)}" placeholder="예: 매월 급여 관련 점검">`, A.SENSITIVE_HINT)}
      ${A.field('반복 주기', A.repeatInput(r.recurrence_rule), '예: 월 단위 + 간격 3 = 분기마다. 사용자 지정 주기는 일 단위 + 간격(예: 10일마다)으로 설정합니다.')}
      <div class="grid2">
        ${A.field('기준일 (첫 회차)', `<input type="date" id="fStart" value="${esc(r.start_date)}">`, '매월·매년 반복은 이 날짜의 "일"을 따릅니다. (31일 → 말일)')}
        ${A.field('마감', `<div class="row"><span class="inline">회차일 +</span><input type="number" id="fOff" min="0" value="${r.due_offset_days || 0}" style="width:72px"><span class="inline">일</span></div>`)}
        ${A.field('미리 만들기', `<div class="row"><input type="number" id="fLead" min="0" max="60" value="${r.lead_days || 0}" style="width:72px"><span class="inline">일 전에 할 일 생성</span></div>`)}
        ${A.field('우선순위', A.select('fPri', A.PRIORITY, r.priority))}
        ${A.field('카테고리', `<input type="text" id="fCat" list="catList2" value="${esc(r.category)}"><datalist id="catList2">${A.categories().map((c) => `<option value="${esc(c)}">`).join('')}</datalist>`)}
      </div>
      ${A.field('상세 내용', `<textarea id="fDesc" rows="2">${esc(r.description)}</textarea>`)}
      ${isNew ? '' : '<p class="hint">수정 내용은 앞으로 만들어질 회차부터 적용됩니다. 이미 만들어진 할 일은 그대로입니다.</p>'}
      <div class="actions">${isNew ? '' : '<button class="danger-t" id="del">삭제</button>'}<span class="sp"></span>
        <button data-close>취소</button><button class="primary" id="ok">저장</button></div>`, (el) => {
      if (!A.parseRule(r.recurrence_rule)) $('#fFreq').value = 'MONTHLY';
      if (!isNew) $('#del', el).onclick = async () => {
        if (!(await A.confirm('이 반복 업무를 삭제할까요? 이미 만들어진 할 일은 남습니다.', '삭제', true))) return;
        S().remove('recurring_rules', r.id); A.closeSheet(); A.refresh();
      };
      $('#ok', el).onclick = async () => {
        const d = { title: A.val('fTitle'), recurrence_rule: A.repeatValue(), start_date: A.val('fStart'), due_offset_days: Number(A.val('fOff')) || 0,
          lead_days: Number(A.val('fLead')) || 0, priority: A.val('fPri'), category: A.val('fCat'), description: A.val('fDesc') };
        if (!d.title) return A.toast('업무 제목을 입력하세요.', true);
        if (!d.recurrence_rule) return A.toast('반복 주기를 고르세요.', true);
        if (!d.start_date) return A.toast('기준일을 입력하세요.', true);
        if (!(await A.okToSave(d.title, d.description))) return;
        if (isNew) A.createRule(d);
        else {
          const changed = d.start_date !== r.start_date || d.recurrence_rule !== r.recurrence_rule;
          S().update('recurring_rules', r.id, { ...d, ...(changed ? { last_generated_at: maxDate(r.last_generated_at, startMarker(d.start_date)) } : {}) });
          S().runRecurring();
        }
        A.closeSheet(); A.toast('저장했습니다.'); A.refresh();
      };
    });
  }
})();
