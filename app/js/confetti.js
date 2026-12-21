/* ==========================================================================
   confetti.js — Hiệu ứng pháo giấy nhẹ bằng Canvas thuần (tôn trọng reduced-motion)
   ========================================================================== */
(function () {
  window.PS = window.PS || {};

  let animId = null;

  function fireConfetti(count) {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    const canvas = document.getElementById('confetti-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth;
    const h = window.innerHeight;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const colors = ['#2563eb', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6', '#06b6d4'];
    const total = count || 75;
    const particles = [];

    for (let i = 0; i < total; i++) {
      const fromLeft = i % 2 === 0;
      particles.push({
        x: fromLeft ? w * 0.25 + (Math.random() - 0.5) * 140 : w * 0.75 + (Math.random() - 0.5) * 140,
        y: h * 0.45 + (Math.random() - 0.5) * 80,
        vx: (Math.random() - 0.5) * 11,
        vy: -Math.random() * 11 - 4,
        size: 5 + Math.random() * 6,
        color: colors[i % colors.length],
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 0.28,
        alpha: 1,
        shape: i % 3 === 0 ? 'circle' : 'rect',
      });
    }

    if (animId) cancelAnimationFrame(animId);
    const start = performance.now();

    function frame(now) {
      const elapsed = now - start;
      ctx.clearRect(0, 0, w, h);
      let alive = 0;

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.32; // trọng lực
        p.vx *= 0.99;
        p.rot += p.vrot;
        if (elapsed > 950) {
          p.alpha = Math.max(0, p.alpha - 0.025);
        }
        if (p.alpha > 0.02 && p.y < h + 40) {
          alive++;
          ctx.save();
          ctx.globalAlpha = p.alpha;
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.fillStyle = p.color;
          if (p.shape === 'circle') {
            ctx.beginPath();
            ctx.arc(0, 0, p.size * 0.5, 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.fillRect(-p.size / 2, -p.size * 0.32, p.size, p.size * 0.64);
          }
          ctx.restore();
        }
      }

      if (alive > 0 && elapsed < 2600) {
        animId = requestAnimationFrame(frame);
      } else {
        ctx.clearRect(0, 0, w, h);
        animId = null;
      }
    }

    animId = requestAnimationFrame(frame);
  }

  window.PS.confetti = { fire: fireConfetti };
})();
