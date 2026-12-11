// 개인 비서 — 업무 로드맵 및 SOP
// 템플릿(표준 절차)과 실제 수행 업무(인스턴스)를 분리: 업무 시작 시 단계를 복사하므로 템플릿을 고쳐도 진행 중 업무는 바뀌지 않음
'use strict';
(() => {
  const { $, $$, esc } = A;
  const S = () => A.store;
  const st = { tab: 'doing' };

  A.views.roadmap = {
    render(el, id) {
      if (id) return detail(el, id);
      const inst = S().list('roadmap_instances');
      const doing = inst.filter((r) => r.status !== 'done').sort((a, b) => (a.due_date || '9999').localeCompare(b.due_date || '9999'));
      const done = inst.filter((r) => r.status === 'done').sort((a, b) => (b.completed_at || '').localeCompare(a.completed_at || ''));
      const tpls = S().list('roadmap_templates').sort((a, b) => a.title.localeCompare(b.title));
      el.innerHTML = `<header class="head"><h1>업무 로드맵</h1><span class="sp"></span>
          <div class="seg" id="tab">${[['doing', `진행 중 ${doing.length}`], ['tpl', `표준 절차(SOP) ${tpls.length}`], ['done', `완료 이력 ${done.length}`]].map(([k, t]) => `<button data-t="${k}" class="${st.tab === k ? 'on' : ''}">${t}</button>`).join('')}</div>
          <button class="primary" id="add">${st.tab === 'tpl' ? A.I('plus', 15) + '템플릿' : A.I('play', 14) + '업무 시작'}</button></header>
        <div id="rbody"></div>`;
      $('#tab', el).onclick = (e) => { if (e.target.dataset.t) { st.tab = e.target.dataset.t; A.refresh(); } };
      $('#add', el).onclick = () => (st.tab === 'tpl' ? templateDialog(null) : pickTemplate());
      const body = $('#rbody', el);
      if (st.tab === 'tpl') {
        body.innerHTML = tpls.map((t) => `<section class="card tpl"><div class="tpl-h"><div><h2>${esc(t.title)}</h2>
            <div class="meta">${t.category ? `<span class="chip cat">${esc(t.category)}</span> ` : ''}${t.steps.length}단계${t.estimated_days ? ` · 예상 ${t.estimated_days}일` : ''}</div></div><span class="sp"></span>
            <button data-start="${t.id}" class="primary small">${A.I('play', 13)}이 절차로 업무 시작</button><button data-edit="${t.id}" class="small">수정</button><button data-dup="${t.id}" class="small">복제</button></div>
            ${t.description ? `<p class="desc">${esc(t.description)}</p>` : ''}
            <ol class="steps-ro">${t.steps.map((s) => `<li>${esc(s.title)}</li>`).join('')}</ol></section>`).join('')
          || A.empty('표준 절차 템플릿이 없습니다. 오른쪽 위 템플릿 버튼으로 만드세요.');
        body.onclick = (e) => {
          const b = e.target.closest('button'); if (!b) return;
          if (b.dataset.start) startDialog(S().get('roadmap_templates', b.dataset.start));
          if (b.dataset.edit) templateDialog(S().get('roadmap_templates', b.dataset.edit));
          if (b.dataset.dup) duplicate(b.dataset.dup);
        };
      } else {
        const list = st.tab === 'done' ? done : doing;
        body.innerHTML = list.length ? `<section class="card">${list.map((r) => {
          const p = S().progressOf(r);
          const over = r.status !== 'done' && r.due_date && r.due_date < A.today();
          return `<a class="item road" href="#/roadmap/${r.id}"><div class="body"><div class="tt">${esc(r.title)}</div>
            <div class="prog"><span style="width:${p}%"></span></div>
            <div class="meta">${p}% · ${r.steps.filter((s) => s.is_completed).length}/${r.steps.length}단계 · 시작 ${A.fmtDate(r.start_date, false)}
              ${r.status === 'done' ? ` · 완료 ${A.fmtDate((r.completed_at || '').slice(0, 10), false)}` : r.due_date ? ` · <span class="${over ? 'red' : ''}">목표 ${A.fmtDate(r.due_date, false)} (${A.relDay(r.due_date)})</span>` : ''}</div></div></a>`;
        }).join('')}</section>` : A.empty(st.tab === 'done' ? '완료한 업무 이력이 없습니다.' : '진행 중인 업무가 없습니다. 오른쪽 위 업무 시작 버튼으로 표준 절차를 불러오세요.');
      }
    },
  };

  // ── 템플릿 만들기/수정
  function templateDialog(t) {
    const isNew = !t;
    const steps = (t ? t.steps : []).map((s) => ({ ...s }));
    if (!steps.length) steps.push({ id: A.uuid(), title: '', description: '' });
    A.sheet(`<h3>${isNew ? '표준 절차 템플릿 만들기' : '템플릿 수정'}</h3>
      ${A.field('업무명', `<input type="text" id="fTitle" value="${esc(t?.title || '')}" placeholder="예: 육아휴직 관련 4대보험 처리">`, A.SENSITIVE_HINT)}
      <div class="grid2">${A.field('카테고리', `<input type="text" id="fCat" value="${esc(t?.category || '')}" placeholder="예: 복무, 급여">`)}
        ${A.field('예상 소요 기간(일)', `<input type="number" id="fDays" min="0" value="${t?.estimated_days ?? ''}">`)}</div>
      ${A.field('설명', `<textarea id="fDesc" rows="2">${esc(t?.description || '')}</textarea>`)}
      ${A.field('참고사항', `<textarea id="fNotes" rows="2" placeholder="관련 법령, 서식 위치, 주의할 점 등">${esc(t?.notes || '')}</textarea>`)}
      <div class="field"><span class="lb">체크리스트 단계</span><div id="steps"></div><button class="small" id="addStep">${A.I('plus', 14)}단계 추가</button></div>
      ${isNew ? '' : '<p class="hint">템플릿을 고쳐도 이미 시작한 업무의 체크리스트는 바뀌지 않습니다.</p>'}
      <div class="actions">${isNew ? '' : '<button class="danger-t" id="del">삭제</button>'}<span class="sp"></span>
        <button data-close>취소</button><button class="primary" id="ok">저장</button></div>`, (el) => {
      const box = $('#steps', el);
      const read = () => $$('.step-ed', box).forEach((r, i) => { steps[i].title = $('input', r).value; });
      const draw = () => {
        box.innerHTML = steps.map((s, i) => `<div class="step-ed"><span class="no">${i + 1}</span><input type="text" value="${esc(s.title)}" placeholder="단계 이름">
          <button data-up="${i}" class="icon" title="위로">${A.I('chevUp', 15)}</button><button data-down="${i}" class="icon" title="아래로">${A.I('chevDown', 15)}</button><button data-rm="${i}" class="icon" title="삭제">${A.I('x', 15)}</button></div>`).join('');
      };
      draw();
      box.onclick = (e) => {
        const b = e.target.closest('button'); if (!b) return;
        read();
        const i = Number(b.dataset.up ?? b.dataset.down ?? b.dataset.rm);
        if (b.dataset.up != null && i > 0) [steps[i - 1], steps[i]] = [steps[i], steps[i - 1]];
        if (b.dataset.down != null && i < steps.length - 1) [steps[i + 1], steps[i]] = [steps[i], steps[i + 1]];
        if (b.dataset.rm != null) steps.splice(i, 1);
        draw();
      };
      $('#addStep', el).onclick = async () => { read(); steps.push({ id: A.uuid(), title: '', description: '' }); draw(); $$('.step-ed input', box).pop().focus(); };
      if (!isNew) $('#del', el).onclick = async () => {
        if (!(await A.confirm('이 템플릿을 삭제할까요? (이미 시작한 업무와 완료 이력은 남습니다)', '삭제', true))) return;
        S().remove('roadmap_templates', t.id); A.closeSheet(); A.refresh();
      };
      $('#ok', el).onclick = async () => {
        read();
        const d = { title: A.val('fTitle'), category: A.val('fCat'), estimated_days: A.val('fDays') === '' ? null : Number(A.val('fDays')),
          description: A.val('fDesc'), notes: A.val('fNotes'),
          steps: steps.filter((s) => s.title.trim()).map((s, i) => ({ id: s.id, title: s.title.trim(), description: s.description || '', sort_order: i })) };
        if (!d.title) return A.toast('업무명을 입력하세요.', true);
        if (!d.steps.length) return A.toast('단계를 하나 이상 입력하세요.', true);
        if (!(await A.okToSave(d.title, d.description, d.notes, ...d.steps.map((s) => s.title)))) return;
        if (isNew) S().create('roadmap_templates', d); else S().update('roadmap_templates', t.id, d);
        A.closeSheet(); A.toast('저장했습니다.'); A.refresh();
      };
    });
  }

  function duplicate(id) {
    const t = S().get('roadmap_templates', id);
    S().create('roadmap_templates', { title: t.title + ' (복사본)', category: t.category, estimated_days: t.estimated_days, description: t.description, notes: t.notes,
      steps: t.steps.map((s) => ({ ...s, id: A.uuid() })) });
    A.toast('복제했습니다.'); A.refresh();
  }

  // ── 업무 시작 (템플릿 → 실제 업무)
  function pickTemplate() {
    const tpls = S().list('roadmap_templates');
    if (!tpls.length) { st.tab = 'tpl'; A.refresh(); return A.toast('먼저 표준 절차 템플릿을 만드세요.', true); }
    A.sheet(`<h3>어떤 절차로 시작할까요?</h3><div class="pick">${tpls.map((t) => `<button data-id="${t.id}"><b>${esc(t.title)}</b><small>${t.steps.length}단계${t.estimated_days ? ` · 예상 ${t.estimated_days}일` : ''}</small></button>`).join('')}</div>
      <div class="actions"><span class="sp"></span><button data-close>취소</button></div>`, (el) => {
      $('.pick', el).onclick = (e) => { const b = e.target.closest('[data-id]'); if (b) startDialog(S().get('roadmap_templates', b.dataset.id)); };
    });
  }
  function startDialog(t) {
    const start = A.today();
    A.sheet(`<h3>업무 시작</h3><p class="hint">표준 절차: <b>${esc(t.title)}</b> (${t.steps.length}단계)</p>
      ${A.field('이번 업무 이름', `<input type="text" id="fTitle" value="${esc(t.title)}">`, '사람 이름 대신 일반적인 표현을 쓰세요. (예: "육아휴직 4대보험 처리 – 12월")')}
      <div class="grid2">${A.field('시작일', `<input type="date" id="fStart" value="${start}">`)}
        ${A.field('목표 완료일', `<input type="date" id="fDue" value="${t.estimated_days ? A.addDays(start, t.estimated_days) : ''}">`)}</div>
      <div class="actions"><span class="sp"></span><button data-close>취소</button><button class="primary" id="ok">시작</button></div>`, (el) => {
      $('#fStart').onchange = async () => { if (t.estimated_days && A.val('fStart')) $('#fDue').value = A.addDays(A.val('fStart'), t.estimated_days); };
      $('#ok', el).onclick = async () => {
        const title = A.val('fTitle');
        if (!title) return A.toast('업무 이름을 입력하세요.', true);
        if (!(await A.okToSave(title))) return;
        const r = S().create('roadmap_instances', {
          template_id: t.id, title, category: t.category || '', notes: t.notes || '', memo: '', status: 'doing',
          start_date: A.val('fStart') || start, due_date: A.val('fDue'), progress: 0, completed_at: null,
          steps: t.steps.map((s, i) => ({ id: A.uuid(), title: s.title, description: s.description || '', sort_order: i, is_completed: false, completed_at: null })),
        });
        A.closeSheet(); A.toast('업무를 시작했습니다.'); A.go('#/roadmap/' + r.id);
      };
    });
  }

  // ── 진행 중 업무 상세
  function detail(el, id) {
    const r = S().get('roadmap_instances', id);
    if (!r) { el.innerHTML = A.empty('업무를 찾을 수 없습니다. <a href="#/roadmap">목록으로</a>'); return; }
    const p = S().progressOf(r);
    const tpl = r.template_id && S().get('roadmap_templates', r.template_id);
    el.innerHTML = `<header class="head"><a href="#/roadmap" class="back">${A.I('chevLeft', 16)}업무 로드맵</a></header>
      <section class="card"><div class="tpl-h"><div><h1 class="h1s">${esc(r.title)}</h1>
        <div class="meta">${r.category ? `<span class="chip cat">${esc(r.category)}</span> ` : ''}시작 ${A.fmtDate(r.start_date)}${r.due_date ? ` · 목표 ${A.fmtDate(r.due_date)} (${A.relDay(r.due_date)})` : ''}${tpl ? ` · 표준 절차: ${esc(tpl.title)}` : ''}</div></div>
        <span class="sp"></span><button class="small" id="edit">정보 수정</button></div>
        <div class="prog big"><span style="width:${p}%"></span></div>
        <div class="meta"><b>${p}%</b> 완료 · ${r.steps.filter((s) => s.is_completed).length}/${r.steps.length}단계${r.status === 'done' ? ` · <b>완료된 업무</b> (${A.fmtDate((r.completed_at || '').slice(0, 10))})` : ''}</div></section>
      <section class="card"><h2>체크리스트</h2>${r.steps.map((s, i) => `<div class="item step ${s.is_completed ? 'done' : ''}">
          <button class="check ${s.is_completed ? 'on' : ''}" data-step="${i}">${s.is_completed ? A.I('check', 14) : ''}</button>
          <div class="body"><div class="tt">${i + 1}. ${esc(s.title)}</div>${s.completed_at ? `<div class="meta">완료 ${new Date(s.completed_at).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</div>` : ''}</div></div>`).join('')}
        <div class="row" style="margin-top:8px"><input type="text" id="newStep" placeholder="이 업무에만 단계 추가"><button class="small" id="addStep">추가</button></div></section>
      ${r.notes ? `<section class="card"><h2>참고사항</h2><p class="desc">${esc(r.notes)}</p></section>` : ''}
      <section class="card"><h2>메모</h2><textarea id="memo" rows="3" placeholder="진행 메모 (민감정보 제외)">${esc(r.memo || '')}</textarea></section>
      <div class="actions"><button class="danger-t" id="del">업무 삭제</button><span class="sp"></span>
        ${r.status === 'done' ? '<button id="reopen">다시 진행</button>' : `<button class="primary" id="finish">업무 완료 처리</button>`}</div>`;
    const save = (data) => { S().update('roadmap_instances', id, data); };
    el.querySelectorAll('[data-step]').forEach((b) => (b.onclick = async () => {
      const steps = r.steps.map((s) => ({ ...s }));
      const s = steps[Number(b.dataset.step)];
      s.is_completed = !s.is_completed; s.completed_at = s.is_completed ? new Date().toISOString() : null;
      const progress = steps.length ? Math.round(steps.filter((x) => x.is_completed).length / steps.length * 100) : 0;
      save({ steps, progress });
      if (progress === 100 && r.status !== 'done') A.toast('모든 단계를 마쳤습니다. 업무 완료 처리를 눌러 이력으로 보관하세요.');
      A.refresh();
    }));
    $('#addStep', el).onclick = async () => {
      const title = A.val('newStep'); if (!title) return;
      if (!(await A.okToSave(title))) return;
      const steps = [...r.steps, { id: A.uuid(), title, description: '', sort_order: r.steps.length, is_completed: false, completed_at: null }];
      save({ steps, progress: Math.round(steps.filter((x) => x.is_completed).length / steps.length * 100) }); A.refresh();
    };
    $('#newStep', el).onkeydown = (e) => { if (e.key === 'Enter' && !e.isComposing) $('#addStep', el).click(); };
    // 메모: 입력하는 동안 자동 저장 (화면을 바로 떠나도 남도록). 민감정보로 보이면 입력을 마칠 때 한 번 확인
    const memo = $('#memo', el);
    let mt = null;
    memo.oninput = () => { clearTimeout(mt); mt = setTimeout(() => { if (!A.sensitiveHits(memo.value).length) save({ memo: memo.value.trim() }); }, 400); };
    memo.onchange = async () => {
      clearTimeout(mt);
      if (await A.okToSave(memo.value)) { save({ memo: memo.value.trim() }); A.toast('메모를 저장했습니다.'); }
    };
    $('#edit', el).onclick = () => A.sheet(`<h3>업무 정보 수정</h3>
        ${A.field('업무 이름', `<input type="text" id="fTitle" value="${esc(r.title)}">`)}
        <div class="grid2">${A.field('시작일', `<input type="date" id="fStart" value="${esc(r.start_date)}">`)}${A.field('목표 완료일', `<input type="date" id="fDue" value="${esc(r.due_date || '')}">`)}</div>
        <div class="actions"><span class="sp"></span><button data-close>취소</button><button class="primary" id="ok">저장</button></div>`, (sh) => {
      $('#ok', sh).onclick = async () => {
        if (!A.val('fTitle')) return A.toast('업무 이름을 입력하세요.', true);
        if (!(await A.okToSave(A.val('fTitle')))) return;
        save({ title: A.val('fTitle'), start_date: A.val('fStart'), due_date: A.val('fDue') }); A.closeSheet(); A.refresh();
      };
    });
    $('#del', el).onclick = async () => { if (await A.confirm('이 업무를 삭제할까요? (표준 절차 템플릿은 남습니다)', '삭제', true)) { S().remove('roadmap_instances', id); A.go('#/roadmap'); } };
    const fin = $('#finish', el);
    if (fin) fin.onclick = async () => {
      if (p < 100 && !(await A.confirm(`아직 ${r.steps.filter((s) => !s.is_completed).length}개 단계가 남았습니다. 그래도 완료 처리할까요?`, '완료 처리'))) return;
      save({ status: 'done', completed_at: new Date().toISOString() }); A.toast('완료 이력으로 보관했습니다.'); A.refresh();
    };
    const re = $('#reopen', el);
    if (re) re.onclick = async () => { save({ status: 'doing', completed_at: null }); A.refresh(); };
  }
})();
