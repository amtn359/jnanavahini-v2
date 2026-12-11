(function () {
  const root = document.getElementById('jnanamitra-root');
  if (!root) return;
  const lang = document.documentElement.lang === 'kn' ? 'kn' : 'en';
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
  const STORAGE_KEY = 'jm_chat_v2_' + lang;
  const MAX_CHARS = 1500;

  const SPARK_SVG =
    '<svg class="w-5 h-5 sm:w-4 sm:h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l1.9 5.8a2 2 0 0 0 1.3 1.3L21 12l-5.8 1.9a2 2 0 0 0-1.3 1.3L12 21l-1.9-5.8a2 2 0 0 0-1.3-1.3L3 12l5.8-1.9a2 2 0 0 0 1.3-1.3L12 3z"/></svg>';
  const SEND_SVG =
    '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>';
  const RESET_SVG =
    '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>';
  const EXPAND_SVG =
    '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg>';
  const CLOSE_SVG =
    '<svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';
  const MIC_SVG =
    '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="22"/></svg>';

  const WELCOME_TEXT =
    lang === 'kn'
      ? 'ನಮಸ್ಕಾರ! ನಾನು ಜ್ಞಾನಮಿತ್ರ. ಜ್ಞಾನವಾಹಿನೀ ಕೊಪ್ಪದ ಪಿಯು ವಿಭಾಗಗಳು (PCMB/PCMC/EBCA), ಹಾಸ್ಟೆಲ್, 95%+ ಶುಲ್ಕ ರಿಯಾಯಿತಿ, ರಜತ ಮಹೋತ್ಸವ, ನವಚೇತನ ಅಥವಾ ಪ್ರವೇಶಾತಿ ಬಗ್ಗೆ ಏನು ಬೇಕಾದರೂ ಕೇಳಿ!'
      : 'Namaskara! I am JnanaMitra. Ask me anything about Jnanavahini Koppa — PU combinations (PCMB/PCMC/EBCA), hostels, >95% merit concession, Silver Jubilee events, Navachetana, or admissions!';

  function getPageChips() {
    const p = window.location.pathname || '';
    if (p.includes('/students') || p.includes('/wings/highschool') || p.includes('/wings/puc')) {
      return lang === 'kn'
        ? ['ಅಭ್ಯಾಸಕ್ಕೆ ಸಹಾಯ ಮಾಡಿ (Study Today)', 'ಪರೀಕ್ಷಾ ಅಭ್ಯಾಸ ಹುಡುಕಿ (Exam Ready)', 'ನನ್ನ ಆಯ್ಕೆಗಳನ್ನು ಹೋಲಿಸಿ (What Next?)']
        : ['Help me study', 'Find exam practice', 'Compare my options'];
    }
    if (p.includes('/donate')) {
      return lang === 'kn'
        ? ['80G ರಸೀದಿ ಪಡೆಯುವುದು ಹೇಗೆ?', 'ರಜತ ಮಹೋತ್ಸವ ಬ್ಯಾಂಕ್ & UPI ವಿವರ?', 'ನವಚೇತನ ವಿಶೇಷ ಶಿಕ್ಷಣಕ್ಕೆ ದೇಣಿಗೆ?']
        : ['How do I get an 80G tax receipt?', 'Silver Jubilee bank & UPI details?', 'Support Navachetana free centre?'];
    }
    if (p.includes('/events')) {
      return lang === 'kn'
        ? ['ಸಮಾರೋಪ ಸಮಾರಂಭದ ಸಮಯ ಮತ್ತು ಅತಿಥಿಗಳು?', 'YouTube ವೀಡಿಯೊ ಮತ್ತು ಲೈವ್ ಕವರೇಜ್?', 'ಬೆಳ್ಳಿ ಭವನ ಉದ್ಘಾಟನೆ ವಿವರ?']
        : ['Valedictory ceremony time & guests?', 'YouTube videos & live coverage?', 'Tell me about Rajatha Bhavana'];
    }
    if (p.includes('/admissions')) {
      return lang === 'kn'
        ? ['ಪ್ರವೇಶಾತಿಗೆ ಬೇಕಾದ ದಾಖಲೆಗಳು?', 'ಹಾಸ್ಟೆಲ್ ಮತ್ತು 95% ರಿಯಾಯಿತಿ?', 'ಪಿಯು ವಿಜ್ಞಾನ ಮತ್ತು ವಾಣಿಜ್ಯ ವಿಭಾಗಗಳು?']
        : ['Documents needed for admission?', 'Hostels & >95% concession?', 'PU Science & Commerce streams?'];
    }
    return lang === 'kn'
      ? ['ಪಿಯು ವಿಜ್ಞಾನ ಮತ್ತು ವಾಣಿಜ್ಯ ವಿಭಾಗಗಳು?', 'ಹಾಸ್ಟೆಲ್ ಮತ್ತು 95% ರಿಯಾಯಿತಿ?', 'ಶಾಲೆಯ ಸಮಯ ಮತ್ತು ಮಧ್ಯಾಹ್ನದ ಭೋಜನ?', 'ದೇಣಿಗೆ ಮತ್ತು ಬ್ಯಾಂಕ್ ವಿವರ?']
      : ['PU Science & Commerce?', 'Hostels & >95% concession?', 'School timings & mid-day meals?', 'Silver Jubilee & bank details?'];
  }

  // Safe DOM-only inline markdown (**bold**) + bullet list renderer (zero innerHTML on AI text)
  function appendInlineBold(parent, text) {
    const parts = String(text || '').split(/(\*\*[^*]+\*\*)/g);
    parts.forEach((part) => {
      if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
        const strong = document.createElement('strong');
        strong.className = 'font-semibold text-forest-950';
        strong.textContent = part.slice(2, -2);
        parent.appendChild(strong);
      } else if (part) {
        parent.appendChild(document.createTextNode(part));
      }
    });
  }

  function renderSafeFormattedText(container, text) {
    const lines = String(text || '').split(/\r?\n/);
    let listEl = null;
    lines.forEach((rawLine) => {
      const line = rawLine.trim();
      if (!line) {
        listEl = null;
        return;
      }
      const bulletMatch = line.match(/^(?:[-•*]|\d+\.)\s+(.*)$/);
      if (bulletMatch) {
        if (!listEl) {
          listEl = document.createElement('ul');
          listEl.className = 'list-disc pl-4 space-y-1 text-sm text-slate-800';
          container.appendChild(listEl);
        }
        const li = document.createElement('li');
        appendInlineBold(li, bulletMatch[1]);
        listEl.appendChild(li);
      } else {
        listEl = null;
        const p = document.createElement('p');
        p.className = 'leading-relaxed';
        appendInlineBold(p, line);
        container.appendChild(p);
      }
    });
  }

  function loadHistory() {
    try {
      const raw = sessionStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.slice(-20) : [];
    } catch {
      return [];
    }
  }

  function saveHistory(items) {
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(items.slice(-20)));
    } catch {
      // ignore storage quota errors
    }
  }

  // Compact 56x56 round FAB on mobile (< sm), labeled pill on sm+
  const btn = document.createElement('button');
  btn.id = 'jnanamitra-fab';
  btn.type = 'button';
  btn.setAttribute('aria-label', lang === 'kn' ? 'ಜ್ಞಾನಮಿತ್ರ ಕೇಳಿ' : 'Ask JnanaMitra');
  btn.setAttribute('aria-expanded', 'false');
  btn.className =
    'fixed bottom-20 lg:bottom-5 right-4 lg:right-5 z-40 inline-flex items-center justify-center sm:gap-2.5 w-14 h-14 sm:w-auto sm:h-auto bg-forest-900 hover:bg-forest-800 text-white sm:pl-2.5 sm:pr-4 sm:py-2 rounded-full shadow-xl border-2 border-saffron-400/60 font-semibold text-sm transition-all cursor-pointer';
  btn.innerHTML =
    '<span class="w-9 h-9 sm:w-7 sm:h-7 rounded-full bg-saffron-500 text-forest-950 flex items-center justify-center shrink-0">' +
    SPARK_SVG +
    '</span><span class="hidden sm:inline">' +
    (lang === 'kn' ? 'ಜ್ಞಾನಮಿತ್ರ ಕೇಳಿ' : 'Ask JnanaMitra') +
    '</span>';
  root.appendChild(btn);

  let panel = null;
  let sendQueryFn = null;
  let inputEl = null;
  let overlayCount = 0;
  let isExpanded = false;
  let chatHistory = loadHistory();

  function syncFabVisibility() {
    const chatOpen = panel && !panel.classList.contains('hidden');
    btn.classList.toggle('hidden', Boolean(chatOpen || overlayCount > 0));
    btn.setAttribute('aria-expanded', chatOpen ? 'true' : 'false');
  }

  window.addEventListener('ui:overlay', function (ev) {
    const open = Boolean(ev && ev.detail && ev.detail.open);
    overlayCount = Math.max(0, overlayCount + (open ? 1 : -1));
    syncFabVisibility();
  });

  function appendUserBubble(log, text) {
    const u = document.createElement('div');
    u.className = 'ml-8 bg-forest-900 text-white px-3.5 py-2 rounded-2xl rounded-tr-sm text-sm leading-relaxed';
    u.textContent = text;
    log.appendChild(u);
  }

  function appendAssistantBubble(log, item) {
    const aWrap = document.createElement('div');
    aWrap.className =
      'mr-4 bg-white border border-slate-200 px-3.5 py-2.5 rounded-2xl rounded-tl-sm text-sm text-slate-800 shadow-xs space-y-2';

    const bodyBox = document.createElement('div');
    bodyBox.className = 'space-y-1.5';
    renderSafeFormattedText(bodyBox, item.text || (lang === 'kn' ? 'ಕ್ಷಮಿಸಿ, ಉತ್ತರ ಲಭ್ಯವಿಲ್ಲ.' : 'Sorry, no response received.'));
    aWrap.appendChild(bodyBox);

    if (Array.isArray(item.links) && item.links.length > 0) {
      const linkRow = document.createElement('div');
      linkRow.className = 'flex flex-wrap gap-1.5 pt-1';
      item.links.forEach((lk) => {
        if (!lk || !lk.url) return;
        const a = document.createElement('a');
        a.href = lk.url;
        if (lk.url.startsWith('http')) {
          a.target = '_blank';
          a.rel = 'noopener noreferrer';
        }
        a.className =
          'inline-flex items-center text-xs font-semibold bg-forest-50 hover:bg-forest-100 text-forest-900 border border-forest-200 px-3 py-1.5 rounded-full transition-colors';
        a.textContent = (lk.label || 'Open') + ' →';
        linkRow.appendChild(a);
      });
      aWrap.appendChild(linkRow);
    }

    if (item.id) {
      const fbRow = document.createElement('div');
      fbRow.className = 'flex items-center justify-end gap-1.5 pt-1 border-t border-slate-100 text-[11px] text-slate-400';
      const label = document.createElement('span');
      label.textContent = lang === 'kn' ? 'ಉಪಯುಕ್ತವೇ?' : 'Helpful?';
      fbRow.appendChild(label);

      ['up', 'down'].forEach((dir) => {
        const fbBtn = document.createElement('button');
        fbBtn.type = 'button';
        fbBtn.setAttribute('aria-label', dir === 'up' ? 'Helpful' : 'Not helpful');
        fbBtn.textContent = dir === 'up' ? '👍' : '👎';
        fbBtn.className =
          'px-1.5 py-0.5 rounded-md border text-xs transition-colors cursor-pointer ' +
          (item.feedback === dir ? 'bg-forest-100 border-forest-400 text-forest-900' : 'border-transparent hover:bg-slate-100');
        if (item.feedback) fbBtn.disabled = true;
        fbBtn.addEventListener('click', async () => {
          item.feedback = dir;
          saveHistory(chatHistory);
          fbRow.querySelectorAll('button').forEach((b) => (b.disabled = true));
          fbBtn.className = 'px-1.5 py-0.5 rounded-md border text-xs bg-forest-100 border-forest-400 text-forest-900';
          try {
            await fetch('/api/chat/feedback', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ id: item.id, feedback: dir }),
            });
          } catch {
            // non-fatal
          }
        });
        fbRow.appendChild(fbBtn);
      });
      aWrap.appendChild(fbRow);
    }

    log.appendChild(aWrap);
  }

  function renderWelcome(logEl, chipsEl, onChipClick) {
    logEl.innerHTML = '';
    const welcome = document.createElement('div');
    welcome.className =
      'bg-white border border-slate-200 rounded-2xl rounded-tl-sm p-3.5 text-sm text-slate-700 leading-relaxed shadow-xs';
    welcome.textContent = WELCOME_TEXT;
    logEl.appendChild(welcome);

    chipsEl.innerHTML = '';
    chipsEl.classList.remove('hidden');
    getPageChips().forEach((chipText) => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className =
        'text-xs font-medium bg-white hover:bg-forest-50 text-forest-900 border border-forest-200 hover:border-forest-600 px-3 py-2 rounded-full transition-colors cursor-pointer text-left';
      chip.textContent = chipText;
      chip.addEventListener('click', () => {
        if (/Help me study|Study Today/i.test(chipText)) { window.location.href = '/' + lang + '/students/study'; return; }
        if (/Find exam practice|Exam Ready/i.test(chipText)) { window.location.href = '/' + lang + '/students/exams'; return; }
        if (/Compare my options|What Next/i.test(chipText)) { window.location.href = '/' + lang + '/students/what-next'; return; }
        onChipClick(chipText);
      });
      chipsEl.appendChild(chip);
    });
  }

  function ensurePanel() {
    if (panel) return;

    panel = document.createElement('section');
    panel.id = 'jnanamitra-panel';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', 'JnanaMitra AI Assistant');
    // Full-screen sheet on mobile/tablet (< lg), floating card on desktop (lg+)
    panel.className =
      'fixed inset-0 h-[100dvh] lg:inset-auto lg:bottom-20 lg:right-5 lg:w-[370px] lg:max-w-[92vw] lg:h-auto bg-cream lg:border lg:border-slate-200 lg:rounded-2xl shadow-2xl z-50 flex flex-col overflow-hidden transition-all';

    panel.innerHTML =
      '<div class="bg-forest-900 text-white px-4 py-3 flex items-center justify-between gap-2 shrink-0">' +
      '<div class="flex items-center gap-2.5 min-w-0">' +
      '<div class="w-9 h-9 rounded-full bg-saffron-500 text-forest-950 flex items-center justify-center shrink-0">' +
      SPARK_SVG +
      '</div>' +
      '<div class="min-w-0">' +
      '<div class="font-bold text-sm leading-tight">JnanaMitra AI</div>' +
      '<div class="text-[11px] text-forest-200/90 truncate">Jnanavahini Campus Assistant • EN &amp; ಕನ್ನಡ</div>' +
      '</div></div>' +
      '<div class="flex items-center gap-1 shrink-0">' +
      '<button type="button" id="jm-expand" aria-label="Expand chat" title="Expand / Collapse" class="hidden lg:inline-flex min-w-[40px] min-h-[40px] items-center justify-center rounded-xl text-forest-200 hover:text-white hover:bg-forest-800 transition-colors cursor-pointer">' +
      EXPAND_SVG +
      '</button>' +
      '<button type="button" id="jm-reset" aria-label="Reset chat" title="Reset chat" class="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-xl text-forest-200 hover:text-white hover:bg-forest-800 transition-colors cursor-pointer">' +
      RESET_SVG +
      '</button>' +
      '<button type="button" id="jm-close" aria-label="Close chat" title="Close" class="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-xl text-forest-200 hover:text-white hover:bg-forest-800 transition-colors cursor-pointer">' +
      CLOSE_SVG +
      '</button>' +
      '</div></div>' +
      '<div id="jm-scroll" class="flex-1 lg:flex-none lg:h-80 overflow-y-auto p-3.5 space-y-3">' +
      '<div id="jm-log" class="space-y-2.5" aria-live="polite" aria-atomic="false"></div>' +
      '<div id="jm-chips" class="flex flex-wrap gap-1.5 pt-1"></div>' +
      '</div>' +
      '<div class="bg-white border-t border-slate-200 p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] lg:pb-3 space-y-1.5 shrink-0">' +
      '<form id="jm-form" class="flex items-center gap-1.5">' +
      '<input id="jm-in" type="text" maxlength="' + MAX_CHARS + '" enterkeyhint="send" autocomplete="off" class="flex-1 min-h-[44px] bg-cream border border-forest-200 focus:border-forest-700 focus:outline-none rounded-xl px-3.5 py-2 text-base lg:text-sm text-slate-900" placeholder="' +
      (lang === 'kn' ? 'ಕನ್ನಡ ಅಥವಾ English ನಲ್ಲಿ ಕೇಳಿ...' : 'Ask in English or ಕನ್ನಡ...') +
      '" required />' +
      (SpeechRec
        ? '<button type="button" id="jm-mic" aria-label="Voice input" title="Voice Input" class="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-xl border border-slate-200 text-forest-800 hover:bg-forest-50 transition-colors cursor-pointer shrink-0">' +
          MIC_SVG +
          '</button>'
        : '') +
      '<button type="submit" aria-label="Send message" title="Send" class="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-xl bg-forest-900 hover:bg-forest-800 text-white transition-colors cursor-pointer shrink-0">' +
      SEND_SVG +
      '</button>' +
      '</form>' +
      '<div class="flex items-center justify-between text-[11px] text-slate-500 px-0.5 gap-2">' +
      '<span class="truncate">' +
      (lang === 'kn' ? 'AI ಉತ್ತರಗಳನ್ನು ಕಚೇರಿಯಲ್ಲಿ ದೃಢಪಡಿಸಿಕೊಳ್ಳಿ' : 'AI answers may be incomplete — confirm with office') +
      '</span>' +
      '<span id="jm-count" class="hidden text-[10px] font-mono text-slate-500 shrink-0"></span>' +
      '<a href="https://wa.me/918762564754" target="_blank" rel="noopener noreferrer" class="font-semibold text-forest-800 hover:text-saffron-700 underline shrink-0">WhatsApp ↗</a>' +
      '</div></div>';

    root.appendChild(panel);

    const scrollBox = panel.querySelector('#jm-scroll');
    const log = panel.querySelector('#jm-log');
    const chips = panel.querySelector('#jm-chips');
    const form = panel.querySelector('#jm-form');
    inputEl = panel.querySelector('#jm-in');
    const countEl = panel.querySelector('#jm-count');
    const mic = panel.querySelector('#jm-mic');
    const expandBtn = panel.querySelector('#jm-expand');
    const resetBtn = panel.querySelector('#jm-reset');
    const closeBtn = panel.querySelector('#jm-close');

    inputEl.addEventListener('input', () => {
      const len = inputEl.value.length;
      if (len >= 900) {
        countEl.textContent = len + '/' + MAX_CHARS;
        countEl.classList.remove('hidden');
        countEl.classList.toggle('text-red-600', len >= MAX_CHARS - 50);
      } else {
        countEl.classList.add('hidden');
      }
    });

    expandBtn.addEventListener('click', () => {
      isExpanded = !isExpanded;
      panel.classList.toggle('lg:w-[370px]', !isExpanded);
      panel.classList.toggle('lg:w-[500px]', isExpanded);
      scrollBox.classList.toggle('lg:h-80', !isExpanded);
      scrollBox.classList.toggle('lg:h-[62vh]', isExpanded);
      expandBtn.setAttribute('aria-label', isExpanded ? 'Collapse chat' : 'Expand chat');
    });

    async function sendQuery(q) {
      if (!q) return;
      chips.classList.add('hidden');
      appendUserBubble(log, q);

      const historyPayload = chatHistory.slice(-6).map((m) => ({
        role: m.role,
        content: m.text,
      }));
      chatHistory.push({ role: 'user', text: q });
      saveHistory(chatHistory);

      const typing = document.createElement('div');
      typing.className = 'mr-8 bg-white border border-slate-200 px-3.5 py-2 rounded-2xl rounded-tl-sm text-xs text-slate-500 italic';
      typing.textContent = lang === 'kn' ? 'ಉತ್ತರ ಸಿದ್ಧಪಡಿಸಲಾಗುತ್ತಿದೆ...' : 'Thinking...';
      log.appendChild(typing);
      scrollBox.scrollTop = scrollBox.scrollHeight;

      try {
        const res = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ message: q, lang, history: historyPayload }),
        });
        const data = await res.json().catch(() => ({}));
        typing.remove();

        if (!res.ok && !data.answer) {
          const errMsg = data.error || (lang === 'kn' ? 'ದಯವಿಟ್ಟು ಪ್ರಶ್ನೆಯನ್ನು ಸಂಕ್ಷಿಪ್ತಗೊಳಿಸಿ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.' : 'Please shorten your question and try again.');
          const errEl = document.createElement('div');
          errEl.className = 'mr-4 bg-amber-50 border border-amber-200 px-3.5 py-2 rounded-xl text-xs text-amber-900';
          errEl.textContent = errMsg;
          log.appendChild(errEl);
        } else {
          const item = {
            role: 'assistant',
            id: data.id || null,
            text: data.answer || (lang === 'kn' ? 'ಕ್ಷಮಿಸಿ, ಉತ್ತರ ಲಭ್ಯವಿಲ್ಲ.' : 'Sorry, no response received.'),
            links: Array.isArray(data.links) ? data.links : [],
            feedback: null,
          };
          chatHistory.push(item);
          saveHistory(chatHistory);
          appendAssistantBubble(log, item);
        }
      } catch {
        typing.remove();
        const errEl = document.createElement('div');
        errEl.className = 'mr-4 bg-red-50 border border-red-200 px-3 py-2 rounded-xl text-xs text-red-700';
        errEl.textContent = lang === 'kn' ? 'ಸಂಪರ್ಕ ದೋಷ. ದಯವಿಟ್ಟು ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.' : 'Connection error. Please try again.';
        log.appendChild(errEl);
      }
      scrollBox.scrollTop = scrollBox.scrollHeight;
      if (inputEl) inputEl.focus();
    }

    sendQueryFn = sendQuery;
    renderWelcome(log, chips, sendQuery);
    if (chatHistory.length > 0) {
      chips.classList.add('hidden');
      chatHistory.forEach((m) => {
        if (m.role === 'user') appendUserBubble(log, m.text);
        else appendAssistantBubble(log, m);
      });
      scrollBox.scrollTop = scrollBox.scrollHeight;
    }

    resetBtn.addEventListener('click', () => {
      chatHistory = [];
      try {
        sessionStorage.removeItem(STORAGE_KEY);
      } catch {
        // ignore
      }
      renderWelcome(log, chips, sendQuery);
      inputEl.focus();
    });

    closeBtn.addEventListener('click', () => {
      panel.classList.add('hidden');
      syncFabVisibility();
      btn.focus();
    });

    if (mic && SpeechRec) {
      mic.addEventListener('click', () => {
        const rec = new SpeechRec();
        rec.lang = lang === 'kn' ? 'kn-IN' : 'en-IN';
        mic.classList.add('bg-saffron-100');
        rec.onresult = (e) => {
          inputEl.value = e.results[0][0].transcript;
          mic.classList.remove('bg-saffron-100');
        };
        rec.onerror = () => mic.classList.remove('bg-saffron-100');
        rec.onend = () => mic.classList.remove('bg-saffron-100');
        rec.start();
      });
    }

    form.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const q = inputEl.value.trim();
      if (!q) return;
      inputEl.value = '';
      countEl.classList.add('hidden');
      await sendQuery(q);
    });
  }

  function openPanel() {
    ensurePanel();
    panel.classList.remove('hidden');
    syncFabVisibility();
    if (inputEl) inputEl.focus();
  }

  btn.addEventListener('click', () => {
    if (panel && !panel.classList.contains('hidden')) {
      panel.classList.add('hidden');
      syncFabVisibility();
      return;
    }
    openPanel();
  });

  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape' && panel && !panel.classList.contains('hidden')) {
      panel.classList.add('hidden');
      syncFabVisibility();
      btn.focus();
    }
  });

  window.addEventListener('jnanamitra:ask', function (ev) {
    var q = ev && ev.detail && ev.detail.question ? String(ev.detail.question).trim() : '';
    if (!q) return;
    openPanel();
    if (sendQueryFn) {
      if (inputEl) inputEl.value = '';
      sendQueryFn(q);
    }
  });
})();
