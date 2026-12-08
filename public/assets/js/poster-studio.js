/* Jnanavahini Bilingual Poster Studio (1080x1080 Canvas Renderer & PNG Export) — CSP-safe */
(function () {
  'use strict';
  var canvas = document.getElementById('ps-canvas');
  var titleEl = document.getElementById('ps-title');
  var subtitleEl = document.getElementById('ps-subtitle');
  var bodyEl = document.getElementById('ps-body');
  var dlBtn = document.getElementById('ps-download');
  if (!canvas || !titleEl || !bodyEl) return;

  function wrapLines(ctx, text, maxWidth) {
    var paragraphs = String(text || '').split(/\r?\n/);
    var lines = [];
    for (var p = 0; p < paragraphs.length; p++) {
      var words = paragraphs[p].trim().split(/\s+/).filter(Boolean);
      if (!words.length) continue;
      var line = '';
      for (var i = 0; i < words.length; i++) {
        var test = line ? line + ' ' + words[i] : words[i];
        if (ctx.measureText(test).width > maxWidth && line) {
          lines.push(line);
          line = words[i];
        } else {
          line = test;
        }
      }
      if (line) lines.push(line);
    }
    return lines;
  }

  function draw() {
    var w = 1080;
    var h = 1080;
    canvas.width = w;
    canvas.height = h;
    var ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Deep forest-green gradient background
    var bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#0a261a');
    bg.addColorStop(0.55, '#0d3121');
    bg.addColorStop(1, '#123d29');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Subtle decorative corner glow
    var glow = ctx.createRadialGradient(w - 140, 140, 20, w - 140, 140, 420);
    glow.addColorStop(0, 'rgba(245, 158, 11, 0.18)');
    glow.addColorStop(1, 'rgba(245, 158, 11, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    // Top & bottom saffron heritage bars
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(0, 0, w, 22);
    ctx.fillRect(0, h - 22, w, 22);

    // Inner frame border
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.35)';
    ctx.lineWidth = 3;
    ctx.strokeRect(42, 48, w - 84, h - 96);

    // Header: Motto & Institution Name
    ctx.fillStyle = '#fbbf24';
    ctx.font = 'bold 26px "Noto Sans Kannada", Inter, sans-serif';
    ctx.fillText('॥ ವಿದ್ಯಾ ಹೃದ್ಯಾ ಸದಾ ಭವೇತ್ ॥', 84, 118);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 40px Merriweather, "Noto Serif Kannada", serif';
    ctx.fillText('Jnanavahini Institutions, Koppa', 84, 174);

    ctx.fillStyle = '#a7f3d0';
    ctx.font = '600 24px Inter, "Noto Sans Kannada", sans-serif';
    ctx.fillText('Nachiketha School & Jnanavahini PU College · Seva Vahini Trust (R.)', 84, 216);

    // Divider
    ctx.fillStyle = 'rgba(245, 158, 11, 0.5)';
    ctx.fillRect(84, 246, 220, 4);

    // Subtitle pill
    var subText = (subtitleEl ? subtitleEl.value : '').trim();
    var yCursor = 310;
    if (subText) {
      ctx.font = 'bold 28px Inter, "Noto Sans Kannada", sans-serif';
      var pillW = Math.min(w - 168, ctx.measureText(subText).width + 56);
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      if (ctx.roundRect) {
        ctx.roundRect(84, yCursor - 36, pillW, 52, 26);
      } else {
        ctx.rect(84, yCursor - 36, pillW, 52);
      }
      ctx.fill();
      ctx.fillStyle = '#071f14';
      ctx.fillText(subText, 112, yCursor);
      yCursor += 90;
    }

    // Main Title (wrapped)
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 62px Merriweather, "Noto Serif Kannada", serif';
    var titleLines = wrapLines(ctx, (titleEl.value || '').trim(), w - 168);
    for (var t = 0; t < Math.min(titleLines.length, 3); t++) {
      ctx.fillText(titleLines[t], 84, yCursor);
      yCursor += 76;
    }

    yCursor += 20;

    // Body Details (wrapped)
    ctx.fillStyle = '#e2f2ea';
    ctx.font = '500 34px Inter, "Noto Sans Kannada", sans-serif';
    var bodyLines = wrapLines(ctx, (bodyEl.value || '').trim(), w - 168);
    for (var b = 0; b < Math.min(bodyLines.length, 6); b++) {
      ctx.fillText(bodyLines[b], 84, yCursor);
      yCursor += 50;
    }

    // Footer Contact Strip
    ctx.fillStyle = 'rgba(7, 31, 20, 0.85)';
    ctx.fillRect(44, h - 164, w - 88, 114);
    ctx.fillStyle = '#fbbf24';
    ctx.font = 'bold 26px Inter, sans-serif';
    ctx.fillText('Kalidasa Road, Koppa – 577126  ·  jnanavahinikoppa.in', 84, h - 114);
    ctx.fillStyle = '#d1fae5';
    ctx.font = '600 24px Inter, sans-serif';
    ctx.fillText('Admissions & Helpline: +91 87625 64754 · +91 94814 25791', 84, h - 74);
  }

  titleEl.addEventListener('input', draw);
  if (subtitleEl) subtitleEl.addEventListener('input', draw);
  bodyEl.addEventListener('input', draw);
  if (dlBtn) {
    dlBtn.addEventListener('click', function () {
      draw();
      var a = document.createElement('a');
      a.download = 'jnanavahini-poster-1080x1080.png';
      a.href = canvas.toDataURL('image/png');
      a.click();
    });
  }
  draw();
})();
