/* ==========================================================================
   storage.js — Quản lý localStorage (prefix ps_), tiến độ bài học,
   thuật toán lặp lại ngắt quãng (Leitner) và Bộ thẻ của tôi.
   ========================================================================== */
(function () {
  window.PS = window.PS || {};

  const KEYS = {
    PROGRESS: 'ps_progress',
    CARDS: 'ps_cards',
    MY_DECK: 'ps_my_deck',
    SHOW_VI: 'ps_show_vi',
    THEME: 'ps_theme',
    SPEED: 'ps_video_speed',
    CUSTOM: 'ps_custom_words',
  };

  // Mốc lặp lại theo hộp Leitner (box 0..5 -> 0, 1, 3, 7, 14, 30 ngày)
  const BOX_DAYS = [0, 1, 3, 7, 14, 30];

  function readJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (_) {
      return fallback;
    }
  }

  function writeJSON(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (_) {
      // Bỏ qua nếu bộ nhớ đầy hoặc chế độ ẩn danh chặn
    }
  }

  // Ngày hiện tại theo múi giờ máy người dùng dạng YYYY-MM-DD
  function todayStr() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function addDays(baseStr, days) {
    const [y, m, d] = baseStr.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    dt.setDate(dt.getDate() + days);
    const ny = dt.getFullYear();
    const nm = String(dt.getMonth() + 1).padStart(2, '0');
    const nd = String(dt.getDate()).padStart(2, '0');
    return `${ny}-${nm}-${nd}`;
  }

  function makeCardId(code, idx) {
    return `${code}::${idx}`;
  }

  function parseCardId(id) {
    const [code, idx] = id.split('::');
    return { code, idx: Number(idx) };
  }

  // ---------- Tiến độ bài học ----------
  function getProgressMap() {
    return readJSON(KEYS.PROGRESS, {});
  }

  function getLessonStatus(code) {
    const map = getProgressMap();
    return map[code] || 'todo'; // 'todo' | 'doing' | 'done'
  }

  function setLessonStatus(code, status) {
    const map = getProgressMap();
    map[code] = status;
    writeJSON(KEYS.PROGRESS, map);
    return status;
  }

  function markLessonVisited(code) {
    const cur = getLessonStatus(code);
    if (cur === 'todo') {
      setLessonStatus(code, 'doing');
    }
  }

  // ---------- Thẻ từ & Lặp lại ngắt quãng ----------
  function getCardsMap() {
    return readJSON(KEYS.CARDS, {});
  }

  function getCardState(cardId) {
    const map = getCardsMap();
    return map[cardId] || {
      box: 0,
      due: null,
      unsure: false,
      okStreak: 0,
      reviews: 0,
      lastReviewed: null,
    };
  }

  /**
   * Đánh giá 1 thẻ từ:
   * - 'good' (Nhớ rồi): tăng box (1->3->7->14->30 ngày). Nếu đang unsure, cần 2 lần
   *   liên tiếp 'Nhớ rồi' mới bỏ cờ unsure.
   * - 'hard' (Tạm nhớ): giữ nguyên box, hẹn 1 ngày sau, đặt okStreak = 0.
   * - 'unsure' (Chưa chắc): về box 0, gắn cờ unsure = true, hẹn hôm nay, okStreak = 0.
   */
  function rateCard(cardId, rating) {
    const map = getCardsMap();
    const prev = getCardState(cardId);
    const today = todayStr();
    const next = {
      ...prev,
      reviews: (prev.reviews || 0) + 1,
      lastReviewed: today,
    };

    if (rating === 'good') {
      const nextBox = Math.min(BOX_DAYS.length - 1, (prev.box || 0) + 1);
      next.box = nextBox;
      next.due = addDays(today, BOX_DAYS[nextBox]);
      if (prev.unsure) {
        next.okStreak = (prev.okStreak || 0) + 1;
        if (next.okStreak >= 2) {
          next.unsure = false;
          next.okStreak = 0;
        }
      } else {
        next.okStreak = (prev.okStreak || 0) + 1;
      }
    } else if (rating === 'hard') {
      next.box = Math.max(0, prev.box || 0);
      next.due = addDays(today, 1);
      next.okStreak = 0;
    } else {
      // 'unsure'
      next.box = 0;
      next.due = today;
      next.unsure = true;
      next.okStreak = 0;
    }

    map[cardId] = next;
    writeJSON(KEYS.CARDS, map);
    return next;
  }

  // Đánh dấu 1 thẻ cần ôn từ popup trong Script
  function markCardUnsure(cardId) {
    const map = getCardsMap();
    const prev = getCardState(cardId);
    const today = todayStr();
    map[cardId] = {
      ...prev,
      box: 0,
      due: today,
      unsure: true,
      okStreak: 0,
      reviews: Math.max(1, prev.reviews || 0),
    };
    writeJSON(KEYS.CARDS, map);
    return map[cardId];
  }

  // Trạng thái hiển thị: 'new' | 'unsure' | 'learning' | 'mastered'
  function getCardBadge(state) {
    if (!state || !state.reviews) {
      return { key: 'new', label: 'Mới', cls: 'cb-new' };
    }
    if (state.unsure) {
      return { key: 'unsure', label: 'Chưa chắc', cls: 'cb-unsure' };
    }
    if ((state.box || 0) >= 3) {
      return { key: 'mastered', label: 'Thuộc', cls: 'cb-mastered' };
    }
    return { key: 'learning', label: 'Đang ôn', cls: 'cb-learning' };
  }

  function isCardDue(state, today) {
    if (!state) return false;
    if (state.unsure) return true;
    if (state.reviews > 0 && state.due && state.due <= today) return true;
    return false;
  }

  // Gom thống kê toàn bộ thẻ của 23 bài
  function getReviewSummary(lessons) {
    const cardsMap = getCardsMap();
    const myDeck = getMyDeck();
    const today = todayStr();
    let dueCount = 0;
    let unsureCount = 0;
    let masteredCount = 0;
    let totalCards = 0;
    const dueIds = [];
    const unsureIds = [];

    lessons.forEach((lesson) => {
      (lesson.lex || []).forEach((lx, idx) => {
        if (lx && lx.deleted) return; // từ tự thêm đã xóa
        totalCards++;
        const id = makeCardId(lesson.code, idx);
        const st = cardsMap[id];
        if (!st) return;
        if (st.unsure) {
          unsureCount++;
          unsureIds.push(id);
        }
        if (isCardDue(st, today)) {
          dueCount++;
          dueIds.push(id);
        }
        if (!st.unsure && (st.box || 0) >= 3) {
          masteredCount++;
        }
      });
    });

    return {
      dueCount,
      unsureCount,
      myDeckCount: myDeck.length,
      masteredCount,
      totalCards,
      dueIds,
      unsureIds,
    };
  }

  /**
   * Tạo danh sách thẻ ngẫu nhiên cho chế độ Ôn ngẫu nhiên:
   * - mode = 'today': gom tất cả thẻ đến hạn + thẻ unsure; thẻ unsure có trọng số
   *   xuất hiện sớm/cao hơn (x3 trọng số ngẫu nhiên).
   * - mode = 'unsure': chỉ các thẻ có cờ unsure.
   * - mode = 'mydeck': các thẻ trong Bộ thẻ của tôi.
   * - mode = 'all': 20 thẻ ngẫu nhiên từ toàn bộ 23 bài (ưu tiên unsure/chưa thuộc).
   */
  function buildReviewQueue(lessons, mode) {
    const cardsMap = getCardsMap();
    const today = todayStr();
    const allItems = [];

    lessons.forEach((lesson) => {
      (lesson.lex || []).forEach((lexItem, idx) => {
        if (lexItem && lexItem.deleted) return; // từ tự thêm đã xóa
        const id = makeCardId(lesson.code, idx);
        allItems.push({
          id,
          code: lesson.code,
          group: lesson.group,
          lessonTitle: lesson.title,
          idx,
          lex: lexItem,
          state: cardsMap[id] || getCardState(id),
        });
      });
    });

    let pool = [];
    if (mode === 'unsure') {
      pool = allItems.filter((it) => it.state.unsure);
    } else if (mode === 'mydeck') {
      const deckSet = new Set(getMyDeck());
      pool = allItems.filter((it) => deckSet.has(it.id));
    } else if (mode === 'all') {
      pool = shuffleWeighted(allItems, (it) => (it.state.unsure ? 3 : 1)).slice(0, 20);
      return pool;
    } else {
      // 'today': thẻ đến hạn + thẻ unsure
      pool = allItems.filter((it) => isCardDue(it.state, today));
    }

    // Xáo trộn có trọng số: thẻ unsure được ưu tiên trọng số 3.2x xuất hiện sớm hơn
    return shuffleWeighted(pool, (it) => (it.state.unsure ? 3.2 : 1));
  }

  // Xáo trộn có trọng số (A-Res / Exponential key) — luôn ngẫu nhiên mỗi lần gọi
  function shuffleWeighted(items, weightFn) {
    return items
      .map((item) => {
        const w = Math.max(0.1, weightFn(item));
        const u = Math.max(1e-6, Math.random());
        const key = Math.pow(u, 1 / w); // trọng số lớn -> key lớn hơn trung bình
        return { item, key };
      })
      .sort((a, b) => b.key - a.key)
      .map((x) => x.item);
  }

  // ---------- Bộ thẻ của tôi ----------
  function getMyDeck() {
    const arr = readJSON(KEYS.MY_DECK, []);
    return Array.isArray(arr) ? arr : [];
  }

  function isInMyDeck(cardId) {
    return getMyDeck().includes(cardId);
  }

  function toggleMyDeck(cardId) {
    const arr = getMyDeck();
    const pos = arr.indexOf(cardId);
    let added = false;
    if (pos >= 0) {
      arr.splice(pos, 1);
    } else {
      arr.push(cardId);
      added = true;
    }
    writeJSON(KEYS.MY_DECK, arr);
    return added;
  }

  // ---------- Từ tự thêm (bôi đen trong bài) ----------
  // Lưu thành "bài ảo" mã MY; thẻ có id MY::<chỉ số>. Xóa = đánh dấu deleted để
  // không làm lệch chỉ số (lịch ôn của các thẻ khác giữ nguyên).
  function getCustomWords() {
    const arr = readJSON(KEYS.CUSTOM, []);
    return Array.isArray(arr) ? arr : [];
  }

  function findCustomWord(phrase) {
    const key = String(phrase || '').trim().toLowerCase();
    return getCustomWords().findIndex((w) => !w.deleted && w.phrase.toLowerCase() === key);
  }

  function addCustomWord(word) {
    const arr = getCustomWords();
    arr.push(Object.assign({ tone: 'Từ tự thêm', added: todayStr() }, word));
    writeJSON(KEYS.CUSTOM, arr);
    const id = makeCardId('MY', arr.length - 1);
    // Thẻ mới: đến hạn ôn ngay hôm nay + tự vào Bộ thẻ của tôi
    const map = getCardsMap();
    map[id] = { box: 0, due: todayStr(), unsure: false, okStreak: 0, reviews: 1, lastReviewed: null };
    writeJSON(KEYS.CARDS, map);
    if (!isInMyDeck(id)) toggleMyDeck(id);
    return id;
  }

  function deleteCustomWord(idx) {
    const arr = getCustomWords();
    if (!arr[idx]) return;
    arr[idx].deleted = true;
    writeJSON(KEYS.CUSTOM, arr);
    const id = makeCardId('MY', idx);
    if (isInMyDeck(id)) toggleMyDeck(id);
    const map = getCardsMap();
    delete map[id];
    writeJSON(KEYS.CARDS, map);
  }

  // Bài ảo chứa từ tự thêm, để dùng chung cơ chế ôn tập
  function getCustomLesson() {
    return { code: 'MY', group: 'M', groupName: 'Từ của tôi', title: 'Từ tự thêm', lex: getCustomWords() };
  }

  // ---------- Cài đặt giao diện ----------
  function getShowVi() {
    const val = localStorage.getItem(KEYS.SHOW_VI);
    return val === null ? true : val === '1';
  }

  function setShowVi(show) {
    try {
      localStorage.setItem(KEYS.SHOW_VI, show ? '1' : '0');
    } catch (_) {}
  }

  function getTheme() {
    const saved = localStorage.getItem(KEYS.THEME);
    if (saved === 'dark' || saved === 'light') return saved;
    if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
      return 'dark';
    }
    return 'light';
  }

  function setTheme(theme) {
    try {
      localStorage.setItem(KEYS.THEME, theme);
    } catch (_) {}
  }

  function getVideoSpeed() {
    const raw = parseFloat(localStorage.getItem(KEYS.SPEED));
    return [0.75, 0.9, 1.0, 1.15].includes(raw) ? raw : 1.0;
  }

  function setVideoSpeed(rate) {
    try {
      localStorage.setItem(KEYS.SPEED, String(rate));
    } catch (_) {}
  }

  window.PS.storage = {
    BOX_DAYS,
    todayStr,
    makeCardId,
    parseCardId,
    getProgressMap,
    getLessonStatus,
    setLessonStatus,
    markLessonVisited,
    getCardsMap,
    getCardState,
    rateCard,
    markCardUnsure,
    getCardBadge,
    isCardDue,
    getReviewSummary,
    buildReviewQueue,
    getMyDeck,
    isInMyDeck,
    toggleMyDeck,
    getCustomWords,
    findCustomWord,
    addCustomWord,
    deleteCustomWord,
    getCustomLesson,
    getShowVi,
    setShowVi,
    getTheme,
    setTheme,
    getVideoSpeed,
    setVideoSpeed,
  };
})();
