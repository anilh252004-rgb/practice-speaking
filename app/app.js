/* ==========================================================================
   app.js — Bộ điều phối chính: tải dữ liệu, định tuyến hash, Trang chủ,
   Trang bài học 6 tab, Popup thẻ từ, công tắc tiếng Việt & chế độ Sáng/Tối.
   ========================================================================== */
(function () {
  window.PS = window.PS || {};

  const GROUPS_META = [
    { key: 'A', name: 'Micro-skills', desc: 'Kỹ năng vi mô: ngắt lời, nói giảm nói tránh, hỏi lại, sửa ý, tóm tắt' },
    { key: 'B', name: 'Đời sống', desc: 'Giao tiếp hàng ngày: xã giao, ăn uống, du lịch, nhà ở, sức khỏe, dịch vụ' },
    { key: 'C', name: 'Công sở', desc: 'Môi trường làm việc: stand-up, họp, thuyết trình, đàm phán, phỏng vấn' },
    { key: 'D', name: 'Nghe → Nói', desc: 'Kỹ thuật nghe hiểu sâu: nối âm, nuốt âm, trọng âm câu, bắt ý & diễn đạt lại' },
    { key: 'E', name: 'Mở rộng · Kịch bản biến thể', desc: '3 kịch bản mỗi chủ đề (Chuẩn · Ma sát · Bất ngờ), đóng vai có điều kiện ẩn, 5 dạng bài luân phiên, kho từ có cặp nâng cấp B1→C1' },
    { key: 'S', name: 'Sổ tay 36 tình huống', desc: 'Hội thoại 3 lượt từ sổ tay B1–B2 (đời sống & công sở), kèm bài gốc British Council để nghe giọng thật' },
  ];

  const TABS = [
    { id: 'video', label: '① Video hội thoại' },
    { id: 'cards', label: '② Thẻ từ' },
    { id: 'shadow', label: '③ Shadowing' },
    { id: 'scenario', label: '④ Tình huống' },
    { id: 'speaking', label: '⑤ Luyện nói' },
    { id: 'answers', label: '⑥ Đáp án & STATE_LOG' },
  ];

  const state = {
    lessons: [],
    lessonMap: {},
    viData: {},
    filterGroup: 'ALL',
    filterStatus: 'ALL',
    searchQuery: '',
    activeCleanup: null,
  };

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // 23 bài + "bài ảo" từ tự thêm (MY) — dùng cho thống kê và ôn thẻ
  function deckLessons() {
    return state.lessons.concat([window.PS.storage.getCustomLesson()]);
  }
  function deckViData() {
    const words = window.PS.storage.getCustomWords();
    return Object.assign({}, state.viData, { MY: { ex: words.map((w) => w.exVi || '') } });
  }
  window.PS.refreshNavBadge = () => refreshNavBadge();

  // ---------- Toast thông báo nổi ----------
  function toast(msg) {
    const root = document.getElementById('toast-root');
    if (!root) return;
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = msg;
    root.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transform = 'translateY(8px)';
      el.style.transition = 'opacity 0.25s, transform 0.25s';
      setTimeout(() => el.remove(), 260);
    }, 2800);
  }
  window.PS.toast = toast;

  // ---------- Hiệu ứng Ripple cho nút bấm ----------
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('.btn, .tab-btn');
    if (!btn) return;
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const rect = btn.getBoundingClientRect();
    const size = Math.max(rect.width, rect.height);
    const span = document.createElement('span');
    span.className = 'ripple';
    span.style.width = span.style.height = `${size}px`;
    span.style.left = `${e.clientX - rect.left - size / 2}px`;
    span.style.top = `${e.clientY - rect.top - size / 2}px`;
    btn.appendChild(span);
    setTimeout(() => span.remove(), 580);
  });

  // ---------- Công tắc tiếng Việt toàn cục & Chế độ Sáng/Tối ----------
  function applyShowVi(show) {
    document.body.classList.toggle('hide-vi', !show);
    const btn = document.getElementById('btn-toggle-vi');
    const lbl = document.getElementById('vi-toggle-label');
    if (btn) btn.setAttribute('aria-pressed', show ? 'true' : 'false');
    if (lbl) lbl.textContent = show ? 'Hiện VI' : 'Ẩn VI';
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    const ico = document.getElementById('theme-icon');
    if (ico) ico.textContent = theme === 'dark' ? '☀️' : '🌙';
  }

  function initTopbar() {
    const storage = window.PS.storage;
    applyShowVi(storage.getShowVi());
    applyTheme(storage.getTheme());

    const viBtn = document.getElementById('btn-toggle-vi');
    if (viBtn) {
      viBtn.addEventListener('click', () => {
        const next = !storage.getShowVi();
        storage.setShowVi(next);
        applyShowVi(next);
        toast(next ? '🇻🇳 Đã bật phụ đề & nghĩa tiếng Việt.' : '🇬🇧 Đã ẩn tiếng Việt để tăng tập trung.');
      });
    }

    const themeBtn = document.getElementById('btn-toggle-theme');
    if (themeBtn) {
      themeBtn.addEventListener('click', () => {
        const cur = document.documentElement.getAttribute('data-theme') || 'light';
        const next = cur === 'dark' ? 'light' : 'dark';
        storage.setTheme(next);
        applyTheme(next);
      });
    }
  }

  function refreshNavBadge() {
    const badge = document.getElementById('nav-due-badge');
    if (!badge || !state.lessons.length) return;
    const summary = window.PS.storage.getReviewSummary(deckLessons());
    if (summary.dueCount > 0) {
      badge.textContent = String(summary.dueCount);
      badge.hidden = false;
    } else {
      badge.hidden = true;
    }
  }
  window.PS.refreshNavBadge = refreshNavBadge;

  // ---------- Popup xem nhanh cụm từ (từ Script trong Video) ----------
  function openLexPopup(lesson, idx) {
    const lex = (lesson.lex || [])[idx];
    if (!lex) return;

    const storage = window.PS.storage;
    const speech = window.PS.speech;
    const cardId = storage.makeCardId(lesson.code, idx);
    const viLesson = state.viData[lesson.code];
    const viEx = (viLesson && viLesson.ex && viLesson.ex[idx]) || '';

    const modal = document.getElementById('lex-modal');
    const body = document.getElementById('lex-modal-body');

    function renderPopup() {
      const inDeck = storage.isInMyDeck(cardId);
      const st = storage.getCardState(cardId);
      const badge = storage.getCardBadge(st);

      body.innerHTML = `
        <div style="display:flex; align-items:center; gap:8px; margin-bottom:8px;">
          <span class="code-badge code-${lesson.group}">${escapeHtml(lesson.code)}</span>
          <span class="card-badge ${badge.cls}">${badge.label}</span>
        </div>
        <h3 id="lex-modal-title" style="margin:0 0 4px; font-size:1.35rem; font-weight:800;">${escapeHtml(lex.phrase)}</h3>
        <div style="font-family:var(--font-mono); color:var(--primary); font-size:0.94rem; margin-bottom:14px;">${escapeHtml(lex.ipa || '')}</div>

        <div style="margin-bottom:10px;">
          <div style="font-weight:600; margin-bottom:4px;">${escapeHtml(lex.en)}</div>
          <div class="vi-text" style="font-weight:700; color:var(--primary);">${escapeHtml(lex.vi)}</div>
        </div>

        ${lex.tone ? `<div class="fc-tone" style="margin-bottom:12px;">Sắc thái: ${escapeHtml(lex.tone)}</div>` : ''}

        <div class="fc-example-box" style="margin-bottom:16px;">
          <div class="fc-example-en">
            <span>"${escapeHtml(lex.ex)}"</span>
            <button type="button" class="btn btn-sm btn-soft" id="pop-speak-ex" title="Nghe câu ví dụ">🔊</button>
          </div>
          ${viEx ? `<div class="fc-example-vi vi-text">${escapeHtml(viEx)}</div>` : ''}
        </div>

        <div style="display:flex; flex-wrap:wrap; gap:8px;">
          <button type="button" class="btn btn-sm btn-primary" id="pop-speak-phrase">🔊 Nghe cụm từ</button>
          <button type="button" class="btn btn-sm ${inDeck ? 'btn-warning' : 'btn-outline'}" id="pop-toggle-deck">
            ${inDeck ? '⭐ Bỏ khỏi Bộ thẻ của tôi' : '☆ Thêm vào Bộ thẻ của tôi'}
          </button>
          <button type="button" class="btn btn-sm btn-danger" id="pop-mark-review">
            🤔 Thêm vào ôn tập
          </button>
        </div>
      `;

      body.querySelector('#pop-speak-phrase').addEventListener('click', () => {
        speech.speakSimple(lex.phrase.replace(/[()]/g, ''), 0.95);
      });
      body.querySelector('#pop-speak-ex').addEventListener('click', () => {
        speech.speakSimple(lex.ex, 0.95);
      });
      body.querySelector('#pop-toggle-deck').addEventListener('click', () => {
        const added = storage.toggleMyDeck(cardId);
        toast(added ? '⭐ Đã thêm vào Bộ thẻ của tôi.' : 'Đã xóa khỏi Bộ thẻ của tôi.');
        renderPopup();
      });
      body.querySelector('#pop-mark-review').addEventListener('click', () => {
        storage.markCardUnsure(cardId);
        refreshNavBadge();
        toast('🤔 Đã đưa cụm từ vào danh sách "Chưa chắc" để ôn lại!');
        renderPopup();
      });
    }

    renderPopup();
    modal.hidden = false;
  }
  window.PS.openLexPopup = openLexPopup;

  function initModalEvents() {
    const modal = document.getElementById('lex-modal');
    const closeBtn = document.getElementById('lex-modal-close');
    const close = () => { modal.hidden = true; };

    closeBtn.addEventListener('click', close);
    modal.addEventListener('click', (e) => {
      if (e.target === modal) close();
    });
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !modal.hidden) close();
    });
  }

  // ---------- Dọn dẹp module trước khi đổi trang/tab ----------
  function runCleanup() {
    if (typeof state.activeCleanup === 'function') {
      try { state.activeCleanup(); } catch (_) {}
      state.activeCleanup = null;
    }
    window.PS.speech.stop();
  }

  // ---------- TRANG CHỦ / BẢNG ĐIỀU KHIỂN ----------
  function renderHome(main) {
    const storage = window.PS.storage;
    const progressMap = storage.getProgressMap();
    const summary = storage.getReviewSummary(deckLessons());

    const total = state.lessons.length;
    let doneCount = 0;
    let doingCount = 0;
    state.lessons.forEach((l) => {
      const st = progressMap[l.code] || 'todo';
      if (st === 'done') doneCount++;
      else if (st === 'doing') doingCount++;
    });
    const pct = total ? Math.round((doneCount / total) * 100) : 0;

    main.innerHTML = `
      <div class="view-enter">
        <!-- Khu vực tổng quan tiến độ + Thẻ cần ôn hôm nay -->
        <section class="hero-grid" aria-label="Tổng quan học tập">
          <div class="hero-card hero-progress-card">
            <div class="hero-kicker">🎙️ Lộ trình Nghe – Nói B1–B2 → C1</div>
            <h1 class="hero-title">Bảng điều khiển ${state.lessons.length} bài học</h1>
            <p class="hero-desc">
              Luyện phản xạ theo quy trình 6 bước: nghe hội thoại karaoke, học thẻ từ ngắt quãng, nhại giọng Shadowing và thực hành tình huống thực tế.
            </p>
            <div class="progress-meta">
              <span>Tiến độ hoàn thành</span>
              <span>${doneCount} / ${total} bài (${pct}%)</span>
            </div>
            <div class="progress-bar-track" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100">
              <div class="progress-bar-fill" id="hero-prog-fill" style="width:${pct}%"></div>
            </div>
            <div class="hero-stats-row">
              <span class="hero-stat-pill">✅ Đã xong: <strong>${doneCount}</strong></span>
              <span class="hero-stat-pill">📖 Đang học: <strong>${doingCount}</strong></span>
              <span class="hero-stat-pill">🧠 Thuộc từ: <strong>${summary.masteredCount}/${summary.totalCards}</strong></span>
            </div>
          </div>

          <div class="hero-card review-widget">
            <div>
              <div class="review-widget-head">
                <h2>🎴 Thẻ cần ôn hôm nay</h2>
                <span style="font-size:0.78rem; color:var(--text-3); font-weight:600;">Lặp lại ngắt quãng</span>
              </div>
              <div class="review-counts">
                <div class="stat-box due">
                  <span class="num">${summary.dueCount}</span>
                  <span class="lbl">Đến hạn ôn</span>
                </div>
                <div class="stat-box unsure">
                  <span class="num">${summary.unsureCount}</span>
                  <span class="lbl">Chưa chắc 🤔</span>
                </div>
                <div class="stat-box deck">
                  <span class="num">${summary.myDeckCount}</span>
                  <span class="lbl">Bộ thẻ của tôi</span>
                </div>
              </div>
            </div>
            <div class="review-actions">
              <a href="#/review" class="btn btn-primary" style="flex:1;">🎲 Ôn ngẫu nhiên</a>
              <a href="#/review/mydeck" class="btn btn-outline">⭐ Bộ thẻ của tôi</a>
            </div>
          </div>
        </section>

        <!-- Bộ lọc nhóm & ô tìm kiếm -->
        <section class="filter-bar" aria-label="Bộ lọc bài học">
          <div class="filter-pills" id="group-filter-pills">
            <button type="button" class="filter-pill ${state.filterGroup === 'ALL' ? 'active' : ''}" data-group="ALL">Tất cả (${total})</button>
            ${GROUPS_META.map((g) => {
              const cnt = state.lessons.filter((l) => l.group === g.key).length;
              return `<button type="button" class="filter-pill ${state.filterGroup === g.key ? 'active' : ''}" data-group="${g.key}">${g.key} · ${g.name} (${cnt})</button>`;
            }).join('')}
          </div>

          <div class="search-controls">
            <div class="search-box">
              <span class="search-ico" aria-hidden="true">🔍</span>
              <input type="search" id="lesson-search" placeholder="Tìm mã bài, chủ đề, cụm từ..." value="${escapeHtml(state.searchQuery)}" aria-label="Tìm kiếm bài học">
            </div>
            <select id="status-filter" class="status-select" aria-label="Lọc theo trạng thái">
              <option value="ALL" ${state.filterStatus === 'ALL' ? 'selected' : ''}>Mọi trạng thái</option>
              <option value="todo" ${state.filterStatus === 'todo' ? 'selected' : ''}>Chưa học</option>
              <option value="doing" ${state.filterStatus === 'doing' ? 'selected' : ''}>Đang học</option>
              <option value="done" ${state.filterStatus === 'done' ? 'selected' : ''}>Đã xong</option>
            </select>
          </div>
        </section>

        <!-- Danh sách bài học theo 4 nhóm -->
        <div id="lessons-board"></div>
      </div>
    `;

    function renderBoard() {
      const board = main.querySelector('#lessons-board');
      const q = state.searchQuery.trim().toLowerCase();
      const cardsMap = storage.getCardsMap();

      const filtered = state.lessons.filter((l) => {
        if (state.filterGroup !== 'ALL' && l.group !== state.filterGroup) return false;
        const st = progressMap[l.code] || 'todo';
        if (state.filterStatus !== 'ALL' && st !== state.filterStatus) return false;
        if (!q) return true;
        const hay = [
          l.code,
          l.title,
          l.groupName,
          Object.values(l.meta || {}).join(' '),
          (l.lex || []).map((x) => `${x.phrase} ${x.vi} ${x.ex}`).join(' '),
        ].join(' ').toLowerCase();
        return hay.includes(q);
      });

      if (!filtered.length) {
        board.innerHTML = `
          <div class="empty-state">
            <p style="margin:0 0 12px;">Không tìm thấy bài học nào khớp với bộ lọc hiện tại.</p>
            <button type="button" class="btn btn-outline btn-sm" id="btn-reset-filter">Xóa bộ lọc</button>
          </div>
        `;
        const resetBtn = board.querySelector('#btn-reset-filter');
        if (resetBtn) {
          resetBtn.addEventListener('click', () => {
            state.filterGroup = 'ALL';
            state.filterStatus = 'ALL';
            state.searchQuery = '';
            renderHome(main);
          });
        }
        return;
      }

      const groupsToShow = state.filterGroup === 'ALL'
        ? GROUPS_META
        : GROUPS_META.filter((g) => g.key === state.filterGroup);

      board.innerHTML = groupsToShow.map((g) => {
        const list = filtered.filter((l) => l.group === g.key);
        if (!list.length) return '';
        return `
          <section class="group-section group-${g.key}">
            <div class="group-header">
              <div class="group-title-wrap">
                <span class="group-dot" aria-hidden="true"></span>
                <div>
                  <h2>Nhóm ${g.key} — ${g.name}</h2>
                  <div class="group-count">${g.desc}</div>
                </div>
              </div>
              <span class="group-count">${list.length} bài</span>
            </div>
            <div class="lesson-grid">
              ${list.map((l) => {
                const st = progressMap[l.code] || 'todo';
                const statusInfo = st === 'done'
                  ? { cls: 'status-done', txt: '✓ Đã xong' }
                  : st === 'doing'
                    ? { cls: 'status-doing', txt: '● Đang học' }
                    : { cls: 'status-todo', txt: 'Chưa học' };

                let masteredInLesson = 0;
                (l.lex || []).forEach((_, idx) => {
                  const cs = cardsMap[storage.makeCardId(l.code, idx)];
                  if (cs && !cs.unsure && (cs.box || 0) >= 3) masteredInLesson++;
                });

                return `
                  <a href="#/lesson/${l.code}/video" class="lesson-card" data-group="${l.group}" data-code="${l.code}">
                    <div class="lesson-card-top">
                      <span class="code-badge code-${l.group}">${escapeHtml(l.code)}</span>
                      <span class="status-badge ${statusInfo.cls}">${statusInfo.txt}</span>
                    </div>
                    <h3 class="lesson-card-title">${escapeHtml(l.title)}</h3>
                    <div class="lesson-card-foot">
                      <span>💬 ${(l.b1.lines || []).length} lượt thoại · 🎴 ${(l.lex || []).length} từ</span>
                      <span>${masteredInLesson}/${(l.lex || []).length} thuộc</span>
                    </div>
                  </a>
                `;
              }).join('')}
            </div>
          </section>
        `;
      }).join('');
    }

    renderBoard();

    main.querySelectorAll('#group-filter-pills .filter-pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.filterGroup = btn.getAttribute('data-group');
        main.querySelectorAll('#group-filter-pills .filter-pill').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        renderBoard();
      });
    });

    const searchInput = main.querySelector('#lesson-search');
    searchInput.addEventListener('input', () => {
      state.searchQuery = searchInput.value;
      renderBoard();
    });

    const statusSel = main.querySelector('#status-filter');
    statusSel.addEventListener('change', () => {
      state.filterStatus = statusSel.value;
      renderBoard();
    });
  }

  // ---------- TRANG CHI TIẾT BÀI HỌC (6 TAB) ----------
  function renderLesson(main, code, tabId) {
    const lesson = state.lessonMap[code];
    if (!lesson) {
      main.innerHTML = `
        <div class="empty-state">
          <h2>Không tìm thấy bài học "${escapeHtml(code)}"</h2>
          <a href="#/" class="btn btn-primary" style="margin-top:12px;">Về trang chủ</a>
        </div>
      `;
      return;
    }

    const storage = window.PS.storage;
    storage.markLessonVisited(lesson.code);

    const validTab = TABS.some((t) => t.id === tabId) ? tabId : 'video';
    const lessonIdx = state.lessons.findIndex((l) => l.code === lesson.code);
    const prevLesson = lessonIdx > 0 ? state.lessons[lessonIdx - 1] : null;
    const nextLesson = lessonIdx < state.lessons.length - 1 ? state.lessons[lessonIdx + 1] : null;
    const isDone = storage.getLessonStatus(lesson.code) === 'done';

    const metaHtml = Object.entries(lesson.meta || {}).map(([k, v]) => (
      `<span class="meta-chip"><strong>${escapeHtml(k)}:</strong> ${v}</span>`
    )).join('');

    const notesHtml = (lesson.notes && lesson.notes.length)
      ? `<div class="lesson-notes rich-content">${lesson.notes.join('')}</div>`
      : '';

    main.innerHTML = `
      <div class="view-enter">
        <header class="lesson-header">
          <div class="lesson-top-row">
            <div class="breadcrumb">
              <a href="#/">🏠 Bảng điều khiển</a>
              <span>/</span>
              <span>Nhóm ${escapeHtml(lesson.group)} · ${escapeHtml(lesson.groupName)}</span>
              <span>/</span>
              <strong>${escapeHtml(lesson.code)}</strong>
            </div>
            <div class="lesson-nav-btns">
              ${prevLesson ? `<a href="#/lesson/${prevLesson.code}/video" class="btn btn-sm btn-outline">← ${prevLesson.code}</a>` : ''}
              ${nextLesson ? `<a href="#/lesson/${nextLesson.code}/video" class="btn btn-sm btn-outline">${nextLesson.code} →</a>` : ''}
            </div>
          </div>

          <div class="lesson-heading-row">
            <div>
              <span class="code-badge code-${lesson.group}">${escapeHtml(lesson.code)} · ${escapeHtml(lesson.groupName)}</span>
              <h1 class="lesson-title">${escapeHtml(lesson.title)}</h1>
            </div>
            <button type="button" class="btn ${isDone ? 'btn-success' : 'btn-primary'}" id="btn-mark-done">
              ${isDone ? '✅ Đã học xong bài này' : '✓ Đánh dấu đã học xong'}
            </button>
          </div>

          ${metaHtml ? `<div class="lesson-meta-list">${metaHtml}</div>` : ''}
          ${notesHtml}
        </header>

        <!-- Thanh 6 Tab -->
        <div class="tabs-bar" role="tablist" aria-label="Các phần của phiên học">
          ${TABS.map((t) => `
            <button type="button" class="tab-btn ${t.id === validTab ? 'active' : ''}" data-tab="${t.id}" role="tab" aria-selected="${t.id === validTab}">
              ${t.label}
            </button>
          `).join('')}
        </div>

        <!-- Vùng nội dung Tab -->
        <section id="tab-content" class="tab-panel" role="tabpanel"></section>
      </div>
    `;

    // Nút Đánh dấu đã học xong + Confetti
    const doneBtn = main.querySelector('#btn-mark-done');
    doneBtn.addEventListener('click', () => {
      const currentlyDone = storage.getLessonStatus(lesson.code) === 'done';
      if (currentlyDone) {
        storage.setLessonStatus(lesson.code, 'doing');
        doneBtn.className = 'btn btn-primary';
        doneBtn.textContent = '✓ Đánh dấu đã học xong';
        toast(`Đã chuyển ${lesson.code} sang trạng thái "Đang học".`);
      } else {
        storage.setLessonStatus(lesson.code, 'done');
        doneBtn.className = 'btn btn-success';
        doneBtn.textContent = '✅ Đã học xong bài này';
        window.PS.confetti.fire(85);
        toast(`🎉 Chúc mừng! Bạn đã hoàn thành phiên ${lesson.code}!`);
      }
    });

    // Chuyển Tab cập nhật hash (hỗ trợ nút Back)
    main.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const targetTab = btn.getAttribute('data-tab');
        if (targetTab === validTab) return;
        window.location.hash = `#/lesson/${lesson.code}/${targetTab}`;
      });
    });

    renderLessonTab(main.querySelector('#tab-content'), lesson, validTab);
  }

  function renderLessonTab(panel, lesson, tabId) {
    const viLesson = state.viData[lesson.code] || null;

    if (tabId === 'video') {
      const ctrl = window.PS.video.mount(panel, lesson, viLesson);
      state.activeCleanup = ctrl.cleanup;
      return;
    }

    if (tabId === 'cards') {
      if (lesson.group === 'P' && !(lesson.lex || []).length) {
        panel.innerHTML = '<div class="content-card"><h3>🎴 Bài này chưa có thẻ từ</h3><p>Ở tab Video, bôi đen từ hoặc cụm bạn muốn học trong lời thoại rồi bấm “Thêm vào thẻ của tôi”.</p></div>';
        return;
      }
      const ctrl = window.PS.flashcards.mountLessonCards(panel, lesson, viLesson);
      state.activeCleanup = ctrl.cleanup;
      return;
    }

    if (tabId === 'shadow') {
      const ctrl = window.PS.shadowing.mount(panel, lesson);
      state.activeCleanup = ctrl.cleanup;
      return;
    }

    if (lesson.expand && (tabId === 'scenario' || tabId === 'speaking')) {
      const ctrl = tabId === 'scenario'
        ? window.PS.expand.mountScenario(panel, lesson)
        : window.PS.expand.mountRoleplay(panel, lesson);
      state.activeCleanup = ctrl.cleanup;
      return;
    }

    if (tabId === 'scenario') {
      panel.innerHTML = `
        <div class="content-card">
          <h3>🎭 Block 4 — Tình huống giả định (Scenario)</h3>
          <div class="rich-content">${lesson.b4 || '<p>Chưa có nội dung tình huống.</p>'}</div>
        </div>
      `;
      return;
    }

    if (tabId === 'speaking') {
      panel.innerHTML = `
        <div class="content-card">
          <h3>🎤 Block 5 — Luyện nói &amp; Phản hồi 4 bước (Live AI Speaking Loop)</h3>
          <div class="rich-content">${lesson.b5 || '<p>Chưa có nội dung luyện nói.</p>'}</div>
        </div>
      `;
      return;
    }

    if (tabId === 'answers') {
      panel.innerHTML = `
        <div style="display:flex; flex-direction:column; gap:16px;">
          <details class="collapsible-card" open>
            <summary>✅ Đáp án &amp; Giải mã bẫy nghe (Block 1)</summary>
            <div class="collapsible-body rich-content">${lesson.answers || '<p>Chưa có đáp án.</p>'}</div>
          </details>

          <div class="content-card">
            <div style="display:flex; align-items:center; justify-content:space-between; gap:10px; margin-bottom:10px;">
              <h3 style="margin:0;">📋 STATE_LOG mẫu cho phiên ${escapeHtml(lesson.code)}</h3>
              <button type="button" class="btn btn-sm btn-soft" id="btn-copy-statelog">📋 Sao chép</button>
            </div>
            <pre class="statelog-pre" id="statelog-text">${escapeHtml(lesson.statelog || '')}</pre>
          </div>

          ${lesson.links ? `
            <div class="content-card">
              <h3>🌐 Link luyện nghe thêm</h3>
              <div class="rich-content">${lesson.links}</div>
            </div>
          ` : ''}
        </div>
      `;

      const copyBtn = panel.querySelector('#btn-copy-statelog');
      if (copyBtn) {
        copyBtn.addEventListener('click', async () => {
          const text = lesson.statelog || '';
          try {
            await navigator.clipboard.writeText(text);
            toast('📋 Đã sao chép STATE_LOG vào bộ nhớ tạm!');
          } catch (_) {
            toast('Không thể tự sao chép — bạn có thể bôi đen khung đen và bấm Ctrl+C.');
          }
        });
      }
    }
  }

  // ---------- Định tuyến Hash (#/, #/lesson/C01/video, #/review) ----------
  function updateActiveNav(routeName) {
    document.querySelectorAll('.nav-pill[data-nav]').forEach((el) => {
      el.classList.toggle('active', el.getAttribute('data-nav') === routeName);
    });
  }

  function route() {
    runCleanup();
    const main = document.getElementById('app-main');
    const rawHash = (window.location.hash || '#/').replace(/^#/, '');
    const parts = rawHash.split('/').filter(Boolean);

    if (parts[0] === 'lesson' && parts[1]) {
      updateActiveNav('home');
      renderLesson(main, parts[1].toUpperCase(), parts[2] || 'video');
    } else if (parts[0] === 'review') {
      updateActiveNav('review');
      const ctrl = window.PS.flashcards.mountGlobalReview(main, deckLessons(), deckViData(), parts[1] || 'today');
      state.activeCleanup = ctrl.cleanup;
    } else if (parts[0] === 'yt') {
      updateActiveNav('yt');
      if (parts[1]) window.PS.youtube.renderLesson(main, parts[1]);
      else window.PS.youtube.renderList(main);
      state.activeCleanup = window.PS.youtube.cleanup;
    } else if (parts[0] === 'lib') {
      updateActiveNav('lib');
      window.PS.library.render(main);
    } else if (parts[0] === 'topics') {
      updateActiveNav('topics');
      window.PS.vocab.renderTopics(main, parts[1] || null);
    } else if (parts[0] === 'mywords') {
      updateActiveNav('mywords');
      window.PS.selection.renderMyWords(main);
    } else {
      updateActiveNav('home');
      renderHome(main);
    }

    refreshNavBadge();
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  // Bài từ tài liệu riêng (nhóm P, chỉ có trong trình duyệt này)
  function mergePrivate() {
    const priv = window.PS.library.buildLessons();
    Object.keys(state.lessonMap).filter((c) => state.lessonMap[c].group === 'P').forEach((c) => { delete state.lessonMap[c]; });
    state.lessons = state.lessons.filter((l) => l.group !== 'P').concat(priv.lessons);
    priv.lessons.forEach((l) => { state.lessonMap[l.code] = l; });
    Object.assign(state.viData, priv.vi);
    window.PS.app.lessons = state.lessons;
    const at = GROUPS_META.findIndex((g) => g.key === 'P');
    if (at >= 0) GROUPS_META.splice(at, 1);
    if (priv.lessons.length) GROUPS_META.push({ key: 'P', name: 'Tài liệu riêng', desc: 'Bài tạo từ file của bạn, chỉ lưu trong trình duyệt này' });
    else if (state.filterGroup === 'P') state.filterGroup = 'ALL';
  }

  // ---------- Khởi chạy ứng dụng ----------
  async function boot() {
    initTopbar();
    initModalEvents();

    const main = document.getElementById('app-main');
    try {
      const lessonsRes = await fetch('./data/lessons.json', { cache: 'no-cache' });
      if (!lessonsRes.ok) {
        throw new Error(`Không tải được lessons.json (HTTP ${lessonsRes.status})`);
      }
      state.lessons = await lessonsRes.json();
      // Sổ tay 36 tình huống (S01..S36) + từ vựng theo chủ đề
      const [stRes] = await Promise.all([
        fetch('./data/sotay.json', { cache: 'no-cache' }).catch(() => null),
        window.PS.vocab ? window.PS.vocab.load() : null,
      ]);
      const exRes = await fetch('./data/expand.json', { cache: 'no-cache' }).catch(() => null);
      if (exRes && exRes.ok) state.lessons = state.lessons.concat(await exRes.json());
      if (stRes && stRes.ok) state.lessons = state.lessons.concat(await stRes.json());
      state.lessons.forEach((l) => {
        state.lessonMap[l.code.toUpperCase()] = l;
      });
      window.PS.app = { lessons: state.lessons, mergePrivate };
    } catch (err) {
      main.innerHTML = `
        <div class="empty-state">
          <h2>Không thể tải dữ liệu bài học</h2>
          <p style="color:var(--text-3);">${escapeHtml(err.message || err)}</p>
          <p style="font-size:0.86rem;">Hãy mở ứng dụng qua máy chủ web (ví dụ GitHub Pages hoặc <code>python -m http.server</code>).</p>
        </div>
      `;
      return;
    }

    // Tải vi.json song song nếu có; nếu thiếu file hoặc lỗi thì bỏ qua hoàn toàn
    try {
      const viRes = await fetch('./data/vi.json', { cache: 'no-cache' });
      if (viRes.ok) {
        const parsed = await viRes.json();
        if (parsed && typeof parsed === 'object') {
          state.viData = parsed;
        }
      }
      const stVi = await fetch('./data/sotay_vi.json', { cache: 'no-cache' });
      if (stVi.ok) Object.assign(state.viData, await stVi.json());
      const exVi = await fetch('./data/expand_vi.json', { cache: 'no-cache' }).catch(() => null);
      if (exVi && exVi.ok) Object.assign(state.viData, await exVi.json());
    } catch (_) {
      state.viData = {};
    }

    mergePrivate();
    window.addEventListener('hashchange', route);
    route();
  }

  document.addEventListener('DOMContentLoaded', boot);
})();
