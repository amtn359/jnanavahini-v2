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
})();
