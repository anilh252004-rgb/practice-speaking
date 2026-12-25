/* =========================================================
   Video YouTube của tôi (youtube.js)
   - #/yt        : danh sách bài video + form thêm (link + lời thoại dán từ YouTube)
   - #/yt/<id>   : bài học: cửa sổ YouTube nhúng + script đồng bộ thời gian,
                   bấm câu để tua, lặp câu (shadowing), tốc độ, nghe mù,
                   dịch tiếng Việt từng câu, gợi ý từ quan trọng -> thêm thẻ từ.
   Dữ liệu lưu localStorage key ps_yt_lessons (chỉ trên trình duyệt này).
   ========================================================= */
(function () {
  'use strict';
  window.PS = window.PS || {};
  const KEY = 'ps_yt_lessons';

  // ---------- Tiện ích ----------
  const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  const toast = (m) => window.PS.toast && window.PS.toast(m);
  const load = () => { try { const a = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(a) ? a : []; } catch (_) { return []; } };
  const save = (arr) => localStorage.setItem(KEY, JSON.stringify(arr));
  const fmt = (t) => { t = Math.max(0, Math.floor(t || 0)); const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s).padStart(2, '0'); };

  // Lấy mã video từ mọi dạng link YouTube
  function videoIdFrom(url) {
    const u = String(url || '').trim();
    const m = u.match(/(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/|v\/))([\w-]{11})/);
    if (m) return m[1];
    return /^[\w-]{11}$/.test(u) ? u : '';
  }
  function startFrom(url) {
    const m = String(url).match(/[?&]t=(\d+)/);
    return m ? Number(m[1]) : 0;
  }

  // ---------- Tách lời thoại ----------
  // Nhận: bản chép lời YouTube ("0:05" dòng riêng hoặc "0:05 câu..."), SRT/VTT, hoặc văn bản thường.
  function toSec(ts) {
    const p = ts.replace(',', '.').split(':').map(Number);
    return p.reduce((a, b) => a * 60 + b, 0);
  }
  function parseTranscript(raw) {
    const lines = String(raw || '').replace(/\r/g, '').split('\n').map((l) => l.trim());
    const segs = [];
    let cur = null;
    const TS = /^(\d{1,2}:)?\d{1,2}:\d{2}([.,]\d+)?$/;
    for (const l of lines) {
      if (!l || /^WEBVTT/.test(l) || /^\d+$/.test(l) || /^(NOTE|Kind:|Language:)/.test(l)) continue;
      const arrow = l.match(/^((?:\d{1,2}:)?\d{1,2}:\d{2}(?:[.,]\d+)?)\s*-->/);
      if (arrow) { cur = { t: toSec(arrow[1]), text: '' }; segs.push(cur); continue; }
      if (TS.test(l)) { cur = { t: toSec(l), text: '' }; segs.push(cur); continue; }
      const lead = l.match(/^((?:\d{1,2}:)?\d{1,2}:\d{2})\s+(.+)$/);
      if (lead) { cur = { t: toSec(lead[1]), text: lead[2] }; segs.push(cur); continue; }
      if (/\d+\s*(giây|seconds?|phút|minutes?)/i.test(l) && l.length < 40) continue; // nhãn đọc màn hình
      if (cur) cur.text += (cur.text ? ' ' : '') + l;
      else { cur = { t: null, text: l }; segs.push(cur); }
    }
    const clean = segs
      .map((s) => ({ t: s.t, text: s.text.replace(/\[(music|âm nhạc|applause|vỗ tay)\]/gi, '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim() }))
      .filter((s) => s.text);
    return mergeSentences(clean);
  }
  // Gộp các mảnh ngắn thành câu (theo dấu câu, hoặc tối đa ~20 từ nếu phụ đề tự động không có dấu)
  function mergeSentences(segs) {
    if (!segs.length) return [];
    const punct = segs.filter((s) => /[.?!]["')\]]?$/.test(s.text)).length / segs.length > 0.25;
    const out = [];
    let cur = null;
    for (const s of segs) {
      if (!cur) { cur = { t: s.t, text: s.text }; }
      else cur.text += ' ' + s.text;
      const words = cur.text.split(' ').length;
      const end = punct ? (/[.?!]["')\]]?$/.test(cur.text) || words > 40) : words >= 12;
      if (end) { out.push(cur); cur = null; }
    }
    if (cur) out.push(cur);
    // Nếu không có mốc thời gian nào: tách theo câu cho dễ đọc
    if (out.every((s) => s.t == null)) {
      const all = out.map((s) => s.text).join(' ');
      return (all.match(/[^.!?]+[.!?]+["')]?|[^.!?]+$/g) || [all]).map((x) => ({ t: null, text: x.trim() })).filter((x) => x.text);
    }
    return out;
  }

  // ---------- Gợi ý từ quan trọng ----------
  const COMMON = new Set(('the be to of and a in that have i it for not on with he as you do at this but his by from they we say her she or an will my one all would there their what so up out if about who get which go me when make can like time no just him know take people into year your good some could them see other than then now look only come its over think also back after use two how our work first well way even new want because any these give day most us is are was were been has had did said very really thing things going yeah okay ok gonna got lot much more many little right here why where let let\'s it\'s that\'s don\'t i\'m you\'re we\'re they\'re can\'t didn\'t doesn\'t isn\'t there\'s what\'s actually maybe something someone everything anything nothing always never still every each through down off again too should may might must need feel tell call try ask seem keep put mean leave start show hear play run move live believe hold bring happen write provide sit stand lose pay meet include continue set learn change lead understand watch follow stop create speak read allow add spend grow open walk win offer remember love consider appear buy wait serve die send expect build stay fall cut reach kill remain everyone everybody anyone morning evening afternoon tonight today tomorrow yesterday however thanks thank please welcome joining options already another around before between different little number second together without minute minutes hundred thousand million person whatever whether really pretty probably usually basically obviously definitely exactly another better talking looking thinking getting making taking coming saying doing having trying'
  ).split(' '));
  function suggestWords(lines, already) {
    const freq = new Map();
    const ctx = new Map();
    lines.forEach((l) => {
      (l.text.toLowerCase().match(/[a-z][a-z'-]{2,}/g) || []).forEach((w) => {
        w = w.replace(/'s$/, '');
        if (COMMON.has(w) || w.length < 6 || already.has(w)) return;
        freq.set(w, (freq.get(w) || 0) + 1);
        if (!ctx.has(w)) ctx.set(w, l.text);
      });
    });
    // Ưu tiên từ dài + xuất hiện nhiều lần
    return [...freq.entries()]
      .sort((a, b) => (b[1] * 2 + b[0].length / 3) - (a[1] * 2 + a[0].length / 3))
      .slice(0, 14)
      .map(([w]) => ({ word: w, context: ctx.get(w) }));
  }

  // ---------- Dịch ----------
  async function translate(text) {
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 8000);
      const r = await fetch('https://api.mymemory.translated.net/get?langpair=en|vi&q=' + encodeURIComponent(text.slice(0, 480)), { signal: ctrl.signal });
      clearTimeout(t);
      const j = await r.json();
      const out = j && j.responseData && j.responseData.translatedText;
      if (!out || /MYMEMORY WARNING|QUERY LENGTH LIMIT|INVALID/i.test(out)) return { err: out || 'lỗi' };
      return { ok: out };
    } catch (e) { return { err: 'mạng' }; }
  }

  async function fetchTitle(id) {
    try {
      const r = await fetch('https://noembed.com/embed?url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + id));
      const j = await r.json();
      return (j && j.title) || '';
    } catch (_) { return ''; }
  }

  // ---------- YouTube IFrame API ----------
  let apiPromise = null;
  function loadApi() {
    if (window.YT && window.YT.Player) return Promise.resolve();
    if (apiPromise) return apiPromise;
    apiPromise = new Promise((resolve, reject) => {
      const prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => { if (prev) prev(); resolve(); };
      const s = document.createElement('script');
      s.src = 'https://www.youtube.com/iframe_api';
      s.onerror = () => { apiPromise = null; reject(new Error('Không tải được YouTube')); };
      document.head.appendChild(s);
    });
    return apiPromise;
  }

  // ---------- Trang danh sách + thêm bài ----------
  function renderList(main) {
    const items = load().slice().reverse();
    main.innerHTML = `
      <div class="view-enter yt-page">
        <section class="mw-hero">
          <div>
            <div class="hero-kicker">▶️ Video YouTube của tôi</div>
            <h1 class="hero-title">${items.length} bài video tự tạo</h1>
            <p class="hero-desc">Dán link YouTube và lời thoại → web tạo bài học: xem video ngay trong web, script chạy theo video, bấm câu để tua, lặp câu để shadowing, dịch tiếng Việt, bôi đen để thêm thẻ từ.</p>
          </div>
        </section>

        <section class="yt-form card-surface">
          <h2 class="yt-h2">➕ Thêm bài từ YouTube</h2>
          <label class="sel-field"><span>Link YouTube</span>
            <input id="yt-url" type="url" placeholder="https://www.youtube.com/watch?v=..." autocomplete="off"></label>
          <div id="yt-preview" class="yt-preview"></div>
          <label class="sel-field"><span>Tên bài (tự điền nếu để trống)</span>
            <input id="yt-title" type="text" placeholder="Ví dụ: BBC 6 Minute English – Supply chains"></label>
          <label class="sel-field"><span>Lời thoại (transcript)</span>
            <textarea id="yt-text" rows="8" placeholder="Dán bản chép lời vào đây (có mốc thời gian càng tốt)…"></textarea></label>
          <details class="yt-help">
            <summary>📋 Cách lấy lời thoại từ YouTube (10 giây)</summary>
            <ol>
              <li>Mở video trên YouTube (máy tính) → bấm <strong>…Thêm</strong> ở phần mô tả video → <strong>Hiện bản chép lời</strong> (Show transcript).</li>
              <li>Bôi đen toàn bộ khung bản chép lời (kéo từ dòng đầu đến dòng cuối) → <strong>Ctrl + C</strong>.</li>
              <li>Dán vào ô trên. Web tự nhận mốc thời gian (0:05, 1:23…) để script chạy theo video.</li>
            </ol>
            <p>Cũng nhận file phụ đề dạng SRT/VTT, hoặc văn bản thường (khi đó không tua theo câu được).</p>
          </details>
          <div class="sel-actions">
            <span id="yt-count" class="yt-count"></span>
            <button type="button" class="btn btn-primary" id="yt-create">🎬 Tạo bài học</button>
          </div>
        </section>

        <div class="mw-grid">
          ${items.map((it) => `
            <a class="mw-card yt-card" href="#/yt/${esc(it.id)}">
              <div class="yt-thumb" style="background-image:url('https://i.ytimg.com/vi/${esc(it.videoId)}/mqdefault.jpg')"><span>▶</span></div>
              <div class="mw-phrase">${esc(it.title)}</div>
              <div class="mw-en">${it.lines.length} câu · ${it.lines.some((l) => l.vi) ? 'đã dịch' : 'chưa dịch'} · tạo ${esc(it.created)}</div>
            </a>`).join('')}
        </div>
      </div>`;

    const $ = (id) => main.querySelector('#' + id);
    const refresh = () => {
      const id = videoIdFrom($('yt-url').value);
      $('yt-preview').innerHTML = id ? `<img src="https://i.ytimg.com/vi/${id}/mqdefault.jpg" alt=""><span>✅ Nhận diện video: <code>${id}</code></span>` : ($('yt-url').value.trim() ? '<span class="bad">⚠️ Link chưa đúng dạng YouTube</span>' : '');
      const n = parseTranscript($('yt-text').value);
      $('yt-count').textContent = n.length ? `${n.length} câu · ${n.filter((x) => x.t != null).length} câu có mốc thời gian` : '';
    };
    $('yt-url').addEventListener('input', refresh);
    $('yt-text').addEventListener('input', refresh);
    $('yt-create').onclick = async () => {
      const url = $('yt-url').value.trim();
      const videoId = videoIdFrom(url);
      if (!videoId) { toast('Link YouTube chưa đúng.'); $('yt-url').focus(); return; }
      const lines = parseTranscript($('yt-text').value);
      if (!lines.length) { toast('Hãy dán lời thoại của video.'); $('yt-text').focus(); return; }
      $('yt-create').disabled = true;
      $('yt-create').textContent = 'Đang tạo…';
      let title = $('yt-title').value.trim() || (await fetchTitle(videoId)) || 'Video ' + videoId;
      const d = new Date();
      const it = {
        id: videoId + '-' + Date.now().toString(36),
        videoId, url, start: startFrom(url), title,
        created: `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`,
        lines: lines.map((l) => ({ t: l.t, text: l.text, vi: '' })),
      };
      const arr = load(); arr.push(it); save(arr);
      toast('🎬 Đã tạo bài học từ video!');
      location.hash = '#/yt/' + it.id;
    };
  }

  // ---------- Trang bài học video ----------
  let cleanupFns = [];
  function cleanup() { cleanupFns.forEach((f) => { try { f(); } catch (_) {} }); cleanupFns = []; }

  function renderLesson(main, id) {
    cleanup();
    const arr = load();
    const it = arr.find((x) => x.id === id);
    if (!it) { const vItems = (window.PS.vocab && window.PS.vocab.items()) || [];
    const hlM = window.PS.video.buildLexMatchers(vItems);
    hlM.baseCount = 0; hlM.extra = vItems;
    const hl = (t) => window.PS.video.highlightLexInText(t, hlM);
    main.innerHTML = '<div class="empty-state"><h2>Không tìm thấy bài video</h2><a class="btn btn-soft" href="#/yt">← Video của tôi</a></div>'; return; }
    const timed = it.lines.some((l) => l.t != null);
    const deck = new Set(window.PS.storage.getCustomWords().filter((w) => !w.deleted).map((w) => w.phrase.toLowerCase()));
    const sugg = suggestWords(it.lines, deck);

    main.innerHTML = `
      <div class="view-enter yt-lesson">
        <nav class="crumbs"><a href="#/yt">▶️ Video của tôi</a> / <span>${esc(it.title)}</span></nav>
        <h1 class="lesson-title yt-title">${esc(it.title)}</h1>
        <div class="yt-layout">
          <div class="yt-left">
            <div class="yt-frame"><div id="yt-player"></div></div>
            <div class="yt-controls card-surface">
              <button type="button" class="btn btn-sm btn-soft" id="yc-prev" ${timed ? '' : 'disabled'}>⏮ Câu trước</button>
              <button type="button" class="btn btn-sm btn-soft" id="yc-replay" ${timed ? '' : 'disabled'}>↺ Nghe lại câu</button>
              <button type="button" class="btn btn-sm btn-soft" id="yc-next" ${timed ? '' : 'disabled'}>Câu sau ⏭</button>
              <button type="button" class="btn btn-sm btn-soft" id="yc-loop" ${timed ? '' : 'disabled'}>🔁 Lặp câu: Tắt</button>
              <select id="yc-rate" class="yt-select" aria-label="Tốc độ">
                ${[0.5, 0.75, 0.9, 1, 1.25].map((r) => `<option value="${r}" ${r === 1 ? 'selected' : ''}>${r}x</option>`).join('')}
              </select>
              <button type="button" class="btn btn-sm btn-soft" id="yc-blind">👁️ Nghe mù</button>
            </div>
            <div class="yt-now card-surface" id="yt-now">
              <div class="yt-now-en" id="yt-now-en">${timed ? 'Bấm ▶ trên video hoặc bấm một câu trong script để bắt đầu.' : 'Lời thoại không có mốc thời gian nên script không tự chạy theo video — vẫn đọc, dịch và thêm thẻ được.'}</div>
              <div class="yt-now-vi vi-text" id="yt-now-vi"></div>
            </div>
            <section class="card-surface yt-sugg">
              <h3 class="yt-h3">💡 Gợi ý từ nên học <small>(bấm để thêm thẻ · hoặc bôi đen bất kỳ chữ nào)</small></h3>
              <div class="yt-chips">${sugg.map((s, i) => `<button type="button" class="yt-chip" data-sg="${i}">${esc(s.word)}</button>`).join('') || '<span class="mw-en">Chưa có gợi ý.</span>'}</div>
            </section>
          </div>
          <section class="yt-right card-surface">
            <div class="yt-script-head">
              <h3 class="yt-h3">📜 Script (${it.lines.length} câu)</h3>
              <div class="yt-script-actions">
                <button type="button" class="btn btn-sm btn-soft" id="yc-tr">🇻🇳 Dịch tiếng Việt</button>
                <button type="button" class="btn btn-sm btn-soft" id="yc-del">🗑 Xóa bài</button>
              </div>
            </div>
            <div id="yt-tr-status" class="yt-tr-status"></div>
            <ol class="yt-script" id="yt-script">
              ${it.lines.map((l, i) => `
                <li class="yt-line" data-i="${i}">
                  ${l.t != null ? `<button type="button" class="yt-ts" data-seek="${i}">${fmt(l.t)}</button>` : ''}
                  <div class="yt-txt"><div class="yt-en">${hl(l.text)}</div><div class="yt-vi vi-text">${esc(l.vi || '')}</div></div>
                </li>`).join('')}
            </ol>
          </section>
        </div>
      </div>`;

    const $ = (s) => main.querySelector(s);
    main.querySelector('#yt-script').addEventListener('click', (e) => {
      const b = e.target.closest('.lex-topic');
      if (!b) return;
      e.stopPropagation();
      window.PS.vocab.openItem(hlM.extra[Number(b.dataset.lexIdx)], b.closest('.yt-en').textContent.trim());
    }, true);
    let player = null, active = -1, loop = false, blind = false;
    const lineEls = [...main.querySelectorAll('.yt-line')];
    const endOf = (i) => {
      for (let k = i + 1; k < it.lines.length; k++) if (it.lines[k].t != null) return it.lines[k].t;
      return Infinity;
    };
    const setActive = (i, scroll) => {
      if (i === active) return;
      if (lineEls[active]) lineEls[active].classList.remove('on');
      active = i;
      const el = lineEls[i];
      if (!el) return;
      el.classList.add('on');
      $('#yt-now-en').textContent = it.lines[i].text;
      $('#yt-now-vi').textContent = it.lines[i].vi || '';
      if (scroll) {
        const box = $('#yt-script');
        box.scrollTo({ top: el.offsetTop - box.clientHeight / 3, behavior: 'smooth' });
      }
    };
    const seek = (i) => {
      if (!player || it.lines[i].t == null) return;
      player.seekTo(it.lines[i].t, true);
      player.playVideo();
      setActive(i, true);
    };

    // Phát YouTube
    loadApi().then(() => {
      if (!document.body.contains(main.querySelector('#yt-player'))) return;
      player = new window.YT.Player('yt-player', {
        videoId: it.videoId,
        playerVars: { rel: 0, modestbranding: 1, playsinline: 1, cc_load_policy: 0, start: it.start || 0 },
      });
    }).catch(() => {
      $('.yt-frame').innerHTML = `<iframe src="https://www.youtube.com/embed/${esc(it.videoId)}" allowfullscreen title="YouTube"></iframe>`;
      toast('Không tải được bộ điều khiển YouTube — vẫn xem được video, nhưng script không tự chạy.');
    });

    // Đồng bộ script theo thời gian video
    const tick = setInterval(() => {
      if (!player || !player.getCurrentTime || !timed) return;
      const t = player.getCurrentTime();
      if (loop && active >= 0 && t >= endOf(active) - 0.15) { player.seekTo(it.lines[active].t, true); return; }
      let i = -1;
      for (let k = 0; k < it.lines.length; k++) { if (it.lines[k].t != null && it.lines[k].t <= t + 0.2) i = k; }
      if (i >= 0 && !loop) setActive(i, true);
    }, 250);
    cleanupFns.push(() => clearInterval(tick), () => { try { player && player.destroy(); } catch (_) {} });

    main.querySelectorAll('[data-seek]').forEach((b) => b.onclick = (e) => { e.stopPropagation(); seek(Number(b.dataset.seek)); });
    lineEls.forEach((el) => el.addEventListener('click', () => {
      if (String(window.getSelection())) return; // đang bôi đen để thêm thẻ -> không tua
      seek(Number(el.dataset.i));
    }));
    const nextTimed = (dir) => { let k = active + dir; while (k >= 0 && k < it.lines.length && it.lines[k].t == null) k += dir; return k; };
    $('#yc-prev').onclick = () => { const k = nextTimed(-1); if (k >= 0) seek(k); };
    $('#yc-next').onclick = () => { const k = nextTimed(1); if (k < it.lines.length) seek(k); };
    $('#yc-replay').onclick = () => seek(Math.max(0, active));
    $('#yc-loop').onclick = () => {
      loop = !loop;
      $('#yc-loop').textContent = '🔁 Lặp câu: ' + (loop ? 'Bật' : 'Tắt');
      $('#yc-loop').classList.toggle('btn-primary', loop);
      if (loop && active < 0) seek(0);
    };
    $('#yc-rate').onchange = (e) => player && player.setPlaybackRate(Number(e.target.value));
    $('#yc-blind').onclick = () => {
      blind = !blind;
      main.querySelector('.yt-lesson').classList.toggle('yt-blind', blind);
      $('#yc-blind').textContent = blind ? '👁️ Hiện chữ' : '👁️ Nghe mù';
    };

    // Gợi ý từ -> hộp thêm thẻ (dùng chung với tính năng bôi đen)
    main.querySelectorAll('[data-sg]').forEach((b) => b.onclick = () => {
      const s = sugg[Number(b.dataset.sg)];
      window.PS.selection.openAddModal({ text: s.word, context: s.context.length < 220 ? s.context : '', code: 'yt:' + it.id });
    });

    // Dịch tiếng Việt lần lượt từng câu (lưu lại, không dịch lại câu đã có)
    let stopTr = false;
    cleanupFns.push(() => { stopTr = true; });
    $('#yc-tr').onclick = async () => {
      const btn = $('#yc-tr');
      btn.disabled = true;
      if (window.PS.storage.getShowVi && !window.PS.storage.getShowVi()) toast('Đang ẩn tiếng Việt — bật công tắc VN để xem bản dịch.');
      const todo = it.lines.map((l, i) => i).filter((i) => !it.lines[i].vi);
      let done = 0, fail = 0;
      for (const i of todo) {
        if (stopTr) return;
        $('#yt-tr-status').textContent = `Đang dịch ${done + 1}/${todo.length}…`;
        const r = await translate(it.lines[i].text);
        if (r.ok) {
          it.lines[i].vi = r.ok;
          lineEls[i].querySelector('.yt-vi').textContent = r.ok;
          if (i === active) $('#yt-now-vi').textContent = r.ok;
          const all = load(); const k = all.findIndex((x) => x.id === it.id); if (k >= 0) { all[k] = it; save(all); }
          done++;
        } else {
          fail++;
          if (/LIMIT|WARNING/i.test(r.err)) { $('#yt-tr-status').textContent = '⚠️ Dịch miễn phí đã hết lượt trong hôm nay — mai bấm Dịch tiếp, các câu đã dịch được giữ lại.'; btn.disabled = false; return; }
        }
      }
      $('#yt-tr-status').textContent = todo.length ? `✅ Đã dịch ${done} câu${fail ? `, ${fail} câu lỗi (bấm lại để thử)` : ''}.` : '✅ Tất cả câu đã có bản dịch.';
      btn.disabled = false;
    };

    $('#yc-del').onclick = () => {
      if (!confirm(`Xóa bài video "${it.title}"? (Thẻ từ đã lưu vẫn giữ nguyên)`)) return;
      save(load().filter((x) => x.id !== it.id));
      toast('Đã xóa bài video.');
      location.hash = '#/yt';
    };
  }

  window.PS.youtube = { renderList, renderLesson, cleanup, translate, parseTranscript, videoIdFrom };
})();
