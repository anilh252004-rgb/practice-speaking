/* ==========================================================================
   speech.js — Quản lý phát âm bằng Web Speech API (speechSynthesis)
   - Ưu tiên giọng tiếng Anh en-GB / en-US
   - Phân giọng riêng cho từng nhân vật (khác voice và/hoặc pitch)
   - Tách câu dài theo từng câu để tránh lỗi ngắt giữa chừng
   - Hỗ trợ sự kiện boundary cho phụ đề karaoke (fallback tô cả câu)
   - Chế độ dự phòng chạy theo thời gian khi trình duyệt không có speechSynthesis
   ========================================================================== */
(function () {
  window.PS = window.PS || {};

  const supported = typeof window !== 'undefined'
    && 'speechSynthesis' in window
    && typeof window.SpeechSynthesisUtterance !== 'undefined';

  let voices = [];
  let activeToken = 0; // tăng mỗi khi stop/phát mới để bỏ qua callback cũ
  let fallbackTimer = null;

  function loadVoices() {
    if (!supported) return [];
    const list = window.speechSynthesis.getVoices() || [];
    if (list.length) {
      voices = list;
    }
    return voices;
  }

  if (supported) {
    loadVoices();
    if ('onvoiceschanged' in window.speechSynthesis) {
      window.speechSynthesis.onvoiceschanged = loadVoices;
    }
  }

  // Lọc và sắp xếp giọng tiếng Anh ưu tiên en-GB / en-US (giọng tự nhiên trước)
  function getEnglishVoices() {
    const all = voices.length ? voices : loadVoices();
    const en = all.filter((v) => /^en([-_]|$)/i.test(v.lang || ''));
    const score = (v) => {
      let s = 0;
      const lang = (v.lang || '').toLowerCase();
      const name = (v.name || '').toLowerCase();
      if (lang.startsWith('en-gb')) s += 40;
      else if (lang.startsWith('en-us')) s += 38;
      else s += 20;
      if (/natural|neural|google|microsoft|samantha|daniel|libby|sonia|ryan|aria|guy/.test(name)) s += 25;
      if (v.localService) s += 5;
      return s;
    };
    return en.sort((a, b) => score(b) - score(a));
  }

  // Gán cấu hình giọng (voice + pitch) khác nhau cho danh sách nhân vật
  function assignSpeakerVoices(speakerNames) {
    const enVoices = getEnglishVoices();
    const pitches = [1.0, 1.12, 0.88, 1.06];
    const map = {};

    speakerNames.forEach((name, idx) => {
      let voice = null;
      if (enVoices.length > 0) {
        // Chọn giọng khác nhau nếu máy có nhiều giọng tiếng Anh
        voice = enVoices[idx % enVoices.length];
      }
      // Nếu cùng 1 voice do máy chỉ có 1 giọng, phân biệt rõ hơn bằng pitch
      const pitch = enVoices.length > idx ? pitches[idx % pitches.length] : (idx % 2 === 0 ? 0.94 : 1.14);
      map[name] = { voice, pitch };
    });
    return map;
  }

  /**
   * Tách văn bản dài thành từng câu nhỏ nhưng giữ chính xác vị trí offset
   * so với chuỗi gốc để tô sáng karaoke đúng từ.
   */
  function splitSentencesWithOffset(text) {
    const chunks = [];
    const regex = /[^.!?]+(?:[.!?]+["”']?|$)/g;
    let m;
    while ((m = regex.exec(text)) !== null) {
      const raw = m[0];
      const leadSpaces = raw.length - raw.trimStart().length;
      const clean = raw.trim();
      if (clean) {
        chunks.push({
          text: clean,
          offset: m.index + leadSpaces,
        });
      }
    }
    return chunks.length ? chunks : [{ text, offset: 0 }];
  }

  function stop() {
    activeToken++;
    if (fallbackTimer) {
      clearTimeout(fallbackTimer);
      fallbackTimer = null;
    }
    if (supported) {
      try {
        window.speechSynthesis.cancel();
      } catch (_) {}
    }
  }

  /**
   * Phát 1 lượt thoại đầy đủ (có tách câu dài, boundary karaoke, fallback timer).
   * opts: { text, speakerConfig, rate, onBoundary(charIndex), onNoBoundary(), onEnd(), onError() }
   */
  function speakTurn(opts) {
    stop();
    const token = activeToken;
    const text = (opts.text || '').trim();
    const rate = opts.rate || 1.0;

    if (!text) {
      if (opts.onEnd) opts.onEnd();
      return;
    }

    // Dự phòng khi trình duyệt không hỗ trợ speechSynthesis
    if (!supported) {
      if (opts.onNoBoundary) opts.onNoBoundary();
      const words = text.split(/\s+/).length;
      const ms = Math.max(1600, Math.round((words / 2.6) * 1000 / rate));
      fallbackTimer = setTimeout(() => {
        if (token !== activeToken) return;
        if (opts.onEnd) opts.onEnd();
      }, ms);
      return;
    }

    const chunks = splitSentencesWithOffset(text);
    let idx = 0;
    let sawBoundary = false;

    // Nếu sau 650ms kể từ khi bắt đầu đọc mà không thấy sự kiện boundary -> tô cả câu
    const noBoundaryGuard = setTimeout(() => {
      if (token === activeToken && !sawBoundary && opts.onNoBoundary) {
        opts.onNoBoundary();
      }
    }, 650);

    function playChunk() {
      if (token !== activeToken) {
        clearTimeout(noBoundaryGuard);
        return;
      }
      if (idx >= chunks.length) {
        clearTimeout(noBoundaryGuard);
        if (opts.onEnd) opts.onEnd();
        return;
      }

      const chunk = chunks[idx];
      const utt = new SpeechSynthesisUtterance(chunk.text);
      utt.lang = (opts.speakerConfig && opts.speakerConfig.voice && opts.speakerConfig.voice.lang) || 'en-GB';
      if (opts.speakerConfig && opts.speakerConfig.voice) {
        utt.voice = opts.speakerConfig.voice;
      }
      utt.rate = rate;
      utt.pitch = (opts.speakerConfig && opts.speakerConfig.pitch) || 1.0;

      utt.onboundary = (ev) => {
        if (token !== activeToken) return;
        if (typeof ev.charIndex === 'number') {
          sawBoundary = true;
          if (opts.onBoundary) {
            opts.onBoundary(chunk.offset + ev.charIndex);
          }
        }
      };

      // Thời lượng ước tính của câu: dùng khi máy không phát được tiếng
      // (onend đến quá sớm hoặc báo lỗi) để phụ đề vẫn chạy đúng nhịp.
      const estMs = Math.max(1200, Math.round((chunk.text.split(/\s+/).length / 2.6) * 1000 / rate));
      const t0 = Date.now();
      const nextChunk = () => {
        if (token !== activeToken) return;
        idx++;
        playChunk();
      };
      const silentFallback = () => {
        if (opts.onNoBoundary) opts.onNoBoundary();
        const remain = Math.max(0, estMs - (Date.now() - t0));
        fallbackTimer = setTimeout(nextChunk, remain);
      };

      utt.onend = () => {
        if (token !== activeToken) return;
        if (Date.now() - t0 < estMs * 0.3) { silentFallback(); return; }
        nextChunk();
      };

      utt.onerror = (ev) => {
        if (token !== activeToken) return;
        // 'interrupted' hoặc 'canceled' xảy ra khi người dùng chuyển câu -> bỏ qua
        if (ev && (ev.error === 'interrupted' || ev.error === 'canceled')) return;
        silentFallback();
      };

      try {
        window.speechSynthesis.speak(utt);
      } catch (err) {
        clearTimeout(noBoundaryGuard);
        if (opts.onError) opts.onError(err);
      }
    }

    playChunk();
  }

  // Phát nhanh 1 cụm từ hoặc 1 câu (dùng cho thẻ từ & shadowing)
  function speakSimple(text, rate, onEnd) {
    stop();
    const token = activeToken;
    const clean = (text || '').trim();
    if (!clean) {
      if (onEnd) onEnd();
      return;
    }

    if (!supported) {
      if (window.PS.toast) {
        window.PS.toast('Trình duyệt không hỗ trợ đọc giọng nói (Web Speech API).');
      }
      if (onEnd) onEnd();
      return;
    }

    const enVoices = getEnglishVoices();
    const utt = new SpeechSynthesisUtterance(clean);
    utt.lang = (enVoices[0] && enVoices[0].lang) || 'en-GB';
    if (enVoices[0]) utt.voice = enVoices[0];
    utt.rate = rate || 0.95;

    utt.onend = () => {
      if (token === activeToken && onEnd) onEnd();
    };
    utt.onerror = () => {
      if (token === activeToken && onEnd) onEnd();
    };
    window.speechSynthesis.speak(utt);
  }

  // Phát lặp N lần (mặc định 3 lần) kèm khoảng nghỉ cho Shadowing
  function speakRepeat(text, times, rate, onProgress, onDone) {
    stop();
    const token = activeToken;
    let current = 1;

    function runOnce() {
      if (token !== activeToken) return;
      if (onProgress) onProgress(current, times);

      const enVoices = getEnglishVoices();
      if (!supported) {
        fallbackTimer = setTimeout(() => {
          if (token !== activeToken) return;
          if (current < times) {
            current++;
            runOnce();
          } else if (onDone) {
            onDone();
          }
        }, 2200);
        return;
      }

      const utt = new SpeechSynthesisUtterance(text);
      utt.lang = (enVoices[0] && enVoices[0].lang) || 'en-GB';
      if (enVoices[0]) utt.voice = enVoices[0];
      utt.rate = rate || 0.92;

      utt.onend = () => {
        if (token !== activeToken) return;
        if (current < times) {
          current++;
          // Nghỉ 1.1 giây giữa các lần để người học nhại lại kịp nhịp
          fallbackTimer = setTimeout(runOnce, 1100);
        } else if (onDone) {
          onDone();
        }
      };
      utt.onerror = () => {
        if (token === activeToken && onDone) onDone();
      };
      window.speechSynthesis.speak(utt);
    }

    runOnce();
  }

  window.PS.speech = {
    supported,
    getEnglishVoices,
    assignSpeakerVoices,
    speakTurn,
    speakSimple,
    speakRepeat,
    stop,
  };
})();
