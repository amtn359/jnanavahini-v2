(function () {
  const root = document.getElementById('jnanamitra-root');
  if (!root) return;
  const lang = document.documentElement.lang === 'kn' ? 'kn' : 'en';
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;

  const SPARK_SVG =
    '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.9 5.8a2 2 0 0 0 1.3 1.3L21 12l-5.8 1.9a2 2 0 0 0-1.3 1.3L12 21l-1.9-5.8a2 2 0 0 0-1.3-1.3L3 12l5.8-1.9a2 2 0 0 0 1.3-1.3L12 3z"/></svg>';
  const SEND_SVG =
    '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>';
  const RESET_SVG =
    '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>';
  const CLOSE_SVG =
    '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';
  const MIC_SVG =
    '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="22"/></svg>';

  const WELCOME_TEXT =
    lang === 'kn'
      ? 'ನಮಸ್ಕಾರ! ನಾನು ಜ್ಞಾನಮಿತ್ರ. ಜ್ಞಾನವಾಹಿನೀ ಕೊಪ್ಪದ ಪಿಯು ವಿಭಾಗಗಳು (PCMB/PCMC/EBCA), ಹಾಸ್ಟೆಲ್, 95%+ ಶುಲ್ಕ ರಿಯಾಯಿತಿ, ರಜತ ಮಹೋತ್ಸವ, ನವಚೇತನ ಅಥವಾ ಪ್ರವೇಶಾತಿ ಬಗ್ಗೆ ಏನು ಬೇಕಾದರೂ ಕೇಳಿ!'
      : 'Namaskara! I am JnanaMitra. Ask me anything about Jnanavahini Koppa — PU combinations (PCMB/PCMC/EBCA), hostels, >95% merit concession, Silver Jubilee events, Navachetana, or admissions!';

  const QUICK_CHIPS =
    lang === 'kn'
      ? [
          'ಪಿಯು ವಿಜ್ಞಾನ ಮತ್ತು ವಾಣಿಜ್ಯ ವಿಭಾಗಗಳು?',
          'ಹಾಸ್ಟೆಲ್ ಮತ್ತು 95% ರಿಯಾಯಿತಿ?',
          'ಶಾಲೆಯ ಸಮಯ ಮತ್ತು ಮಧ್ಯಾಹ್ನದ ಭೋಜನ?',
          'ದೇಣಿಗೆ ಮತ್ತು ಬ್ಯಾಂಕ್ ವಿವರ?',
        ]
      : [
          'PU Science & Commerce?',
          'Hostels & >95% concession?',
          'School timings & mid-day meals?',
          'Silver Jubilee & bank details?',
        ];

  // Floating Pill Button matching v1
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.setAttribute('aria-label', lang === 'kn' ? 'ಜ್ಞಾನಮಿತ್ರ ಕೇಳಿ' : 'Ask JnanaMitra');
  btn.className =
    'fixed bottom-20 lg:bottom-5 right-4 lg:right-5 z-50 inline-flex items-center gap-2.5 bg-forest-900 hover:bg-forest-800 text-white pl-2.5 pr-4 py-2 rounded-full shadow-xl border border-saffron-400/50 font-semibold text-sm transition-all cursor-pointer';
  btn.innerHTML =
    '<span class="w-7 h-7 rounded-full bg-saffron-500 text-forest-950 flex items-center justify-center shrink-0">' +
    SPARK_SVG +
    '</span><span>' +
    (lang === 'kn' ? 'ಜ್ಞಾನಮಿತ್ರ ಕೇಳಿ' : 'Ask JnanaMitra') +
    '</span>';
  root.appendChild(btn);

  let panel = null;

  function renderWelcome(logEl, chipsEl, onChipClick) {
    logEl.innerHTML = '';
    const welcome = document.createElement('div');
    welcome.className = 'bg-white border border-slate-200 rounded-2xl rounded-tl-sm p-3.5 text-[13px] text-slate-700 leading-relaxed shadow-xs';
    welcome.textContent = WELCOME_TEXT;
    logEl.appendChild(welcome);

    chipsEl.innerHTML = '';
    chipsEl.classList.remove('hidden');
    QUICK_CHIPS.forEach((chipText) => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className =
        'text-xs font-medium bg-white hover:bg-forest-50 text-forest-900 border border-forest-200 hover:border-forest-600 px-3 py-1.5 rounded-full transition-colors cursor-pointer text-left';
      chip.textContent = chipText;
      chip.addEventListener('click', () => onChipClick(chipText));
      chipsEl.appendChild(chip);
    });
  }

  btn.addEventListener('click', () => {
    if (panel) {
      panel.classList.toggle('hidden');
      const inp = panel.querySelector('#jm-in');
      if (inp && !panel.classList.contains('hidden')) inp.focus();
      return;
    }

    panel = document.createElement('section');
    panel.setAttribute('aria-label', 'JnanaMitra AI Assistant');
    panel.className =
      'fixed bottom-36 lg:bottom-20 right-4 lg:right-5 w-[360px] max-w-[92vw] bg-cream border border-slate-200 rounded-2xl shadow-2xl z-50 flex flex-col overflow-hidden';

    panel.innerHTML =
      // Branded Forest-Green Header
      '<div class="bg-forest-900 text-white px-4 py-3 flex items-center justify-between gap-2">' +
      '<div class="flex items-center gap-2.5 min-w-0">' +
      '<div class="w-8 h-8 rounded-full bg-saffron-500 text-forest-950 flex items-center justify-center shrink-0">' +
      SPARK_SVG +
      '</div>' +
      '<div class="min-w-0">' +
      '<div class="font-bold text-sm leading-tight">JnanaMitra AI</div>' +
      '<div class="text-[11px] text-forest-200/90 truncate">Jnanavahini Campus Assistant • EN &amp; ಕನ್ನಡ</div>' +
      '</div></div>' +
      '<div class="flex items-center gap-1 shrink-0">' +
      '<button type="button" id="jm-reset" title="Reset chat" class="p-1.5 rounded-lg text-forest-200 hover:text-white hover:bg-forest-800 transition-colors cursor-pointer">' +
      RESET_SVG +
      '</button>' +
      '<button type="button" id="jm-close" title="Close" class="p-1.5 rounded-lg text-forest-200 hover:text-white hover:bg-forest-800 transition-colors cursor-pointer">' +
      CLOSE_SVG +
      '</button>' +
      '</div></div>' +
      // Messages + Quick Chips area
      '<div id="jm-scroll" class="h-80 overflow-y-auto p-3.5 space-y-3">' +
      '<div id="jm-log" class="space-y-2.5"></div>' +
      '<div id="jm-chips" class="flex flex-wrap gap-1.5 pt-1"></div>' +
      '</div>' +
      // Input Bar + WhatsApp link
      '<div class="bg-white border-t border-slate-200 p-3 space-y-2">' +
      '<form id="jm-form" class="flex items-center gap-1.5">' +
      '<input id="jm-in" class="flex-1 bg-cream border border-forest-200 focus:border-forest-700 focus:outline-none rounded-xl px-3 py-2 text-xs sm:text-sm text-slate-900" placeholder="' +
      (lang === 'kn' ? 'ಕನ್ನಡ ಅಥವಾ English ನಲ್ಲಿ ಕೇಳಿ...' : 'Ask in English or ಕನ್ನಡ...') +
      '" required />' +
      (SpeechRec
        ? '<button type="button" id="jm-mic" title="Voice Input" class="p-2 rounded-xl border border-slate-200 text-forest-800 hover:bg-forest-50 transition-colors cursor-pointer">' +
          MIC_SVG +
          '</button>'
        : '') +
      '<button type="submit" title="Send" class="p-2 rounded-xl bg-forest-900 hover:bg-forest-800 text-white transition-colors cursor-pointer">' +
      SEND_SVG +
      '</button>' +
      '</form>' +
      '<div class="flex items-center justify-between text-[11px] text-slate-500 px-0.5">' +
      '<span>' +
      (lang === 'kn' ? 'ಅಧಿಕೃತ ಕ್ಯಾಂಪಸ್ ಸಹಾಯಕ' : 'Official Campus Assistant') +
      '</span>' +
      '<a href="https://wa.me/918762564754" target="_blank" rel="noopener noreferrer" class="font-semibold text-forest-800 hover:text-saffron-700 underline">WhatsApp Office ↗</a>' +
      '</div></div>';

    root.appendChild(panel);

    const scrollBox = panel.querySelector('#jm-scroll');
    const log = panel.querySelector('#jm-log');
    const chips = panel.querySelector('#jm-chips');
    const form = panel.querySelector('#jm-form');
    const input = panel.querySelector('#jm-in');
    const mic = panel.querySelector('#jm-mic');
    const resetBtn = panel.querySelector('#jm-reset');
    const closeBtn = panel.querySelector('#jm-close');

    async function sendQuery(q) {
      if (!q) return;
      chips.classList.add('hidden');

      const u = document.createElement('div');
      u.className = 'ml-8 bg-forest-900 text-white px-3.5 py-2 rounded-2xl rounded-tr-sm text-[13px] leading-relaxed';
      u.textContent = q;
      log.appendChild(u);

      const typing = document.createElement('div');
      typing.className = 'mr-8 bg-white border border-slate-200 px-3.5 py-2 rounded-2xl rounded-tl-sm text-xs text-slate-500 italic';
      typing.textContent = lang === 'kn' ? 'ಉತ್ತರ ಸಿದ್ಧಪಡಿಸಲಾಗುತ್ತಿದೆ...' : 'Thinking...';
      log.appendChild(typing);
      scrollBox.scrollTop = scrollBox.scrollHeight;

      try {
        const res = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ message: q, lang }),
        });
        const data = await res.json();
        typing.remove();

        const aWrap = document.createElement('div');
        aWrap.className = 'mr-6 bg-white border border-slate-200 px-3.5 py-2.5 rounded-2xl rounded-tl-sm text-[13px] text-slate-800 leading-relaxed shadow-xs space-y-2';
        const p = document.createElement('p');
        p.className = 'whitespace-pre-line';
        p.textContent = data.answer || (lang === 'kn' ? 'ಕ್ಷಮಿಸಿ, ಉತ್ತರ ಲಭ್ಯವಿಲ್ಲ.' : 'Sorry, no response received.');
        aWrap.appendChild(p);

        if (Array.isArray(data.links) && data.links.length > 0) {
          const linkRow = document.createElement('div');
          linkRow.className = 'flex flex-wrap gap-1.5 pt-1';
          data.links.forEach((lk) => {
            if (!lk || !lk.url) return;
            const a = document.createElement('a');
            a.href = lk.url;
            if (lk.url.startsWith('http')) {
              a.target = '_blank';
              a.rel = 'noopener noreferrer';
            }
            a.className =
              'inline-flex items-center text-[11px] font-semibold bg-forest-50 hover:bg-forest-100 text-forest-900 border border-forest-200 px-2.5 py-1 rounded-full transition-colors';
            a.textContent = (lk.label || 'Open') + ' →';
            linkRow.appendChild(a);
          });
          aWrap.appendChild(linkRow);
        }

        log.appendChild(aWrap);
      } catch {
        typing.remove();
        const errEl = document.createElement('div');
        errEl.className = 'mr-6 bg-red-50 border border-red-200 px-3 py-2 rounded-xl text-xs text-red-700';
        errEl.textContent = lang === 'kn' ? 'ಸಂಪರ್ಕ ದೋಷ. ದಯವಿಟ್ಟು ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.' : 'Connection error. Please try again.';
        log.appendChild(errEl);
      }
      scrollBox.scrollTop = scrollBox.scrollHeight;
    }

    renderWelcome(log, chips, sendQuery);

    resetBtn.addEventListener('click', () => {
      renderWelcome(log, chips, sendQuery);
      input.focus();
    });

    closeBtn.addEventListener('click', () => {
      panel.classList.add('hidden');
    });

    if (mic && SpeechRec) {
      mic.addEventListener('click', () => {
        const rec = new SpeechRec();
        rec.lang = lang === 'kn' ? 'kn-IN' : 'en-IN';
        mic.classList.add('bg-saffron-100');
        rec.onresult = (e) => {
          input.value = e.results[0][0].transcript;
          mic.classList.remove('bg-saffron-100');
        };
        rec.onerror = () => mic.classList.remove('bg-saffron-100');
        rec.onend = () => mic.classList.remove('bg-saffron-100');
        rec.start();
      });
    }

    form.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const q = input.value.trim();
      if (!q) return;
      input.value = '';
      await sendQuery(q);
    });

    input.focus();
  });

  window.addEventListener('jnanamitra:ask', function (ev) {
    var q = ev && ev.detail && ev.detail.question ? String(ev.detail.question).trim() : '';
    if (!q) return;
    if (panel.classList.contains('hidden')) {
      panel.classList.remove('hidden');
      fab.setAttribute('aria-expanded', 'true');
    }
    input.value = q;
    sendQuery(q);
  });
})();
