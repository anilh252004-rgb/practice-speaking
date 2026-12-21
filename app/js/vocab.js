/* =========================================================
   Từ vựng & collocation theo chủ đề (vocab.js)
   - Tải data/topics.json (20 chủ đề, mỗi mục: phrase, type, ipa, en, vi, level,
     priority, ex, exVi)
   - Trang #/topics và #/topics/<id>: lọc theo lĩnh vực, loại từ, "⭐ Nên học trước",
     tìm kiếm, nghe, thêm vào thẻ từ (từng từ hoặc cả nhóm ⭐)
   - Cung cấp danh sách từ để tô sáng trong hội thoại (video.js, youtube.js)
     và popup xem nhanh + nút "Thêm vào thẻ từ".
   ========================================================= */
(function () {
  'use strict';
  window.PS = window.PS || {};

  let topics = [];
  let flat = [];
  const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  const toast = (m) => window.PS.toast && window.PS.toast(m);
  const say = (t, r) => window.PS.speech && window.PS.speech.speakSimple(String(t).replace(/\((sb|sth|someone|something)\)|\b(sb|sth)\b/g, '').replace(/[()]/g, ''), r || 0.9);
  const TYPE_LABEL = { collocation: 'Collocation', vocab: 'Từ vựng', 'phrasal verb': 'Phrasal verb', idiom: 'Thành ngữ', expression: 'Mẫu câu' };

  async function load() {
    try {
      const r = await fetch('./data/topics.json?v=' + (window.PS_VERSION || ''), { cache: 'no-cache' });
      if (r.ok) topics = await r.json();
    } catch (_) { topics = []; }
    flat = [];
    topics.forEach((t) => (t.items || []).forEach((it) => flat.push(Object.assign({ topicId: t.id, topicName: t.name }, it))));
  }

  // Danh sách để tô sáng: ưu tiên từ ⭐ trước (khi chồng lấn, trình tô sáng chọn cụm dài hơn)
  function items() {
    return flat.slice().sort((a, b) => (b.priority ? 1 : 0) - (a.priority ? 1 : 0));
  }

  function inDeck(phrase) {
    return window.PS.storage.findCustomWord(phrase) >= 0;
  }

  function addItem(it) {
    if (inDeck(it.phrase)) return false;
    window.PS.storage.addCustomWord({
      phrase: it.phrase, ipa: it.ipa || '', en: it.en || '', vi: it.vi || '',
      ex: it.ex || '', exVi: it.exVi || '', tone: (TYPE_LABEL[it.type] || it.type || '') + (it.level ? ' · ' + it.level : ''),
      src: 'topic:' + it.topicId,
    });
    if (window.PS.refreshNavBadge) window.PS.refreshNavBadge();
    return true;
  }

  // ---------- Popup xem nhanh 1 từ (dùng khi bấm từ được tô sáng trong hội thoại) ----------
  function openItem(it, contextSentence) {
    const old = document.querySelector('.sel-modal-backdrop');
    if (old) old.remove();
    const wrap = document.createElement('div');
    wrap.className = 'sel-modal-backdrop';
    const had = inDeck(it.phrase);
    wrap.innerHTML = `
      <div class="sel-modal voc-pop" role="dialog" aria-modal="true" aria-label="Thẻ từ">
        <div class="sel-head">
          <div>
            <div class="sel-kicker">${it.priority ? '⭐ Nên học trước · ' : ''}${esc(it.topicName || '')}</div>
            <div class="sel-phrase">${esc(it.phrase)} <button type="button" class="btn btn-sm btn-soft" data-say>🔊</button></div>
            <div class="voc-meta"><span class="voc-type t-${esc((it.type || '').replace(/\s/g, '-'))}">${esc(TYPE_LABEL[it.type] || it.type)}</span><span class="voc-lv">${esc(it.level || '')}</span>${it.ipa ? `<span class="mw-ipa">${esc(it.ipa)}</span>` : ''}</div>
          </div>
          <button type="button" class="sel-x" data-close aria-label="Đóng">✕</button>
        </div>
        <div class="mw-vi vi-text voc-vi">${esc(it.vi)}</div>
        <div class="mw-en">${esc(it.en)}</div>
        ${it.ex ? `<div class="mw-ex">“${esc(it.ex)}” <button type="button" class="btn btn-sm btn-soft" data-sayex>🔊</button><div class="vi-text mw-exvi">${esc(it.exVi || '')}</div></div>` : ''}
        ${contextSentence ? `<div class="voc-ctx"><span>Trong bài:</span> “${esc(contextSentence)}”</div>` : ''}
        <div class="sel-actions">
          <a class="btn btn-soft" href="#/topics/${esc(it.topicId)}">📚 Xem chủ đề</a>
          <button type="button" class="btn ${had ? 'btn-soft' : 'btn-primary'}" data-add ${had ? 'disabled' : ''}>${had ? '✓ Đã có trong thẻ' : '➕ Thêm vào thẻ từ'}</button>
        </div>
      </div>`;
    document.body.appendChild(wrap);
    requestAnimationFrame(() => wrap.classList.add('show'));
    const close = () => wrap.remove();
    wrap.addEventListener('click', (e) => { if (e.target === wrap || e.target.closest('[data-close]')) close(); });
    wrap.querySelector('[data-say]').onclick = () => say(it.phrase);
    const sx = wrap.querySelector('[data-sayex]');
    if (sx) sx.onclick = () => say(it.ex, 0.95);
    const add = wrap.querySelector('[data-add]');
    add.onclick = () => {
      if (addItem(it)) {
        toast(`⭐ Đã thêm "${it.phrase}" vào Bộ thẻ của tôi.`);
        add.textContent = '✓ Đã có trong thẻ'; add.disabled = true; add.classList.replace('btn-primary', 'btn-soft');
        document.querySelectorAll('.lex-hit.lex-topic').forEach((b) => {
          if (b.dataset.phrase === it.phrase) b.classList.add('in-deck');
        });
      }
    };
  }

  // ---------- Trang danh sách chủ đề ----------
  const ui = { area: 'all', type: 'all', star: false, q: '' };

  function renderTopics(main, topicId) {
    if (!topics.length) {
      main.innerHTML = '<div class="empty-state"><h2>Chưa tải được danh sách từ vựng</h2><p>Kiểm tra kết nối mạng rồi tải lại trang.</p></div>';
      return;
    }
    const areas = [...new Set(topics.map((t) => t.area))];
    const total = flat.length;
    const stars = flat.filter((x) => x.priority).length;
    const owned = flat.filter((x) => inDeck(x.phrase)).length;
    const topic = topicId ? topics.find((t) => t.id === topicId) : null;

    main.innerHTML = `
      <div class="view-enter voc-page">
        <section class="mw-hero voc-hero">
          <div>
            <div class="hero-kicker">📚 Từ vựng & Collocation theo chủ đề</div>
            <h1 class="hero-title">${topics.length} chủ đề · ${total} cụm từ</h1>
            <p class="hero-desc">⭐ ${stars} cụm <strong>nên học trước</strong> cho mục tiêu công sở – thu mua – logistics. Bạn đã lưu ${owned}/${total} vào thẻ. Các cụm này cũng được <span class="voc-demo">tô sáng</span> trong hội thoại của mọi bài.</p>
          </div>
        </section>
        <div class="voc-layout">
          <aside class="voc-side card-surface">
            <a href="#/topics" class="voc-tlink ${!topic ? 'on' : ''}">🗂️ Tất cả chủ đề</a>
            ${areas.map((a) => `
              <div class="voc-area">${esc(a)}</div>
              ${topics.filter((t) => t.area === a).map((t) => {
                const have = t.items.filter((x) => inDeck(x.phrase)).length;
                return `<a href="#/topics/${esc(t.id)}" class="voc-tlink ${topic && topic.id === t.id ? 'on' : ''}"><span>${esc(t.icon || '•')} ${esc(t.name)}</span><small>${have}/${t.items.length}</small></a>`;
              }).join('')}`).join('')}
          </aside>
          <section class="voc-main">
            <div class="voc-tools card-surface">
              <input type="search" id="voc-q" placeholder="Tìm cụm từ, nghĩa tiếng Việt…" value="${esc(ui.q)}">
              <select id="voc-type" class="yt-select">
                <option value="all">Mọi loại</option>
                ${Object.keys(TYPE_LABEL).map((k) => `<option value="${k}" ${ui.type === k ? 'selected' : ''}>${TYPE_LABEL[k]}</option>`).join('')}
              </select>
              ${topic ? '' : `<select id="voc-area" class="yt-select"><option value="all">Mọi lĩnh vực</option>${areas.map((a) => `<option ${ui.area === a ? 'selected' : ''}>${esc(a)}</option>`).join('')}</select>`}
              <label class="voc-star"><input type="checkbox" id="voc-star" ${ui.star ? 'checked' : ''}> ⭐ Chỉ từ nên học trước</label>
            </div>
            <div id="voc-list"></div>
          </section>
        </div>
      </div>`;

    const listEl = main.querySelector('#voc-list');
    function draw() {
      const q = ui.q.trim().toLowerCase();
      const show = (topic ? [topic] : topics.filter((t) => ui.area === 'all' || t.area === ui.area));
      listEl.innerHTML = show.map((t) => {
        const its = t.items.filter((it) => (ui.type === 'all' || it.type === ui.type) && (!ui.star || it.priority)
          && (!q || (it.phrase + ' ' + it.vi + ' ' + it.en).toLowerCase().includes(q)));
        if (!its.length) return '';
        const starLeft = t.items.filter((x) => x.priority && !inDeck(x.phrase)).length;
        return `
          <section class="voc-topic">
            <div class="voc-topic-head">
              <h2>${esc(t.icon || '')} ${esc(t.name)} <small>${esc(t.nameEn || '')}</small></h2>
              <button type="button" class="btn btn-sm ${starLeft ? 'btn-primary' : 'btn-soft'}" data-addstar="${esc(t.id)}" ${starLeft ? '' : 'disabled'}>${starLeft ? `⭐ Thêm ${starLeft} từ nên học vào thẻ` : '✓ Đã thêm đủ từ ⭐'}</button>
            </div>
            <div class="voc-grid">
              ${its.map((it) => {
                const has = inDeck(it.phrase);
                const k = flat.findIndex((x) => x.topicId === t.id && x.phrase === it.phrase);
                return `
                <article class="voc-card ${it.priority ? 'is-star' : ''}">
                  <div class="voc-card-top">
                    <div class="mw-phrase">${it.priority ? '<span class="voc-badge-star" title="Nên học trước">⭐</span>' : ''}${esc(it.phrase)}</div>
                    <span class="voc-lv">${esc(it.level)}</span>
                  </div>
                  <div class="voc-meta"><span class="voc-type t-${esc(it.type.replace(/\s/g, '-'))}">${esc(TYPE_LABEL[it.type] || it.type)}</span>${it.ipa ? `<span class="mw-ipa">${esc(it.ipa)}</span>` : ''}</div>
                  <div class="mw-vi vi-text">${esc(it.vi)}</div>
                  <div class="mw-en">${esc(it.en)}</div>
                  <div class="mw-ex">“${esc(it.ex)}”<div class="vi-text mw-exvi">${esc(it.exVi)}</div></div>
                  <div class="mw-actions">
                    <button type="button" class="btn btn-sm btn-soft" data-say="${k}">🔊</button>
                    <button type="button" class="btn btn-sm btn-soft" data-sayex="${k}">🔊 Ví dụ</button>
                    <button type="button" class="btn btn-sm ${has ? 'btn-soft' : 'btn-primary'} voc-add" data-add="${k}" ${has ? 'disabled' : ''}>${has ? '✓ Đã có' : '➕ Thẻ từ'}</button>
                  </div>
                </article>`;
              }).join('')}
            </div>
          </section>`;
      }).join('') || '<div class="empty-state"><h2>Không có cụm từ phù hợp</h2><p>Thử bỏ bớt bộ lọc.</p></div>';
    }
    draw();

    const page = main.querySelector('.voc-page');
    page.addEventListener('click', (e) => {
      const b = e.target.closest('[data-say],[data-sayex],[data-add],[data-addstar]');
      if (!b) return;
      if (b.dataset.say !== undefined) say(flat[b.dataset.say].phrase);
      else if (b.dataset.sayex !== undefined) say(flat[b.dataset.sayex].ex, 0.95);
      else if (b.dataset.add !== undefined) {
        const it = flat[b.dataset.add];
        if (addItem(it)) { toast(`⭐ Đã thêm "${it.phrase}" vào thẻ.`); b.textContent = '✓ Đã có'; b.disabled = true; b.classList.replace('btn-primary', 'btn-soft'); }
      } else if (b.dataset.addstar !== undefined) {
        const t = topics.find((x) => x.id === b.dataset.addstar);
        let n = 0;
        t.items.filter((x) => x.priority).forEach((x) => { if (addItem(Object.assign({ topicId: t.id }, x))) n++; });
        toast(`⭐ Đã thêm ${n} từ nên học của "${t.name}" vào thẻ — vào mục Ôn thẻ để học.`);
        renderTopics(main, topicId);
      }
    });
    const bind = (id, key, ev, fn) => { const el = main.querySelector('#' + id); if (el) el.addEventListener(ev, () => { ui[key] = fn(el); draw(); }); };
    bind('voc-q', 'q', 'input', (el) => el.value);
    bind('voc-type', 'type', 'change', (el) => el.value);
    bind('voc-area', 'area', 'change', (el) => el.value);
    bind('voc-star', 'star', 'change', (el) => el.checked);
  }

  window.PS.vocab = { load, items, openItem, renderTopics, addItem, inDeck };
})();
