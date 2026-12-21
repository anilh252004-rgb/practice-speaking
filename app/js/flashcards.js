/* ==========================================================================
   flashcards.js — Thẻ từ 3D + Lặp lại ngắt quãng + Chế độ Ôn ngẫu nhiên
   - 3 nút: Chưa chắc (box 0, gắn cờ unsure, chèn lại NGẪU NHIÊN sau 3–6 thẻ)
            Tạm nhớ (giữ box, hẹn +1 ngày)
            Nhớ rồi (tăng box 1->3->7->14->30 ngày; bỏ cờ unsure sau 2 lần liên tiếp)
   - Phím tắt: Space lật thẻ, 1/2/3 chấm thẻ, ←/→ chuyển thẻ
   - Lưới xem nhanh tất cả thẻ của bài + Bộ thẻ của tôi
   ========================================================================== */
(function () {
  window.PS = window.PS || {};

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function randomInt(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
  }

  /**
   * Tạo trình điều khiển bộ thẻ 3D dùng chung cho cả Tab 2 bài học và Trang Ôn ngẫu nhiên.
   */
  function createDeckController(opts) {
    const {
      deckRoot,
      items, // [{ id, code, group, lessonTitle, idx, lex, viEx }]
      showLessonTag,
      onStateChanged,
    } = opts;

    const storage = window.PS.storage;
    const speech = window.PS.speech;

    let queue = items.map((it) => ({ ...it }));
    let pointer = 0;
    let flipped = false;
    let stats = { good: 0, hard: 0, unsure: 0 };
    let sessionDone = false;

    function getCurrent() {
      return queue[pointer] || null;
    }

    function renderDeck() {
      if (sessionDone || !queue.length) {
        const totalDone = stats.good + stats.hard + stats.unsure;
        deckRoot.innerHTML = `
          <div class="content-card" style="text-align:center; padding:36px 24px;">
            <div style="font-size:2.4rem; margin-bottom:8px;">🎉</div>
            <h3 style="justify-content:center; font-size:1.3rem;">Hoàn thành phiên ôn thẻ!</h3>
            <p style="color:var(--text-2); margin:8px 0 18px;">
              Bạn vừa luyện xong <strong>${totalDone}</strong> lượt thẻ
              (✅ Nhớ rồi: <strong>${stats.good}</strong> · 🟡 Tạm nhớ: <strong>${stats.hard}</strong> · 🤔 Chưa chắc: <strong>${stats.unsure}</strong>).
            </p>
            <div style="display:flex; justify-content:center; gap:10px; flex-wrap:wrap;">
              <button type="button" class="btn btn-primary" id="fc-restart">🔄 Ôn lại bộ này</button>
              <a href="#/" class="btn btn-outline">🏠 Về bảng điều khiển</a>
            </div>
          </div>
        `;
        const restartBtn = deckRoot.querySelector('#fc-restart');
        if (restartBtn) {
          restartBtn.addEventListener('click', () => {
            queue = items.map((it) => ({ ...it }));
            pointer = 0;
            flipped = false;
            stats = { good: 0, hard: 0, unsure: 0 };
            sessionDone = false;
            renderDeck();
          });
        }
        return;
      }

      const cur = getCurrent();
      const cardState = storage.getCardState(cur.id);
      const badge = storage.getCardBadge(cardState);
      const inMyDeck = storage.isInMyDeck(cur.id);
      const remaining = queue.length - pointer;

      deckRoot.innerHTML = `
        <div class="fc-wrap">
          <div class="fc-topbar">
            <div class="fc-progress-text">
              Thẻ <strong>${pointer + 1} / ${queue.length}</strong>
              <span style="color:var(--text-3); font-weight:500;">(còn ${remaining} lượt trong phiên)</span>
            </div>
            <div style="display:flex; gap:8px; align-items:center;">
              ${showLessonTag ? (cur.code === 'MY' ? `<a href="#/mywords" class="code-badge code-M">📒 Từ của tôi</a>` : `<a href="#/lesson/${cur.code}/cards" class="code-badge code-${cur.group}">${escapeHtml(cur.code)}</a>`) : ''}
              <span class="card-badge ${badge.cls}">${badge.label}${cardState.unsure && cardState.okStreak === 1 ? ' (1/2 ✅)' : ''}</span>
            </div>
          </div>

          <div class="fc-scene">
            <div class="fc-card ${flipped ? 'flipped' : ''}" id="fc-card" tabindex="0" role="button" aria-label="Nhấn để lật thẻ từ">
              <!-- Mặt trước -->
              <div class="fc-face fc-front">
                <div class="fc-face-head">
                  <span style="font-size:0.78rem; color:var(--text-3); font-weight:700;">MẶT TRƯỚC</span>
                  <button type="button" class="btn btn-sm btn-soft" id="fc-bookmark" title="${inMyDeck ? 'Xóa khỏi Bộ thẻ của tôi' : 'Thêm vào Bộ thẻ của tôi'}">
                    ${inMyDeck ? '⭐ Đã lưu' : '☆ Lưu thẻ'}
                  </button>
                </div>

                <div class="fc-front-center">
                  <h2 class="fc-phrase">${escapeHtml(cur.lex.phrase)}</h2>
                  <div class="fc-ipa">${escapeHtml(cur.lex.ipa || '')}</div>
                  <button type="button" class="btn btn-primary btn-pill btn-sm" id="fc-speak-phrase">
                    🔊 Nghe phát âm
                  </button>
                </div>

                <div class="fc-flip-hint">Nhấn vào thẻ hoặc phím <span class="kbd">Space</span> để lật xem nghĩa &amp; ví dụ</div>
              </div>

              <!-- Mặt sau -->
              <div class="fc-face fc-back">
                <div class="fc-face-head">
                  <span style="font-size:0.78rem; color:var(--text-3); font-weight:700;">MẶT SAU · ${escapeHtml(cur.lex.phrase)}</span>
                  <button type="button" class="btn btn-sm btn-soft" id="fc-bookmark-back">
                    ${inMyDeck ? '⭐ Đã lưu' : '☆ Lưu thẻ'}
                  </button>
                </div>

                <div class="fc-back-body">
                  <div class="fc-def-en">${escapeHtml(cur.lex.en)}</div>
                  <div class="fc-def-vi vi-text">${escapeHtml(cur.lex.vi)}</div>
                  ${cur.lex.tone ? `<span class="fc-tone">Sắc thái: ${escapeHtml(cur.lex.tone)}</span>` : ''}
                  <div class="fc-example-box">
                    <div class="fc-example-en">
                      <span>"${escapeHtml(cur.lex.ex)}"</span>
                      <button type="button" class="btn btn-sm btn-soft" id="fc-speak-ex" title="Nghe câu ví dụ" style="flex-shrink:0;">🔊</button>
                    </div>
                    ${cur.viEx ? `<div class="fc-example-vi vi-text">${escapeHtml(cur.viEx)}</div>` : ''}
                  </div>
                </div>

                <div class="fc-flip-hint">Đánh giá mức độ nhớ bên dưới (<span class="kbd">1</span> · <span class="kbd">2</span> · <span class="kbd">3</span>)</div>
              </div>
            </div>
          </div>

          <!-- 3 nút đánh giá -->
          <div class="fc-rate-row">
            <button type="button" class="rate-btn rate-unsure" data-rate="unsure">
              <span>Chưa chắc 🤔</span>
              <span class="rate-sub">Phím 1 · Quay lại sớm</span>
            </button>
            <button type="button" class="rate-btn rate-hard" data-rate="hard">
              <span>Tạm nhớ</span>
              <span class="rate-sub">Phím 2 · Ôn lại ngày mai</span>
            </button>
            <button type="button" class="rate-btn rate-good" data-rate="good">
              <span>Nhớ rồi ✅</span>
              <span class="rate-sub">Phím 3 · Tăng mốc ôn</span>
            </button>
          </div>

          <div class="fc-nav-row">
            <button type="button" class="btn btn-sm btn-outline" id="fc-prev" ${pointer === 0 ? 'disabled style="opacity:0.45;"' : ''}>← Thẻ trước</button>
            <span>Phím tắt: <span class="kbd">Space</span> lật · <span class="kbd">1/2/3</span> chọn · <span class="kbd">←/→</span> chuyển</span>
            <button type="button" class="btn btn-sm btn-outline" id="fc-next" ${pointer >= queue.length - 1 ? 'disabled style="opacity:0.45;"' : ''}>Thẻ sau →</button>
          </div>
        </div>
      `;

      bindDeckEvents();
    }

    function flipCard() {
      flipped = !flipped;
      const cardEl = deckRoot.querySelector('#fc-card');
      if (cardEl) cardEl.classList.toggle('flipped', flipped);
    }

    function handleRate(rating) {
      const cur = getCurrent();
      if (!cur) return;

      const updated = storage.rateCard(cur.id, rating);
      stats[rating] = (stats[rating] || 0) + 1;

      if (rating === 'unsure') {
        // Chèn lại thẻ vào vị trí NGẪU NHIÊN trong 3–6 thẻ tới của phiên hiện tại
        const remainingAfter = queue.length - 1 - pointer;
        const offset = remainingAfter >= 3
          ? Math.min(remainingAfter, randomInt(3, 6))
          : remainingAfter;
        const insertAt = pointer + 1 + offset;
        queue.splice(insertAt, 0, { ...cur, reinserted: true });

        const stepsAhead = insertAt - pointer;
        window.PS.toast(`🤔 Đã đánh dấu "Chưa chắc" — thẻ sẽ xuất hiện lại sau ${stepsAhead} lượt nữa!`);
      } else if (rating === 'good') {
        if (updated.unsure) {
          window.PS.toast('✅ Tốt lắm! Nhớ thêm 1 lần nữa để gỡ cờ "Chưa chắc".');
        } else {
          const days = storage.BOX_DAYS[updated.box] || 1;
          window.PS.toast(`✅ Đã thuộc! Hẹn ôn lại sau ${days} ngày.`);
        }
      } else {
        window.PS.toast('🟡 Đã lưu "Tạm nhớ" — hẹn ôn lại sau 1 ngày.');
      }

      if (onStateChanged) onStateChanged();

      flipped = false;
      if (pointer + 1 < queue.length) {
        pointer++;
        renderDeck();
      } else {
        sessionDone = true;
        renderDeck();
        window.PS.confetti.fire(65);
      }
    }

    function jumpToCardId(cardId) {
      sessionDone = false;
      const found = queue.findIndex((it) => it.id === cardId);
      if (found >= 0) {
        pointer = found;
        flipped = false;
        renderDeck();
        deckRoot.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }

    function bindDeckEvents() {
      const cur = getCurrent();
      if (!cur) return;

      const cardEl = deckRoot.querySelector('#fc-card');
      cardEl.addEventListener('click', (e) => {
        if (e.target.closest('button')) return;
        flipCard();
      });

      const speakPhrase = deckRoot.querySelector('#fc-speak-phrase');
      if (speakPhrase) {
        speakPhrase.addEventListener('click', (e) => {
          e.stopPropagation();
          const cleanPhrase = cur.lex.phrase.replace(/[()]/g, '');
          speech.speakSimple(cleanPhrase, 0.95);
        });
      }

      const speakEx = deckRoot.querySelector('#fc-speak-ex');
      if (speakEx) {
        speakEx.addEventListener('click', (e) => {
          e.stopPropagation();
          speech.speakSimple(cur.lex.ex, 0.95);
        });
      }

      ['#fc-bookmark', '#fc-bookmark-back'].forEach((sel) => {
        const btn = deckRoot.querySelector(sel);
        if (btn) {
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const added = storage.toggleMyDeck(cur.id);
            window.PS.toast(added ? '⭐ Đã thêm vào Bộ thẻ của tôi.' : 'Đã xóa khỏi Bộ thẻ của tôi.');
            if (onStateChanged) onStateChanged();
            renderDeck();
          });
        }
      });

      deckRoot.querySelectorAll('[data-rate]').forEach((btn) => {
        btn.addEventListener('click', () => {
          handleRate(btn.getAttribute('data-rate'));
        });
      });

      const prevBtn = deckRoot.querySelector('#fc-prev');
      const nextBtn = deckRoot.querySelector('#fc-next');
      if (prevBtn) {
        prevBtn.addEventListener('click', () => {
          if (pointer > 0) {
            pointer--;
            flipped = false;
            renderDeck();
          }
        });
      }
      if (nextBtn) {
        nextBtn.addEventListener('click', () => {
          if (pointer < queue.length - 1) {
            pointer++;
            flipped = false;
            renderDeck();
          }
        });
      }
    }

    // Phím tắt toàn cục khi đang xem thẻ từ
    function onKeyDown(e) {
      if (sessionDone || !queue.length) return;
      const tag = (e.target && e.target.tagName) || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      // Không chặn nếu popup đang mở
      const modal = document.getElementById('lex-modal');
      if (modal && !modal.hidden) return;

      if (e.code === 'Space') {
        e.preventDefault();
        flipCard();
      } else if (e.key === '1') {
        e.preventDefault();
        handleRate('unsure');
      } else if (e.key === '2') {
        e.preventDefault();
        handleRate('hard');
      } else if (e.key === '3') {
        e.preventDefault();
        handleRate('good');
      } else if (e.key === 'ArrowLeft' && pointer > 0) {
        e.preventDefault();
        pointer--;
        flipped = false;
        renderDeck();
      } else if (e.key === 'ArrowRight' && pointer < queue.length - 1) {
        e.preventDefault();
        pointer++;
        flipped = false;
        renderDeck();
      }
    }

    window.addEventListener('keydown', onKeyDown);
    renderDeck();

    return {
      jumpToCardId,
      getQueueLength: () => queue.length,
      cleanup: () => {
        window.removeEventListener('keydown', onKeyDown);
        speech.stop();
      },
    };
  }

  // ---------- Tab 2 trong trang bài học ----------
  function mountLessonCards(container, lesson, viLesson) {
    const storage = window.PS.storage;
    const speech = window.PS.speech;
    const exVi = (viLesson && viLesson.ex) || [];

    const items = (lesson.lex || []).map((lex, idx) => ({
      id: storage.makeCardId(lesson.code, idx),
      code: lesson.code,
      group: lesson.group,
      lessonTitle: lesson.title,
      idx,
      lex,
      viEx: exVi[idx] || '',
    }));

    container.innerHTML = `
      <div id="fc-deck-root"></div>

      <div class="content-card" style="margin-bottom:18px;">
        <h3>🗂️ Tất cả ${items.length} cụm từ trong phiên ${escapeHtml(lesson.code)}</h3>
        <div class="lex-grid" id="lex-overview-grid"></div>
      </div>

      ${lesson.mistakes ? `
        <details class="collapsible-card" style="margin-bottom:14px;" open>
          <summary>⚠️ Lỗi người Việt hay mắc (Block 2)</summary>
          <div class="collapsible-body rich-content">${lesson.mistakes}</div>
        </details>
      ` : ''}

      ${lesson.lexInfo ? `
        <details class="collapsible-card">
          <summary>📚 Bảng tổng hợp từ vựng &amp; Nguồn chuẩn IPA</summary>
          <div class="collapsible-body rich-content">${lesson.lexInfo}</div>
        </details>
      ` : ''}
    `;

    const deckRoot = container.querySelector('#fc-deck-root');
    const gridRoot = container.querySelector('#lex-overview-grid');

    function renderGrid() {
      gridRoot.innerHTML = items.map((it) => {
        const st = storage.getCardState(it.id);
        const badge = storage.getCardBadge(st);
        const inDeck = storage.isInMyDeck(it.id);
        return `
          <div class="lex-mini-card" data-jump-card="${it.id}">
            <div class="lex-mini-head">
              <span class="lex-mini-phrase">${escapeHtml(it.lex.phrase)}</span>
              <span class="card-badge ${badge.cls}">${badge.label}</span>
            </div>
            <div class="lex-mini-ipa">${escapeHtml(it.lex.ipa || '')}</div>
            <div class="lex-mini-vi vi-text">${escapeHtml(it.lex.vi)}</div>
            <div style="display:flex; justify-content:space-between; align-items:center; margin-top:auto; padding-top:6px;">
              <button type="button" class="btn btn-sm btn-soft" data-mini-speak="${it.idx}">🔊 Nghe</button>
              <button type="button" class="btn btn-sm btn-outline" data-mini-deck="${it.id}">${inDeck ? '⭐ Đã lưu' : '☆ Lưu'}</button>
            </div>
          </div>
        `;
      }).join('');
    }

    const controller = createDeckController({
      deckRoot,
      items,
      showLessonTag: false,
      onStateChanged: () => {
        renderGrid();
        if (window.PS.refreshNavBadge) window.PS.refreshNavBadge();
      },
    });

    renderGrid();

    gridRoot.addEventListener('click', (e) => {
      const speakBtn = e.target.closest('[data-mini-speak]');
      if (speakBtn) {
        e.stopPropagation();
        const idx = Number(speakBtn.getAttribute('data-mini-speak'));
        const phrase = (items[idx] && items[idx].lex.phrase || '').replace(/[()]/g, '');
        speech.speakSimple(phrase, 0.95);
        return;
      }
      const deckBtn = e.target.closest('[data-mini-deck]');
      if (deckBtn) {
        e.stopPropagation();
        const id = deckBtn.getAttribute('data-mini-deck');
        const added = storage.toggleMyDeck(id);
        window.PS.toast(added ? '⭐ Đã thêm vào Bộ thẻ của tôi.' : 'Đã xóa khỏi Bộ thẻ của tôi.');
        renderGrid();
        return;
      }
      const card = e.target.closest('[data-jump-card]');
      if (card) {
        controller.jumpToCardId(card.getAttribute('data-jump-card'));
      }
    });

    return {
      cleanup: () => controller.cleanup(),
    };
  }

  // ---------- Trang Ôn ngẫu nhiên tổng hợp (#/review) ----------
  function mountGlobalReview(container, lessons, viData, initialMode) {
    const storage = window.PS.storage;
    let mode = initialMode || 'today'; // 'today' | 'unsure' | 'mydeck' | 'all'
    let activeController = null;

    function buildItems(selectedMode) {
      const raw = storage.buildReviewQueue(lessons, selectedMode);
      return raw.map((it) => {
        const viLesson = viData && viData[it.code];
        const viEx = (viLesson && viLesson.ex && viLesson.ex[it.idx]) || '';
        return { ...it, viEx };
      });
    }

    function render() {
      if (activeController) {
        activeController.cleanup();
        activeController = null;
      }

      const summary = storage.getReviewSummary(lessons);
      const items = buildItems(mode);

      container.innerHTML = `
        <div class="view-enter">
          <div class="lesson-header" style="margin-bottom:18px;">
            <div class="lesson-top-row">
              <div class="breadcrumb">
                <a href="#/">🏠 Bảng điều khiển</a>
                <span>/</span>
                <strong>Ôn thẻ ngẫu nhiên</strong>
              </div>
              <button type="button" class="btn btn-sm btn-soft" id="btn-reshuffle">🎲 Xáo trộn lại</button>
            </div>
            <h1 class="lesson-title" style="margin-bottom:6px;">🎴 Ôn tập thẻ từ thông minh</h1>
            <p style="margin:0 0 14px; color:var(--text-2); font-size:0.9rem;">
              Các thẻ đánh dấu <strong>Chưa chắc 🤔</strong> được ưu tiên xuất hiện sớm hơn và chỉ gỡ cờ sau <strong>2 lần liên tiếp</strong> chọn "Nhớ rồi ✅".
            </p>
            <div class="filter-pills">
              <button type="button" class="filter-pill ${mode === 'today' ? 'active' : ''}" data-rmode="today">
                📅 Cần ôn hôm nay (${summary.dueCount})
              </button>
              <button type="button" class="filter-pill ${mode === 'unsure' ? 'active' : ''}" data-rmode="unsure">
                🤔 Chưa chắc (${summary.unsureCount})
              </button>
              <button type="button" class="filter-pill ${mode === 'mydeck' ? 'active' : ''}" data-rmode="mydeck">
                ⭐ Bộ thẻ của tôi (${summary.myDeckCount})
              </button>
              <button type="button" class="filter-pill ${mode === 'all' ? 'active' : ''}" data-rmode="all">
                🎲 Ngẫu nhiên 20 thẻ (${summary.totalCards})
              </button>
            </div>
          </div>

          <div id="global-fc-root"></div>
        </div>
      `;

      container.querySelectorAll('[data-rmode]').forEach((btn) => {
        btn.addEventListener('click', () => {
          mode = btn.getAttribute('data-rmode');
          render();
        });
      });

      const reshuffleBtn = container.querySelector('#btn-reshuffle');
      if (reshuffleBtn) {
        reshuffleBtn.addEventListener('click', () => {
          render();
          window.PS.toast('🎲 Đã xáo trộn ngẫu nhiên thứ tự thẻ!');
        });
      }

      const root = container.querySelector('#global-fc-root');
      if (!items.length) {
        const msgMap = {
          today: 'Hiện chưa có thẻ nào đến hạn ôn hôm nay. Bạn có thể học bài mới hoặc luyện 20 thẻ ngẫu nhiên ngay!',
          unsure: 'Tuyệt vời! Bạn không còn thẻ nào bị gắn cờ "Chưa chắc".',
          mydeck: 'Bộ thẻ của tôi đang trống. Hãy bấm nút ☆ Lưu trên thẻ từ hoặc từ cụm từ gạch chân trong Script.',
          all: 'Chưa có dữ liệu thẻ từ.',
        };
        root.innerHTML = `
          <div class="empty-state">
            <div style="font-size:2.2rem; margin-bottom:8px;">✨</div>
            <p style="margin:0 0 16px; font-size:0.96rem;">${msgMap[mode]}</p>
            <div style="display:flex; justify-content:center; gap:10px; flex-wrap:wrap;">
              ${mode !== 'all' ? `<button type="button" class="btn btn-primary" id="btn-try-random">🎲 Luyện 20 thẻ ngẫu nhiên ngay</button>` : ''}
              <a href="#/" class="btn btn-outline">🏠 Quay lại danh sách bài học</a>
            </div>
          </div>
        `;
        const tryBtn = root.querySelector('#btn-try-random');
        if (tryBtn) {
          tryBtn.addEventListener('click', () => {
            mode = 'all';
            render();
          });
        }
        return;
      }

      activeController = createDeckController({
        deckRoot: root,
        items,
        showLessonTag: true,
        onStateChanged: () => {
          if (window.PS.refreshNavBadge) window.PS.refreshNavBadge();
        },
      });
    }

    render();

    return {
      cleanup: () => {
        if (activeController) activeController.cleanup();
      },
    };
  }

  window.PS.flashcards = {
    mountLessonCards,
    mountGlobalReview,
  };
})();
