/* =========================================================
   Tài liệu riêng (library.js) — trang #/lib
   Người dùng nạp file .txt/.md từ máy mình; web tách thành các bài (nhóm P) và
   chỉ lưu trong localStorage của trình duyệt này (KHÔNG tải lên máy chủ).
   ========================================================= */
(function () {
  'use strict';
  window.PS = window.PS || {};

  const KEY = 'ps_private_docs';
  const MAX_WORDS = 26;
  const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  const toast = (m) => window.PS.toast && window.PS.toast(m);
  const HEAD = /^(?:#{1,3}\s+(.+)|((?:FCE|CAE|CFE|CPE|PET|KET|IELTS|TOEIC|A2|B1|B2|C1|C2)\s*\d{1,3})|((?:Unit|Dialogue|Conversation|Lesson|Chapter|Bài)\s+\d{1,3}\b.{0,60}))$/i;

  function getDocs() {
    try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch (_) { return []; }
  }
  function saveDocs(docs) {
    try { localStorage.setItem(KEY, JSON.stringify(docs)); return true; } catch (_) { return false; }
  }

  // ---------- Tách văn bản ----------
  function clean(t) {
    return t.replace(/\d{0,2}\s*\[pause[^\]]*\]/gi, ' ')
      .replace(/([a-z]{2,})- ([a-z]{2,})/g, (m, a, b) => (/^(and|or|to)$/.test(b) ? m : a + b)) // từ bị ngắt dòng
      .replace(/\s+/g, ' ').replace(/^[\s.…]+/, '').trim();
  }

  function toChunks(text) {
    const sents = text.match(/[^.!?…]+(?:[.!?…]+["'’”)]*|$)\s*/g) || [text];
    const out = [];
    let cur = '';
    sents.forEach((s) => {
      const joined = (cur + ' ' + s.trim()).trim();
      if (cur && joined.split(/\s+/).length > MAX_WORDS) { out.push(cur); cur = s.trim(); } else cur = joined;
    });
    if (cur) out.push(cur);
    return out.filter((x) => /[a-z]/i.test(x));
  }

  function parseSection(lines) {
    const parts = [];
    let cur = null;
    let num = 0;
    let part = '';
    const open = (sp) => { cur = { sp, buf: [] }; parts.push(cur); };
    lines.forEach((raw) => {
      const l = raw.trim();
      if (!l) return;
      if (/^(…|\.{1,3})$/.test(l)) { num = 0; return; }
      let m;
      if ((m = l.match(/^((?:Part|Extract|Text)\s+(?:\d+|One|Two|Three|Four|Five))\s*$/i))) { part = m[1]; num = 0; open(part); return; }
      if ((m = l.match(/^Speaker\s+(\d|I)\b[:.]?\s*(.*)$/))) { open('Speaker ' + (m[1] === 'I' ? '1' : m[1])); if (m[2]) cur.buf.push(m[2]); return; }
      if ((m = l.match(/^([A-H])$/))) { open('Đoạn ' + m[1]); return; }
      if ((m = l.match(/^(\d)[.)]?\s+(?=["'‘“A-Z])(.*)$/)) && Number(m[1]) === num + 1) { num += 1; open('Speaker ' + num); cur.buf.push(m[2]); return; }
      if ((m = l.match(/^([A-Z][\w.' ]{0,18}):\s+(.+)$/))) { open(m[1]); cur.buf.push(m[2]); return; }
      if (!cur) open('Người nói');
      cur.buf.push(l);
    });
    const turns = [];
    parts.forEach((p) => toChunks(clean(p.buf.join(' '))).forEach((text) => turns.push({ sp: p.sp, text })));
    return turns;
  }

  function parseDoc(raw) {
    const lines = raw.replace(/^\uFEFF/, '').replace(/\r/g, '').split('\n');
    const secs = [];
    let cur = { title: '', lines: [] };
    lines.forEach((l) => {
      const m = l.trim().match(HEAD);
      if (m) { secs.push(cur); cur = { title: (m[1] || m[2] || m[3]).trim(), lines: [] }; } else cur.lines.push(l);
    });
    secs.push(cur);
    const hasHeads = secs.length > 1;
    return secs.filter((s) => (hasHeads ? s.title : true))
      .map((s) => ({ title: s.title || 'Toàn văn', turns: parseSection(s.lines) }))
      .filter((s) => s.turns.length);
  }

  // Thẻ từ của bài: cụm trong kho chủ đề (vocab.js) có xuất hiện trong lời thoại
  function findLex(turns) {
    const items = (window.PS.vocab && window.PS.vocab.items()) || [];
    if (!items.length) return [];
    const text = turns.map((t) => t.text).join('\n');
    const hit = new Set();
    window.PS.video.buildLexMatchers(items).forEach(({ idx, re }) => { re.lastIndex = 0; if (re.test(text)) hit.add(idx); });
    return [...hit].slice(0, 12).map((i) => {
      const x = items[i];
      return { phrase: x.phrase, ipa: x.ipa, en: x.en, vi: x.vi, tone: x.level || '', ex: x.ex, exVi: x.exVi };
    });
  }

  // ---------- Chuyển thành bài học cho app ----------
  function buildLessons() {
    const lessons = [];
    const vi = {};
    getDocs().forEach((d) => d.sections.forEach((s) => {
      const lines = s.turns.map((t) => ({ sp: t.sp, role: '', text: t.text }));
      const speakers = [...new Set(s.turns.map((t) => t.sp))];
      const shadow = s.turns.filter((t) => { const n = t.text.split(/\s+/).length; return n >= 8 && n <= 26; }).slice(0, 4);
      lessons.push({
        code: s.code, group: 'P', groupName: 'Tài liệu riêng', title: `${s.title} · ${d.name}`,
        meta: { 'Nguồn': esc(d.name), 'Số người nói': String(speakers.length), 'Lưu ở': 'Trình duyệt này' },
        notes: [],
        b1: {
          lines,
          intro: '<p><strong>Cách học:</strong> Lần 1 bật <em>Nghe mù</em> để bắt ý chính từng người nói, lần 2 mở lời thoại, lần 3 nói đuổi theo.</p>',
          questions: '<ol><li>Mỗi người nói về việc gì? Tóm tắt trong 1 câu tiếng Anh.</li><li>Thái độ hoặc cảm xúc của từng người là gì? Từ nào cho bạn biết điều đó?</li><li>Chi tiết nào dễ gây nhầm giữa các người nói?</li></ol>',
          traps: '', link: '',
        },
        lex: s.lex || [], lexInfo: '', mistakes: '',
        b3: { lines: [], shadow: shadow.map((t) => ({ mark: t.text, note: esc((t.vi || '')) })) },
        b4: '<p><strong>Kể lại bằng lời của bạn:</strong> chọn 1 người nói, che lời thoại, kể lại câu chuyện của họ trong 45 giây ở ngôi thứ ba (<em>She said that…, He ended up…</em>).</p><p>Sau đó đóng vai người đó và trả lời: <em>What happened next? How do you feel about it now?</em></p>',
        b5: '<p><strong>Nói về bạn:</strong> kể một trải nghiệm tương tự trong 60–90 giây theo khung: bối cảnh → chuyện xảy ra → cảm xúc → điều rút ra.</p><p>Dùng lại ít nhất 2 cụm trong tab Thẻ từ. Muốn được chữa lỗi thì dán phần trả lời cho Claude.</p>',
        answers: '<p>Tài liệu gốc không kèm đáp án. Hãy mở lời thoại ở tab Video để đối chiếu.</p>',
        statelog: `STATE_LOG:\n  Ngày: YYYY-MM-DD\n  Mã phiên: ${s.code} – ${s.title}\n  USED_SCENARIOS:\n    - ${s.code} (kể lại + nói về mình)\n  LEXICAL_BANK_USED:\n    - [điền]\n  COLLOCATION_ERRORS:\n    - [điền]\n  Ghi chú: [điền]`,
        links: '',
      });
      vi[s.code] = { b1: s.turns.map((t) => t.vi || ''), b3: [], ex: (s.lex || []).map((x) => x.exVi || '') };
    }));
    return { lessons, vi };
  }

  function importText(name, raw) {
    const sections = parseDoc(raw);
    if (!sections.length) { toast('Không tìm thấy đoạn tiếng Anh nào trong file.'); return 0; }
    const docs = getDocs().filter((d) => d.name !== name); // nạp lại cùng tên = thay bản cũ
    const used = docs.reduce((mx, d) => Math.max(mx, ...d.sections.map((s) => Number(s.code.slice(1)))), 0);
    sections.forEach((s, i) => { s.code = 'P' + String(used + i + 1).padStart(2, '0'); s.lex = findLex(s.turns); });
    docs.push({ name, added: new Date().toISOString().slice(0, 10), sections });
    if (!saveDocs(docs)) { toast('Trình duyệt hết chỗ lưu. Hãy xóa bớt tài liệu cũ.'); return 0; }
    window.PS.app.mergePrivate();
    return sections.length;
  }

  // ---------- Dịch 1 bài (MyMemory, chỉ khi người dùng bấm) ----------
  async function translateSection(code, onProgress) {
    const docs = getDocs();
    const sec = docs.flatMap((d) => d.sections).find((s) => s.code === code);
    if (!sec) return 'Không tìm thấy bài.';
    for (let i = 0; i < sec.turns.length; i++) {
      if (sec.turns[i].vi) continue;
      onProgress(i + 1, sec.turns.length);
      const r = await window.PS.youtube.translate(sec.turns[i].text);
      if (!r.ok) { saveDocs(docs); window.PS.app.mergePrivate(); return 'Dịch vụ dịch tạm dừng (có thể hết lượt trong ngày). Phần đã dịch vẫn được giữ.'; }
      sec.turns[i].vi = r.ok;
    }
    saveDocs(docs);
    window.PS.app.mergePrivate();
    return '';
  }

  // ---------- Trang #/lib ----------
  function render(main) {
    const docs = getDocs();
    main.innerHTML = `
      <div class="view-enter lib-page">
        <section class="mw-hero">
          <div>
            <div class="hero-kicker">📂 Tài liệu riêng</div>
            <h1 class="hero-title">Biến file của bạn thành bài học</h1>
            <p class="hero-desc">Chọn file lời thoại (.txt, .md). Web tự tách thành từng bài có video giọng đọc, tô sáng cụm từ, thẻ từ và shadowing. 🔒 File <strong>chỉ lưu trong trình duyệt này</strong>, không đăng lên mạng.</p>
          </div>
        </section>
        <label class="lib-drop card-surface" id="lib-drop">
          <input type="file" id="lib-file" accept=".txt,.md,text/plain" hidden>
          <span class="lib-ico">📄</span><b>Bấm để chọn file</b><small>hoặc kéo thả file vào đây</small>
        </label>
        ${docs.map((d, k) => `
          <section class="lib-doc">
            <div class="voc-topic-head"><h2>${esc(d.name)} <small>${d.sections.length} bài · nạp ${esc(d.added)}</small></h2>
              <button type="button" class="btn btn-sm btn-soft" data-del="${k}">🗑 Xóa</button></div>
            <div class="lib-grid">${d.sections.map((s) => {
              const tr = s.turns.filter((t) => t.vi).length;
              return `<article class="lib-card">
                <a href="#/lesson/${s.code}/video"><span class="code-badge code-P">${s.code}</span> <b>${esc(s.title)}</b></a>
                <p>${esc(s.turns[0].text.slice(0, 90))}…</p>
                <div class="lib-foot"><small>${s.turns.length} lượt · ${s.lex.length} thẻ từ</small>
                <button type="button" class="btn btn-sm btn-soft" data-tr="${s.code}" ${tr === s.turns.length ? 'disabled' : ''}>${tr === s.turns.length ? '✓ Đã dịch' : '🇻🇳 Dịch'}</button></div>
              </article>`;
            }).join('')}</div>
          </section>`).join('')}
      </div>`;

    const take = async (f) => {
      if (!f) return;
      const n = importText(f.name.replace(/\.(txt|md)$/i, ''), await f.text());
      if (n) { toast(`📂 Đã tạo ${n} bài từ "${f.name}".`); render(main); }
    };
    const drop = main.querySelector('#lib-drop');
    main.querySelector('#lib-file').addEventListener('change', (e) => take(e.target.files[0]));
    drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
    drop.addEventListener('dragleave', () => drop.classList.remove('over'));
    drop.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('over'); take(e.dataTransfer.files[0]); });
    main.querySelectorAll('[data-del]').forEach((b) => { b.onclick = () => {
      const d = docs[Number(b.dataset.del)];
      if (!window.confirm(`Xóa "${d.name}" khỏi trình duyệt? File trên máy bạn không bị ảnh hưởng.`)) return;
      saveDocs(getDocs().filter((x) => x.name !== d.name));
      window.PS.app.mergePrivate();
      render(main);
    }; });
    main.querySelectorAll('[data-tr]').forEach((b) => { b.onclick = async () => {
      main.querySelectorAll('[data-tr]').forEach((x) => { x.disabled = true; });
      const err = await translateSection(b.dataset.tr, (i, n) => { b.textContent = `Đang dịch ${i}/${n}`; });
      toast(err || '🇻🇳 Đã dịch xong bài này.');
      if (document.body.contains(b)) render(main);
    }; });
  }

  window.PS.library = { render, buildLessons, parseDoc, importText };
})();
