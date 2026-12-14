// 개인 비서 — 메모장 (PC ↔ iPad 동기화)
'use strict';
(() => {
  const { $, esc } = A;
  const S = () => A.store;
  const st = { q: '', category: '' };

  const cats = () => [...new Set(S().list('memos').map((m) => m.category).filter(Boolean))].sort();
  const when = (iso, full) => new Date(iso).toLocaleString('ko-KR', full ? { year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' } : { month: 'numeric', day: 'numeric' });
  const firstLine = (s) => (s || '').split('\n').find((l) => l.trim()) || '';

  A.memoDialog = (m) => {
    const isNew = !m;
    m = m || { title: '', body: '', category: st.category || '', pinned: false };
    A.sheet(`<h3>${isNew ? '메모 추가' : '메모'}</h3>
      ${A.field('제목', `<input type="text" id="mTitle" value="${esc(m.title)}" placeholder="비우면 첫 줄이 제목이 됩니다">`)}
      ${A.field('내용', `<textarea id="mBody" rows="12" class="memo-body">${esc(m.body)}</textarea>`, A.SENSITIVE_HINT)}
      <div class="grid2">
        ${A.field('분류', `<input type="text" id="mCat" list="mCatList" value="${esc(m.category)}" placeholder="예: 회의, 참고"><datalist id="mCatList">${cats().map((c) => `<option value="${esc(c)}">`).join('')}</datalist>`)}
        <label class="check-line"><input type="checkbox" id="mPin" ${m.pinned ? 'checked' : ''}> 맨 위에 고정</label>
      </div>
      ${isNew ? '' : `<p class="hint">마지막 수정 ${when(m.updated_at, true)}</p>`}
      <div class="actions">${isNew ? '' : '<button class="danger-t" id="del">삭제</button>'}<span class="sp"></span>
        <button data-close>취소</button><button class="primary" id="ok">저장</button></div>`, (el) => {
      if (!isNew) $('#del', el).onclick = async () => {
        if (!(await A.confirm('이 메모를 삭제할까요?', '삭제', true))) return;
        S().remove('memos', m.id); A.closeSheet(); A.toast('삭제했습니다.'); A.refresh();
      };
      $('#ok', el).onclick = async () => {
        const body = $('#mBody', el).value.replace(/\s+$/, '');
        const d = { title: A.val('mTitle') || firstLine(body).trim().slice(0, 60), body, category: A.val('mCat'), pinned: !!A.val('mPin') };
        if (!d.title && !d.body) return A.toast('내용을 입력하세요.', true);
        if (!(await A.okToSave(d.title, d.body))) return;
        if (isNew) S().create('memos', d); else S().update('memos', m.id, d);
        A.closeSheet(); A.toast('저장했습니다.'); A.refresh();
      };
      if (!isNew) setTimeout(() => $('#mBody', el).focus(), 0);
    });
  };

  A.views.memos = {
    render(el) {
      const c = cats();
      el.innerHTML = `<header class="head"><h1>메모장</h1><span class="sp"></span>
          <button class="primary" id="add">${A.I('plus', 15)}메모</button></header>
        <div class="filters"><input type="search" id="q" value="${esc(st.q)}" placeholder="메모 검색" class="search">
          ${c.length ? A.select('catF', { '': '모든 분류', ...Object.fromEntries(c.map((x) => [x, x])) }, st.category) : ''}</div>
        <div id="mlist"></div>`;
      $('#add', el).onclick = () => A.memoDialog(null);
      // 검색은 목록만 다시 그림 (한글 입력 중 글자가 끊기지 않도록 입력 칸은 그대로 둠)
      $('#q', el).oninput = (e) => { st.q = e.target.value; list($('#mlist', el)); };
      const cf = $('#catF', el); if (cf) cf.onchange = () => { st.category = cf.value; list($('#mlist', el)); };
      $('#mlist', el).onclick = (e) => { const x = e.target.closest('[data-memo]'); if (x) A.memoDialog(S().get('memos', x.dataset.memo)); };
      list($('#mlist', el));
    },
  };
  function list(box) {
      const q = st.q.toLowerCase();
      const list = S().list('memos')
        .filter((m) => !st.category || m.category === st.category)
        .filter((m) => !q || (m.title + '\n' + m.body + '\n' + m.category).toLowerCase().includes(q))
        .sort((a, b) => (b.pinned - a.pinned) || b.updated_at.localeCompare(a.updated_at));
      const card = (m) => `<div class="memo" data-memo="${m.id}">
          <div class="mt">${m.pinned ? `<span class="pin">${A.I('pin', 13)}</span>` : ''}${esc(m.title || '(제목 없음)')}</div>
          <div class="mb">${esc((m.body || '').slice(0, 240))}</div>
          <div class="meta">${m.category ? `<span class="chip cat">${esc(m.category)}</span>` : ''}<span>${when(m.updated_at)}</span></div></div>`;
      box.innerHTML = list.length ? `<div class="memo-grid">${list.map(card).join('')}</div>` : A.empty(st.q || st.category ? '찾는 메모가 없습니다.' : '메모가 없습니다. 오른쪽 위 메모 버튼으로 추가하세요.');
  }
})();
