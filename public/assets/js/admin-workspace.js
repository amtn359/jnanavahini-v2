/* Jnanavahini Staff Admin Workspace Interactive Controller (CSP-safe, zero inline handlers) */
(function () {
  'use strict';

  function getCsrf() {
    var meta = document.querySelector('meta[name="csrf-token"]');
    return meta ? meta.getAttribute('content') || '' : '';
  }

  async function postJson(url, payload) {
    var res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRF-Token': getCsrf(),
      },
      body: JSON.stringify(Object.assign({ csrf_token: getCsrf() }, payload || {})),
    });
    var data = await res.json().catch(function () { return {}; });
    if (!res.ok) throw new Error(data.error || 'Request failed (' + res.status + ')');
    return data;
  }

  function compressImageToBlob(file, maxDim, quality) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      var url = URL.createObjectURL(file);
      img.onload = function () {
        URL.revokeObjectURL(url);
        var w = img.naturalWidth || img.width;
        var h = img.naturalHeight || img.height;
        if (w > maxDim || h > maxDim) {
          if (w >= h) {
            h = Math.round((h * maxDim) / w);
            w = maxDim;
          } else {
            w = Math.round((w * maxDim) / h);
            h = maxDim;
          }
        }
        var canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        var ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        canvas.toBlob(
          function (blob) {
            if (!blob) return reject(new Error('Image compression failed'));
            resolve(blob);
          },
          'image/jpeg',
          quality,
        );
      };
      img.onerror = function () {
        URL.revokeObjectURL(url);
        reject(new Error('Could not decode image: ' + file.name));
      };
      img.src = url;
    });
  }

  function blobToDataUrl(blob) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () { resolve(String(reader.result || '')); };
      reader.onerror = function () { reject(new Error('Failed reading image')); };
      reader.readAsDataURL(blob);
    });
  }

  // 1. Delete / Destructive Confirmation
  document.addEventListener('click', function (e) {
    var btn = e.target.closest('[data-confirm]');
    if (btn) {
      var msg = btn.getAttribute('data-confirm') || 'Are you sure?';
      if (!window.confirm(msg)) {
        e.preventDefault();
      }
    }
  });

  // 2. Copy-to-Clipboard buttons
  document.addEventListener('click', function (e) {
    var btn = e.target.closest('[data-copy-text]');
    if (!btn) return;
    var text = btn.getAttribute('data-copy-text') || '';
    if (!text || !navigator.clipboard) return;
    navigator.clipboard.writeText(text).then(function () {
      var orig = btn.textContent;
      btn.textContent = 'Copied!';
      setTimeout(function () { btn.textContent = orig; }, 1600);
    });
  });

  // 3. AI Circular Drafter (Notice Board)
  var draftBtn = document.getElementById('ai-circular-btn');
  if (draftBtn) {
    draftBtn.addEventListener('click', async function () {
      var promptEl = document.getElementById('ai-circular-prompt');
      var statusEl = document.getElementById('ai-circular-status');
      var waBox = document.getElementById('ai-whatsapp-box');
      var waText = document.getElementById('ai-whatsapp-text');
      var prompt = (promptEl && promptEl.value || '').trim();
      if (!prompt) {
        if (promptEl) promptEl.focus();
        return;
      }
      draftBtn.disabled = true;
      var origLabel = draftBtn.textContent;
      draftBtn.textContent = 'Drafting EN + ಕನ್ನಡ...';
      if (statusEl) {
        statusEl.classList.remove('hidden');
        statusEl.textContent = 'Calling Workers AI...';
      }
      try {
        var res = await postJson('/admin/api/copilot', { action: 'draft_notice', prompt: prompt });
        var d = res.draft || {};
        var enT = document.getElementById('notice-en-title');
        var knT = document.getElementById('notice-kn-title');
        var enB = document.getElementById('notice-en-body');
        var knB = document.getElementById('notice-kn-body');
        if (enT && d.en_title) enT.value = d.en_title;
        if (knT && d.kn_title) knT.value = d.kn_title;
        if (enB && d.en_body) enB.value = d.en_body;
        if (knB && d.kn_body) knB.value = d.kn_body;
        if (waBox && waText && d.whatsapp_message) {
          waText.textContent = d.whatsapp_message;
          waBox.classList.remove('hidden');
        }
        if (statusEl) statusEl.textContent = 'Draft populated below — review and click "Add Live Notice".';
      } catch (err) {
        if (statusEl) statusEl.textContent = 'AI Error: ' + (err && err.message ? err.message : 'Unable to draft');
      } finally {
        draftBtn.disabled = false;
        draftBtn.textContent = origLabel;
      }
    });

    var waCopy = document.getElementById('ai-whatsapp-copy');
    if (waCopy) {
      waCopy.addEventListener('click', function () {
        var waText = document.getElementById('ai-whatsapp-text');
        if (waText && navigator.clipboard) {
          navigator.clipboard.writeText(waText.textContent || '').then(function () {
            waCopy.textContent = 'Copied!';
            setTimeout(function () { waCopy.textContent = 'Copy Message'; }, 1600);
          });
        }
      });
    }
  }

  // 4. Auto-Translate EN -> KN (Notices & Academics)
  document.addEventListener('click', async function (e) {
    var btn = e.target.closest('[data-ai-translate]');
    if (!btn) return;
    var mode = btn.getAttribute('data-ai-translate');
    var pairs = mode === 'academics'
      ? [
          ['acad-en-name', 'acad-kn-name'],
          ['acad-en-desc', 'acad-kn-desc'],
          ['acad-en-hl', 'acad-kn-hl'],
        ]
      : [
          ['notice-en-title', 'notice-kn-title'],
          ['notice-en-body', 'notice-kn-body'],
        ];

    var texts = pairs.map(function (p) {
      var el = document.getElementById(p[0]);
      return el ? el.value || '' : '';
    });
    if (texts.every(function (t) { return !t.trim(); })) return;

    btn.disabled = true;
    var orig = btn.textContent;
    btn.textContent = 'Translating...';
    try {
      var res = await postJson('/admin/api/copilot', { action: 'translate', texts: texts });
      var out = res.translations || [];
      pairs.forEach(function (p, i) {
        var target = document.getElementById(p[1]);
        if (target && out[i]) target.value = out[i];
      });
    } catch (err) {
      window.alert('Translation failed: ' + (err && err.message ? err.message : 'AI unavailable'));
    } finally {
      btn.disabled = false;
      btn.textContent = orig;
    }
  });

  // 5. Vision AI Photo Captioning
  var visionBtn = document.getElementById('ai-vision-caption-btn');
  if (visionBtn) {
    visionBtn.addEventListener('click', async function () {
      var fileInput = document.getElementById('photo-files');
      var files = fileInput && fileInput.files ? fileInput.files : null;
      if (!files || !files.length) {
        window.alert('Please choose at least one photo first.');
        return;
      }
      visionBtn.disabled = true;
      var orig = visionBtn.textContent;
      visionBtn.textContent = 'Analyzing photo...';
      try {
        var smallBlob = await compressImageToBlob(files[0], 768, 0.72);
        var dataUrl = await blobToDataUrl(smallBlob);
        var albumEl = document.getElementById('photo-album');
        var res = await postJson('/admin/api/copilot', {
          action: 'caption_photo',
          image_data_url: dataUrl,
          album: albumEl ? albumEl.value : 'Campus Life',
        });
        var enCap = document.getElementById('photo-caption-en');
        var knCap = document.getElementById('photo-caption-kn');
        if (enCap && res.caption_en) enCap.value = res.caption_en;
        if (knCap && res.caption_kn) knCap.value = res.caption_kn;
      } catch (err) {
        window.alert('Vision AI error: ' + (err && err.message ? err.message : 'Unable to caption'));
      } finally {
        visionBtn.disabled = false;
        visionBtn.textContent = orig;
      }
    });
  }

  // 6. Bulk Photo Auto-Compressed Upload to R2
  var photoForm = document.getElementById('media-photo-form');
  if (photoForm) {
    photoForm.addEventListener('submit', async function (e) {
      e.preventDefault();
      var fileInput = document.getElementById('photo-files');
      var statusEl = document.getElementById('photo-upload-status');
      var submitBtn = document.getElementById('photo-upload-btn');
      var files = fileInput && fileInput.files ? Array.from(fileInput.files) : [];
      if (!files.length) {
        window.alert('Please select one or more photos to upload.');
        return;
      }

      submitBtn.disabled = true;
      statusEl.classList.remove('hidden');
      var album = (document.getElementById('photo-album') || {}).value || 'Campus Gallery';
      var year = (document.getElementById('photo-year') || {}).value || '2026-27';
      var capEnBase = ((document.getElementById('photo-caption-en') || {}).value || '').trim();
      var capKnBase = ((document.getElementById('photo-caption-kn') || {}).value || '').trim();
      var consent = (document.getElementById('photo-consent') || {}).value || 'not_required';

      var uploaded = 0;
      try {
        for (var i = 0; i < files.length; i++) {
          var f = files[i];
          statusEl.textContent = 'Compressing & uploading photo ' + (i + 1) + ' of ' + files.length + '...';
          var blob = await compressImageToBlob(f, 1600, 0.82);
          var fd = new FormData();
          fd.append('csrf_token', getCsrf());
          fd.append('file', blob, f.name.replace(/\.[^.]+$/, '') + '.jpg');
          fd.append('album', album);
          fd.append('academic_year', year);
          fd.append('consent_status', consent);
          var suffix = files.length > 1 ? ' (' + (i + 1) + ')' : '';
          fd.append('caption_en', capEnBase ? capEnBase + suffix : f.name.replace(/\.[^.]+$/, ''));
          fd.append('caption_kn', capKnBase ? capKnBase + suffix : '');

          var res = await fetch('/admin/api/media/upload', {
            method: 'POST',
            headers: { 'X-CSRF-Token': getCsrf() },
            body: fd,
          });
          var data = await res.json().catch(function () { return {}; });
          if (!res.ok) throw new Error(data.error || 'Upload failed');
          uploaded++;
        }
        statusEl.textContent = 'Uploaded ' + uploaded + ' photo(s)! Refreshing gallery...';
        window.location.href = '/admin/media?msg=' + encodeURIComponent('Uploaded ' + uploaded + ' photo(s) to R2');
      } catch (err) {
        statusEl.textContent = 'Error after ' + uploaded + ' photo(s): ' + (err && err.message ? err.message : 'Upload failed');
        submitBtn.disabled = false;
      }
    });
  }

  // 7. Video / YouTube Upload Form
  var videoForm = document.getElementById('media-video-form');
  if (videoForm) {
    videoForm.addEventListener('submit', async function (e) {
      e.preventDefault();
      var ytUrl = ((document.getElementById('video-youtube-url') || {}).value || '').trim();
      var fileInput = document.getElementById('video-file');
      var file = fileInput && fileInput.files && fileInput.files[0] ? fileInput.files[0] : null;
      var statusEl = document.getElementById('video-upload-status');
      var submitBtn = document.getElementById('video-upload-btn');
      var album = (document.getElementById('video-album') || {}).value || 'Event Videos';
      var year = (document.getElementById('video-year') || {}).value || '2026-27';
      var capEn = ((document.getElementById('video-caption-en') || {}).value || '').trim();
      var capKn = ((document.getElementById('video-caption-kn') || {}).value || '').trim();

      if (!ytUrl && !file) {
        window.alert('Paste a YouTube/Livestream URL or choose an MP4/WebM video clip.');
        return;
      }

      submitBtn.disabled = true;
      statusEl.classList.remove('hidden');
      try {
        if (ytUrl) {
          statusEl.textContent = 'Saving YouTube video link...';
          await postJson('/admin/api/media/youtube', {
            youtube_url: ytUrl,
            album: album,
            academic_year: year,
            caption_en: capEn,
            caption_kn: capKn,
          });
          window.location.href = '/admin/media?msg=YouTube+video+published';
        } else if (file) {
          statusEl.textContent = 'Uploading video clip to R2...';
          var fd = new FormData();
          fd.append('csrf_token', getCsrf());
          fd.append('file', file, file.name);
          fd.append('album', album);
          fd.append('academic_year', year);
          fd.append('caption_en', capEn || file.name);
          fd.append('caption_kn', capKn);
          var res = await fetch('/admin/api/media/upload', {
            method: 'POST',
            headers: { 'X-CSRF-Token': getCsrf() },
            body: fd,
          });
          var data = await res.json().catch(function () { return {}; });
          if (!res.ok) throw new Error(data.error || 'Video upload failed');
          window.location.href = '/admin/media?msg=Video+clip+uploaded+to+R2';
        }
      } catch (err) {
        statusEl.textContent = 'Error: ' + (err && err.message ? err.message : 'Unable to publish video');
        submitBtn.disabled = false;
      }
    });
  }

  // 8. AI Admissions Trust Summary & Per-Lead AI Draft Reply
  var summaryBtn = document.getElementById('ai-leads-summary-btn');
  if (summaryBtn) {
    summaryBtn.addEventListener('click', async function () {
      var box = document.getElementById('ai-leads-summary-box');
      summaryBtn.disabled = true;
      var orig = summaryBtn.textContent;
      summaryBtn.textContent = 'Summarizing...';
      try {
        var res = await postJson('/admin/api/copilot', { action: 'admissions_summary' });
        if (box) {
          box.textContent = res.summary || '';
          box.classList.remove('hidden');
        }
      } catch (err) {
        if (box) {
          box.textContent = 'AI Error: ' + (err && err.message ? err.message : 'Unavailable');
          box.classList.remove('hidden');
        }
      } finally {
        summaryBtn.disabled = false;
        summaryBtn.textContent = orig;
      }
    });
  }

  document.addEventListener('click', async function (e) {
    var btn = e.target.closest('[data-ai-lead-reply]');
    if (!btn) return;
    var leadId = btn.getAttribute('data-ai-lead-reply');
    var phone = btn.getAttribute('data-lead-phone') || '';
    var box = document.getElementById('ai-reply-' + leadId);
    btn.disabled = true;
    var orig = btn.textContent;
    btn.textContent = 'Drafting...';
    try {
      var res = await postJson('/admin/api/copilot', { action: 'admissions_reply', lead_id: leadId });
      if (box) {
        box.innerHTML = '';
        var pre = document.createElement('div');
        pre.textContent = res.reply || '';
        box.appendChild(pre);
        if (phone && res.reply) {
          var actions = document.createElement('div');
          actions.className = 'mt-2 flex gap-2';
          var wa = document.createElement('a');
          wa.href = 'https://wa.me/91' + phone + '?text=' + encodeURIComponent(res.reply);
          wa.target = '_blank';
          wa.rel = 'noopener noreferrer';
          wa.className = 'inline-block px-3 py-1 rounded-lg bg-emerald-700 text-white font-semibold';
          wa.textContent = 'Open in WhatsApp →';
          actions.appendChild(wa);
          box.appendChild(actions);
        }
        box.classList.remove('hidden');
      }
    } catch (err) {
      if (box) {
        box.textContent = 'AI Error: ' + (err && err.message ? err.message : 'Unavailable');
        box.classList.remove('hidden');
      }
    } finally {
      btn.disabled = false;
      btn.textContent = orig;
    }
  });
  // 8. Show / Hide Password Toggle (Login page)
  document.addEventListener('click', function (e) {
    var btn = e.target.closest('[data-toggle-password]');
    if (!btn) return;
    var targetId = btn.getAttribute('data-toggle-password');
    var input = targetId ? document.getElementById(targetId) : null;
    if (!input) return;
    var show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    btn.textContent = show ? 'Hide' : 'Show';
    btn.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
  });

  // 9. Cancel button inside inline <details> edit panels
  document.addEventListener('click', function (e) {
    var btn = e.target.closest('[data-close-details]');
    if (!btn) return;
    var details = btn.closest('details');
    if (details) details.removeAttribute('open');
  });

  // 10. Universal List Search & Filter Toolbars
  function applyListFilters(scope) {
    var container = document.querySelector('[data-list-container="' + scope + '"]');
    if (!container) return;
    var searchEl = document.querySelector('[data-list-search="' + scope + '"]');
    var q = (searchEl && searchEl.value ? searchEl.value : '').trim().toLowerCase();
    var filterEls = Array.from(document.querySelectorAll('[data-list-filter="' + scope + '"]'));
    var items = Array.from(container.querySelectorAll('[data-list-item="' + scope + '"]'));
    var visible = 0;
    items.forEach(function (el) {
      var text = el.getAttribute('data-search-text') || '';
      var ok = !q || text.indexOf(q) !== -1;
      if (ok) {
        for (var i = 0; i < filterEls.length; i++) {
          var key = filterEls[i].getAttribute('data-filter-key');
          var val = filterEls[i].value || 'all';
          if (val !== 'all' && key) {
            if ((el.getAttribute('data-' + key) || '') !== val) {
              ok = false;
              break;
            }
          }
        }
      }
      el.classList.toggle('hidden', !ok);
      if (ok) visible++;
    });
    var countEl = document.querySelector('[data-list-count="' + scope + '"]');
    if (countEl) countEl.textContent = String(visible);
  }

  document.querySelectorAll('[data-list-search]').forEach(function (inp) {
    inp.addEventListener('input', function () {
      applyListFilters(inp.getAttribute('data-list-search'));
    });
  });
  document.querySelectorAll('[data-list-filter]').forEach(function (sel) {
    sel.addEventListener('change', function () {
      applyListFilters(sel.getAttribute('data-list-filter'));
    });
  });

  // 11. Client-side Event End Time > Start Time Validation
  document.addEventListener('submit', function (e) {
    var form = e.target && e.target.closest ? e.target.closest('form[data-event-form]') : null;
    if (!form) return;
    var st = form.querySelector('input[name="start_time"]');
    var et = form.querySelector('input[name="end_time"]');
    if (st && et && st.value && et.value && et.value <= st.value) {
      e.preventDefault();
      window.alert('End time must be after start time.');
      et.focus();
    }
  });

  // 13. Auto-Compress Faculty/Leadership Profile Photos (400x400 @ 0.80 -> ~15-30 KB)
  document.addEventListener('change', async function (e) {
    var input = e.target;
    if (!input || input.tagName !== 'INPUT' || input.type !== 'file' || input.name !== 'photo_file') return;
    var file = input.files && input.files[0];
    if (!file || !file.type || file.type.indexOf('image/') !== 0) return;
    if (input.dataset.compressed === '1') {
      input.dataset.compressed = '';
      return;
    }
    try {
      var origKb = Math.max(1, Math.round(file.size / 1024));
      var blob = await compressImageToBlob(file, 400, 0.8);
      if (blob && blob.size < file.size && typeof DataTransfer !== 'undefined') {
        var dt = new DataTransfer();
        var baseName = file.name.replace(/\.[^.]+$/, '') || 'portrait';
        dt.items.add(new File([blob], baseName + '.jpg', { type: 'image/jpeg' }));
        input.dataset.compressed = '1';
        input.files = dt.files;
        var newKb = Math.max(1, Math.round(blob.size / 1024));
        var hint = input.parentElement && input.parentElement.querySelector('[data-photo-compress-hint]');
        if (!hint && input.parentElement) {
          hint = document.createElement('span');
          hint.setAttribute('data-photo-compress-hint', '1');
          hint.className = 'block text-[10px] font-semibold text-emerald-700 mt-0.5';
          input.parentElement.appendChild(hint);
        }
        if (hint) hint.textContent = 'Compressed: ' + origKb + ' KB → ' + newKb + ' KB';
      }
    } catch {
      // Fall back to original file if browser cannot decode
    }
  });

  // 12. Unsaved-Changes Warning on Admin Forms
  var isDirty = false;
  document.addEventListener('input', function (e) {
    var form = e.target && e.target.closest ? e.target.closest('form') : null;
    if (!form) return;
    if ((form.method || '').toLowerCase() === 'get') return;
    if (form.action && form.action.indexOf('/admin/login') !== -1) return;
    isDirty = true;
  });
  document.addEventListener('submit', function () {
    isDirty = false;
  });
  window.addEventListener('beforeunload', function (e) {
    if (!isDirty) return;
    e.preventDefault();
    e.returnValue = '';
  });

  // -------------------------------------------------------------------------
  // Staff Admin Usability: Live Bilingual Notice & Event Previews, Diffs,
  // In-Editor Failed-Save Recovery, and Overdue Review Keyboard Focus
  // -------------------------------------------------------------------------
  function todayIstLocal() {
    var d = new Date(Date.now() + 5.5 * 3600 * 1000);
    return d.toISOString().slice(0, 10);
  }

  var AUDIENCE_LABELS_EN = {
    all: 'All (Campus-wide)',
    puc: 'PUC Students & Parents',
    high_school: 'High School (8–10)',
    primary: 'Primary / Nachiketha',
    parents: 'Parents',
    admissions: 'Admissions',
  };
  var AUDIENCE_LABELS_KN = {
    all: 'ಎಲ್ಲರಿಗೂ (ಕ್ಯಾಂಪಸ್)',
    puc: 'ಪಿಯುಸಿ ವಿದ್ಯಾರ್ಥಿಗಳು ಮತ್ತು ಪೋಷಕರು',
    high_school: 'ಪ್ರೌಢಶಾಲೆ (8–10)',
    primary: 'ಪ್ರಾಥಮಿಕ / ನಚಿಕೇತ',
    parents: 'ಪೋಷಕರು',
    admissions: 'ಪ್ರವೇಶಾತಿ',
  };

  function computeNoticeOutcome(status, pubAt, expAt, revAt, audLabel) {
    var isFuture = Boolean(pubAt && pubAt > todayIstLocal());
    if (status === 'draft') {
      return {
        mode: 'draft',
        buttonLabel: 'Save Draft',
        badgeText: 'Draft Preview',
        badgeClass: 'px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase bg-amber-100 text-amber-900',
        summary: 'Saved as Draft for ' + audLabel + ' — not visible on the public site until published.',
      };
    }
    if (isFuture) {
      var s = 'Audience: ' + audLabel + '. This notice will appear on ' + pubAt + ' (IST)';
      s += expAt ? ', stay active through ' + expAt + ', and then remain in the archive.' : ' and stay active until expired or withdrawn.';
      if (revAt) s += ' Review reminder on ' + revAt + ' (does not hide the notice).';
      return {
        mode: 'scheduled',
        buttonLabel: 'Schedule for ' + pubAt,
        badgeText: 'Scheduled Preview',
        badgeClass: 'px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase bg-sky-100 text-sky-900',
        summary: s,
      };
    }
    var p = 'Audience: ' + audLabel + '. This notice will go live immediately';
    p += expAt ? ', stay active through ' + expAt + ' (IST), and then remain in the archive.' : ' on the homepage and Notice Board.';
    if (revAt) p += ' Review reminder on ' + revAt + ' (does not hide the notice).';
    return {
      mode: 'published',
      buttonLabel: 'Publish Now',
      badgeText: 'Publish Preview',
      badgeClass: 'px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase bg-emerald-100 text-emerald-900',
      summary: p,
    };
  }

  // A. Notice Create Live Bilingual Preview (with Audience & IST Dates)
  var noticeForm = document.querySelector('[data-notice-form="1"]');
  if (noticeForm) {
    var enTitleEl = noticeForm.querySelector('#notice-en-title');
    var knTitleEl = noticeForm.querySelector('#notice-kn-title');
    var enBodyEl = noticeForm.querySelector('#notice-en-body');
    var knBodyEl = noticeForm.querySelector('#notice-kn-body');
    var pubAtEl = noticeForm.querySelector('#notice-publish-at');
    var expAtEl = noticeForm.querySelector('#notice-expire-at');
    var revAtEl = noticeForm.querySelector('#notice-review-at');
    var audEl = noticeForm.querySelector('#notice-audience');
    var statusEl = noticeForm.querySelector('#notice-status');
    var submitBtn = noticeForm.querySelector('#notice-submit-btn');
    var badgeEl = document.getElementById('notice-preview-badge');
    var summaryEl = document.getElementById('notice-result-summary');
    var knWarnEl = document.getElementById('notice-kn-warning');
    var prevEnT = document.getElementById('preview-en-title');
    var prevEnB = document.getElementById('preview-en-body');
    var prevEnMeta = document.getElementById('preview-en-meta');
    var prevKnT = document.getElementById('preview-kn-title');
    var prevKnB = document.getElementById('preview-kn-body');
    var prevKnMeta = document.getElementById('preview-kn-meta');

    function updateNoticePreview() {
      var enT = (enTitleEl && enTitleEl.value || '').trim();
      var knT = (knTitleEl && knTitleEl.value || '').trim();
      var enB = (enBodyEl && enBodyEl.value || '').trim();
      var knB = (knBodyEl && knBodyEl.value || '').trim();
      var pubAt = (pubAtEl && pubAtEl.value || '').trim();
      var expAt = (expAtEl && expAtEl.value || '').trim();
      var revAt = (revAtEl && revAtEl.value || '').trim();
      var audKey = (audEl && audEl.value) || 'all';
      var audEn = AUDIENCE_LABELS_EN[audKey] || audKey;
      var audKn = AUDIENCE_LABELS_KN[audKey] || audEn;
      var st = (statusEl && statusEl.value) || 'draft';

      if (prevEnT) prevEnT.textContent = enT || '(Enter English title)';
      if (prevEnB) prevEnB.textContent = enB || '(Enter English details)';
      if (prevKnT) prevKnT.textContent = knT || enT || '(ಕನ್ನಡ ಶೀರ್ಷಿಕೆ)';
      if (prevKnB) prevKnB.textContent = knB || enB || '(ಕನ್ನಡ ವಿವರ)';
      if (knWarnEl) knWarnEl.classList.toggle('hidden', Boolean(knT) || !enT);

      var enMetaParts = ['Audience: ' + audEn];
      var knMetaParts = ['ಪ್ರೇಕ್ಷಕರು: ' + audKn];
      if (pubAt) {
        enMetaParts.push('Effective: ' + pubAt + ' (IST)');
        knMetaParts.push('ಪ್ರಕಟಣೆ: ' + pubAt + ' (IST)');
      }
      if (expAt) {
        enMetaParts.push('Expires: ' + expAt);
        knMetaParts.push('ಕೊನೆಯ ದಿನಾಂಕ: ' + expAt);
      }
      if (prevEnMeta) prevEnMeta.textContent = enMetaParts.join(' · ');
      if (prevKnMeta) prevKnMeta.textContent = knMetaParts.join(' · ');

      var outcome = computeNoticeOutcome(st, pubAt, expAt, revAt, audEn);
      if (badgeEl) {
        badgeEl.textContent = outcome.badgeText;
        badgeEl.className = outcome.badgeClass;
      }
      if (submitBtn) {
        submitBtn.textContent = outcome.buttonLabel;
        submitBtn.setAttribute('data-idle-label', outcome.buttonLabel);
      }
      if (summaryEl) summaryEl.textContent = outcome.summary;
    }

    ['input', 'change'].forEach(function (evName) {
      noticeForm.addEventListener(evName, updateNoticePreview);
    });
    updateNoticePreview();

    var langBtns = noticeForm.querySelectorAll('[data-preview-lang]');
    langBtns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var target = btn.getAttribute('data-preview-lang');
        langBtns.forEach(function (b) {
          var active = b.getAttribute('data-preview-lang') === target;
          b.className = active
            ? 'px-2.5 py-1 rounded-lg bg-forest-900 text-white font-semibold cursor-pointer'
            : 'px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-700 font-semibold cursor-pointer';
        });
        noticeForm.querySelectorAll('[data-preview-pane]').forEach(function (pane) {
          pane.classList.toggle('hidden', pane.getAttribute('data-preview-pane') !== target);
        });
      });
    });
  }

  // B. Notice Edit Forms — Explicit Save Draft / Schedule / Publish Now Labels
  document.querySelectorAll('[data-notice-edit-form="1"]').forEach(function (form) {
    var pubAtEl = form.querySelector('[name="publish_at"]');
    var expAtEl = form.querySelector('[name="expire_at"]');
    var revAtEl = form.querySelector('[name="review_at"]');
    var audEl = form.querySelector('[name="audience"]');
    var statusEl = form.querySelector('[name="status"]');
    var submitBtn = form.querySelector('[data-edit-submit-btn="1"]');
    var summaryEl = form.querySelector('[data-edit-result-summary="1"]');

    function updateEditOutcome() {
      var st = (statusEl && statusEl.value) || 'draft';
      var pubAt = (pubAtEl && pubAtEl.value || '').trim();
      var expAt = (expAtEl && expAtEl.value || '').trim();
      var revAt = (revAtEl && revAtEl.value || '').trim();
      var audKey = (audEl && audEl.value) || 'all';
      var audEn = AUDIENCE_LABELS_EN[audKey] || audKey;
      var outcome = computeNoticeOutcome(st, pubAt, expAt, revAt, audEn);
      if (submitBtn) {
        submitBtn.textContent = outcome.buttonLabel;
        submitBtn.setAttribute('data-idle-label', outcome.buttonLabel);
      }
      if (summaryEl) summaryEl.textContent = outcome.summary;
    }

    ['input', 'change'].forEach(function (evName) {
      form.addEventListener(evName, updateEditOutcome);
    });
    updateEditOutcome();
  });

  // C. New Event Live Bilingual Preview & Explicit Save Draft / Publish Event
  var evCreateForm = document.querySelector('[data-event-create-form="1"]');
  if (evCreateForm) {
    var evDateEl = evCreateForm.querySelector('#ev-start-date');
    var evStartEl = evCreateForm.querySelector('#ev-start-time');
    var evEndEl = evCreateForm.querySelector('#ev-end-time');
    var evLocEl = evCreateForm.querySelector('#ev-location');
    var evEnT = evCreateForm.querySelector('#ev-en-title');
    var evKnT = evCreateForm.querySelector('#ev-kn-title');
    var evEnD = evCreateForm.querySelector('#ev-en-desc');
    var evKnD = evCreateForm.querySelector('#ev-kn-desc');
    var evStatusEl = evCreateForm.querySelector('#ev-status');
    var evSubmitBtn = evCreateForm.querySelector('#ev-submit-btn');
    var evBadge = document.getElementById('ev-preview-badge');
    var evSummary = document.getElementById('ev-result-summary');
    var evKnWarn = document.getElementById('ev-kn-warning');
    var evPrevEnT = document.getElementById('ev-preview-en-title');
    var evPrevEnM = document.getElementById('ev-preview-en-meta');
    var evPrevEnD = document.getElementById('ev-preview-en-desc');
    var evPrevKnT = document.getElementById('ev-preview-kn-title');
    var evPrevKnM = document.getElementById('ev-preview-kn-meta');
    var evPrevKnD = document.getElementById('ev-preview-kn-desc');

    function updateEventPreview() {
      var dt = (evDateEl && evDateEl.value || '').trim();
      var st = (evStartEl && evStartEl.value || '').trim();
      var et = (evEndEl && evEndEl.value || '').trim();
      var loc = (evLocEl && evLocEl.value || '').trim() || 'Jnanavahini Campus, Koppa';
      var enT = (evEnT && evEnT.value || '').trim();
      var knT = (evKnT && evKnT.value || '').trim();
      var enD = (evEnD && evEnD.value || '').trim();
      var knD = (evKnD && evKnD.value || '').trim();
      var status = (evStatusEl && evStatusEl.value) || 'draft';

      var timeStr = st ? (et ? st + '–' + et + ' IST' : st + ' IST') : '10:00 IST';
      var metaEn = (dt || 'Select date') + ' · ' + timeStr + ' · ' + loc;
      var metaKn = (dt || 'ದಿನಾಂಕ ಆಯ್ಕೆಮಾಡಿ') + ' · ' + timeStr + ' · ' + loc;

      if (evPrevEnT) evPrevEnT.textContent = enT || '(Enter English event title)';
      if (evPrevEnM) evPrevEnM.textContent = metaEn;
      if (evPrevEnD) evPrevEnD.textContent = enD || '(Short English details)';
      if (evPrevKnT) evPrevKnT.textContent = knT || enT || '(ಕನ್ನಡ ಕಾರ್ಯಕ್ರಮದ ಶೀರ್ಷಿಕೆ)';
      if (evPrevKnM) evPrevKnM.textContent = metaKn;
      if (evPrevKnD) evPrevKnD.textContent = knD || enD || '(ಕನ್ನಡ ವಿವರ)';
      if (evKnWarn) evKnWarn.classList.toggle('hidden', Boolean(knT) || !enT);

      if (status === 'draft') {
        if (evBadge) {
          evBadge.textContent = 'Draft Preview';
          evBadge.className = 'px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase bg-amber-100 text-amber-900';
        }
        if (evSubmitBtn) {
          evSubmitBtn.textContent = 'Save Draft';
          evSubmitBtn.setAttribute('data-idle-label', 'Save Draft');
        }
        if (evSummary) evSummary.textContent = 'Saved as Draft — not visible on the public calendar until published.';
      } else {
        if (evBadge) {
          evBadge.textContent = 'Publish Preview';
          evBadge.className = 'px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase bg-emerald-100 text-emerald-900';
        }
        if (evSubmitBtn) {
          evSubmitBtn.textContent = 'Publish Event';
          evSubmitBtn.setAttribute('data-idle-label', 'Publish Event');
        }
        if (evSummary) evSummary.textContent = 'This event will appear immediately on the public English & Kannada calendars (' + metaEn + ').';
      }
    }

    ['input', 'change'].forEach(function (evName) {
      evCreateForm.addEventListener(evName, updateEventPreview);
    });
    updateEventPreview();

    var evLangBtns = evCreateForm.querySelectorAll('[data-ev-preview-lang]');
    evLangBtns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var target = btn.getAttribute('data-ev-preview-lang');
        evLangBtns.forEach(function (b) {
          var active = b.getAttribute('data-ev-preview-lang') === target;
          b.className = active
            ? 'px-2.5 py-1 rounded-lg bg-forest-900 text-white font-semibold cursor-pointer'
            : 'px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-700 font-semibold cursor-pointer';
        });
        evCreateForm.querySelectorAll('[data-ev-preview-pane]').forEach(function (pane) {
          pane.classList.toggle('hidden', pane.getAttribute('data-ev-preview-pane') !== target);
        });
      });
    });
  }

  // D. Event Edit Current vs. Proposed Changes Diff
  document.querySelectorAll('[data-event-diff="1"]').forEach(function (form) {
    var diffBox = form.querySelector('[data-diff-box="1"]');
    if (!diffBox) return;
    var origDate = form.getAttribute('data-orig-date') || '';
    var origStart = form.getAttribute('data-orig-start') || '';
    var origEnd = form.getAttribute('data-orig-end') || '';
    var origLoc = form.getAttribute('data-orig-location') || '';

    function updateDiff() {
      var d = (form.querySelector('[name="start_date"]') || {}).value || '';
      var s = (form.querySelector('[name="start_time"]') || {}).value || '';
      var e = (form.querySelector('[name="end_time"]') || {}).value || '';
      var loc = ((form.querySelector('[name="location"]') || {}).value || '').trim();
      var changes = [];
      if (d !== origDate) changes.push('Date: ' + (origDate || '—') + ' → ' + (d || '—'));
      if (s !== origStart) changes.push('Start: ' + (origStart || '—') + ' → ' + (s || '—'));
      if (e !== origEnd) changes.push('End: ' + (origEnd || '—') + ' → ' + (e || '—'));
      if (loc !== origLoc) changes.push('Venue: ' + (origLoc || '—') + ' → ' + (loc || '—'));
      if (changes.length > 0) {
        diffBox.textContent = 'Proposed public changes: ' + changes.join(' · ');
        diffBox.classList.remove('hidden');
      } else {
        diffBox.classList.add('hidden');
      }
    }
    form.addEventListener('input', updateDiff);
    form.addEventListener('change', updateDiff);
  });

  // E. In-Editor Async Save (preserves draft text on offline/network errors + idempotent retry)
  document.querySelectorAll('form[data-async-save="1"]').forEach(function (form) {
    form.addEventListener('submit', async function (e) {
      if (e.defaultPrevented) return;
      e.preventDefault();
      var errBox = form.querySelector('[data-save-error="1"]');
      var btn = form.querySelector('button[type="submit"]');
      var idleLabel = (btn && (btn.getAttribute('data-idle-label') || btn.textContent)) || 'Save';
      if (errBox) {
        errBox.classList.add('hidden');
        errBox.textContent = '';
      }
      if (btn) {
        btn.disabled = true;
        btn.textContent = 'Saving...';
      }
      try {
        var body = new URLSearchParams();
        var fd = new FormData(form);
        fd.forEach(function (val, key) {
          body.append(key, String(val));
        });
        var res = await fetch(form.action, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
            'X-Requested-With': 'fetch',
            Accept: 'application/json',
          },
          body: body.toString(),
        });
        var data = await res.json().catch(function () { return null; });
        if (!res.ok || (data && data.ok === false)) {
          var msg = (data && data.error) || 'Save failed (HTTP ' + res.status + '). Your draft is still here — please check and retry.';
          if (errBox) {
            errBox.textContent = msg;
            errBox.classList.remove('hidden');
            errBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
          }
          if (btn) {
            btn.disabled = false;
            btn.textContent = idleLabel;
          }
          isDirty = true;
          return;
        }
        isDirty = false;
        window.location.href = (data && data.redirectUrl) || window.location.pathname;
      } catch {
        if (errBox) {
          errBox.textContent = 'Could not reach the server (you may be offline). Your English & Kannada text and settings are preserved — reconnect and click "' + idleLabel + '" to retry.';
          errBox.classList.remove('hidden');
          errBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
        if (btn) {
          btn.disabled = false;
          btn.textContent = idleLabel;
        }
        isDirty = true;
      }
    });
  });

  // F. Smooth scroll + keyboard focus transfer to focused record (?focus=... -> review/reconfirm control)
  if (window.location.hash && (window.location.hash.indexOf('#notice-') === 0 || window.location.hash.indexOf('#event-') === 0)) {
    var focusedCard = document.querySelector(window.location.hash);
    if (focusedCard) {
      setTimeout(function () {
        if (focusedCard.scrollIntoView) {
          focusedCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
        var reviewTarget = focusedCard.querySelector('[data-focus-target="review"]');
        if (reviewTarget && typeof reviewTarget.focus === 'function') {
          reviewTarget.focus();
        }
      }, 120);
    }
  }

})();
