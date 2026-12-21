/* ==========================================================================
   shadowing.js — Tab 3: Luyện Shadowing 4 câu trọng tâm
   - Tô màu ký hiệu: CHỮ IN HOA (trọng âm), ‿ (nối âm), (t) (nuốt âm),
     / (ngắt hơi), ↗ ↘ (ngữ điệu)
   - Nghe mẫu, lặp 3 lần có nghỉ, và ghi âm giọng mình (MediaRecorder) để so sánh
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

  // Định dạng câu shadowing có màu trực quan cho từng loại ký hiệu
  function formatShadowMark(mark) {
    let html = escapeHtml(mark || '');
    // Âm bị nuốt trong ngoặc đơn, ví dụ (t), (te), (d)
    html = html.replace(/\(([a-zA-Z]{1,3})\)/g, '<span class="sh-elide" title="Âm bị nuốt">($1)</span>');
    // Chữ IN HOA (2+ ký tự liên tiếp) = trọng âm câu
    html = html.replace(/([A-ZÀ-Ỹ]{2,})/g, '<span class="sh-stress" title="Trọng âm câu">$1</span>');
    // Nối âm
    html = html.replace(/‿/g, '<span class="sh-link" title="Nối âm">‿</span>');
    // Ngắt hơi (chỉ khớp "/" độc lập có khoảng trắng, không đụng thẻ đóng HTML </span>)
    html = html.replace(/(^|\s)\/(?=\s|$)/g, '$1<span class="sh-pause" title="Ngắt hơi">/</span>');
    // Ngữ điệu lên / xuống
    html = html.replace(/↗/g, '<span class="sh-rise" title="Ngữ điệu lên">↗</span>');
    html = html.replace(/↘/g, '<span class="sh-fall" title="Ngữ điệu xuống">↘</span>');
    return html;
  }

  // Làm sạch ký hiệu Shadowing thành câu tiếng Anh tự nhiên cho Web Speech API
  function shadowToSpeech(mark) {
    let s = String(mark || '');
    // Trường hợp đặc biệt trong D01: MISS(t) -> missed
    s = s.replace(/MISS\(t\)/gi, 'missed');
    // Bỏ ngoặc đơn quanh âm nuốt để giữ nguyên từ đúng chính tả
    s = s.replace(/\(([a-zA-Z]{1,3})\)/g, '$1');
    // Nối âm & ký hiệu nhịp thành khoảng trắng
    s = s.replace(/‿/g, ' ');
    s = s.replace(/[↗↘/]/g, ' ');
    s = s.replace(/\s+/g, ' ').trim();
    // Chuyển thường để TTS không đánh vần nhầm từ in hoa như IN, ON, UP, FLAG
    s = s.toLowerCase();
    // Khôi phục đại từ I và một số viết tắt phổ biến
    s = s.replace(/\bi\b/g, 'I');
    s = s.replace(/\bi'(m|ve|ll|d)\b/g, "I'$1");
    s = s.replace(/\bp\s+o\b/g, 'P O');
    return s;
  }

  function mount(container, lesson) {
    const speech = window.PS.speech;
    const shadows = (lesson.b3 && lesson.b3.shadow) || [];
    const canRecord = Boolean(
      navigator.mediaDevices
      && navigator.mediaDevices.getUserMedia
      && typeof window.MediaRecorder !== 'undefined'
    );

    let speed = 0.9;
    let activeCardIdx = -1;
    let activeMode = null; // 'single' | 'repeat'
    let mediaRecorder = null;
    let mediaStream = null;
    let recordingIdx = -1;
    let recTimerId = null;
    let recSeconds = 0;
    const recordings = {}; // { idx: blobUrl }

    function stopRecording() {
      if (recTimerId) {
        clearInterval(recTimerId);
        recTimerId = null;
      }
      if (mediaRecorder && mediaRecorder.state !== 'inactive') {
        try { mediaRecorder.stop(); } catch (_) {}
      }
      if (mediaStream) {
        mediaStream.getTracks().forEach((t) => t.stop());
        mediaStream = null;
      }
      recordingIdx = -1;
    }

    function stopAudio() {
      speech.stop();
      activeCardIdx = -1;
      activeMode = null;
      updateCardStates();
    }

    function updateCardStates() {
      container.querySelectorAll('.shadow-card').forEach((card, idx) => {
        card.classList.toggle('is-playing', idx === activeCardIdx);
        const repBtn = card.querySelector('[data-sh-repeat]');
        if (repBtn && !(idx === activeCardIdx && activeMode === 'repeat')) {
          repBtn.textContent = '🔁 Lặp 3 lần';
          repBtn.classList.remove('btn-danger');
          repBtn.classList.add('btn-soft');
        }
        const recBtn = card.querySelector('[data-sh-rec]');
        if (recBtn) {
          if (idx === recordingIdx) {
            recBtn.innerHTML = `<span class="rec-dot"></span> Dừng ghi (${recSeconds}s)`;
            recBtn.className = 'btn btn-sm btn-danger';
          } else {
            recBtn.innerHTML = recordings[idx] ? '🎙️ Ghi lại' : '🎙️ Ghi âm giọng mình';
            recBtn.className = 'btn btn-sm btn-outline';
          }
        }
      });
    }

    function renderRecordingPlayer(idx) {
      const slot = container.querySelector(`#rec-slot-${idx}`);
      if (!slot) return;
      if (!recordings[idx]) {
        slot.innerHTML = '';
        return;
      }
      slot.innerHTML = `
        <div class="rec-playback">
          <span style="font-size:0.82rem; font-weight:700; color:var(--text-2);">🎧 Bản ghi của bạn:</span>
          <audio controls src="${recordings[idx]}"></audio>
          <button type="button" class="btn btn-sm btn-soft" data-sh-compare="${idx}">🔊 Nghe lại mẫu để so</button>
        </div>
      `;
    }

    container.innerHTML = `
      <div class="shadow-legend" aria-label="Chú giải ký hiệu luyện nói">
        <span class="legend-item"><span class="sh-stress">IN HOA</span> Trọng âm</span>
        <span class="legend-item"><span class="sh-link">‿</span> Nối âm</span>
        <span class="legend-item"><span class="sh-elide">(t)</span> Nuốt âm</span>
        <span class="legend-item"><span class="sh-pause">/</span> Ngắt hơi</span>
        <span class="legend-item"><span class="sh-rise">↗</span> Lên giọng</span>
        <span class="legend-item"><span class="sh-fall">↘</span> Xuống giọng</span>
        <div style="margin-left:auto; display:flex; align-items:center; gap:8px;">
          <label for="sh-speed" style="font-weight:700; color:var(--text-2);">Tốc độ:</label>
          <select id="sh-speed" class="speed-select" style="height:30px; font-size:0.82rem;">
            <option value="0.75">0.75x (Chậm)</option>
            <option value="0.9" selected>0.9x (Vừa)</option>
            <option value="1">1.0x (Tự nhiên)</option>
          </select>
        </div>
      </div>

      ${!canRecord ? `
        <div class="content-card" style="margin-bottom:14px; font-size:0.86rem; color:var(--text-2);">
          ℹ️ Trình duyệt hiện tại chưa hỗ trợ ghi âm trực tiếp (MediaRecorder / HTTPS). Bạn vẫn có thể luyện nghe và lặp 3 lần từng câu bên dưới.
        </div>
      ` : ''}

      <div class="shadow-list">
        ${shadows.map((item, idx) => `
          <article class="shadow-card" data-sh-card="${idx}">
            <div class="shadow-num">CÂU TRỌNG TÂM #${idx + 1}</div>
            <div class="shadow-mark">${formatShadowMark(item.mark)}</div>
            ${item.note ? `<div class="shadow-note rich-content">${item.note}</div>` : ''}
            <div class="shadow-controls">
              <button type="button" class="btn btn-sm btn-primary" data-sh-play="${idx}">🔊 Nghe mẫu</button>
              <button type="button" class="btn btn-sm btn-soft" data-sh-repeat="${idx}">🔁 Lặp 3 lần</button>
              ${canRecord ? `<button type="button" class="btn btn-sm btn-outline" data-sh-rec="${idx}">🎙️ Ghi âm giọng mình</button>` : ''}
            </div>
            <div id="rec-slot-${idx}"></div>
          </article>
        `).join('')}
      </div>
    `;

    const speedSel = container.querySelector('#sh-speed');
    if (speedSel) {
      speedSel.addEventListener('change', () => {
        speed = parseFloat(speedSel.value) || 0.9;
      });
    }

    container.addEventListener('click', async (e) => {
      const playBtn = e.target.closest('[data-sh-play]');
      if (playBtn) {
        const idx = Number(playBtn.getAttribute('data-sh-play'));
        const text = shadowToSpeech(shadows[idx].mark);
        activeCardIdx = idx;
        activeMode = 'single';
        updateCardStates();
        speech.speakSimple(text, speed, () => {
          activeCardIdx = -1;
          activeMode = null;
          updateCardStates();
        });
        return;
      }

      const cmpBtn = e.target.closest('[data-sh-compare]');
      if (cmpBtn) {
        const idx = Number(cmpBtn.getAttribute('data-sh-compare'));
        const text = shadowToSpeech(shadows[idx].mark);
        activeCardIdx = idx;
        activeMode = 'single';
        updateCardStates();
        speech.speakSimple(text, speed, () => {
          activeCardIdx = -1;
          activeMode = null;
          updateCardStates();
        });
        return;
      }

      const repBtn = e.target.closest('[data-sh-repeat]');
      if (repBtn) {
        const idx = Number(repBtn.getAttribute('data-sh-repeat'));
        if (activeCardIdx === idx && activeMode === 'repeat') {
          stopAudio();
          return;
        }
        const text = shadowToSpeech(shadows[idx].mark);
        activeCardIdx = idx;
        activeMode = 'repeat';
        updateCardStates();
        repBtn.classList.remove('btn-soft');
        repBtn.classList.add('btn-danger');

        speech.speakRepeat(
          text,
          3,
          speed,
          (cur, total) => {
            repBtn.textContent = `⏹ Dừng (${cur}/${total})`;
          },
          () => {
            activeCardIdx = -1;
            activeMode = null;
            updateCardStates();
          }
        );
        return;
      }

      const recBtn = e.target.closest('[data-sh-rec]');
      if (recBtn && canRecord) {
        const idx = Number(recBtn.getAttribute('data-sh-rec'));
        if (recordingIdx === idx) {
          stopRecording();
          updateCardStates();
          return;
        }

        stopAudio();
        stopRecording();

        try {
          mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true });
          const chunks = [];
          mediaRecorder = new MediaRecorder(mediaStream);
          recordingIdx = idx;
          recSeconds = 0;

          mediaRecorder.ondataavailable = (ev) => {
            if (ev.data && ev.data.size > 0) chunks.push(ev.data);
          };
          mediaRecorder.onstop = () => {
            if (chunks.length) {
              if (recordings[idx]) URL.revokeObjectURL(recordings[idx]);
              const blob = new Blob(chunks, { type: mediaRecorder.mimeType || 'audio/webm' });
              recordings[idx] = URL.createObjectURL(blob);
              renderRecordingPlayer(idx);
            }
            updateCardStates();
          };

          mediaRecorder.start();
          updateCardStates();
          recTimerId = setInterval(() => {
            recSeconds++;
            updateCardStates();
            if (recSeconds >= 30) {
              stopRecording();
              window.PS.toast('Đã tự dừng ghi âm sau 30 giây.');
            }
          }, 1000);
        } catch (_) {
          window.PS.toast('Không thể truy cập micro. Hãy cấp quyền micro cho trình duyệt để ghi âm.');
          stopRecording();
          updateCardStates();
        }
      }
    });

    return {
      cleanup: () => {
        stopAudio();
        stopRecording();
        Object.values(recordings).forEach((url) => {
          try { URL.revokeObjectURL(url); } catch (_) {}
        });
      },
    };
  }

  window.PS.shadowing = {
    mount,
    formatShadowMark,
    shadowToSpeech,
  };
})();
