/* =========================================================
   Bôi đen để thêm thẻ từ (selection.js)
   - Bôi đen 1 từ / cụm từ (tối đa 6 từ) trong bài -> hiện nút nổi "➕ Thêm thẻ"
   - Tự điền: nghĩa tiếng Việt, IPA, nghĩa tiếng Anh, câu ví dụ (câu chứa từ trong bài)
     + dịch câu ví dụ. Nguồn tra: dictionaryapi.dev (EN), MyMemory (EN→VI).
     Chỉ gửi từ/câu tiếng Anh được bôi đen, không gửi dữ liệu cá nhân.
   - Người học sửa lại được trước khi lưu. Lưu vào "Bộ thẻ của tôi", đến hạn ôn ngay.
   - Trang #/mywords: danh sách từ tự thêm, nghe, xóa, ôn.
   ========================================================= */
(function () {
  'use strict';
  window.PS = window.PS || {};

  const MAX_WORDS = 6;
  let floatBtn = null;
  let pending = null; // { text, context, code }

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function toast(msg) { if (window.PS.toast) window.PS.toast(msg); }

  function currentLessonCode() {
    const y = (location.hash || '').match(/^#\/yt\/([\w-]+)/);
    if (y) return 'yt:' + y[1]; // bài video YouTube của tôi
    const m = (location.hash || '').match(/^#\/lesson\/([A-Za-z]\d\d)/);
    return m ? m[1].toUpperCase() : '';
  }

  // Làm sạch chữ bôi đen: bỏ ký hiệu shadowing, dấu câu ở hai đầu
  function cleanPhrase(t) {
    return String(t || '')
      .replace(/[‿↗↘\/]/g, ' ')
      .replace(/\((t|d)\)/gi, '$1')
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/^[^A-Za-z']+|[^A-Za-z']+$/g, '');
  }

  // Lấy câu chứa cụm từ trong đoạn văn xung quanh (làm câu ví dụ)
  function contextSentence(range, phrase) {
    let node = range.commonAncestorContainer;
    if (node.nodeType === 3) node = node.parentElement;
    // Leo lên khối chứa đủ dài (đoạn văn / lượt thoại)
    while (node && node !== document.body && (node.textContent || '').trim().length < 40) {
      node = node.parentElement;
    }
    const text = ((node && node.textContent) || '').replace(/\s+/g, ' ').replace(/[‿↗↘]/g, ' ');
    const sentences = text.match(/[^.!?]+[.!?]?/g) || [text];
    const low = phrase.toLowerCase();
    const hit = sentences.find((s) => s.toLowerCase().includes(low));
    let s = (hit || '').trim().replace(/^["“'*\s]+|["”'*\s]+$/g, '');
    // Bỏ câu có tiếng Việt (dấu) hoặc quá dài/quá ngắn
    if (/[ăâđêôơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/i.test(s)) return '';
    if (s.length > 220 || s.split(' ').length < 4) return '';
    return s;
  }

  // ---------- Nút nổi ----------
  function hideFloat() {
    if (floatBtn) floatBtn.style.display = 'none';
  }

  function ensureFloat() {
    if (floatBtn) return floatBtn;
    floatBtn = document.createElement('button');
    floatBtn.type = 'button';
    floatBtn.className = 'sel-float';
    floatBtn.innerHTML = '➕ Thêm vào thẻ của tôi';
    floatBtn.addEventListener('mousedown', (e) => e.preventDefault()); // giữ vùng chọn
    floatBtn.addEventListener('click', () => {
      hideFloat();
      if (pending) openAddModal(pending);
    });
    document.body.appendChild(floatBtn);
    return floatBtn;
  }

  function onSelectionDone() {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || !sel.rangeCount) { hideFloat(); return; }
    const range = sel.getRangeAt(0);
    const main = document.getElementById('app-main');
    let anc = range.commonAncestorContainer;
    if (anc.nodeType === 3) anc = anc.parentElement;
    if (!main || !main.contains(anc) || anc.closest('input, textarea, .sel-modal')) { hideFloat(); return; }
    const phrase = cleanPhrase(sel.toString());
    const words = phrase ? phrase.split(' ').length : 0;
    if (!phrase || words > MAX_WORDS || !/[A-Za-z]/.test(phrase) || phrase.length > 60) { hideFloat(); return; }

    pending = { text: phrase, context: contextSentence(range, phrase), code: currentLessonCode() };
    const rect = range.getBoundingClientRect();
    const btn = ensureFloat();
    btn.style.display = 'block';
    const bw = btn.offsetWidth || 200;
    const left = Math.min(window.innerWidth - bw - 8, Math.max(8, rect.left + rect.width / 2 - bw / 2));
    // Đặt dưới vùng chọn (trên điện thoại, menu sao chép của hệ thống thường nằm phía trên)
    let top = rect.bottom + 10;
    if (top + 44 > window.innerHeight) top = rect.top - 50;
    btn.style.left = left + 'px';
    btn.style.top = top + 'px';
  }

  // ---------- Tra cứu ----------
  async function fetchJSON(url, ms) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), ms || 7000);
    try {
      const r = await fetch(url, { signal: ctrl.signal });
      if (!r.ok) return null;
      return await r.json();
    } catch (_) {
      return null;
    } finally {
      clearTimeout(t);
    }
  }

  async function translateVi(text) {
    if (!text) return '';
    const j = await fetchJSON('https://api.mymemory.translated.net/get?langpair=en|vi&q=' + encodeURIComponent(text));
    const out = j && j.responseData && j.responseData.translatedText;
    if (!out || /MYMEMORY WARNING|QUERY LENGTH LIMIT/i.test(out)) return '';
    return out;
  }

  async function lookupDict(phrase) {
    if (phrase.split(' ').length > 3) return null;
    const j = await fetchJSON('https://api.dictionaryapi.dev/api/v2/entries/en/' + encodeURIComponent(phrase.toLowerCase()));
    if (!Array.isArray(j) || !j.length) return null;
    const e = j[0];
    const ipa = e.phonetic || ((e.phonetics || []).find((p) => p.text) || {}).text || '';
    let def = '', example = '', pos = '';
    for (const m of e.meanings || []) {
      for (const d of m.definitions || []) {
        if (!def) { def = d.definition; pos = m.partOfSpeech; }
        if (!example && d.example) example = d.example;
      }
    }
    return { ipa, def, example, pos };
  }

  // Nếu cụm từ đã có trong thẻ từ của bài -> dùng luôn dữ liệu chuẩn của bài
  function fromLesson(code, phrase) {
    const lessons = (window.PS.app && window.PS.app.lessons) || [];
    const low = phrase.toLowerCase();
    for (const l of lessons) {
      if (code && l.code !== code) continue;
      const hit = (l.lex || []).find((x) => x.phrase.toLowerCase().replace(/\s*\(.*?\)\s*/g, ' ').trim() === low);
      if (hit) return hit;
    }
    return null;
  }

  // ---------- Hộp thêm thẻ ----------
  function closeModal() {
    const m = document.querySelector('.sel-modal-backdrop');
    if (m) m.remove();
  }

  function field(id, label, value, multi, cls) {
    const tag = multi
      ? `<textarea id="${id}" rows="2">${esc(value)}</textarea>`
      : `<input id="${id}" type="text" value="${esc(value)}">`;
    return `<label class="sel-field ${cls || ''}"><span>${label}</span>${tag}</label>`;
  }

  function openAddModal(p) {
    closeModal();
    const storage = window.PS.storage;
    const dupIdx = storage.findCustomWord(p.text);
    const wrap = document.createElement('div');
    wrap.className = 'sel-modal-backdrop';
    wrap.innerHTML = `
      <div class="sel-modal" role="dialog" aria-modal="true" aria-label="Thêm thẻ từ">
        <div class="sel-head">
          <div>
            <div class="sel-kicker">📒 Thêm vào Bộ thẻ của tôi</div>
            <div class="sel-phrase">${esc(p.text)} <button type="button" class="btn btn-sm btn-soft" id="sel-say">🔊</button></div>
          </div>
          <button type="button" class="sel-x" id="sel-close" aria-label="Đóng">✕</button>
        </div>
        ${dupIdx >= 0 ? '<div class="sel-warn">Từ này đã có trong Bộ thẻ của bạn — lưu nữa sẽ tạo thẻ trùng.</div>' : ''}
        <div class="sel-status" id="sel-status"><span class="sel-spin"></span> Đang tra nghĩa và dịch ví dụ…</div>
        <div class="sel-grid">
          ${field('sel-phrase', 'Từ / cụm từ', p.text)}
          ${field('sel-ipa', 'Phiên âm (IPA)', '')}
          ${field('sel-vi', 'Nghĩa tiếng Việt', '')}
          ${field('sel-en', 'Nghĩa tiếng Anh', '', true)}
          ${field('sel-ex', 'Câu ví dụ', p.context, true)}
          ${field('sel-exvi', 'Dịch câu ví dụ', '', true)}
        </div>
        <p class="sel-note">Nghĩa tự động có thể chưa sát ngữ cảnh — bạn sửa lại cho đúng rồi bấm Lưu. Câu ví dụ lấy từ chính bài đang học.</p>
        <div class="sel-actions">
          <button type="button" class="btn btn-soft" id="sel-cancel">Hủy</button>
          <button type="button" class="btn btn-primary" id="sel-save">⭐ Lưu thẻ</button>
        </div>
      </div>`;
    document.body.appendChild(wrap);
    requestAnimationFrame(() => wrap.classList.add('show'));

    const $ = (id) => wrap.querySelector('#' + id);
    const setIfEmpty = (id, v) => { if (v && !$(id).value.trim()) $(id).value = v; };
    wrap.addEventListener('click', (e) => { if (e.target === wrap) closeModal(); });
    $('sel-close').onclick = closeModal;
    $('sel-cancel').onclick = closeModal;
    $('sel-say').onclick = () => window.PS.speech && window.PS.speech.speakSimple($('sel-phrase').value, 0.9);
    document.addEventListener('keydown', function escKey(e) {
      if (e.key === 'Escape') { closeModal(); document.removeEventListener('keydown', escKey); }
    });

    $('sel-save').onclick = () => {
      const word = {
        phrase: $('sel-phrase').value.trim(),
        ipa: $('sel-ipa').value.trim(),
        vi: $('sel-vi').value.trim(),
        en: $('sel-en').value.trim(),
        ex: $('sel-ex').value.trim(),
        exVi: $('sel-exvi').value.trim(),
        src: p.code || '',
      };
      if (!word.phrase) { toast('Chưa có từ để lưu.'); return; }
      if (!word.vi && !word.en) { toast('Hãy điền ít nhất nghĩa tiếng Việt hoặc tiếng Anh.'); $('sel-vi').focus(); return; }
      storage.addCustomWord(word);
      closeModal();
      window.getSelection().removeAllRanges();
      toast(`⭐ Đã thêm "${word.phrase}" vào Bộ thẻ của tôi — có trong mục Ôn thẻ hôm nay.`);
      if (window.PS.refreshNavBadge) window.PS.refreshNavBadge();
    };

    // Điền sẵn từ dữ liệu bài nếu có, rồi tra online cho phần còn trống
    const known = fromLesson(p.code, p.text);
    if (known) {
      $('sel-ipa').value = known.ipa || '';
      $('sel-vi').value = known.vi || '';
      $('sel-en').value = known.en || '';
      if (!p.context) $('sel-ex').value = known.ex || '';
    }
    (async () => {
      const [dict, vi] = await Promise.all([lookupDict(p.text), known ? Promise.resolve('') : translateVi(p.text)]);
      if (!document.body.contains(wrap)) return;
      if (dict) {
        setIfEmpty('sel-ipa', dict.ipa);
        setIfEmpty('sel-en', (dict.pos ? `(${dict.pos}) ` : '') + dict.def);
        setIfEmpty('sel-ex', dict.example);
      }
      setIfEmpty('sel-vi', vi);
      const exVi = await translateVi($('sel-ex').value.trim());
      if (!document.body.contains(wrap)) return;
      setIfEmpty('sel-exvi', exVi);
      const ok = $('sel-vi').value || $('sel-en').value;
      $('sel-status').innerHTML = ok
        ? '✅ Đã điền tự động — kiểm tra lại rồi bấm Lưu.'
        : '⚠️ Không tra được tự động (có thể do mất mạng). Bạn tự điền nghĩa nhé.';
      $('sel-status').classList.add(ok ? 'ok' : 'bad');
    })();
  }

  // ---------- Trang "Từ của tôi" ----------
  function renderMyWords(main) {
    const storage = window.PS.storage;
    const words = storage.getCustomWords();
    const list = words.map((w, i) => ({ w, i })).filter((x) => !x.w.deleted).reverse();
    main.innerHTML = `
      <div class="view-enter mw-page">
        <section class="mw-hero">
          <div>
            <div class="hero-kicker">📒 Từ của tôi</div>
            <h1 class="hero-title">${list.length} từ tự thêm</h1>
            <p class="hero-desc">Bôi đen bất kỳ từ hoặc cụm từ tiếng Anh nào trong bài (script, đáp án, tình huống…) rồi bấm <strong>➕ Thêm vào thẻ của tôi</strong>. Thẻ mới vào ôn tập ngay hôm nay.</p>
          </div>
          <a class="btn btn-primary" href="#/review/mydeck">🎴 Ôn Bộ thẻ của tôi</a>
        </section>
        ${list.length ? '' : '<div class="empty-state"><h2>Chưa có từ nào</h2><p>Mở một bài học, bôi đen từ bạn muốn nhớ để bắt đầu.</p><a class="btn btn-soft" href="#/lesson/C01/video">Mở bài C01</a></div>'}
        <div class="mw-grid">
          ${list.map(({ w, i }) => `
            <article class="mw-card">
              <div class="mw-top">
                <div>
                  <div class="mw-phrase">${esc(w.phrase)}</div>
                  ${w.ipa ? `<div class="mw-ipa">${esc(w.ipa)}</div>` : ''}
                </div>
                ${w.src ? (w.src.startsWith('topic:') ? `<a class="code-badge code-S" href="#/topics/${esc(w.src.slice(6))}">📚 Chủ đề</a>` : w.src.startsWith('yt:') ? `<a class="code-badge code-M" href="#/yt/${esc(w.src.slice(3))}">▶ Video</a>` : `<a class="code-badge code-${esc(w.src[0])}" href="#/lesson/${esc(w.src)}/video">${esc(w.src)}</a>`) : ''}
              </div>
              ${w.vi ? `<div class="mw-vi vi-text">${esc(w.vi)}</div>` : ''}
              ${w.en ? `<div class="mw-en">${esc(w.en)}</div>` : ''}
              ${w.ex ? `<div class="mw-ex">“${esc(w.ex)}”${w.exVi ? `<div class="vi-text mw-exvi">${esc(w.exVi)}</div>` : ''}</div>` : ''}
              <div class="mw-actions">
                <button type="button" class="btn btn-sm btn-soft" data-say="${i}">🔊 Nghe</button>
                <button type="button" class="btn btn-sm btn-soft" data-sayex="${i}" ${w.ex ? '' : 'disabled'}>🔊 Ví dụ</button>
                <button type="button" class="btn btn-sm btn-soft mw-del" data-del="${i}">🗑 Xóa</button>
              </div>
            </article>`).join('')}
        </div>
      </div>`;
    main.querySelectorAll('[data-say]').forEach((b) => b.onclick = () => window.PS.speech.speakSimple(words[b.dataset.say].phrase, 0.9));
    main.querySelectorAll('[data-sayex]').forEach((b) => b.onclick = () => window.PS.speech.speakSimple(words[b.dataset.sayex].ex, 0.95));
    main.querySelectorAll('[data-del]').forEach((b) => b.onclick = () => {
      const w = words[b.dataset.del];
      if (!confirm(`Xóa "${w.phrase}" khỏi Từ của tôi?`)) return;
      storage.deleteCustomWord(Number(b.dataset.del));
      toast('Đã xóa thẻ.');
      if (window.PS.refreshNavBadge) window.PS.refreshNavBadge();
      renderMyWords(main);
    });
  }

  // ---------- Gắn sự kiện ----------
  let timer = null;
  const schedule = () => { clearTimeout(timer); timer = setTimeout(onSelectionDone, 30); };
  document.addEventListener('mouseup', schedule);
  document.addEventListener('touchend', () => { clearTimeout(timer); timer = setTimeout(onSelectionDone, 350); });
  document.addEventListener('keyup', (e) => { if (e.shiftKey || e.key === 'Shift') schedule(); });
  document.addEventListener('selectionchange', () => {
    const s = window.getSelection();
    if (!s || s.isCollapsed) hideFloat();
  });
  window.addEventListener('scroll', hideFloat, { passive: true });
  window.addEventListener('hashchange', () => { hideFloat(); closeModal(); });

  window.PS.selection = { renderMyWords, openAddModal };
})();
