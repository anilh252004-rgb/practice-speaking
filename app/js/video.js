/* ==========================================================================
   video.js — Trình phát "Video" hội thoại tự dựng (Tab 1)
   - Hỗ trợ hội thoại chính (b1) và hội thoại mẫu (b3)
   - Sân khấu 16:9 với avatar nhân vật phát sáng + sóng âm equalizer CSS
   - Phụ đề karaoke theo sự kiện boundary (fallback tô cả câu) + phụ đề tiếng Việt
   - Điều khiển: Play/Pause, trước/sau, phát lại, lặp 1 câu, tốc độ, Nghe mù,
     toàn màn hình, thanh tiến trình theo lượt thoại
   - Script tương tác: tô sáng & tự cuộn, bấm để nhảy, gạch chân cụm từ lex -> popup
   ========================================================================== */
(function () {
  window.PS = window.PS || {};

  const AVATAR_GRADIENTS = [
    'linear-gradient(135deg, #3b82f6, #6366f1)',
    'linear-gradient(135deg, #10b981, #0d9488)',
    'linear-gradient(135deg, #f59e0b, #ea580c)',
    'linear-gradient(135deg, #ec4899, #8b5cf6)',
  ];

  const DOT_COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ec4899'];

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function escapeRegex(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function getInitials(name) {
    const parts = String(name || '?').trim().split(/\s+/);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  // Tạo regex khớp cụm từ lex linh hoạt (xử lý (optional), someone/something, biến thể chia động từ cơ bản)
  function buildLexMatchers(lexList) {
    const matchers = [];
    (lexList || []).forEach((item, idx) => {
      const raw = (item.phrase || '').trim();
      if (!raw) return;

      // Tạo các biến thể: bỏ ngoặc đơn giữ nội dung, và bỏ hẳn phần trong ngoặc đơn
      const variants = new Set();
      const withoutParens = raw.replace(/[()]/g, '').replace(/\s+/g, ' ').trim();
      const strippedParens = raw.replace(/\([^)]*\)/g, '').replace(/\s+/g, ' ').trim();
      if (withoutParens) variants.add(withoutParens);
      if (strippedParens && strippedParens.length >= 4) variants.add(strippedParens);

      // Tách nếu có dấu "/" như "on track / behind schedule"
      Array.from(variants).forEach((v) => {
        if (v.includes(' / ')) {
          v.split(' / ').forEach((p) => {
            if (p.trim().length >= 3) variants.add(p.trim());
          });
        }
      });

      variants.forEach((variant) => {
        // Bỏ mạo từ mở đầu tùy chọn (a / an / the)
        const cleanV = variant.replace(/^(a|an|the)\s+/i, '');
        const tokens = cleanV.split(/\s+/).filter(Boolean);
        if (!tokens.length) return;

        const patternParts = tokens.map((tok, tIdx) => {
          const low = tok.toLowerCase();
          if (low === 'someone' || low === 'sb' || low === 'something' || low === 'sth') {
            return "(?:[A-Za-z0-9'-]+(?:\\s+[A-Za-z0-9'-]+){0,2})";
          }
          if (low === "someone's") {
            return "(?:[A-Za-z0-9'-]+(?:'s)?)";
          }
          const esc = escapeRegex(tok);
          // Cho phép biến thể chia động từ/số nhiều đơn giản ở từ nội dung đầu tiên
          if (tIdx === 0 && /^[a-z]{4,}$/i.test(tok)) {
            if (tok.endsWith('e')) {
              return `(?:${escapeRegex(tok.slice(0, -1))}(?:e|es|ed|ing))`;
            }
            return `(?:${esc}(?:s|es|ed|ing|d)?)`;
          }
          return esc;
        });

        try {
          const re = new RegExp(`\\b${patternParts.join('\\s+')}\\b`, 'gi');
          matchers.push({ idx, re, len: cleanV.length });
        } catch (_) {}
      });
    });

    // Ưu tiên cụm dài hơn để không cắt nhầm cụm ngắn bên trong
    return matchers.sort((a, b) => b.len - a.len);
  }

  // Gạch chân các cụm từ có trong lex trong văn bản script
  function highlightLexInText(text, matchers) {
    if (!matchers.length) return escapeHtml(text);

    const hits = [];
    matchers.forEach(({ idx, re }) => {
      re.lastIndex = 0;
      let m;
      while ((m = re.exec(text)) !== null) {
        if (!m[0]) break;
        hits.push({ start: m.index, end: m.index + m[0].length, idx });
      }
    });

    if (!hits.length) return escapeHtml(text);

    // Chọn các đoạn khớp không chồng lấn (ưu tiên đoạn dài hơn nếu cùng điểm bắt đầu)
    hits.sort((a, b) => a.start - b.start || (b.end - b.start) - (a.end - a.start));
    const chosen = [];
    let lastEnd = 0;
    hits.forEach((h) => {
      if (h.start >= lastEnd) {
        chosen.push(h);
        lastEnd = h.end;
      }
    });

    let out = '';
    let pos = 0;
    chosen.forEach((h) => {
      if (h.start > pos) {
        out += escapeHtml(text.slice(pos, h.start));
      }
      const matched = escapeHtml(text.slice(h.start, h.end));
      const isTopic = matchers.baseCount != null && h.idx >= matchers.baseCount;
      if (isTopic) {
        const it = matchers.extra[h.idx - matchers.baseCount];
        const own = window.PS.vocab && window.PS.vocab.inDeck(it.phrase);
        out += `<button type="button" class="lex-hit lex-topic${it.priority ? ' lex-star' : ''}${own ? ' in-deck' : ''}" data-lex-idx="${h.idx}" data-phrase="${escapeHtml(it.phrase)}" title="${it.priority ? '⭐ Nên học — ' : ''}Bấm để xem nghĩa & thêm vào thẻ từ">${matched}</button>`;
      } else {
        out += `<button type="button" class="lex-hit" data-lex-idx="${h.idx}" title="Bấm để xem nhanh nghĩa & phát âm">${matched}</button>`;
      }
      pos = h.end;
    });
    if (pos < text.length) {
      out += escapeHtml(text.slice(pos));
    }
    return out;
  }

  // Tách câu thành từng từ kèm vị trí ký tự [start, end) để tô sáng karaoke
  function tokenizeForKaraoke(text) {
    const tokens = [];
    const re = /\S+|\s+/g;
    let m;
    while ((m = re.exec(text)) !== null) {
      const isSpace = /^\s+$/.test(m[0]);
      tokens.push({
        text: m[0],
        start: m.index,
        end: m.index + m[0].length,
        isSpace,
      });
    }
    return tokens;
  }

  function mount(container, lesson, viLesson) {
    const speech = window.PS.speech;
    const storage = window.PS.storage;

    let mode = sessionStorage.getItem('ps_vmode_' + lesson.code) || 'b1'; // 'b1' | 'b3' | 'v2' | 'v3'
    sessionStorage.removeItem('ps_vmode_' + lesson.code);
    let turnIndex = 0;
    let isPlaying = false;
    let loopOne = false;
    let blindMode = false;
    let rate = storage.getVideoSpeed();
    let destroyed = false;
    let nextTurnTimer = null;

    // Tô sáng: thẻ từ của bài + từ vựng theo chủ đề (vocab.js) + từ đã tự lưu
    const baseLex = lesson.lex || [];
    const extraLex = (window.PS.vocab && window.PS.vocab.items()) || [];
    const lexMatchers = buildLexMatchers(baseLex.concat(extraLex));
    lexMatchers.baseCount = baseLex.length;
    lexMatchers.extra = extraLex;

    // Các đoạn hội thoại: mặc định Block 1 / Block 3; bài mở rộng (E) có 3 kịch bản biến thể
    const MODES = (lesson.videoModes && lesson.videoModes.length)
      ? lesson.videoModes
      : [
        { key: 'b1', label: '🎧 Hội thoại chính', short: 'Block 1', lines: lesson.b1.lines || [] },
        { key: 'b3', label: '🗣️ Hội thoại mẫu', short: 'Block 3', lines: (lesson.b3 && lesson.b3.lines) || [] },
      ].filter((m) => m.lines.length);
    const curMode = () => MODES.find((m) => m.key === mode) || MODES[0];

    function getLines() {
      return curMode().lines || [];
    }

    function getViLines() {
      if (!viLesson) return [];
      return viLesson[curMode().key] || [];
    }

    function getSpeakers(lines) {
      const map = new Map();
      lines.forEach((ln) => {
        if (!map.has(ln.sp)) {
          map.set(ln.sp, { name: ln.sp, role: ln.role || '' });
        } else if (!map.get(ln.sp).role && ln.role) {
          map.get(ln.sp).role = ln.role;
        }
      });
      return Array.from(map.values());
    }

    let speakers = [];
    let speakerIndexMap = {};
    let voiceMap = {};
    let currentTokens = [];

    function stopPlayback() {
      isPlaying = false;
      if (nextTurnTimer) {
        clearTimeout(nextTurnTimer);
        nextTurnTimer = null;
      }
      speech.stop();
      updatePlayUI();
    }

    function renderAll() {
      const lines = getLines();
      const viLines = getViLines();
      speakers = getSpeakers(lines);
      speakerIndexMap = {};
      speakers.forEach((sp, i) => { speakerIndexMap[sp.name] = i; });
      voiceMap = speech.assignSpeakerVoices(speakers.map((s) => s.name));

      if (turnIndex >= lines.length) turnIndex = 0;


      container.innerHTML = `
        <div class="video-mode-bar">
          <div class="segmented" role="tablist" aria-label="Chọn đoạn hội thoại">
            ${MODES.map((m) => `
              <button type="button" class="seg-btn ${curMode().key === m.key ? 'active' : ''}" data-mode="${m.key}" role="tab" aria-selected="${curMode().key === m.key}">
                ${escapeHtml(m.label)} (${m.short ? escapeHtml(m.short) + ' · ' : ''}${m.lines.length} lượt)
              </button>`).join('')}
          </div>
          <div style="font-size:0.84rem; color:var(--text-3);">
            Bấm vào từ <span style="border-bottom:2px solid var(--primary); color:var(--primary); font-weight:600;">gạch chân</span> trong Script để mở thẻ từ nhanh
          </div>
        </div>

        <div class="video-layout">
          <!-- Khung Video 16:9 -->
          <div class="video-shell" id="video-shell">
            <div class="video-stage stage-${lesson.group} ${blindMode ? 'blind-mode' : ''}" id="video-stage">
              <div class="stage-top">
                <span class="stage-pill">${escapeHtml(lesson.code)} · ${escapeHtml(curMode().short || curMode().label)}</span>
                <span class="stage-pill" id="stage-turn-counter">Lượt ${turnIndex + 1} / ${lines.length}</span>
              </div>

              <div class="stage-cast" id="stage-cast">
                ${speakers.map((sp, i) => `
                  <div class="actor" data-actor="${escapeHtml(sp.name)}">
                    <div class="actor-avatar-wrap">
                      <div class="actor-avatar" style="background:${AVATAR_GRADIENTS[i % AVATAR_GRADIENTS.length]}">
                        ${escapeHtml(getInitials(sp.name))}
                      </div>
                      <div class="equalizer" aria-hidden="true">
                        <span class="eq-bar"></span>
                        <span class="eq-bar"></span>
                        <span class="eq-bar"></span>
                        <span class="eq-bar"></span>
                        <span class="eq-bar"></span>
                      </div>
                    </div>
                    <div class="actor-name">${escapeHtml(sp.name)}</div>
                    ${sp.role ? `<div class="actor-role">${escapeHtml(sp.role)}</div>` : ''}
                  </div>
                `).join('')}
              </div>

              <div class="stage-bubble">
                <div class="blind-overlay-bar">
                  <span>👁️ Đang bật chế độ Nghe mù — hãy tập trung nghe trước</span>
                  <button type="button" class="btn btn-sm btn-outline" id="btn-peek-sub" style="color:#fff; background:rgba(255,255,255,0.14); border-color:rgba(255,255,255,0.35);">
                    Hé xem câu này
                  </button>
                </div>
                <div class="stage-bubble-text">
                  <div class="bubble-speaker" id="bubble-speaker"></div>
                  <div class="sub-en" id="sub-en"></div>
                  <div class="sub-vi vi-text" id="sub-vi"></div>
                </div>
              </div>
            </div>

            <!-- Thanh tiến trình chia theo lượt -->
            <div class="turn-timeline" id="turn-timeline" role="group" aria-label="Tiến trình lượt thoại">
              ${lines.map((ln, idx) => `
                <button type="button" class="turn-seg" data-jump="${idx}" title="Lượt ${idx + 1}: ${escapeHtml(ln.sp)}" aria-label="Nhảy tới lượt ${idx + 1}"></button>
              `).join('')}
            </div>

            <!-- Thanh điều khiển -->
            <div class="video-controls">
              <div class="ctrl-group">
                <button type="button" class="ctrl-btn primary" id="v-play" title="Phát / Tạm dừng">▶ Phát</button>
                <button type="button" class="ctrl-btn" id="v-prev" title="Câu trước">⏮</button>
                <button type="button" class="ctrl-btn" id="v-replay" title="Phát lại câu này">↺</button>
                <button type="button" class="ctrl-btn" id="v-next" title="Câu sau">⏭</button>
                <button type="button" class="ctrl-btn ${loopOne ? 'active' : ''}" id="v-loop" title="Lặp 1 câu để luyện Shadowing">🔁 Lặp câu</button>
              </div>
              <div class="ctrl-group">
                <select class="speed-select" id="v-speed" aria-label="Tốc độ đọc">
                  <option value="0.75" ${rate === 0.75 ? 'selected' : ''}>0.75x</option>
                  <option value="0.9" ${rate === 0.9 ? 'selected' : ''}>0.9x</option>
                  <option value="1" ${rate === 1 ? 'selected' : ''}>1.0x</option>
                  <option value="1.15" ${rate === 1.15 ? 'selected' : ''}>1.15x</option>
                </select>
                <button type="button" class="ctrl-btn ${blindMode ? 'active' : ''}" id="v-blind" title="Ẩn phụ đề để luyện nghe">👁️ Nghe mù</button>
                <button type="button" class="ctrl-btn" id="v-full" title="Toàn màn hình">⛶</button>
              </div>
            </div>

            ${!speech.supported ? `
              <div class="tts-notice">
                ℹ️ Trình duyệt hiện tại không hỗ trợ giọng đọc <strong>Web Speech API</strong>. Video vẫn tự động chạy chữ và chuyển lượt theo tốc độ đọc để bạn theo dõi.
              </div>
            ` : ''}
          </div>

          <!-- Bảng Script đầy đủ -->
          <aside class="script-panel" aria-label="Lời thoại đầy đủ">
            <div class="script-header">
              <h3>📜 Lời thoại (Script)</h3>
              <span class="script-hint">Bấm lượt bất kỳ để phát</span>
            </div>
            <div class="script-list" id="script-list">
              ${lines.map((ln, idx) => {
                const spIdx = speakerIndexMap[ln.sp] || 0;
                const viText = viLines[idx] || '';
                return `
                  <div class="script-item" data-turn="${idx}">
                    <div class="script-sp-row">
                      <span class="sp-dot" style="background:${DOT_COLORS[spIdx % DOT_COLORS.length]}"></span>
                      <span class="sp-name">${escapeHtml(ln.sp)}</span>
                      ${ln.role ? `<span class="sp-role">(${escapeHtml(ln.role)})</span>` : ''}
                    </div>
                    <div class="script-en">${highlightLexInText(ln.text, lexMatchers)}</div>
                    ${viText ? `<div class="script-vi vi-text">${escapeHtml(viText)}</div>` : ''}
                  </div>
                `;
              }).join('')}
            </div>
          </aside>
        </div>

        <!-- Phần câu hỏi, bẫy nối âm & link bên dưới video -->
        <div class="below-video-grid">
          ${mode === 'b1' && lesson.b1.intro ? `
            <div class="content-card rich-content">${lesson.b1.intro}</div>
          ` : ''}

          ${lesson.b1.questions ? `
            <div class="content-card">
              <h3>🎯 Câu hỏi ý chính (Gist &amp; Key Details)</h3>
              <div class="rich-content">${lesson.b1.questions}</div>
            </div>
          ` : ''}

          ${lesson.b1.traps ? `
            <details class="collapsible-card">
              <summary>⚡ Bẫy nối âm / nuốt âm (Bấm để mở rộng)</summary>
              <div class="collapsible-body rich-content">${lesson.b1.traps}</div>
            </details>
          ` : ''}

          ${lesson.b1.link ? `
            <div class="content-card">
              <h3>🔗 Luyện nghe thêm cùng chủ đề</h3>
              <div class="rich-content">${lesson.b1.link}</div>
            </div>
          ` : ''}
        </div>
      `;

      bindEvents();
      renderTurnState(false);
    }

    function renderTurnState(scrollScript) {
      const lines = getLines();
      const viLines = getViLines();
      const line = lines[turnIndex];
      if (!line) return;

      const counterEl = container.querySelector('#stage-turn-counter');
      if (counterEl) counterEl.textContent = `Lượt ${turnIndex + 1} / ${lines.length}`;

      // Cập nhật nhân vật đang nói
      container.querySelectorAll('.actor').forEach((el) => {
        const isCurrent = el.getAttribute('data-actor') === line.sp;
        el.classList.toggle('speaking', isCurrent);
        el.classList.toggle('playing', isCurrent && isPlaying);
      });

      // Cập nhật bong bóng thoại & token karaoke
      const spEl = container.querySelector('#bubble-speaker');
      const enEl = container.querySelector('#sub-en');
      const viEl = container.querySelector('#sub-vi');
      if (spEl) spEl.textContent = line.role ? `${line.sp} · ${line.role}` : line.sp;

      currentTokens = tokenizeForKaraoke(line.text);
      if (enEl) {
        enEl.classList.remove('whole-active');
        enEl.innerHTML = currentTokens.map((tk, i) => (
          tk.isSpace ? tk.text : `<span class="kw" data-tk="${i}">${escapeHtml(tk.text)}</span>`
        )).join('');
      }

      if (viEl) {
        const viTxt = viLines[turnIndex] || '';
        viEl.textContent = viTxt;
        viEl.style.display = viTxt ? '' : 'none';
      }

      // Cập nhật thanh tiến trình
      container.querySelectorAll('.turn-seg').forEach((seg, idx) => {
        seg.classList.toggle('passed', idx < turnIndex);
        seg.classList.toggle('current', idx === turnIndex);
      });

      // Cập nhật Script & tự cuộn
      container.querySelectorAll('.script-item').forEach((item, idx) => {
        const isCur = idx === turnIndex;
        item.classList.toggle('active', isCur);
        if (isCur && scrollScript) {
          item.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        }
      });

      // Bỏ chế độ hé xem tạm khi qua câu mới
      const stage = container.querySelector('#video-stage');
      if (stage) stage.classList.remove('peeking');
    }

    function highlightKaraokeAt(charIndex) {
      const enEl = container.querySelector('#sub-en');
      if (!enEl) return;
      enEl.classList.remove('whole-active');

      // Tìm token ứng với charIndex
      let activeIdx = -1;
      for (let i = 0; i < currentTokens.length; i++) {
        const tk = currentTokens[i];
        if (!tk.isSpace && charIndex >= tk.start && charIndex < tk.end) {
          activeIdx = i;
          break;
        }
        if (!tk.isSpace && tk.start >= charIndex) {
          activeIdx = i;
          break;
        }
      }
      if (activeIdx < 0) return;

      enEl.querySelectorAll('.kw').forEach((span) => {
        const idx = Number(span.getAttribute('data-tk'));
        span.classList.toggle('kw-active', idx === activeIdx);
        span.classList.toggle('kw-spoken', idx < activeIdx);
      });
    }

    function updatePlayUI() {
      const playBtn = container.querySelector('#v-play');
      if (playBtn) {
        playBtn.textContent = isPlaying ? '⏸ Tạm dừng' : '▶ Phát';
      }
      const lines = getLines();
      const line = lines[turnIndex];
      container.querySelectorAll('.actor').forEach((el) => {
        const isCurrent = line && el.getAttribute('data-actor') === line.sp;
        el.classList.toggle('playing', Boolean(isCurrent && isPlaying));
      });
    }

    function playCurrentTurn() {
      if (destroyed) return;
      const lines = getLines();
      if (!lines.length) return;
      const line = lines[turnIndex];
      isPlaying = true;
      renderTurnState(true);
      updatePlayUI();

      speech.speakTurn({
        text: line.text,
        speakerConfig: voiceMap[line.sp],
        rate,
        onBoundary: (charIndex) => {
          if (!destroyed) highlightKaraokeAt(charIndex);
        },
        onNoBoundary: () => {
          if (destroyed) return;
          const enEl = container.querySelector('#sub-en');
          if (enEl) enEl.classList.add('whole-active');
        },
        onEnd: () => {
          if (destroyed || !isPlaying) return;
          if (loopOne) {
            nextTurnTimer = setTimeout(() => {
              if (!destroyed && isPlaying) playCurrentTurn();
            }, 650);
          } else if (turnIndex + 1 < lines.length) {
            nextTurnTimer = setTimeout(() => {
              if (!destroyed && isPlaying) {
                turnIndex++;
                playCurrentTurn();
              }
            }, 420);
          } else {
            isPlaying = false;
            updatePlayUI();
          }
        },
        onError: () => {
          if (destroyed) return;
          isPlaying = false;
          updatePlayUI();
        },
      });
    }

    function bindEvents() {
      // Đổi chế độ Block 1 / Block 3
      container.querySelectorAll('.seg-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          const nextMode = btn.getAttribute('data-mode');
          if (nextMode === mode) return;
          stopPlayback();
          mode = nextMode;
          turnIndex = 0;
          renderAll();
        });
      });

      const playBtn = container.querySelector('#v-play');
      const prevBtn = container.querySelector('#v-prev');
      const nextBtn = container.querySelector('#v-next');
      const replayBtn = container.querySelector('#v-replay');
      const loopBtn = container.querySelector('#v-loop');
      const speedSel = container.querySelector('#v-speed');
      const blindBtn = container.querySelector('#v-blind');
      const fullBtn = container.querySelector('#v-full');
      const peekBtn = container.querySelector('#btn-peek-sub');
      const shell = container.querySelector('#video-shell');
      const stage = container.querySelector('#video-stage');

      playBtn.addEventListener('click', () => {
        if (isPlaying) {
          stopPlayback();
        } else {
          playCurrentTurn();
        }
      });

      prevBtn.addEventListener('click', () => {
        const lines = getLines();
        turnIndex = Math.max(0, turnIndex - 1);
        if (isPlaying) playCurrentTurn();
        else renderTurnState(true);
      });

      nextBtn.addEventListener('click', () => {
        const lines = getLines();
        turnIndex = Math.min(lines.length - 1, turnIndex + 1);
        if (isPlaying) playCurrentTurn();
        else renderTurnState(true);
      });

      replayBtn.addEventListener('click', () => {
        playCurrentTurn();
      });

      loopBtn.addEventListener('click', () => {
        loopOne = !loopOne;
        loopBtn.classList.toggle('active', loopOne);
        window.PS.toast(loopOne ? 'Đã bật lặp 1 câu (Shadowing).' : 'Đã tắt lặp 1 câu.');
      });

      speedSel.addEventListener('change', () => {
        rate = parseFloat(speedSel.value) || 1.0;
        storage.setVideoSpeed(rate);
        if (isPlaying) playCurrentTurn();
      });

      blindBtn.addEventListener('click', () => {
        blindMode = !blindMode;
        blindBtn.classList.toggle('active', blindMode);
        stage.classList.toggle('blind-mode', blindMode);
        stage.classList.remove('peeking');
      });

      if (peekBtn) {
        peekBtn.addEventListener('click', () => {
          stage.classList.toggle('peeking');
        });
      }

      fullBtn.addEventListener('click', () => {
        if (!document.fullscreenElement) {
          if (shell.requestFullscreen) shell.requestFullscreen().catch(() => {});
        } else if (document.exitFullscreen) {
          document.exitFullscreen().catch(() => {});
        }
      });

      // Nhảy theo thanh tiến trình
      container.querySelectorAll('.turn-seg').forEach((seg) => {
        seg.addEventListener('click', () => {
          turnIndex = Number(seg.getAttribute('data-jump'));
          playCurrentTurn();
        });
      });

      // Tương tác Script (bấm cụm từ lex mở popup; bấm dòng nhảy & phát)
      const scriptList = container.querySelector('#script-list');
      scriptList.addEventListener('click', (e) => {
        const lexBtn = e.target.closest('.lex-hit');
        if (lexBtn) {
          e.stopPropagation();
          const idx = Number(lexBtn.getAttribute('data-lex-idx'));
          if (idx >= lexMatchers.baseCount) {
            const line = lexBtn.closest('.script-item');
            const ctx = line && line.querySelector('.script-en') ? line.querySelector('.script-en').textContent.trim() : '';
            window.PS.vocab.openItem(lexMatchers.extra[idx - lexMatchers.baseCount], ctx);
          } else if (window.PS.openLexPopup) {
            window.PS.openLexPopup(lesson, idx);
          }
          return;
        }
        const item = e.target.closest('.script-item');
        if (item) {
          turnIndex = Number(item.getAttribute('data-turn'));
          playCurrentTurn();
        }
      });
    }

    renderAll();

    return {
      cleanup: () => {
        destroyed = true;
        stopPlayback();
      },
    };
  }

  window.PS.video = { mount, buildLexMatchers, highlightLexInText };
})();
