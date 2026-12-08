/* Jnanavahini Bilingual Poster Studio 2.0 (Pro Canvas Compositor & PNG Export) — CSP-safe */
(function () {
  'use strict';

  var canvas = document.getElementById('ps-canvas');
  var titleEl = document.getElementById('ps-title');
  var subtitleEl = document.getElementById('ps-subtitle');
  var bodyEl = document.getElementById('ps-body');
  var highlightsEl = document.getElementById('ps-highlights');
  var ctaEl = document.getElementById('ps-cta');
  var templateEl = document.getElementById('ps-template');
  var formatEl = document.getElementById('ps-format');
  var photoSelectEl = document.getElementById('ps-photo');
  var photoUploadEl = document.getElementById('ps-photo-upload');
  var scrimEl = document.getElementById('ps-scrim');
  var scrimValEl = document.getElementById('ps-scrim-val');
  var presetEl = document.getElementById('ps-preset');
  var aiTranslateBtn = document.getElementById('ps-ai-translate');
  var aiStatusEl = document.getElementById('ps-ai-status');
  var dlBtn = document.getElementById('ps-download');
  var copyCaptionBtn = document.getElementById('ps-copy-caption');

  if (!canvas || !titleEl || !bodyEl) return;

  var FORMATS = {
    square: { w: 1080, h: 1080, label: '1080x1080' },
    story: { w: 1080, h: 1920, label: '1080x1920' },
    landscape: { w: 1200, h: 630, label: '1200x630' },
  };

  var PRESETS = {
    admissions_en: {
      template: 'admissions',
      subtitle: 'Pre-KG to PUC · Koppa',
      title: 'Admissions Open 2026–27',
      body: 'Guided by Vidya Bharati Panchamukhi Shikshana. Integrated NEET, JEE, K-CET & CA/CS coaching in Science (PCMB/PCMC) & Commerce (EBCA).',
      highlights: '12-Yr 100% SSLC, 100% II PUC Pass, Free Mid-Day Meals',
      cta: 'Apply Now · Visit Campus',
      photo: '/assets/images/campus_hero.jpg',
    },
    admissions_kn: {
      template: 'admissions',
      subtitle: 'ಶಿಶು ಮಂದಿರದಿಂದ ಪಿಯುಸಿ · ಕೊಪ್ಪ',
      title: 'ಪ್ರವೇಶಾತಿ ಆರಂಭ 2026–27',
      body: 'ವಿದ್ಯಾಭಾರತಿ ಪಂಚಮುಖಿ ಶಿಕ್ಷಣ ಪದ್ಧತಿ. ವಿಜ್ಞಾನ (PCMB/PCMC) ಮತ್ತು ವಾಣಿಜ್ಯ (EBCA) ವಿಭಾಗಗಳಲ್ಲಿ NEET, JEE, K-CET ಹಾಗೂ CA/CS ತರಬೇತಿ.',
      highlights: '12 ವರ್ಷ 100% SSLC, 100% II PUC ಫಲಿತಾಂಶ, ಉಚಿತ ಮಧ್ಯಾಹ್ನದ ಊಟ',
      cta: 'ಇಂದೇ ಸಂಪರ್ಕಿಸಿ · ಪ್ರವೇಶಾತಿ',
      photo: '/assets/images/campus_hero.jpg',
    },
    silver_jubilee: {
      template: 'event',
      subtitle: 'Rajatha Jnana Sambhrama · 25 Years',
      title: 'Silver Jubilee Celebrations & Rajatha Bhavana',
      body: 'Join students, alumni of Poorvachatra Parishat, parents, and well-wishers in celebrating 25 years of value-based rural education in Malnad.',
      highlights: 'Kalidasa Road Koppa, 742+ Rural Students, Seva Vahini Trust (R.)',
      cta: 'All Are Cordially Invited',
      photo: '/assets/images/silver_jubilee_banner.jpg',
    },
    results_pride: {
      template: 'achievement',
      subtitle: 'Academic Excellence · Koppa Taluk #1',
      title: '100% Pass in SSLC & Maiden II PUC!',
      body: '12 consecutive years of 100% SSLC results (1st in Koppa Taluk, 6th in Karnataka) and 100% pass in our maiden II PUC board batch.',
      highlights: '12-Yr 100% SSLC, 100% II PUC, Merit Fee Concession',
      cta: 'Congratulations to Students & Teachers',
      photo: '/assets/images/puc_campus_banner.jpg',
    },
    navachetana: {
      template: 'notice',
      subtitle: '100% Free Special Education · Koppa',
      title: 'Navachetana Special Children School',
      body: 'Compassionate, individualized therapy, life-skills training, nutrition, and loving care for differently-abled children — completely free of cost.',
      highlights: '100% Free Care, 80G Tax Exempt, Support a Child',
      cta: 'Support via Seva Vahini Trust (R.)',
      photo: '/assets/images/navachetana_group.jpg',
    },
  };

  var logoImg = null;
  var bgImg = null;
  var bgSrcLoaded = '';
  var uploadedDataUrl = '';

  // Preload school crest logo
  (function loadLogo() {
    var img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = function () {
      logoImg = img;
      draw();
    };
    img.src = '/assets/images/logo.jpg';
  })();

  function loadBgPhoto(src) {
    if (!src) {
      bgImg = null;
      bgSrcLoaded = '';
      draw();
      return;
    }
    if (src === bgSrcLoaded && bgImg) {
      draw();
      return;
    }
    var img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = function () {
      bgImg = img;
      bgSrcLoaded = src;
      draw();
    };
    img.onerror = function () {
      bgImg = null;
      bgSrcLoaded = '';
      draw();
    };
    img.src = src;
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    ctx.beginPath();
    if (ctx.roundRect) {
      ctx.roundRect(x, y, w, h, r);
    } else {
      ctx.moveTo(x + r, y);
      ctx.lineTo(x + w - r, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + r);
      ctx.lineTo(x + w, y + h - r);
      ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      ctx.lineTo(x + r, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - r);
      ctx.lineTo(x, y + r);
      ctx.quadraticCurveTo(x, y, x + r, y);
    }
    ctx.closePath();
  }

  function drawCoverImage(ctx, img, dx, dy, dw, dh) {
    var iw = img.naturalWidth || img.width;
    var ih = img.naturalHeight || img.height;
    if (!iw || !ih) return;
    var scale = Math.max(dw / iw, dh / ih);
    var sw = dw / scale;
    var sh = dh / scale;
    var sx = (iw - sw) / 2;
    var sy = (ih - sh) / 2;
    ctx.save();
    ctx.beginPath();
    ctx.rect(dx, dy, dw, dh);
    ctx.clip();
    ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
    ctx.restore();
  }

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

  function drawLogoBadge(ctx, cx, cy, size, ringColor) {
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.35)';
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 4;
    roundRectPath(ctx, cx, cy, size, size, Math.round(size * 0.22));
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.lineWidth = 4;
    ctx.strokeStyle = ringColor || '#f59e0b';
    ctx.stroke();
    if (logoImg) {
      ctx.save();
      roundRectPath(ctx, cx + 4, cy + 4, size - 8, size - 8, Math.round(size * 0.18));
      ctx.clip();
      drawCoverImage(ctx, logoImg, cx + 4, cy + 4, size - 8, size - 8);
      ctx.restore();
    }
    ctx.restore();
  }

  function parseHighlights() {
    var raw = (highlightsEl ? highlightsEl.value : '').trim();
    if (!raw) return [];
    return raw
      .split(',')
      .map(function (s) { return s.trim(); })
      .filter(Boolean)
      .slice(0, 3);
  }

  function drawHighlightPills(ctx, items, x, y, totalW, pillH, darkTheme) {
    if (!items.length) return y;
    var gap = 16;
    var count = items.length;
    var pillW = (totalW - gap * (count - 1)) / count;
    for (var i = 0; i < count; i++) {
      var px = x + i * (pillW + gap);
      ctx.save();
      roundRectPath(ctx, px, y, pillW, pillH, 16);
      if (darkTheme) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.10)';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.45)';
        ctx.stroke();
      } else {
        ctx.fillStyle = '#ecfdf5';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#a7f3d0';
        ctx.stroke();
      }
      ctx.fillStyle = darkTheme ? '#fef3c7' : '#064e3b';
      var fontSize = pillW < 250 ? 20 : 23;
      ctx.font = '700 ' + fontSize + 'px Inter, "Noto Sans Kannada", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      var lines = wrapLines(ctx, items[i], pillW - 24).slice(0, 2);
      if (lines.length === 1) {
        ctx.fillText(lines[0], px + pillW / 2, y + pillH / 2 + 1);
      } else if (lines.length >= 2) {
        ctx.fillText(lines[0], px + pillW / 2, y + pillH / 2 - 13);
        ctx.fillText(lines[1], px + pillW / 2, y + pillH / 2 + 15);
      }
      ctx.restore();
    }
    return y + pillH;
  }

  function drawFooterBar(ctx, w, h, pad, isLight) {
    var footerH = h < 700 ? 78 : 104;
    var fy = h - footerH;
    ctx.save();
    ctx.fillStyle = isLight ? '#0a261a' : 'rgba(5, 22, 14, 0.92)';
    ctx.fillRect(0, fy, w, footerH);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(0, fy, w, 4);

    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#fbbf24';
    ctx.font = '700 ' + (h < 700 ? 20 : 24) + 'px Inter, sans-serif';
    ctx.fillText('Kalidasa Road, Koppa – 577126  ·  jnanavahinikoppa.in', pad, fy + (h < 700 ? 34 : 44));

    ctx.fillStyle = '#d1fae5';
    ctx.font = '600 ' + (h < 700 ? 18 : 22) + 'px Inter, sans-serif';
    ctx.fillText('Admissions & Helpline: +91 87625 64754 · +91 94814 25791', pad, fy + (h < 700 ? 62 : 80));

    // Right badge
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(251, 191, 36, 0.9)';
    ctx.font = '700 ' + (h < 700 ? 18 : 20) + 'px Inter, sans-serif';
    ctx.fillText('Seva Vahini Trust (R.)', w - pad, fy + (h < 700 ? 48 : 62));
    ctx.restore();
  }

  function draw() {
    var fmtKey = formatEl ? formatEl.value : 'square';
    var fmt = FORMATS[fmtKey] || FORMATS.square;
    var w = fmt.w;
    var h = fmt.h;
    canvas.width = w;
    canvas.height = h;
    var ctx = canvas.getContext('2d');
    if (!ctx) return;

    var tpl = templateEl ? templateEl.value : 'admissions';
    var scrimPct = scrimEl ? Number(scrimEl.value) / 100 : 0.55;
    if (scrimValEl) scrimValEl.textContent = Math.round(scrimPct * 100) + '%';

    var title = (titleEl.value || '').trim();
    var subtitle = (subtitleEl ? subtitleEl.value : '').trim();
    var body = (bodyEl.value || '').trim();
    var cta = (ctaEl ? ctaEl.value : '').trim();
    var highlights = parseHighlights();
    var isLandscape = w > h;
    var isStory = h > w;
    var pad = isLandscape ? 52 : 64;

    if (tpl === 'notice') {
      // === TEMPLATE 4: Clean Editorial Ivory Card ===
      ctx.fillStyle = '#faf8f3';
      ctx.fillRect(0, 0, w, h);

      // Top forest header band
      var headerH = isLandscape ? 120 : isStory ? 230 : 165;
      var hg = ctx.createLinearGradient(0, 0, w, headerH);
      hg.addColorStop(0, '#072015');
      hg.addColorStop(1, '#123e2a');
      ctx.fillStyle = hg;
      ctx.fillRect(0, 0, w, headerH);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(0, headerH, w, 8);

      var logoSz = isLandscape ? 72 : 92;
      drawLogoBadge(ctx, pad, Math.round((headerH - logoSz) / 2), logoSz, '#fbbf24');

      ctx.textAlign = 'left';
      ctx.fillStyle = '#fbbf24';
      ctx.font = '700 ' + (isLandscape ? 20 : 24) + 'px "Noto Sans Kannada", Inter, sans-serif';
      ctx.fillText('॥ ವಿದ್ಯಾ ಹೃದ್ಯಾ ಸದಾ ಭವೇತ್ ॥', pad + logoSz + 22, Math.round(headerH * 0.40));
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 ' + (isLandscape ? 30 : 38) + 'px Merriweather, "Noto Serif Kannada", serif';
      ctx.fillText('Jnanavahini Institutions, Koppa', pad + logoSz + 22, Math.round(headerH * 0.72));

      var y = headerH + (isLandscape ? 38 : 56);

      // Optional photo strip on right or top
      if (bgImg && !isLandscape) {
        var phH = isStory ? 440 : 250;
        ctx.save();
        roundRectPath(ctx, pad, y, w - pad * 2, phH, 24);
        ctx.clip();
        drawCoverImage(ctx, bgImg, pad, y, w - pad * 2, phH);
        ctx.restore();
        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = 3;
        roundRectPath(ctx, pad, y, w - pad * 2, phH, 24);
        ctx.stroke();
        y += phH + 38;
      }

      // Saffron accent bar + subtitle
      if (subtitle) {
        ctx.font = '700 ' + (isLandscape ? 22 : 25) + 'px Inter, "Noto Sans Kannada", sans-serif';
        var sw = Math.min(w - pad * 2, ctx.measureText(subtitle).width + 44);
        roundRectPath(ctx, pad, y - 30, sw, 46, 23);
        ctx.fillStyle = '#fef3c7';
        ctx.fill();
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = '#92400e';
        ctx.fillText(subtitle, pad + 22, y + 2);
        y += isLandscape ? 52 : 68;
      }

      // Title
      ctx.fillStyle = '#0a261a';
      ctx.font = '900 ' + (isLandscape ? 44 : 54) + 'px Merriweather, "Noto Serif Kannada", serif';
      var tLines = wrapLines(ctx, title, w - pad * 2).slice(0, 3);
      for (var ti = 0; ti < tLines.length; ti++) {
        ctx.fillText(tLines[ti], pad, y);
        y += isLandscape ? 54 : 66;
      }
      y += 10;

      // Body
      ctx.fillStyle = '#334155';
      ctx.font = '500 ' + (isLandscape ? 24 : 30) + 'px Inter, "Noto Sans Kannada", sans-serif';
      var bLines = wrapLines(ctx, body, w - pad * 2).slice(0, isLandscape ? 3 : 5);
      for (var bi = 0; bi < bLines.length; bi++) {
        ctx.fillText(bLines[bi], pad, y);
        y += isLandscape ? 34 : 44;
      }
      y += isLandscape ? 16 : 28;

      if (highlights.length) {
        y = drawHighlightPills(ctx, highlights, pad, y, w - pad * 2, isLandscape ? 58 : 74, false) + 28;
      }

      if (cta && y < h - 135) {
        ctx.font = '700 ' + (isLandscape ? 22 : 26) + 'px Inter, "Noto Sans Kannada", sans-serif';
        var cw = Math.min(w - pad * 2, ctx.measureText(cta).width + 60);
        roundRectPath(ctx, pad, y, cw, isLandscape ? 48 : 58, 29);
        ctx.fillStyle = '#0a261a';
        ctx.fill();
        ctx.fillStyle = '#fbbf24';
        ctx.textAlign = 'left';
        ctx.fillText(cta, pad + 30, y + (isLandscape ? 32 : 38));
      }

      drawFooterBar(ctx, w, h, pad, true);
      return;
    }

    if (tpl === 'event') {
      // === TEMPLATE 2: Ceremonial Heritage Invitation ===
      var ebg = ctx.createLinearGradient(0, 0, w, h);
      ebg.addColorStop(0, '#071f14');
      ebg.addColorStop(0.5, '#0c3020');
      ebg.addColorStop(1, '#071c12');
      ctx.fillStyle = ebg;
      ctx.fillRect(0, 0, w, h);

      if (bgImg) {
        ctx.save();
        ctx.globalAlpha = Math.max(0.12, 1 - scrimPct);
        drawCoverImage(ctx, bgImg, 0, 0, w, h);
        ctx.restore();
        var eg = ctx.createLinearGradient(0, 0, 0, h);
        eg.addColorStop(0, 'rgba(7, 31, 20, 0.72)');
        eg.addColorStop(0.5, 'rgba(7, 31, 20, 0.62)');
        eg.addColorStop(1, 'rgba(5, 22, 14, 0.92)');
        ctx.fillStyle = eg;
        ctx.fillRect(0, 0, w, h);
      }

      // Double gold ceremonial frame
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 4;
      ctx.strokeRect(28, 28, w - 56, h - (isLandscape ? 112 : 140));
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.4)';
      ctx.lineWidth = 2;
      ctx.strokeRect(40, 40, w - 80, h - (isLandscape ? 136 : 164));

      // Centered logo crest
      var cLogo = isLandscape ? 76 : 110;
      var cy = isLandscape ? 52 : isStory ? 120 : 72;
      drawLogoBadge(ctx, Math.round((w - cLogo) / 2), cy, cLogo, '#fbbf24');
      cy += cLogo + (isLandscape ? 32 : 44);

      ctx.textAlign = 'center';
      ctx.fillStyle = '#fbbf24';
      ctx.font = '700 ' + (isLandscape ? 20 : 25) + 'px "Noto Sans Kannada", Inter, sans-serif';
      ctx.fillText('॥ ವಿದ್ಯಾ ಹೃದ್ಯಾ ಸದಾ ಭವೇತ್ ॥', w / 2, cy);
      cy += isLandscape ? 32 : 42;

      ctx.fillStyle = '#d1fae5';
      ctx.font = '700 ' + (isLandscape ? 24 : 30) + 'px Merriweather, "Noto Serif Kannada", serif';
      ctx.fillText('Jnanavahini Institutions, Koppa', w / 2, cy);
      cy += isLandscape ? 42 : 56;

      if (subtitle) {
        ctx.font = '700 ' + (isLandscape ? 21 : 25) + 'px Inter, "Noto Sans Kannada", sans-serif';
        var sw2 = Math.min(w - pad * 2, ctx.measureText(subtitle).width + 54);
        roundRectPath(ctx, (w - sw2) / 2, cy - 30, sw2, 46, 23);
        ctx.fillStyle = '#f59e0b';
        ctx.fill();
        ctx.fillStyle = '#071f14';
        ctx.fillText(subtitle, w / 2, cy + 2);
        cy += isLandscape ? 58 : 76;
      }

      ctx.fillStyle = '#ffffff';
      ctx.font = '900 ' + (isLandscape ? 42 : 56) + 'px Merriweather, "Noto Serif Kannada", serif';
      var etLines = wrapLines(ctx, title, w - pad * 2.5).slice(0, 3);
      for (var eti = 0; eti < etLines.length; eti++) {
        ctx.fillText(etLines[eti], w / 2, cy);
        cy += isLandscape ? 52 : 68;
      }
      cy += 12;

      // Frosted details card
      var ebLines = wrapLines(ctx, body, w - pad * 3).slice(0, isLandscape ? 3 : 5);
      var cardH = ebLines.length * (isLandscape ? 32 : 42) + 40;
      roundRectPath(ctx, pad + 16, cy - 16, w - (pad + 16) * 2, cardH, 22);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.35)';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = '#ecfdf5';
      ctx.font = '500 ' + (isLandscape ? 22 : 28) + 'px Inter, "Noto Sans Kannada", sans-serif';
      var textY = cy + 22;
      for (var ebi = 0; ebi < ebLines.length; ebi++) {
        ctx.fillText(ebLines[ebi], w / 2, textY);
        textY += isLandscape ? 32 : 42;
      }
      cy += cardH + (isLandscape ? 16 : 30);

      if (highlights.length && cy < h - 190) {
        cy = drawHighlightPills(ctx, highlights, pad + 16, cy, w - (pad + 16) * 2, isLandscape ? 56 : 74, true) + 28;
      }

      if (cta && cy < h - 135) {
        ctx.fillStyle = '#fbbf24';
        ctx.font = '700 ' + (isLandscape ? 22 : 28) + 'px Inter, "Noto Sans Kannada", sans-serif';
        ctx.fillText('★  ' + cta + '  ★', w / 2, cy + 24);
      }

      drawFooterBar(ctx, w, h, pad, false);
      return;
    }

    // === TEMPLATE 1 ('admissions') & TEMPLATE 3 ('achievement'): Editorial Photo Hero ===
    var isAchievement = tpl === 'achievement';

    // Base rich forest gradient
    var baseG = ctx.createLinearGradient(0, 0, w, h);
    baseG.addColorStop(0, isAchievement ? '#061a11' : '#082317');
    baseG.addColorStop(0.55, '#0d3222');
    baseG.addColorStop(1, '#071d13');
    ctx.fillStyle = baseG;
    ctx.fillRect(0, 0, w, h);

    // Achievement golden sunburst radial glow
    if (isAchievement) {
      var sun = ctx.createRadialGradient(w * 0.5, h * 0.36, 30, w * 0.5, h * 0.36, w * 0.72);
      sun.addColorStop(0, 'rgba(245, 158, 11, 0.28)');
      sun.addColorStop(0.6, 'rgba(245, 158, 11, 0.06)');
      sun.addColorStop(1, 'rgba(245, 158, 11, 0)');
      ctx.fillStyle = sun;
      ctx.fillRect(0, 0, w, h);
    }

    if (isLandscape) {
      // Split Left Content / Right Photo for 1200x630
      var splitX = Math.round(w * 0.60);
      if (bgImg) {
        drawCoverImage(ctx, bgImg, splitX - 20, 0, w - splitX + 20, h - 78);
        var lg = ctx.createLinearGradient(splitX - 20, 0, splitX + 160, 0);
        lg.addColorStop(0, '#0a271a');
        lg.addColorStop(1, 'rgba(10, 39, 26, 0.12)');
        ctx.fillStyle = lg;
        ctx.fillRect(splitX - 20, 0, w - splitX + 20, h - 78);
      }
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(0, 0, w, 10);

      drawLogoBadge(ctx, pad, 30, 68, '#f59e0b');
      ctx.textAlign = 'left';
      ctx.fillStyle = '#fbbf24';
      ctx.font = '700 18px "Noto Sans Kannada", Inter, sans-serif';
      ctx.fillText('॥ ವಿದ್ಯಾ ಹೃದ್ಯಾ ಸದಾ ಭವೇತ್ ॥', pad + 84, 56);
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 26px Merriweather, "Noto Serif Kannada", serif';
      ctx.fillText('Jnanavahini Institutions, Koppa', pad + 84, 88);

      var ly = 148;
      var maxTextW = bgImg ? splitX - pad - 24 : w - pad * 2;
      if (subtitle) {
        ctx.font = '700 20px Inter, "Noto Sans Kannada", sans-serif';
        var pW = Math.min(maxTextW, ctx.measureText(subtitle).width + 38);
        roundRectPath(ctx, pad, ly - 28, pW, 40, 20);
        ctx.fillStyle = '#f59e0b';
        ctx.fill();
        ctx.fillStyle = '#071f14';
        ctx.fillText(subtitle, pad + 19, ly);
        ly += 52;
      }

      ctx.fillStyle = '#ffffff';
      ctx.font = '900 42px Merriweather, "Noto Serif Kannada", serif';
      var ltLines = wrapLines(ctx, title, maxTextW).slice(0, 2);
      for (var lti = 0; lti < ltLines.length; lti++) {
        ctx.fillText(ltLines[lti], pad, ly);
        ly += 50;
      }
      ly += 8;

      ctx.fillStyle = '#d1fae5';
      ctx.font = '500 22px Inter, "Noto Sans Kannada", sans-serif';
      var lbLines = wrapLines(ctx, body, maxTextW).slice(0, 3);
      for (var lbi = 0; lbi < lbLines.length; lbi++) {
        ctx.fillText(lbLines[lbi], pad, ly);
        ly += 31;
      }
      ly += 16;

      if (highlights.length) {
        drawHighlightPills(ctx, highlights, pad, ly, maxTextW, 56, true);
      }

      drawFooterBar(ctx, w, h, pad, false);
      return;
    }

    // Portrait / Square Editorial Photo Hero (1080x1080 or 1080x1920)
    var photoH = bgImg ? Math.round(h * (isStory ? 0.42 : 0.43)) : Math.round(h * 0.22);
    if (bgImg) {
      drawCoverImage(ctx, bgImg, 0, 0, w, photoH);
      // Top scrim for logo readability + smooth bottom blend into forest green
      var topScrim = ctx.createLinearGradient(0, 0, 0, photoH);
      topScrim.addColorStop(0, 'rgba(6, 24, 16, ' + Math.min(0.85, scrimPct + 0.15) + ')');
      topScrim.addColorStop(0.45, 'rgba(6, 24, 16, ' + Math.max(0.15, scrimPct - 0.25) + ')');
      topScrim.addColorStop(0.82, 'rgba(9, 34, 23, ' + Math.min(0.92, scrimPct + 0.30) + ')');
      topScrim.addColorStop(1, '#092418');
      ctx.fillStyle = topScrim;
      ctx.fillRect(0, 0, w, photoH);
    }

    // Top saffron heritage bar
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(0, 0, w, 14);

    // Header bar over top of photo: Logo + Institution Name + Silver Jubilee pill
    var hLogo = 92;
    drawLogoBadge(ctx, pad, 44, hLogo, '#fbbf24');

    ctx.textAlign = 'left';
    ctx.fillStyle = '#fbbf24';
    ctx.font = '700 23px "Noto Sans Kannada", Inter, sans-serif';
    ctx.fillText('॥ ವಿದ್ಯಾ ಹೃದ್ಯಾ ಸದಾ ಭವೇತ್ ॥', pad + hLogo + 22, 78);

    ctx.fillStyle = '#ffffff';
    ctx.font = '700 34px Merriweather, "Noto Serif Kannada", serif';
    ctx.fillText('Jnanavahini Institutions, Koppa', pad + hLogo + 22, 120);

    // Silver Jubilee corner badge
    ctx.save();
    roundRectPath(ctx, w - pad - 210, 48, 210, 44, 22);
    ctx.fillStyle = 'rgba(7, 31, 20, 0.80)';
    ctx.fill();
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#fbbf24';
    ctx.font = '700 18px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('25 YRS · 2002–2026', w - pad - 105, 76);
    ctx.restore();

    // Content starting point below photo fold
    var yCur = photoH - (bgImg ? 26 : -20);

    // Gold horizontal accent divider
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(pad, yCur - 38, 120, 5);

    // Subtitle saffron pill
    if (subtitle) {
      ctx.textAlign = 'left';
      ctx.font = '700 26px Inter, "Noto Sans Kannada", sans-serif';
      var subW = Math.min(w - pad * 2, ctx.measureText(subtitle).width + 48);
      roundRectPath(ctx, pad, yCur - 16, subW, 50, 25);
      ctx.fillStyle = '#f59e0b';
      ctx.fill();
      ctx.fillStyle = '#071f14';
      ctx.fillText(subtitle, pad + 24, yCur + 18);
      yCur += 92;
    }

    // Main Title
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 ' + (isStory ? 66 : 56) + 'px Merriweather, "Noto Serif Kannada", serif';
    var mainLines = wrapLines(ctx, title, w - pad * 2).slice(0, 3);
    for (var m = 0; m < mainLines.length; m++) {
      ctx.fillText(mainLines[m], pad, yCur);
      yCur += isStory ? 80 : 68;
    }
    yCur += 10;

    // Body copy
    ctx.fillStyle = '#d1fae5';
    ctx.font = '500 ' + (isStory ? 34 : 29) + 'px Inter, "Noto Sans Kannada", sans-serif';
    var descLines = wrapLines(ctx, body, w - pad * 2).slice(0, isStory ? 6 : 4);
    for (var d = 0; d < descLines.length; d++) {
      ctx.fillText(descLines[d], pad, yCur);
      yCur += isStory ? 48 : 40;
    }
    yCur += isStory ? 42 : 24;

    // 3 Frosted Highlight Pills
    if (highlights.length && yCur < h - 220) {
      yCur = drawHighlightPills(ctx, highlights, pad, yCur, w - pad * 2, isStory ? 96 : 78, true) + (isStory ? 42 : 26);
    }

    // Prominent CTA Pill
    if (cta && yCur < h - 135) {
      ctx.save();
      ctx.font = '800 ' + (isStory ? 30 : 26) + 'px Inter, "Noto Sans Kannada", sans-serif';
      var ctaW = Math.min(w - pad * 2, ctx.measureText(cta).width + 72);
      var ctaH = isStory ? 70 : 58;
      roundRectPath(ctx, pad, yCur, ctaW, ctaH, Math.round(ctaH / 2));
      ctx.fillStyle = isAchievement ? '#fbbf24' : '#f59e0b';
      ctx.fill();
      ctx.fillStyle = '#071f14';
      ctx.textAlign = 'left';
      ctx.fillText(cta, pad + 36, yCur + (isStory ? 45 : 38));
      ctx.restore();
    }

    drawFooterBar(ctx, w, h, pad, false);
  }

  // Event wiring
  [titleEl, subtitleEl, bodyEl, highlightsEl, ctaEl].forEach(function (el) {
    if (el) el.addEventListener('input', draw);
  });
  [templateEl, formatEl, scrimEl].forEach(function (el) {
    if (el) el.addEventListener('input', draw);
    if (el) el.addEventListener('change', draw);
  });

  if (photoSelectEl) {
    photoSelectEl.addEventListener('change', function () {
      uploadedDataUrl = '';
      loadBgPhoto(photoSelectEl.value);
    });
    if (photoSelectEl.value) {
      loadBgPhoto(photoSelectEl.value);
    }
  }

  if (photoUploadEl) {
    photoUploadEl.addEventListener('change', function () {
      var file = photoUploadEl.files && photoUploadEl.files[0];
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function () {
        uploadedDataUrl = String(reader.result || '');
        if (photoSelectEl) photoSelectEl.value = '';
        loadBgPhoto(uploadedDataUrl);
      };
      reader.readAsDataURL(file);
    });
  }

  if (presetEl) {
    presetEl.addEventListener('change', function () {
      var p = PRESETS[presetEl.value];
      if (!p) return;
      if (templateEl) templateEl.value = p.template;
      if (subtitleEl) subtitleEl.value = p.subtitle;
      titleEl.value = p.title;
      bodyEl.value = p.body;
      if (highlightsEl) highlightsEl.value = p.highlights;
      if (ctaEl) ctaEl.value = p.cta;
      if (photoSelectEl && p.photo) {
        photoSelectEl.value = p.photo;
        loadBgPhoto(p.photo);
      } else {
        draw();
      }
    });
  }

  // Workers AI Kannada Auto-Translate
  if (aiTranslateBtn) {
    aiTranslateBtn.addEventListener('click', async function () {
      var csrfMeta = document.querySelector('meta[name="csrf-token"]');
      var csrf = csrfMeta ? csrfMeta.getAttribute('content') || '' : '';
      aiTranslateBtn.disabled = true;
      var orig = aiTranslateBtn.textContent;
      aiTranslateBtn.textContent = 'Translating to ಕನ್ನಡ...';
      if (aiStatusEl) {
        aiStatusEl.classList.remove('hidden');
        aiStatusEl.textContent = 'Translating poster text via Workers AI...';
      }
      async function tr(txt) {
        if (!txt.trim()) return txt;
        var res = await fetch('/admin/api/translate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
          body: JSON.stringify({ text: txt, csrf_token: csrf }),
        });
        var data = await res.json().catch(function () { return {}; });
        return data.translated || txt;
      }
      try {
        var results = await Promise.all([
          tr(titleEl.value),
          tr(subtitleEl ? subtitleEl.value : ''),
          tr(bodyEl.value),
          tr(highlightsEl ? highlightsEl.value : ''),
          tr(ctaEl ? ctaEl.value : ''),
        ]);
        titleEl.value = results[0];
        if (subtitleEl) subtitleEl.value = results[1];
        bodyEl.value = results[2];
        if (highlightsEl) highlightsEl.value = results[3];
        if (ctaEl) ctaEl.value = results[4];
        draw();
        if (aiStatusEl) aiStatusEl.textContent = 'Translated to Kannada — review & download PNG!';
      } catch (_e) {
        if (aiStatusEl) aiStatusEl.textContent = 'AI translation unavailable right now.';
      } finally {
        aiTranslateBtn.disabled = false;
        aiTranslateBtn.textContent = orig;
      }
    });
  }

  // Download PNG
  if (dlBtn) {
    dlBtn.addEventListener('click', function () {
      draw();
      var fmt = FORMATS[formatEl ? formatEl.value : 'square'] || FORMATS.square;
      var tpl = templateEl ? templateEl.value : 'poster';
      var a = document.createElement('a');
      a.download = 'jnanavahini-' + tpl + '-' + fmt.label + '.png';
      a.href = canvas.toDataURL('image/png');
      a.click();
    });
  }

  // Copy WhatsApp / Instagram Caption
  if (copyCaptionBtn) {
    copyCaptionBtn.addEventListener('click', function () {
      var lines = [
        '✨ *' + (titleEl.value || '').trim() + '*',
        (subtitleEl && subtitleEl.value.trim()) ? '📍 ' + subtitleEl.value.trim() : '',
        '',
        (bodyEl.value || '').trim(),
      ];
      var pills = parseHighlights();
      if (pills.length) {
        lines.push('');
        pills.forEach(function (p) { lines.push('✅ ' + p); });
      }
      lines.push('');
      lines.push('🏫 Jnanavahini Institutions, Koppa (Seva Vahini Trust R.)');
      lines.push('📞 Helpline: +91 87625 64754 · +91 94814 25791');
      lines.push('🌐 https://jnanavahinikoppa.in');
      var caption = lines.filter(function (l, idx) { return l !== '' || idx > 0; }).join('\n');
      if (navigator.clipboard) {
        navigator.clipboard.writeText(caption).then(function () {
          var orig = copyCaptionBtn.textContent;
          copyCaptionBtn.textContent = 'Caption Copied ✓';
          setTimeout(function () { copyCaptionBtn.textContent = orig; }, 1800);
        });
      }
    });
  }

  draw();
})();
