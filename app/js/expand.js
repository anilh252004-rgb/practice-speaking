/* =========================================================
   Bài mở rộng (nhóm E · Task 2)
   - mountScenario: Ma trận 3 kịch bản (Chuẩn / Ma sát / Bất ngờ) + bài tập theo dạng
   - mountRoleplay: bốc ngẫu nhiên 1 kịch bản, giấu "điều kiện ẩn" của AI, thách thức
     dùng lại ≥2 cụm mới, đồng hồ, chép đề cho Claude, tạo STATE_LOG có
     USED_SCENARIOS / REGISTER_FOCUS / LEXICAL_BANK_USED / COLLOCATION_ERRORS
   ========================================================= */
(function () {
  'use strict';
  window.PS = window.PS || {};

  const USED_KEY = 'ps_used_scenarios';
  const VAR = [
    { key: 'b1', type: 'baseline', label: '✅ Chuẩn', en: 'Baseline', cls: 'xv-base' },
    { key: 'v2', type: 'friction', label: '⚡ Ma sát', en: 'Friction', cls: 'xv-fric' },
    { key: 'v3', type: 'curveball', label: '🌀 Bất ngờ', en: 'Curveball', cls: 'xv-curve' },
  ];
  const FORMAT = {
    roleplay: '🎭 Role-play 1-1', multiparty: '👥 Multi-party (AI đóng 2 vai)', pitch60: '⏱️ 60-second pitch',
    errorspot: '🔍 Error-spotting & paraphrase', negotiation: '🤝 Negotiation drill',
  };
  const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const toast = (m) => window.PS.toast && window.PS.toast(m);
  const say = (t) => window.PS.speech && window.PS.speech.speakSimple(t, 0.95);
  const today = () => new Date().toISOString().slice(0, 10);

  function getUsed() {
    try { return JSON.parse(localStorage.getItem(USED_KEY)) || []; } catch (_) { return []; }
  }
  function addUsed(rec) {
    const arr = getUsed();
    arr.push(rec);
    localStorage.setItem(USED_KEY, JSON.stringify(arr.slice(-300)));
  }

  function openVariantVideo(code, key) {
    sessionStorage.setItem('ps_vmode_' + code, key);
    location.hash = `#/lesson/${code}/video`;
  }

  // ---------------- Tab Kịch bản ----------------
  function formatTaskHtml(x) {
    const ft = x.formatTask || {};
    const rp = x.roleplay || {};
    let body = '';
    if (x.format === 'errorspot') {
      body = `<ol class="xp-err">${(ft.items || []).map((it, i) => `
        <li><div class="xp-wrong">❌ ${esc(it.wrong)}</div>
          <details><summary>Tự sửa và nói lại 2 cách rồi bấm để xem gợi ý</summary>
            <div>✅ ${esc(it.fix1)}</div><div>✅ ${esc(it.fix2)}</div><div class="vi-text xp-why">${esc(it.why)}</div>
          </details></li>`).join('')}</ol>`;
    } else {
      body = `<ol class="xp-steps">${(ft.items || []).map((it) => `<li>${esc(typeof it === 'string' ? it : JSON.stringify(it))}</li>`).join('')}</ol>`;
    }
    let extra = '';
    if (x.format === 'negotiation' && rp.negotiation) {
      const n = rp.negotiation;
      extra = `<div class="xp-neg">
        <div><span>🎯 Mục tiêu tối thiểu</span><b>${esc(n.target)}</b></div>
        <div><span>🛑 Giới hạn không nhượng</span><b>${esc(n.walkaway)}</b></div>
        <div><span>🔁 Nhượng bộ được phép (theo thứ tự)</span><ol>${(n.concessions || []).map((c) => `<li>${esc(c)}</li>`).join('')}</ol></div>
      </div>`;
    }
    if (x.format === 'multiparty' && rp.aiRoles) {
      extra = `<div class="xp-roles">${rp.aiRoles.map((r) => `<div><b>🤖 ${esc(r.name)}</b><span>${esc(r.stance)}</span></div>`).join('')}</div>`;
    }
    return `<div class="content-card">
      <h3>${FORMAT[x.format] || ''} — bài tập của phiên</h3>
      <p>${esc(ft.instructions)}</p>${extra}${body}</div>`;
  }

  function mountScenario(panel, lesson) {
    const x = lesson.expand;
    panel.innerHTML = `
      <div class="xp-wrap">
        <div class="content-card xp-head">
          <div class="xp-badges"><span class="xp-badge">${FORMAT[x.format]}</span><span class="xp-badge">Văn phong: ${esc(x.register)}</span><span class="xp-badge">${esc(x.area)} · ${esc(x.topic)}</span></div>
          <p class="xp-goal">🎯 ${esc(x.goal)}</p>
        </div>
        <h3 class="xp-h">🧩 Scenario Matrix — 3 kịch bản cùng chủ đề</h3>
        <div class="xp-matrix">
          ${x.variants.map((v, i) => `
            <article class="xp-var ${VAR[i].cls}">
              <div class="xp-var-top"><span class="xp-var-tag">${VAR[i].label}</span><small>${VAR[i].en}</small></div>
              <h4>${esc(v.titleVi)}</h4>
              <p><b>Bối cảnh:</b> ${esc(v.setting)}</p>
              <p><b>Điểm khó:</b> ${esc(v.tension)}</p>
              ${v.twist ? `<p class="xp-twist"><b>🌀 Twist:</b> ${esc(v.twist)}</p>` : ''}
              <div class="xp-var-foot">
                <span>${v.lines.length} lượt · ${new Set(v.lines.map((l) => l.sp)).size} người</span>
                <button type="button" class="btn btn-sm btn-soft" data-vv="${VAR[i].key}">▶ Nghe kịch bản</button>
              </div>
            </article>`).join('')}
        </div>
        ${formatTaskHtml(x)}
        <div class="content-card xp-cta">
          <div><b>Sẵn sàng đóng vai?</b> Tab <em>Luyện nói</em> sẽ bốc ngẫu nhiên 1 trong 3 kịch bản và giấu điều kiện ẩn của AI.</div>
          <a class="btn btn-primary" href="#/lesson/${esc(lesson.code)}/speaking">🎲 Sang Luyện nói</a>
        </div>
      </div>`;
    panel.querySelectorAll('[data-vv]').forEach((b) => b.addEventListener('click', () => openVariantVideo(lesson.code, b.dataset.vv)));
    return { cleanup() {} };
  }

  // ---------------- Tab Luyện nói (đóng vai) ----------------
  function mountRoleplay(panel, lesson) {
    const x = lesson.expand;
    const rp = x.roleplay;
    const pool = (lesson.lex || []).map((l) => l.phrase);
    let pick = null, revealed = false, timer = null, left = 0;
    const errs = [];

    function doneTypes() {
      return new Set(getUsed().filter((u) => u.code === lesson.code).map((u) => u.type));
    }

    function drawPick() {
      const done = doneTypes();
      let cand = VAR.map((v, i) => i).filter((i) => !done.has(VAR[i].type));
      if (!cand.length) cand = [0, 1, 2];
      if (pick != null && cand.length > 1) cand = cand.filter((i) => i !== pick);
      pick = cand[Math.floor(Math.random() * cand.length)];
      revealed = false;
      stopTimer();
      addUsed({ code: lesson.code, type: VAR[pick].type, format: x.format, register: x.register, date: today() });
      render();
    }

    function stopTimer() { if (timer) clearInterval(timer); timer = null; }
    function startTimer() {
      stopTimer();
      left = x.format === 'pitch60' ? 60 : 300;
      const el = panel.querySelector('#xp-timer');
      const tick = () => {
        const m = Math.floor(left / 60), s = left % 60;
        if (el) el.textContent = `${m}:${String(s).padStart(2, '0')}`;
        if (left <= 0) { stopTimer(); el.classList.add('done'); toast('⏰ Hết giờ! Mở điều kiện ẩn để đối chiếu.'); return; }
        left -= 1;
      };
      el.classList.remove('done');
      tick();
      timer = setInterval(tick, 1000);
    }

    function prompt() {
      const v = x.variants[pick];
      return [
        `Đóng vai luyện nói tiếng Anh (B1-B2 → C1). Bạn là AI Coach và đóng vai: ${x.format === 'multiparty' && rp.aiRoles ? rp.aiRoles.map((r) => `${r.name} (${r.stance})`).join(' VÀ ') : rp.aiRole}.`,
        `Tôi đóng vai: ${rp.userRole}.`,
        `Kịch bản (${VAR[pick].en}): ${v.titleVi}. Bối cảnh: ${v.setting} Điểm khó: ${v.tension}${v.twist ? ' Twist (tung ra giữa chừng, đừng báo trước): ' + v.twist : ''}`,
        `ĐIỀU KIỆN ẨN của bạn (giữ bí mật, chỉ tiết lộ khi kết thúc): ${rp.hiddenConstraints[pick]}`,
        x.format === 'negotiation' && rp.negotiation ? `Đây là negotiation drill. Mục tiêu tối thiểu của tôi: ${rp.negotiation.target}. Giới hạn của tôi: ${rp.negotiation.walkaway}.` : '',
        `Dạng bài: ${FORMAT[x.format]}. Văn phong: ${x.register}.`,
        `Thách thức: tôi phải dùng ít nhất 2 cụm sau: ${rp.mustUse.join(', ')}. Nếu tôi quên hoặc dùng sai collocation, sửa ngay ở bước (b).`,
        `Sau mỗi lượt của tôi, phản hồi 4 bước: (a) Nghe hiểu/bắt ý, (b) Chữa lỗi trọng yếu, (c) Upgrade B2+/C1, (d) lượt thoại tiếp theo trong vai. 4-6 lượt.`,
        `Kết thúc: tiết lộ điều kiện ẩn, chấm theo tiêu chí "${rp.successCriteria}", rồi xuất STATE_LOG có USED_SCENARIOS (${lesson.code}-${VAR[pick].type}), REGISTER_FOCUS, LEXICAL_BANK_USED, COLLOCATION_ERRORS.`,
        `Mở đầu bằng câu: "${rp.opening}"`,
      ].filter(Boolean).join('\n');
    }

    function stateLog() {
      const used = [...panel.querySelectorAll('.xp-chip.on')].map((b) => b.dataset.p);
      const recs = getUsed().filter((u) => u.code === lesson.code && u.date === today());
      return [
        'STATE_LOG:', `  Ngày: ${today()}`, `  Mã phiên: ${lesson.code} – ${lesson.title}`,
        '  USED_SCENARIOS:', ...[...new Set(recs.map((r) => `    - ${r.code}-${r.type} (${r.format})`))],
        `  REGISTER_FOCUS: ${x.register}`,
        '  LEXICAL_BANK_USED:', ...(used.length ? used.map((p) => `    - "${p}"`) : ['    - (chưa đánh dấu)']),
        '  COLLOCATION_ERRORS:', ...(errs.length ? errs.map((e) => `    - ${e} [Số lần lặp: 1]`) : ['    - (không có)']),
        '  Ghi chú: [điểm làm tốt / phản xạ còn chậm]',
      ].join('\n');
    }

    function render() {
      const done = doneTypes();
      const v = pick != null ? x.variants[pick] : null;
      panel.innerHTML = `
        <div class="xp-wrap">
          <div class="content-card xp-rp-head">
            <div>
              <h3>🎤 Đóng vai — ${FORMAT[x.format]}</h3>
              <p>Bạn: <b>${esc(rp.userRole)}</b> · AI: <b>${esc(x.format === 'multiparty' && rp.aiRoles ? rp.aiRoles.map((r) => r.name).join(' + ') : rp.aiRole)}</b></p>
              <div class="xp-done">${VAR.map((m) => `<span class="${done.has(m.type) ? 'on' : ''}">${done.has(m.type) ? '✓' : '○'} ${m.label}</span>`).join('')}</div>
            </div>
            <button type="button" class="btn btn-primary xp-dice" id="xp-draw">🎲 ${v ? 'Bốc kịch bản khác' : 'Bốc kịch bản ngẫu nhiên'}</button>
          </div>
          ${!v ? `<div class="content-card xp-empty"><p>Bấm <b>🎲 Bốc kịch bản</b>: hệ thống chọn ngẫu nhiên 1 trong 3 kịch bản (ưu tiên kịch bản bạn chưa làm) và <b>giấu điều kiện ẩn</b> của AI để bạn phải xoay xở thật.</p><p>${esc(rp.brief)}</p></div>` : `
          <div class="content-card xp-pick ${VAR[pick].cls}">
            <div class="xp-var-top"><span class="xp-var-tag">${VAR[pick].label}</span><small>${VAR[pick].en}</small></div>
            <h4>${esc(v.titleVi)}</h4>
            <p>${esc(v.setting)}</p>
            <p><b>Nhiệm vụ:</b> ${esc(rp.brief)}</p>
            ${x.format === 'negotiation' && rp.negotiation ? `<p><b>🎯 Tối thiểu:</b> ${esc(rp.negotiation.target)} · <b>🛑 Giới hạn:</b> ${esc(rp.negotiation.walkaway)}</p>` : ''}
            <div class="xp-open"><span>AI mở đầu:</span> <em>“${esc(rp.opening)}”</em> <button type="button" class="btn btn-sm btn-soft" id="xp-say">🔊</button></div>
            <div class="xp-secret ${revealed ? 'show' : ''}">
              <div class="xp-secret-body">🔒 <b>Điều kiện ẩn của AI:</b> ${esc(rp.hiddenConstraints[pick])}</div>
              ${revealed ? '' : '<button type="button" class="btn btn-sm btn-soft" id="xp-reveal">👁️ Mở điều kiện ẩn (sau khi nói xong)</button>'}
            </div>
            <div class="xp-tools">
              <div class="xp-timer" id="xp-timer">${x.format === 'pitch60' ? '1:00' : '5:00'}</div>
              <button type="button" class="btn btn-soft" id="xp-start">⏱️ Bắt đầu nói</button>
              <button type="button" class="btn btn-soft" id="xp-copy">📋 Chép đề cho Claude đóng vai</button>
            </div>
            <p class="xp-hint">Muốn luyện có người phản hồi: bấm <b>Chép đề</b>, dán vào khung chat Claude (đừng đọc phần điều kiện ẩn 😉). Claude sẽ đóng vai, chữa lỗi 4 bước và xuất STATE_LOG.</p>
          </div>`}
          <div class="content-card">
            <h3>💪 Thách thức: dùng lại ≥ 2 cụm mới</h3>
            <p class="xp-hint">Bắt buộc: ${rp.mustUse.map((p) => `<b>${esc(p)}</b>`).join(', ')}. Bấm vào cụm bạn đã dùng ĐÚNG khi nói (đưa vào LEXICAL_BANK_USED).</p>
            <div class="xp-chips">${pool.map((p) => `<button type="button" class="xp-chip ${rp.mustUse.includes(p) ? 'must' : ''}" data-p="${esc(p)}">${esc(p)}</button>`).join('')}</div>
            <div class="xp-errin">
              <input type="text" id="xp-err" placeholder="Ghi lỗi collocation, vd: do a mistake → make a mistake">
              <button type="button" class="btn btn-sm btn-soft" id="xp-err-add">＋ Ghi lỗi</button>
            </div>
            <ul class="xp-errlist" id="xp-errlist">${errs.map((e) => `<li>${esc(e)}</li>`).join('')}</ul>
            <div class="xp-success"><b>Tiêu chí đạt:</b> ${esc(rp.successCriteria)}</div>
            <button type="button" class="btn btn-primary" id="xp-log">📋 Tạo STATE_LOG buổi này</button>
            <pre class="statelog-pre" id="xp-logout" hidden></pre>
          </div>
        </div>`;
      bind();
    }

    function bind() {
      const $ = (s) => panel.querySelector(s);
      $('#xp-draw').onclick = drawPick;
      if ($('#xp-say')) $('#xp-say').onclick = () => say(rp.opening);
      if ($('#xp-reveal')) $('#xp-reveal').onclick = () => { revealed = true; stopTimer(); render(); };
      if ($('#xp-start')) $('#xp-start').onclick = () => { startTimer(); say(rp.opening); };
      if ($('#xp-copy')) $('#xp-copy').onclick = async () => {
        try { await navigator.clipboard.writeText(prompt()); toast('📋 Đã chép đề — dán vào Claude để bắt đầu đóng vai.'); }
        catch (_) { toast('Trình duyệt chặn sao chép.'); }
      };
      panel.querySelectorAll('.xp-chip').forEach((b) => b.onclick = () => b.classList.toggle('on'));
      $('#xp-err-add').onclick = () => {
        const v = $('#xp-err').value.trim();
        if (!v) return;
        errs.push(v);
        $('#xp-errlist').insertAdjacentHTML('beforeend', `<li>${esc(v)}</li>`);
        $('#xp-err').value = '';
      };
      $('#xp-log').onclick = async () => {
        const out = $('#xp-logout');
        out.hidden = false;
        out.textContent = stateLog();
        try { await navigator.clipboard.writeText(out.textContent); toast('📋 Đã chép STATE_LOG.'); } catch (_) {}
      };
    }

    render();
    return { cleanup: stopTimer };
  }

  window.PS.expand = { mountScenario, mountRoleplay, getUsed };
})();
