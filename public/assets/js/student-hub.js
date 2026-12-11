(function () {
  'use strict';

  const root = document.getElementById('student-hub-root');
  if (!root) return;

  const lang = root.getAttribute('data-lang') === 'kn' ? 'kn' : 'en';
  const kn = lang === 'kn';
  const page = root.getAttribute('data-hub-page') || 'home';
  const STORAGE_PREFIX = 'jh_hub_v1_';
  const OPT_IN_KEY = STORAGE_PREFIX + 'opt_in';
  const GRADE_KEY = STORAGE_PREFIX + 'grade';
  const PROGRESS_KEY = STORAGE_PREFIX + 'progress';

  const KANNADA_DIGITS = {
    '೦': '0', '೧': '1', '೨': '2', '೩': '3', '೪': '4',
    '೫': '5', '೬': '6', '೭': '7', '೮': '8', '೯': '9',
  };

  function getLocalDateIso() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function addCalendarDays(iso, days) {
    const parts = iso.split('-').map(Number);
    const dt = new Date(Date.UTC(parts[0] || 2026, (parts[1] || 12) - 1, (parts[2] || 11) + days));
    return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
  }

  function computeNextReviewDate(todayIso, outcome) {
    const delta = outcome === 'missed' ? 1 : outcome === 'assisted' ? 3 : 7;
    return addCalendarDays(todayIso, delta);
  }

  function normalizeNumericInput(raw, displayCurrency) {
    const trimmed = String(raw == null ? '' : raw).trim();
    if (!trimmed) return { ok: false, errorCode: 'blank' };

    let s = trimmed
      .replace(/[೦-೯]/g, (ch) => KANNADA_DIGITS[ch] || ch)
      .replace(/[\u2212\u2013\u2014]/g, '-')
      .trim();

    if (displayCurrency === 'INR') {
      s = s.replace(/^₹\s*/, '');
    }

    if (s.includes(',')) {
      const validComma = /^[+-]?(?:\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})*,\d{3})(?:\.\d+)?$/;
      if (!validComma.test(s)) return { ok: false, errorCode: 'invalid_format' };
      s = s.replace(/,/g, '');
    }

    if (!/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(s)) {
      return { ok: false, errorCode: 'invalid_format' };
    }

    const num = Number(s);
    if (!Number.isFinite(num)) return { ok: false, errorCode: 'invalid_format' };
    return { ok: true, value: num };
  }

  function isOptedIn() {
    try {
      return localStorage.getItem(OPT_IN_KEY) === '1';
    } catch {
      return false;
    }
  }

  function setOptIn(val) {
    try {
      if (val) {
        localStorage.setItem(OPT_IN_KEY, '1');
      } else {
        clearAllHubLocalStorage();
      }
    } catch {
      // ignore storage errors
    }
  }

  function readLocalJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function writeLocalJson(key, val) {
    if (!isOptedIn()) return;
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch {
      // ignore
    }
  }

  function readSessionJson(key, fallback) {
    try {
      const raw = sessionStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function writeSessionJson(key, val) {
    try {
      sessionStorage.setItem(key, JSON.stringify(val));
    } catch {
      // ignore
    }
  }

  function clearAllHubLocalStorage() {
    try {
      const keysToRemove = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith(STORAGE_PREFIX)) keysToRemove.push(k);
      }
      keysToRemove.forEach((k) => localStorage.removeItem(k));

      const sKeys = [];
      for (let i = 0; i < sessionStorage.length; i++) {
        const k = sessionStorage.key(i);
        if (k && k.startsWith(STORAGE_PREFIX)) sKeys.push(k);
      }
      sKeys.forEach((k) => sessionStorage.removeItem(k));
    } catch {
      // ignore
    }
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  // ---------------------------------------------------------------------------
  // Global Controls Bar (Grade filter, Opt-in toggle, Clear progress)
  // ---------------------------------------------------------------------------
  const gradeSelect = document.getElementById('hub-grade-select');
  const saveToggle = document.getElementById('hub-save-toggle');
  const clearBtn = document.getElementById('hub-clear-progress');
  const storageStatus = document.getElementById('hub-storage-status');

  function updateStorageStatusText() {
    if (!storageStatus) return;
    if (isOptedIn()) {
      storageStatus.textContent = kn
        ? 'ಸಾಧನದಲ್ಲಿ ಉಳಿಸುವಿಕೆ ಆನ್ ಆಗಿದೆ: ನಿಮ್ಮ ಅಭ್ಯಾಸ ಪ್ರಗತಿ ಮತ್ತು ಟೈಮರ್ ಈ ಬ್ರೌಸರ್‌ನಲ್ಲಿ ಮಾತ್ರ ಉಳಿಯುತ್ತದೆ.'
        : 'Saved on this device: your practice progress and timer state stay only in this browser (never sent to a server).';
    } else {
      storageStatus.textContent = kn
        ? 'ಅತಿಥಿ ಮೋಡ್ ಸಕ್ರಿಯ: ನಿಮ್ಮ ಉತ್ತರಗಳು ಈ ಸಾಧನದಲ್ಲಿ ಉಳಿಯುವುದಿಲ್ಲ. ಪ್ರಗತಿ ಉಳಿಸಲು ಮೇಲಿನ ಆಯ್ಕೆಯನ್ನು ಆನ್ ಮಾಡಿ.'
        : 'Guest mode active: your answers are not saved on this device. Turn on "Remember on this device" to resume later.';
    }
  }

  function applyGradeFilter(gradeVal) {
    const cards = document.querySelectorAll('[data-grade-card]');
    cards.forEach((card) => {
      const g = card.getAttribute('data-grade-card');
      if (gradeVal === 'all' || gradeVal === 'other' || g === gradeVal) {
        card.classList.remove('hidden');
      } else {
        card.classList.add('hidden');
      }
    });
  }

  if (saveToggle) {
    saveToggle.checked = isOptedIn();
    updateStorageStatusText();
    saveToggle.addEventListener('change', () => {
      setOptIn(saveToggle.checked);
      updateStorageStatusText();
    });
  }

  if (gradeSelect) {
    const urlGrade = new URLSearchParams(window.location.search).get('grade');
    const savedGrade = isOptedIn() ? localStorage.getItem(GRADE_KEY) : sessionStorage.getItem(GRADE_KEY);
    const initialGrade = urlGrade || savedGrade || 'all';
    gradeSelect.value = initialGrade;
    applyGradeFilter(initialGrade);
    gradeSelect.addEventListener('change', () => {
      const v = gradeSelect.value;
      try {
        sessionStorage.setItem(GRADE_KEY, v);
        if (isOptedIn()) localStorage.setItem(GRADE_KEY, v);
      } catch {
        // ignore
      }
      applyGradeFilter(v);
    });
  }

  if (clearBtn) {
    clearBtn.addEventListener('click', () => {
      const msg = kn
        ? 'ಈ ಸಾಧನದಲ್ಲಿರುವ ಎಲ್ಲಾ ವಿದ್ಯಾರ್ಥಿ ಕೇಂದ್ರದ ಪ್ರಗತಿಯನ್ನು ಅಳಿಸಬೇಕೆ? (ಇತರ ವೆಬ್‌ಸೈಟ್ ಸೆಟ್ಟಿಂಗ್‌ಗಳಿಗೆ ತೊಂದರೆಯಾಗುವುದಿಲ್ಲ)'
        : 'Clear all Student Hub progress saved on this device? (Other site data will not be affected.)';
      if (!window.confirm(msg)) return;
      clearAllHubLocalStorage();
      if (saveToggle) saveToggle.checked = false;
      updateStorageStatusText();
      window.location.reload();
    });
  }

  // Continue Practice / Due Review Banners on Home & Study Index
  const progressMap = isOptedIn() ? readLocalJson(PROGRESS_KEY, {}) : {};
  const progressKeys = Object.keys(progressMap);
  const todayIso = getLocalDateIso();

  if (page === 'home' && progressKeys.length > 0) {
    const contCard = document.getElementById('hub-continue-card');
    const contSummary = document.getElementById('hub-continue-summary');
    const dueCount = progressKeys.filter((k) => progressMap[k] && progressMap[k].nextReviewDate <= todayIso).length;
    if (contCard && contSummary) {
      contCard.classList.remove('hidden');
      contSummary.textContent = kn
        ? `${progressKeys.length} ಪ್ರಶ್ನೆಗಳ ಪ್ರಗತಿ ಉಳಿಸಲಾಗಿದೆ (${dueCount} ಪುನರಾವರ್ತನೆಗೆ ಸಿದ್ಧ).`
        : `${progressKeys.length} practiced items saved on this device (${dueCount} due for review today).`;
    }
  }

  if (page === 'study-index') {
    const dueCount = progressKeys.filter((k) => progressMap[k] && progressMap[k].nextReviewDate <= todayIso).length;
    const dueBanner = document.getElementById('hub-due-banner');
    const dueText = document.getElementById('hub-due-text');
    if (dueBanner && dueText && dueCount > 0) {
      dueBanner.classList.remove('hidden');
      dueText.textContent = kn
        ? `ಇಂದು ಪುನರಾವರ್ತನೆ ಮಾಡಲು ${dueCount} ಪ್ರಶ್ನೆಗಳು ಸಿದ್ಧವಿವೆ.`
        : `You have ${dueCount} scheduled item(s) ready for review today.`;
    }

    const sizeButtons = document.querySelectorAll('[data-pack-size]');
    sizeButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const size = btn.getAttribute('data-pack-size') || '5';
        sizeButtons.forEach((b) => {
          b.classList.remove('bg-forest-900', 'text-saffron-400', 'border-forest-900');
          b.classList.add('bg-white', 'text-slate-700', 'border-slate-200');
        });
        btn.classList.add('bg-forest-900', 'text-saffron-400', 'border-forest-900');
        btn.classList.remove('bg-white', 'text-slate-700', 'border-slate-200');
        document.querySelectorAll('[data-study-link]').forEach((a) => {
          const baseHref = a.getAttribute('href').split('?')[0];
          a.setAttribute('href', `${baseHref}?limit=${encodeURIComponent(size)}`);
        });
      });
    });
  }

  // ---------------------------------------------------------------------------
  // PRACTICE RUNNER (QA-01, QA-02, QA-03)
  // ---------------------------------------------------------------------------
  if (page === 'practice') {
    const packScript = document.getElementById('hub-pack-data');
    const container = document.getElementById('hub-practice-runner');
    const printBtn = document.getElementById('hub-print-worksheet');
    if (printBtn) printBtn.addEventListener('click', () => window.print());

    if (packScript && container) {
      const pack = JSON.parse(packScript.textContent || '{}');
      const practiceItems = (pack.practice.itemIds || [])
        .map((id) => (pack.items || []).find((it) => it.id === id))
        .filter(Boolean);

      const urlLimit = Number(new URLSearchParams(window.location.search).get('limit') || practiceItems.length);
      const activeItems = practiceItems.slice(0, Math.max(1, Math.min(practiceItems.length, urlLimit)));
      const stateKey = STORAGE_PREFIX + 'practice_state_' + pack.id;

      // Preserve active item/choice/hint across EN <-> KN switches via sessionStorage
      const savedSession = readSessionJson(stateKey, null);
      const state = savedSession || {
        idx: 0,
        choices: {},
        numericInputs: {},
        hintLevel: {},
        checked: {},
        outcomes: {},
        rubricChecks: {},
        errorTags: {},
      };

      function persistPracticeUiState() {
        writeSessionJson(stateKey, state);
      }

      function recordSpacedReview(item, outcome) {
        const nextDate = computeNextReviewDate(todayIso, outcome);
        state.outcomes[item.id] = { outcome, nextDate };
        persistPracticeUiState();
        if (isOptedIn()) {
          const allProg = readLocalJson(PROGRESS_KEY, {});
          allProg[item.id] = {
            itemId: item.id,
            version: item.version,
            lastAttemptDate: todayIso,
            outcome,
            nextReviewDate: nextDate,
          };
          writeLocalJson(PROGRESS_KEY, allProg);
        }
        return nextDate;
      }

      function renderPractice() {
        container.textContent = '';
        const item = activeItems[state.idx];
        if (!item) return;

        // Top progress bar
        const topBar = el('div', 'flex flex-wrap items-center justify-between gap-2 pb-4 mb-5 border-b border-slate-200 text-xs');
        topBar.appendChild(
          el(
            'span',
            'font-bold text-forest-900',
            kn
              ? `ಪ್ರಶ್ನೆ ${state.idx + 1} / ${activeItems.length} · ${item.id} (${item.marks} ಅಂಕ)`
              : `Question ${state.idx + 1} of ${activeItems.length} · ${item.id} (${item.marks} ${item.marks === 1 ? 'mark' : 'marks'})`,
          ),
        );

        const navDots = el('div', 'flex flex-wrap gap-1.5');
        activeItems.forEach((it, i) => {
          const b = el(
            'button',
            `w-7 h-7 rounded-lg text-xs font-bold cursor-pointer border ${
              i === state.idx
                ? 'bg-forest-900 text-saffron-400 border-forest-900'
                : state.checked[it.id]
                  ? 'bg-emerald-50 text-emerald-900 border-emerald-300'
                  : 'bg-slate-50 text-slate-700 border-slate-200'
            }`,
            String(i + 1),
          );
          b.type = 'button';
          b.addEventListener('click', () => {
            state.idx = i;
            persistPracticeUiState();
            renderPractice();
          });
          navDots.appendChild(b);
        });
        topBar.appendChild(navDots);
        container.appendChild(topBar);

        // Prompt
        container.appendChild(el('p', 'text-base sm:text-lg font-semibold text-slate-900 leading-relaxed mb-5', item.prompt[lang]));

        // Interaction Area
        const inputErr = el('p', 'hidden text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2 mb-3');
        inputErr.setAttribute('role', 'alert');

        if (item.assessment.type === 'single_choice') {
          const list = el('div', 'space-y-2.5 mb-5');
          item.assessment.choices.forEach((ch) => {
            const selected = state.choices[item.id] === ch.id;
            const label = el(
              'label',
              `flex items-center gap-3 p-3.5 rounded-2xl border cursor-pointer transition-colors ${
                selected ? 'bg-forest-50 border-forest-700 text-forest-950' : 'bg-white border-slate-200 hover:bg-slate-50'
              }`,
            );
            const radio = document.createElement('input');
            radio.type = 'radio';
            radio.name = 'hub_choice_' + item.id;
            radio.value = ch.id;
            radio.checked = selected;
            radio.className = 'w-4 h-4 accent-forest-900';
            radio.addEventListener('change', () => {
              state.choices[item.id] = ch.id;
              persistPracticeUiState();
              renderPractice();
            });
            label.appendChild(radio);
            label.appendChild(el('span', 'font-bold text-forest-900', ch.id + '.'));
            label.appendChild(el('span', 'text-sm sm:text-base', ch.label[lang]));
            list.appendChild(label);
          });
          container.appendChild(list);
        } else if (item.assessment.type === 'number') {
          const wrap = el('div', 'mb-4 max-w-sm');
          const lbl = el(
            'label',
            'block text-xs font-bold text-slate-700 mb-1.5',
            item.assessment.displayCurrency === 'INR'
              ? kn
                ? 'ನಿಮ್ಮ ಉತ್ತರವನ್ನು ರೂಪಾಯಿಗಳಲ್ಲಿ ನಮೂದಿಸಿ (ಉದಾ: 6000, ₹6,000, ೬೦೦೦):'
                : 'Enter your answer in rupees (e.g., 6000, ₹6,000, ೬೦೦೦):'
              : kn
                ? 'ನಿಮ್ಮ ಸಂಖ್ಯಾ ಉತ್ತರವನ್ನು ನಮೂದಿಸಿ (ಉದಾ: -5 ಅಥವಾ −5):'
                : 'Enter your numeric answer (e.g., -5 or −5):',
          );
          const inp = document.createElement('input');
          inp.type = 'text';
          inp.inputMode = 'text';
          inp.value = state.numericInputs[item.id] || '';
          inp.className = 'w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-base font-semibold focus:outline-none focus:border-forest-700';
          inp.addEventListener('input', () => {
            state.numericInputs[item.id] = inp.value;
            persistPracticeUiState();
          });
          wrap.appendChild(lbl);
          wrap.appendChild(inp);
          container.appendChild(wrap);
        } else {
          const noteBox = el(
            'div',
            'mb-4 bg-cream border border-saffron-300/60 rounded-2xl p-4 text-xs sm:text-sm text-slate-700',
            kn
              ? 'ಈ ಪ್ರಶ್ನೆಯನ್ನು ನಿಮ್ಮ ನೋಟ್‌ಬುಕ್‌ನಲ್ಲಿ ಹಂತವಾರು ಬಿಡಿಸಿ. ನಂತರ "ನಾನು ಪ್ರಯತ್ನಿಸಿದ್ದೇನೆ" ಬಟನ್ ಒತ್ತಿ ಹಂತವಾರು ಪರಿಹಾರ ಮತ್ತು ಮೌಲ್ಯಮಾಪನ ಮಾನದಂಡಗಳನ್ನು ಪರಿಶೀಲಿಸಿ.'
              : 'Solve this question step by step in your notebook first, then click "I’ve attempted it" to compare with the worked solution and rubric.',
          );
          container.appendChild(noteBox);
        }

        container.appendChild(inputErr);

        // Action Buttons (Check / Attempted + Graduated Hint)
        const hintsOpen = state.hintLevel[item.id] || 0;
        const maxHints = (item.hints || []).length;
        const btnRow = el('div', 'flex flex-wrap items-center gap-2.5 mb-5');

        const checkBtn = el(
          'button',
          'px-5 py-2.5 rounded-xl bg-forest-900 hover:bg-forest-800 text-white font-bold text-xs sm:text-sm cursor-pointer',
          item.assessment.type === 'self_mark'
            ? kn
              ? 'ನಾನು ಪ್ರಯತ್ನಿಸಿದ್ದೇನೆ · ಪರಿಹಾರ ನೋಡಿ'
              : 'I’ve attempted it · Check solution'
            : kn
              ? 'ಉತ್ತರ ಪರಿಶೀಲಿಸಿ'
              : 'Check Answer',
        );
        checkBtn.type = 'button';
        checkBtn.addEventListener('click', () => {
          inputErr.classList.add('hidden');
          const usedHint = (state.hintLevel[item.id] || 0) > 0;
          if (item.assessment.type === 'single_choice') {
            const chosen = state.choices[item.id];
            if (!chosen) {
              inputErr.textContent = kn ? 'ದಯವಿಟ್ಟು ಒಂದು ಆಯ್ಕೆಯನ್ನು ಆರಿಸಿ.' : 'Please select an option before checking.';
              inputErr.classList.remove('hidden');
              return;
            }
            const ok = chosen === item.assessment.correctChoiceId;
            state.checked[item.id] = { ok, skipped: false };
            recordSpacedReview(item, ok ? (usedHint ? 'assisted' : 'independent') : 'missed');
            renderPractice();
          } else if (item.assessment.type === 'number') {
            const rawVal = state.numericInputs[item.id] || '';
            const parsed = normalizeNumericInput(rawVal, item.assessment.displayCurrency);
            if (!parsed.ok) {
              inputErr.textContent = kn
                ? 'ಸರಿಯಾದ ಸಂಖ್ಯೆಯನ್ನು ನಮೂದಿಸಿ (ಖಾಲಿ ಅಥವಾ ಅನಗತ್ಯ ಪಠ್ಯ ಬೇಡ). ಇದು ಪ್ರಯತ್ನವೆಂದು ಎಣಿಕೆಯಾಗುವುದಿಲ್ಲ.'
                : 'Please enter a valid number only (no blank input or extra text). This does not count as an attempt.';
              inputErr.classList.remove('hidden');
              return;
            }
            const ok = Math.abs(parsed.value - item.assessment.value) <= (item.assessment.absoluteTolerance || 0);
            state.checked[item.id] = { ok, skipped: false, parsed: parsed.value };
            recordSpacedReview(item, ok ? (usedHint ? 'assisted' : 'independent') : 'missed');
            renderPractice();
          } else {
            state.checked[item.id] = { ok: null, skipped: false };
            persistPracticeUiState();
            renderPractice();
          }
        });
        btnRow.appendChild(checkBtn);

        if (hintsOpen < maxHints) {
          const hintBtn = el(
            'button',
            'px-4 py-2.5 rounded-xl bg-saffron-50 hover:bg-saffron-100 border border-saffron-400/60 text-forest-900 font-bold text-xs sm:text-sm cursor-pointer',
            kn ? `ನನಗೆ ಸುಳಿವು ಬೇಕು (${hintsOpen + 1}/${maxHints})` : `I’m stuck · Hint ${hintsOpen + 1}/${maxHints}`,
          );
          hintBtn.type = 'button';
          hintBtn.addEventListener('click', () => {
            state.hintLevel[item.id] = hintsOpen + 1;
            persistPracticeUiState();
            renderPractice();
          });
          btnRow.appendChild(hintBtn);
        }

        if (!state.checked[item.id] && item.assessment.type !== 'self_mark') {
          const revealBtn = el(
            'button',
            'px-3.5 py-2.5 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 font-semibold text-xs cursor-pointer',
            kn ? 'ಪರಿಹಾರ ತೋರಿಸಿ (ಬಿಟ್ಟುಬಿಡಿ)' : 'Reveal solution (Skip)',
          );
          revealBtn.type = 'button';
          revealBtn.addEventListener('click', () => {
            state.checked[item.id] = { ok: false, skipped: true };
            recordSpacedReview(item, 'missed');
            renderPractice();
          });
          btnRow.appendChild(revealBtn);
        }
        container.appendChild(btnRow);

        // Revealed Hints
        if (hintsOpen > 0) {
          const hBox = el('div', 'mb-5 space-y-2');
          for (let h = 0; h < hintsOpen; h++) {
            const hItem = item.hints[h];
            if (!hItem) continue;
            const card = el('div', 'bg-saffron-50/70 border border-saffron-300/60 rounded-xl px-4 py-2.5 text-xs sm:text-sm text-forest-950');
            card.appendChild(el('strong', 'mr-1.5', kn ? `ಸುಳಿವು ${h + 1}:` : `Hint ${h + 1}:`));
            card.appendChild(document.createTextNode(hItem[lang]));
            hBox.appendChild(card);
          }
          container.appendChild(hBox);
        }

        // Feedback & Worked Solution Panel
        const chk = state.checked[item.id];
        if (chk) {
          const panel = el(
            'div',
            `rounded-2xl border p-4 sm:p-5 space-y-3 mb-5 ${
              chk.ok === true
                ? 'bg-emerald-50/70 border-emerald-300'
                : chk.ok === false
                  ? 'bg-rose-50/60 border-rose-300'
                  : 'bg-forest-50/60 border-forest-200'
            }`,
          );

          if (chk.ok === true) {
            panel.appendChild(el('p', 'font-bold text-emerald-900 text-sm', kn ? '✓ ಸರಿ! ಉತ್ತಮ ಪ್ರಯತ್ನ.' : '✓ Correct! Well done.'));
          } else if (chk.ok === false) {
            panel.appendChild(
              el(
                'p',
                'font-bold text-rose-900 text-sm',
                kn ? '✕ ಇನ್ನೂ ಸರಿಯಾಗಿಲ್ಲ — ಹಂತವಾರು ಪರಿಹಾರವನ್ನು ನೋಡಿ ಮತ್ತು ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.' : '✕ Not quite yet — check the worked solution below and try a similar question.',
              ),
            );
          }

          const solBox = el('div', 'text-xs sm:text-sm text-slate-800');
          solBox.appendChild(el('strong', 'block text-forest-900 mb-0.5', kn ? 'ಹಂತವಾರು ಪರಿಹಾರ:' : 'Worked solution:'));
          solBox.appendChild(document.createTextNode(item.solution[lang]));
          panel.appendChild(solBox);

          const errBox = el('div', 'text-xs sm:text-sm text-amber-950 bg-amber-50 border border-amber-200 rounded-xl p-3');
          errBox.appendChild(el('strong', 'mr-1', kn ? 'ಸಾಮಾನ್ಯ ತಪ್ಪು:' : 'Common error:'));
          errBox.appendChild(document.createTextNode(item.commonError[lang]));
          panel.appendChild(errBox);

          // Self-mark rubric
          if (item.assessment.type === 'self_mark') {
            const rubWrap = el('div', 'bg-white border border-slate-200 rounded-xl p-3.5 space-y-2');
            rubWrap.appendChild(el('p', 'text-xs font-bold text-forest-900', kn ? 'ಸ್ವಯಂ ಮೌಲ್ಯಮಾಪನ ಮಾನದಂಡಗಳು (ನಿಮ್ಮ ನೋಟ್‌ಬುಕ್ ಪರಿಶೀಲಿಸಿ):' : 'Self-check rubric (check your notebook work):'));
            const checkedList = state.rubricChecks[item.id] || [];
            item.assessment.rubric.forEach((r, rIdx) => {
              const rLbl = el('label', 'flex items-start gap-2 text-xs sm:text-sm text-slate-800 cursor-pointer');
              const cb = document.createElement('input');
              cb.type = 'checkbox';
              cb.checked = checkedList.includes(rIdx);
              cb.className = 'mt-1 accent-forest-900';
              cb.addEventListener('change', () => {
                const next = new Set(state.rubricChecks[item.id] || []);
                if (cb.checked) next.add(rIdx);
                else next.delete(rIdx);
                state.rubricChecks[item.id] = Array.from(next);
                const full = next.size === item.assessment.rubric.length;
                const usedHint = (state.hintLevel[item.id] || 0) > 0;
                recordSpacedReview(item, full ? (usedHint ? 'assisted' : 'independent') : 'missed');
                renderPractice();
              });
              rLbl.appendChild(cb);
              rLbl.appendChild(document.createTextNode(`[${r.marks}] ${r.criterion[lang]}`));
              rubWrap.appendChild(rLbl);
            });
            panel.appendChild(rubWrap);
          }

          // Spaced review schedule badge
          const sched = state.outcomes[item.id];
          if (sched) {
            const schedMsg =
              sched.outcome === 'missed'
                ? kn
                  ? `ಪುನರಾವರ್ತನೆ ವೇಳಾಪಟ್ಟಿ: ನಾಳೆ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ (${sched.nextDate})`
                  : `Review scheduled: Retry tomorrow (${sched.nextDate})`
                : sched.outcome === 'assisted'
                  ? kn
                    ? `ಪುನರಾವರ್ತನೆ ವೇಳಾಪಟ್ಟಿ: 3 ದಿನಗಳಲ್ಲಿ ಪುನರಾವರ್ತಿಸಿ (${sched.nextDate})`
                    : `Review scheduled: Review in 3 days (${sched.nextDate})`
                  : kn
                    ? `ಪುನರಾವರ್ತನೆ ವೇಳಾಪಟ್ಟಿ: 7 ದಿನಗಳಲ್ಲಿ ಪುನರಾವರ್ತಿಸಿ (${sched.nextDate})`
                    : `Review scheduled: Review in 7 days (${sched.nextDate})`;
            panel.appendChild(el('p', 'text-xs font-bold text-forest-900', '📅 ' + schedMsg));
          }

          // Try a similar question (QA-03)
          if (item.retryItemId) {
            const retryIdx = activeItems.findIndex((x) => x.id === item.retryItemId);
            if (retryIdx >= 0) {
              const retryBtn = el(
                'button',
                'px-3.5 py-2 rounded-xl bg-forest-900 text-saffron-400 text-xs font-bold cursor-pointer',
                kn ? `ಇದೇ ರೀತಿಯ ಪ್ರಶ್ನೆ ಪ್ರಯತ್ನಿಸಿ (${item.retryItemId}) →` : `Try a similar question (${item.retryItemId}) →`,
              );
              retryBtn.type = 'button';
              retryBtn.addEventListener('click', () => {
                state.idx = retryIdx;
                persistPracticeUiState();
                renderPractice();
              });
              panel.appendChild(retryBtn);
            }
          }

          container.appendChild(panel);
        }

        // Prev / Next footer
        const footer = el('div', 'flex items-center justify-between pt-4 border-t border-slate-200');
        const prevBtn = el('button', 'px-4 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm font-bold text-slate-700 disabled:opacity-40 cursor-pointer', kn ? '← ಹಿಂದಿನದು' : '← Previous');
        prevBtn.type = 'button';
        prevBtn.disabled = state.idx === 0;
        prevBtn.addEventListener('click', () => {
          state.idx = Math.max(0, state.idx - 1);
          persistPracticeUiState();
          renderPractice();
        });
        const nextBtn = el('button', 'px-4 py-2 rounded-xl bg-forest-900 text-white text-xs sm:text-sm font-bold disabled:opacity-40 cursor-pointer', kn ? 'ಮುಂದಿನದು →' : 'Next →');
        nextBtn.type = 'button';
        nextBtn.disabled = state.idx >= activeItems.length - 1;
        nextBtn.addEventListener('click', () => {
          state.idx = Math.min(activeItems.length - 1, state.idx + 1);
          persistPracticeUiState();
          renderPractice();
        });
        footer.appendChild(prevBtn);
        footer.appendChild(nextBtn);
        container.appendChild(footer);
      }

      renderPractice();
    }
  }

  // ---------------------------------------------------------------------------
  // SHORT MOCK RUNNER (QA-04, QA-05, QA-06, QA-07)
  // ---------------------------------------------------------------------------
  if (page === 'mock') {
    const packScript = document.getElementById('hub-pack-data');
    const container = document.getElementById('hub-mock-runner');
    if (packScript && container) {
      const pack = JSON.parse(packScript.textContent || '{}');
      const mockItems = (pack.mock.itemIds || [])
        .map((id) => (pack.items || []).find((it) => it.id === id))
        .filter(Boolean);

      const mockKey = STORAGE_PREFIX + 'mock_state_' + pack.id;
      const langBridgeKey = STORAGE_PREFIX + 'mock_lang_bridge_' + pack.id;
      const defaultState = {
        idx: 0,
        answers: {},
        flagged: {},
        submitted: false,
        rubricChecks: {},
        selfCheckStatus: 'in_progress', // explicit: 'in_progress' | 'finished'
        errorTags: {},
        timerMode: 'untimed', // 'untimed' | 'running' | 'paused'
        remainingSec: (pack.mock.suggestedMinutes || 15) * 60,
      };

      // Consume one-shot locale switch handoff if present (keeps guest reloads ephemeral)
      const bridgeState = readSessionJson(langBridgeKey, null);
      if (bridgeState) {
        try { sessionStorage.removeItem(langBridgeKey); } catch { /* ignore */ }
      }
      const localState = isOptedIn() ? readLocalJson(mockKey, null) : null;
      const persisted = bridgeState || localState;
      const mState = Object.assign({}, defaultState, persisted || {});
      // Backward compatibility for older saved submissions lacking explicit selfCheckStatus:
      // retain answers & rubricChecks, treat self-check as 'in_progress' so learner finishes explicitly.
      if (mState.selfCheckStatus !== 'finished' && mState.selfCheckStatus !== 'in_progress') {
        mState.selfCheckStatus = 'in_progress';
      }
      if (!persisted || persisted.selfCheckStatus === undefined) {
        mState.selfCheckStatus = 'in_progress';
      }
      delete mState.selfCheckDone;

      let timerInterval = null;

      function saveMockState() {
        if (isOptedIn()) writeLocalJson(mockKey, mState);
      }

      // Preserve active attempt state across explicit EN <-> KN language switcher links even in guest mode
      document.querySelectorAll('a[hreflang="en"], a[hreflang="kn"]').forEach((link) => {
        link.addEventListener('click', () => {
          writeSessionJson(langBridgeKey, mState);
        });
      });

      function formatClock(sec) {
        const s = Math.max(0, Math.floor(sec));
        const mm = String(Math.floor(s / 60)).padStart(2, '0');
        const ss = String(s % 60).padStart(2, '0');
        return `${mm}:${ss}`;
      }

      function stopTimerLoop() {
        if (timerInterval) {
          clearInterval(timerInterval);
          timerInterval = null;
        }
      }

      function startTimerLoop() {
        stopTimerLoop();
        if (mState.timerMode !== 'running' || mState.submitted) return;
        timerInterval = setInterval(() => {
          if (mState.remainingSec > 0) {
            mState.remainingSec -= 1;
            saveMockState();
            const clk = document.getElementById('mock-clock-display');
            if (clk) clk.textContent = formatClock(mState.remainingSec);
          } else {
            mState.timerMode = 'paused';
            stopTimerLoop();
            saveMockState();
            renderMock();
          }
        }, 1000);
      }

      function computeMockScores() {
        let autoEarned = 0;
        let autoMax = 0;
        let rubricEarned = 0;
        let rubricMax = 0;

        mockItems.forEach((it) => {
          const raw = (mState.answers[it.id] || '').trim();
          if (it.assessment.type === 'single_choice') {
            autoMax += it.marks;
            if (raw === it.assessment.correctChoiceId) autoEarned += it.marks;
          } else if (it.assessment.type === 'number') {
            autoMax += it.marks;
            const res = normalizeNumericInput(raw, it.assessment.displayCurrency);
            if (res.ok && Math.abs(res.value - it.assessment.value) <= (it.assessment.absoluteTolerance || 0)) {
              autoEarned += it.marks;
            }
          } else {
            rubricMax += it.marks;
            const checked = mState.rubricChecks[it.id] || [];
            let e = 0;
            checked.forEach((cIdx) => {
              if (it.assessment.rubric[cIdx]) e += it.assessment.rubric[cIdx].marks;
            });
            rubricEarned += Math.min(e, it.marks);
          }
        });

        const finished = mState.selfCheckStatus === 'finished';
        const awaiting = rubricMax > 0 && !finished;
        return {
          autoEarned,
          autoMax,
          rubricEarned,
          rubricMax,
          finished,
          awaiting,
          combined: awaiting ? null : autoEarned + rubricEarned,
          totalMax: autoMax + rubricMax,
        };
      }

      function renderMock(focusTarget) {
        container.textContent = '';

        // Timer & Question Navigator Bar
        const topBar = el('div', 'flex flex-wrap items-center justify-between gap-3 pb-4 mb-5 border-b border-slate-200');
        const navWrap = el('div', 'flex flex-wrap items-center gap-1.5');
        mockItems.forEach((it, i) => {
          const isFlagged = Boolean(mState.flagged[it.id]);
          const isAnswered = Boolean((mState.answers[it.id] || '').trim());
          const btn = el(
            'button',
            `px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
              i === mState.idx && !mState.submitted
                ? 'bg-forest-900 text-saffron-400 border-forest-900'
                : isFlagged
                  ? 'bg-amber-100 text-amber-950 border-amber-400'
                  : isAnswered
                    ? 'bg-emerald-50 text-emerald-900 border-emerald-300'
                    : 'bg-slate-50 text-slate-700 border-slate-200'
            }`,
            `Q${i + 1}${isFlagged ? ' ⚑' : ''}`,
          );
          btn.type = 'button';
          btn.addEventListener('click', () => {
            mState.idx = i;
            saveMockState();
            renderMock();
          });
          navWrap.appendChild(btn);
        });
        topBar.appendChild(navWrap);

        if (!mState.submitted) {
          const tWrap = el('div', 'flex flex-wrap items-center gap-2 text-xs');
          const clk = el(
            'span',
            'font-mono font-bold px-2.5 py-1 rounded-lg bg-slate-100 text-forest-900',
            mState.timerMode === 'untimed' ? (kn ? 'ಸಮಯ ಮಿತಿ ಇಲ್ಲ' : 'Untimed') : formatClock(mState.remainingSec),
          );
          clk.id = 'mock-clock-display';
          tWrap.appendChild(clk);

          const toggleTimerBtn = el(
            'button',
            'px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 font-semibold cursor-pointer',
            mState.timerMode === 'running'
              ? kn
                ? 'ವಿರಾಮ'
                : 'Pause'
              : kn
                ? 'ಟೈಮರ್ ಪ್ರಾರಂಭಿಸಿ'
                : 'Start Timer',
          );
          toggleTimerBtn.type = 'button';
          toggleTimerBtn.addEventListener('click', () => {
            if (mState.timerMode === 'running') {
              mState.timerMode = 'paused';
              stopTimerLoop();
            } else {
              mState.timerMode = 'running';
              startTimerLoop();
            }
            saveMockState();
            renderMock();
          });
          tWrap.appendChild(toggleTimerBtn);

          if (mState.timerMode !== 'untimed') {
            const untimedBtn = el('button', 'px-2.5 py-1 rounded-lg border border-slate-200 text-slate-600 font-semibold cursor-pointer', kn ? 'ಟೈಮರ್ ನಿಲ್ಲಿಸಿ' : 'Disable Timer');
            untimedBtn.type = 'button';
            untimedBtn.addEventListener('click', () => {
              mState.timerMode = 'untimed';
              stopTimerLoop();
              saveMockState();
              renderMock();
            });
            tWrap.appendChild(untimedBtn);
          }
          topBar.appendChild(tWrap);
        }
        container.appendChild(topBar);

        // BEFORE SUBMISSION: Strictly hide hints, solutions, and rubrics (QA-04)
        if (!mState.submitted) {
          const item = mockItems[mState.idx];
          if (!item) return;

          const head = el('div', 'flex items-center justify-between gap-2 mb-3');
          head.appendChild(
            el('span', 'text-xs font-bold text-slate-600', `${item.id} · ${item.marks} ${kn ? 'ಅಂಕ' : item.marks === 1 ? 'mark' : 'marks'}`),
          );
          const flagBtn = el(
            'button',
            `px-3 py-1 rounded-xl text-xs font-bold border cursor-pointer ${
              mState.flagged[item.id] ? 'bg-amber-100 border-amber-400 text-amber-950' : 'bg-white border-slate-200 text-slate-700'
            }`,
            mState.flagged[item.id]
              ? kn
                ? '⚑ ಪುನರ್ವಿಮರ್ಶೆಗೆ ಗುರುತಿಸಲಾಗಿದೆ'
                : '⚑ Marked for review'
              : kn
                ? 'ಪುನರ್ವಿಮರ್ಶೆಗೆ ಗುರುತಿಸಿ'
                : 'Mark for review',
          );
          flagBtn.type = 'button';
          flagBtn.addEventListener('click', () => {
            mState.flagged[item.id] = !mState.flagged[item.id];
            saveMockState();
            renderMock();
          });
          head.appendChild(flagBtn);
          container.appendChild(head);

          container.appendChild(el('p', 'text-base sm:text-lg font-semibold text-slate-900 leading-relaxed mb-5', item.prompt[lang]));

          if (item.assessment.type === 'single_choice') {
            const list = el('div', 'space-y-2.5 mb-6');
            item.assessment.choices.forEach((ch) => {
              const sel = mState.answers[item.id] === ch.id;
              const lbl = el(
                'label',
                `flex items-center gap-3 p-3.5 rounded-2xl border cursor-pointer ${
                  sel ? 'bg-forest-50 border-forest-700' : 'bg-white border-slate-200 hover:bg-slate-50'
                }`,
              );
              const r = document.createElement('input');
              r.type = 'radio';
              r.name = 'mock_choice_' + item.id;
              r.value = ch.id;
              r.checked = sel;
              r.className = 'w-4 h-4 accent-forest-900';
              r.addEventListener('change', () => {
                mState.answers[item.id] = ch.id;
                saveMockState();
                renderMock();
              });
              lbl.appendChild(r);
              lbl.appendChild(el('span', 'font-bold text-forest-900', ch.id + '.'));
              lbl.appendChild(el('span', 'text-sm sm:text-base', ch.label[lang]));
              list.appendChild(lbl);
            });
            container.appendChild(list);
          } else if (item.assessment.type === 'number') {
            const inp = document.createElement('input');
            inp.type = 'text';
            inp.value = mState.answers[item.id] || '';
            inp.placeholder = kn ? 'ನಿಮ್ಮ ಉತ್ತರ ನಮೂದಿಸಿ' : 'Enter your numeric answer';
            inp.className = 'w-full max-w-sm border border-slate-300 rounded-xl px-3.5 py-2.5 text-base font-semibold mb-6';
            inp.addEventListener('input', () => {
              mState.answers[item.id] = inp.value;
              saveMockState();
            });
            container.appendChild(inp);
          } else {
            const note = el(
              'p',
              'bg-cream border border-saffron-300/60 rounded-2xl p-4 text-xs sm:text-sm text-slate-700 mb-6',
              kn
                ? 'ಈ ಪ್ರಶ್ನೆಯನ್ನು ಕಾಗದದಲ್ಲಿ ಬಿಡಿಸಿ. ಪರೀಕ್ಷೆ ಸಲ್ಲಿಸಿದ ನಂತರ ಸ್ವಯಂ ಮೌಲ್ಯಮಾಪನ ಮಾನದಂಡಗಳು ಕಾಣಿಸುತ್ತವೆ.'
                : 'Write your full steps on paper. Rubric self-check controls and worked solutions will appear after you submit.',
            );
            container.appendChild(note);
          }

          const foot = el('div', 'flex flex-wrap items-center justify-between gap-2 pt-4 border-t border-slate-200');
          const prev = el('button', 'px-4 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm font-bold disabled:opacity-40 cursor-pointer', kn ? '← ಹಿಂದಿನದು' : '← Previous');
          prev.type = 'button';
          prev.disabled = mState.idx === 0;
          prev.addEventListener('click', () => {
            mState.idx = Math.max(0, mState.idx - 1);
            saveMockState();
            renderMock();
          });

          const rightBtns = el('div', 'flex gap-2');
          if (mState.idx < mockItems.length - 1) {
            const next = el('button', 'px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-forest-900 text-xs sm:text-sm font-bold cursor-pointer', kn ? 'ಮುಂದಿನದು →' : 'Next →');
            next.type = 'button';
            next.addEventListener('click', () => {
              mState.idx += 1;
              saveMockState();
              renderMock();
            });
            rightBtns.appendChild(next);
          }
          const sub = el('button', 'px-5 py-2 rounded-xl bg-forest-900 hover:bg-forest-800 text-saffron-400 text-xs sm:text-sm font-bold cursor-pointer', kn ? 'ಸಲ್ಲಿಸಿ ಮತ್ತು ಪರಿಶೀಲಿಸಿ' : 'Submit & Review');
          sub.type = 'button';
          sub.addEventListener('click', () => {
            mState.submitted = true;
            mState.selfCheckStatus = 'in_progress';
            mState.timerMode = 'paused';
            stopTimerLoop();
            saveMockState();
            renderMock('summary');
          });
          rightBtns.appendChild(sub);

          foot.appendChild(prev);
          foot.appendChild(rightBtns);
          container.appendChild(foot);
          return;
        }

        // AFTER SUBMISSION: Explicit Self-Check Flow (in_progress -> Finish self-check -> finished / Edit self-check)
        const scores = computeMockScores();
        const summary = el('div', 'bg-forest-950 text-white rounded-2xl p-5 mb-6 space-y-2.5');
        summary.id = 'mock-score-summary';
        summary.setAttribute('tabindex', '-1');
        summary.setAttribute('role', 'status');
        summary.setAttribute('aria-live', 'polite');

        summary.appendChild(el('p', 'text-xs font-bold uppercase text-saffron-400', kn ? 'ಮಾದರಿ ಪರೀಕ್ಷೆಯ ಫಲಿತಾಂಶ (ಅಭ್ಯಾಸಕ್ಕೆ ಮಾತ್ರ)' : 'Practice Mock Result (Practice only)'));
        const scoreLine = el(
          'p',
          'text-sm sm:text-base font-bold',
          kn
            ? scores.awaiting
              ? `ಸ್ವಯಂಚಾಲಿತ ಅಂಕ ${scores.autoEarned}/${scores.autoMax} · ಸ್ವಯಂ ಮೌಲ್ಯಮಾಪನಕ್ಕೆ ${scores.rubricMax} ಅಂಕಗಳು ಬಾಕಿ ಇವೆ`
              : `ಸ್ವಯಂಚಾಲಿತ ಅಂಕ ${scores.autoEarned}/${scores.autoMax} · ಸ್ವಯಂ ಮೌಲ್ಯಮಾಪನ ${scores.rubricEarned}/${scores.rubricMax} · ಒಟ್ಟು ಅಭ್ಯಾಸ ಅಂಕ ${scores.combined}/${scores.totalMax} (ಸ್ವಯಂ ಮೌಲ್ಯಮಾಪನ)`
            : scores.awaiting
              ? `Auto score ${scores.autoEarned}/${scores.autoMax} · ${scores.rubricMax} marks awaiting self-check`
              : `Auto score ${scores.autoEarned}/${scores.autoMax} · Self-assessed ${scores.rubricEarned}/${scores.rubricMax} · Combined practice score ${scores.combined}/${scores.totalMax} (self-assessed)`,
        );
        summary.appendChild(scoreLine);

        if (scores.awaiting) {
          summary.appendChild(
            el(
              'p',
              'text-xs text-forest-100',
              kn
                ? 'ನಿಮ್ಮ ಉತ್ತರಕ್ಕೆ ಅನ್ವಯಿಸುವ ಮಾನದಂಡಗಳನ್ನು ಮಾತ್ರ ಆರಿಸಿ, ನಂತರ ಕೆಳಗಿನ "ಸ್ವಯಂ ಮೌಲ್ಯಮಾಪನ ಮುಗಿಸಿ" ಬಟನ್ ಒತ್ತಿ.'
                : 'Select only the criteria your work meets below, then click "Finish self-check" to record your final total.',
            ),
          );
        }

        const summaryActions = el('div', 'flex flex-wrap items-center gap-2 pt-1');
        if (scores.finished && scores.rubricMax > 0) {
          const editTopBtn = el(
            'button',
            'px-3.5 py-1.5 rounded-xl bg-saffron-500 hover:bg-saffron-400 text-forest-950 text-xs font-bold cursor-pointer',
            kn ? 'ಸ್ವಯಂ ಮೌಲ್ಯಮಾಪನ ತಿದ್ದಿ' : 'Edit self-check',
          );
          editTopBtn.id = 'mock-edit-self-check-top';
          editTopBtn.type = 'button';
          editTopBtn.addEventListener('click', () => {
            mState.selfCheckStatus = 'in_progress';
            saveMockState();
            renderMock('rubric');
          });
          summaryActions.appendChild(editTopBtn);
        }

        const retakeBtn = el('button', 'px-3.5 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-bold cursor-pointer', kn ? 'ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ' : 'Retake Mock');
        retakeBtn.type = 'button';
        retakeBtn.addEventListener('click', () => {
          Object.assign(mState, JSON.parse(JSON.stringify(defaultState)));
          try { sessionStorage.removeItem(langBridgeKey); } catch { /* ignore */ }
          saveMockState();
          renderMock();
        });
        summaryActions.appendChild(retakeBtn);
        summary.appendChild(summaryActions);
        container.appendChild(summary);

        mockItems.forEach((it, i) => {
          const card = el('article', 'border border-slate-200 rounded-2xl p-4 sm:p-5 mb-4 space-y-2.5 bg-white');
          card.appendChild(el('p', 'text-xs font-bold text-slate-500', `Q${i + 1} · ${it.id} · ${it.marks} ${kn ? 'ಅಂಕ' : it.marks === 1 ? 'mark' : 'marks'}`));
          card.appendChild(el('p', 'font-semibold text-slate-900 text-sm sm:text-base', it.prompt[lang]));

          if (it.assessment.type !== 'self_mark') {
            const rawAns = mState.answers[it.id] || (kn ? '(ಉತ್ತರಿಸಿಲ್ಲ)' : '(No answer)');
            card.appendChild(el('p', 'text-xs text-slate-700', (kn ? 'ನಿಮ್ಮ ಉತ್ತರ: ' : 'Your answer: ') + rawAns));
          }

          const sol = el('p', 'text-xs sm:text-sm text-slate-800 bg-forest-50/70 rounded-xl p-3');
          sol.appendChild(el('strong', 'block text-forest-900 mb-0.5', kn ? 'ಹಂತವಾರು ಪರಿಹಾರ:' : 'Worked solution:'));
          sol.appendChild(document.createTextNode(it.solution[lang]));
          card.appendChild(sol);

          const err = el('p', 'text-xs text-amber-950 bg-amber-50 border border-amber-200 rounded-xl p-2.5');
          err.appendChild(el('strong', 'mr-1', kn ? 'ಸಾಮಾನ್ಯ ತಪ್ಪು:' : 'Common error:'));
          err.appendChild(document.createTextNode(it.commonError[lang]));
          card.appendChild(err);

          if (it.assessment.type === 'self_mark') {
            const rWrap = el('div', 'bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-1.5');
            rWrap.appendChild(el('p', 'text-xs font-bold text-forest-900', kn ? 'ಸ್ವಯಂ ಮೌಲ್ಯಮಾಪನ ಮಾನದಂಡಗಳು:' : 'Self-check rubric:'));
            const checked = mState.rubricChecks[it.id] || [];
            it.assessment.rubric.forEach((r, rIdx) => {
              const lbl = el('label', 'flex items-start gap-2 text-xs sm:text-sm cursor-pointer');
              const cb = document.createElement('input');
              cb.type = 'checkbox';
              cb.checked = checked.includes(rIdx);
              cb.disabled = scores.finished;
              cb.setAttribute('data-mock-rubric-cb', '1');
              cb.className = 'mt-1 accent-forest-900 disabled:opacity-60';
              cb.addEventListener('change', () => {
                if (mState.selfCheckStatus === 'finished') return;
                const next = new Set(mState.rubricChecks[it.id] || []);
                if (cb.checked) next.add(rIdx);
                else next.delete(rIdx);
                mState.rubricChecks[it.id] = Array.from(next);
                saveMockState();
              });
              lbl.appendChild(cb);
              lbl.appendChild(document.createTextNode(`[${r.marks}] ${r.criterion[lang]}`));
              rWrap.appendChild(lbl);
            });
            card.appendChild(rWrap);
          }

          // Error classification tags
          const tagRow = el('div', 'flex flex-wrap items-center gap-1.5 pt-1 text-[11px]');
          tagRow.appendChild(el('span', 'text-slate-500 font-semibold', kn ? 'ತಪ್ಪಿನ ಕಾರಣ:' : 'Tag mistake:'));
          [
            { id: 'concept', en: 'Concept', kn: 'ಪರಿಕಲ್ಪನೆ' },
            { id: 'method', en: 'Method', kn: 'ವಿಧಾನ' },
            { id: 'careless', en: 'Careless error', kn: 'ಅಜಾಗರೂಕತೆ' },
            { id: 'time', en: 'Ran out of time', kn: 'ಸಮಯ ಸಾಕಾಗಲಿಲ್ಲ' },
          ].forEach((tg) => {
            const active = mState.errorTags[it.id] === tg.id;
            const b = el(
              'button',
              `px-2.5 py-1 rounded-lg border cursor-pointer font-semibold ${
                active ? 'bg-forest-900 text-saffron-400 border-forest-900' : 'bg-white text-slate-600 border-slate-200'
              }`,
              kn ? tg.kn : tg.en,
            );
            b.type = 'button';
            b.addEventListener('click', () => {
              mState.errorTags[it.id] = active ? null : tg.id;
              saveMockState();
              renderMock();
            });
            tagRow.appendChild(b);
          });
          card.appendChild(tagRow);

          container.appendChild(card);
        });

        // Explicit Finish self-check / Edit self-check control after the final rubric
        if (scores.rubricMax > 0) {
          const finishBox = el('div', 'bg-forest-50 border border-forest-200 rounded-2xl p-4 sm:p-5 mt-5 flex flex-wrap items-center justify-between gap-3');
          if (scores.awaiting) {
            const helper = el(
              'p',
              'text-xs sm:text-sm text-forest-950 max-w-xl',
              kn
                ? 'ಯಾವುದೇ ಮಾನದಂಡ ಪೂರೈಸದಿದ್ದರೆ, ಎಲ್ಲ ಚೌಕಗಳನ್ನು ಗುರುತಿಸದೆ ಮೌಲ್ಯಮಾಪನ ಮುಗಿಸಿ.'
                : 'If none of the criteria apply, leave all boxes unchecked and finish.',
            );
            finishBox.appendChild(helper);

            const finishBtn = el(
              'button',
              'px-5 py-2.5 rounded-xl bg-forest-900 hover:bg-forest-800 text-saffron-400 text-xs sm:text-sm font-bold cursor-pointer shrink-0',
              kn ? 'ಸ್ವಯಂ ಮೌಲ್ಯಮಾಪನ ಮುಗಿಸಿ' : 'Finish self-check',
            );
            finishBtn.id = 'mock-finish-self-check';
            finishBtn.type = 'button';
            finishBtn.addEventListener('click', () => {
              mState.selfCheckStatus = 'finished';
              saveMockState();
              renderMock('edit');
            });
            finishBox.appendChild(finishBtn);
          } else {
            const doneText = el(
              'p',
              'text-xs sm:text-sm font-bold text-forest-950',
              kn
                ? `ಸ್ವಯಂ ಮೌಲ್ಯಮಾಪನ ಪೂರ್ಣಗೊಂಡಿದೆ: ${scores.rubricEarned}/${scores.rubricMax} · ಒಟ್ಟು ${scores.combined}/${scores.totalMax} (ಸ್ವಯಂ ಮೌಲ್ಯಮಾಪನ)`
                : `Self-check complete: ${scores.rubricEarned}/${scores.rubricMax} · Combined ${scores.combined}/${scores.totalMax} (self-assessed)`,
            );
            finishBox.appendChild(doneText);

            const editBtn = el(
              'button',
              'px-4 py-2 rounded-xl bg-white hover:bg-slate-50 border border-forest-300 text-forest-900 text-xs sm:text-sm font-bold cursor-pointer shrink-0',
              kn ? 'ಸ್ವಯಂ ಮೌಲ್ಯಮಾಪನ ತಿದ್ದಿ' : 'Edit self-check',
            );
            editBtn.id = 'mock-edit-self-check';
            editBtn.type = 'button';
            editBtn.addEventListener('click', () => {
              mState.selfCheckStatus = 'in_progress';
              saveMockState();
              renderMock('rubric');
            });
            finishBox.appendChild(editBtn);
          }
          container.appendChild(finishBox);
        }

        // Accessible focus management on state transitions
        if (focusTarget === 'summary') {
          const sEl = document.getElementById('mock-score-summary');
          if (sEl) sEl.focus();
        } else if (focusTarget === 'edit') {
          const eEl = document.getElementById('mock-edit-self-check-top') || document.getElementById('mock-edit-self-check');
          if (eEl) eEl.focus();
        } else if (focusTarget === 'rubric') {
          const firstCb = container.querySelector('[data-mock-rubric-cb="1"]');
          if (firstCb) firstCb.focus();
        }
      }

      if (mState.timerMode === 'running' && !mState.submitted) {
        startTimerLoop();
      }
      renderMock();
    }
  }

  // ---------------------------------------------------------------------------
  // EXAM READY DESK: Directory Filter, Paper Timer & Revision Planner
  // ---------------------------------------------------------------------------
  if (page === 'exams') {
    const fExam = document.getElementById('exam-filter-exam');
    const fStatus = document.getElementById('exam-filter-status');
    function filterExams() {
      const ev = fExam ? fExam.value : 'all';
      const sv = fStatus ? fStatus.value : 'all';
      document.querySelectorAll('[data-exam-card]').forEach((card) => {
        const matchE = ev === 'all' || card.getAttribute('data-exam-type') === ev;
        const matchS = sv === 'all' || card.getAttribute('data-exam-status') === sv;
        card.classList.toggle('hidden', !(matchE && matchS));
      });
    }
    if (fExam) fExam.addEventListener('change', filterExams);
    if (fStatus) fStatus.addEventListener('change', filterExams);

    // Paper Practice Standalone Timer
    const ptMins = document.getElementById('paper-timer-mins');
    const ptDisp = document.getElementById('paper-timer-display');
    const ptStart = document.getElementById('paper-timer-start');
    const ptReset = document.getElementById('paper-timer-reset');
    let ptRem = 15 * 60;
    let ptTimer = null;

    function updatePtDisplay() {
      if (!ptDisp) return;
      const m = String(Math.floor(ptRem / 60)).padStart(2, '0');
      const s = String(ptRem % 60).padStart(2, '0');
      ptDisp.textContent = `${m}:${s}`;
    }
    if (ptMins) {
      ptMins.addEventListener('change', () => {
        if (ptTimer) { clearInterval(ptTimer); ptTimer = null; }
        ptRem = Number(ptMins.value || 15) * 60;
        updatePtDisplay();
      });
    }
    if (ptStart) {
      ptStart.addEventListener('click', () => {
        if (ptTimer) {
          clearInterval(ptTimer);
          ptTimer = null;
        } else {
          ptTimer = setInterval(() => {
            if (ptRem > 0) {
              ptRem -= 1;
              updatePtDisplay();
            } else {
              clearInterval(ptTimer);
              ptTimer = null;
            }
          }, 1000);
        }
      });
    }
    if (ptReset) {
      ptReset.addEventListener('click', () => {
        if (ptTimer) { clearInterval(ptTimer); ptTimer = null; }
        ptRem = Number((ptMins && ptMins.value) || 15) * 60;
        updatePtDisplay();
      });
    }

    // Revision Planner
    const pDate = document.getElementById('planner-date');
    const pMins = document.getElementById('planner-mins');
    const pSubj = document.getElementById('planner-subjects');
    const pGen = document.getElementById('planner-generate');
    const pMiss = document.getElementById('planner-missed-day');
    const pPrint = document.getElementById('planner-print');
    const pCopy = document.getElementById('planner-copy-wa');
    const pOut = document.getElementById('planner-output');

    if (pDate && !pDate.value) {
      pDate.value = addCalendarDays(todayIso, 7);
    }
    let missedDays = 0;
    let lastPlanText = '';

    function renderPlan() {
      if (!pOut || !pDate) return;
      pOut.textContent = '';
      const target = pDate.value || addCalendarDays(todayIso, 7);
      const mins = Math.max(15, Math.min(240, Number((pMins && pMins.value) || 45)));
      const subjects = String((pSubj && pSubj.value) || 'Mathematics, Science')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      const sParts = todayIso.split('-').map(Number);
      const eParts = target.split('-').map(Number);
      const rawDays = Math.max(1, Math.round((Date.UTC(eParts[0], eParts[1] - 1, eParts[2]) - Date.UTC(sParts[0], sParts[1] - 1, sParts[2])) / 86400000));
      const effDays = Math.max(1, rawDays - missedDays);
      const planDays = Math.min(effDays, 7);
      const lines = [kn ? '📅 ನನ್ನ ಪುನರಾವರ್ತನೆ ಯೋಜನೆ:' : '📅 My Jnanavahini Revision Plan:'];

      if (effDays <= 1) {
        const box = el('div', 'bg-saffron-50 border border-saffron-300 rounded-xl p-4');
        box.appendChild(el('p', 'font-bold text-forest-900 mb-1', kn ? 'ಕೊನೆಯ ದಿನದ ಆದ್ಯತಾ ಪಟ್ಟಿ (1 ದಿನ ಬಾಕಿ):' : '1-Day Prioritized Checklist:'));
        const ul = el('ul', 'list-disc pl-5 text-xs sm:text-sm space-y-1');
        subjects.slice(0, 2).forEach((s) => {
          const t = `${s}: ${Math.floor(mins / 3)} min — ${kn ? 'ಸೂತ್ರಗಳು ಮತ್ತು ಸಾಮಾನ್ಯ ತಪ್ಪುಗಳ ಪರಿಶೀಲನೆ' : 'Formulas & common-error review'}`;
          ul.appendChild(el('li', '', t));
          lines.push('• ' + t);
        });
        const rest = `${kn ? 'ವಿಶ್ರಾಂತಿ ಮತ್ತು ಪ್ರವೇಶ ಪತ್ರ ಪರಿಶೀಲನೆ' : 'Hall ticket, stationery & rest buffer'}`;
        ul.appendChild(el('li', '', rest));
        lines.push('• ' + rest);
        box.appendChild(ul);
        pOut.appendChild(box);
      } else {
        for (let i = 0; i < planDays; i++) {
          const dt = addCalendarDays(todayIso, i + missedDays);
          const subj = subjects[i % subjects.length] || 'Study';
          const studyMin = Math.floor(mins * 0.75);
          const bufMin = mins - studyMin;
          const card = el('div', 'border border-slate-200 rounded-xl p-3 bg-slate-50/70 flex flex-wrap justify-between gap-2 text-xs sm:text-sm');
          const txt = `${dt} · ${subj} (${studyMin}m ${kn ? 'ಅಭ್ಯಾಸ' : 'practice'} + ${bufMin}m ${kn ? 'ಬಫರ್' : 'review buffer'})`;
          card.appendChild(el('span', 'font-semibold text-forest-900', txt));
          pOut.appendChild(card);
          lines.push('• ' + txt);
        }
      }
      lastPlanText = lines.join('\n');
    }

    if (pGen) pGen.addEventListener('click', () => { missedDays = 0; renderPlan(); });
    if (pMiss) pMiss.addEventListener('click', () => { missedDays += 1; renderPlan(); });
    if (pPrint) pPrint.addEventListener('click', () => window.print());
    if (pCopy) {
      pCopy.addEventListener('click', () => {
        if (!lastPlanText) renderPlan();
        navigator.clipboard?.writeText(lastPlanText).catch(() => {});
        pCopy.textContent = kn ? '✓ ನಕಲಿಸಲಾಗಿದೆ!' : '✓ Copied!';
        setTimeout(() => { pCopy.textContent = kn ? '📋 WhatsApp ಗೆ ನಕಲಿಸಿ' : '📋 Copy for WhatsApp'; }, 2000);
      });
    }
    renderPlan();
  }

  // ---------------------------------------------------------------------------
  // WHAT NEXT? 2-OPTION COMPARATOR & FAMILY DISCUSSION SHEET
  // ---------------------------------------------------------------------------
  if (page === 'what-next') {
    const dataScript = document.getElementById('hub-pathways-data');
    const selA = document.getElementById('compare-route-a');
    const selB = document.getElementById('compare-route-b');
    const out = document.getElementById('compare-output');

    if (dataScript && selA && selB && out) {
      const routes = JSON.parse(dataScript.textContent || '[]');
      function renderCompare() {
        out.textContent = '';
        [selA.value, selB.value].forEach((id) => {
          const r = routes.find((x) => x.id === id);
          if (!r) return;
          const card = el('div', 'bg-forest-50/50 border border-forest-200 rounded-2xl p-4 space-y-2 text-xs sm:text-sm');
          card.appendChild(el('h3', 'font-heading font-bold text-forest-900 text-base', r.title[lang]));
          card.appendChild(el('p', 'text-slate-700', r.summary[lang]));
          card.appendChild(el('p', '', (kn ? 'ವಿಷಯ/ಗಮನ: ' : 'Subjects/Focus: ') + r.subjectsOrFocus[lang]));
          card.appendChild(el('p', '', (kn ? 'ವೆಚ್ಚ & ಪ್ರಯಾಣ: ' : 'Cost & travel: ') + r.costAndTravel[lang]));
          card.appendChild(el('p', '', (kn ? 'ಮುಂದಿನ ಹಾದಿ: ' : 'Later routes: ') + r.laterRoutes[lang]));
          card.appendChild(el('p', 'font-semibold text-forest-900', (kn ? 'ಪರಿಶೀಲಿಸಿ: ' : 'Verify: ') + r.verifyQuestion[lang]));
          out.appendChild(card);
        });
      }
      selA.addEventListener('change', renderCompare);
      selB.addEventListener('change', renderCompare);
      renderCompare();
    }

    const sheetPrint = document.getElementById('sheet-print');
    const sheetCopy = document.getElementById('sheet-copy-wa');
    const sheetStatus = document.getElementById('sheet-status');

    if (sheetPrint) sheetPrint.addEventListener('click', () => window.print());
    if (sheetCopy) {
      sheetCopy.addEventListener('click', () => {
        const g = (id) => (document.getElementById(id) && document.getElementById(id).value) || '—';
        const text = [
          kn ? '📋 ನನ್ನ ಕುಟುಂಬ ಚರ್ಚಾ ಹಾಳೆ (ಜ್ಞಾನವಾಹಿನಿ ವಿದ್ಯಾರ್ಥಿ ಕೇಂದ್ರ)' : '📋 My Family Discussion Sheet (Jnanavahini Student Hub)',
          `${kn ? 'ಆಯ್ಕೆ 1' : 'Option 1'}: ${g('sheet-opt1')}`,
          `${kn ? 'ಆಯ್ಕೆ 2' : 'Option 2'}: ${g('sheet-opt2')}`,
          `${kn ? 'ಪ್ರಯತ್ನಿಸಿದ ಚಟುವಟಿಕೆ' : 'What I tried'}: ${g('sheet-tried')}`,
          `${kn ? 'ಲಾಭ ಮತ್ತು ಸವಾಲು' : 'Advantage & trade-off'}: ${g('sheet-tradeoffs')}`,
          `${kn ? 'ವೆಚ್ಚ / ಪ್ರಯಾಣ ಪರಿಶೀಲನೆ' : 'Cost / travel to check'}: ${g('sheet-cost')}`,
          `${kn ? 'ಈ ವಾರದ ಮುಂದಿನ ಹೆಜ್ಜೆ' : 'Next step this week'}: ${g('sheet-next')}`,
        ].join('\n');
        navigator.clipboard?.writeText(text).catch(() => {});
        if (sheetStatus) {
          sheetStatus.textContent = kn ? '✓ WhatsApp ಗೆ ನಕಲಿಸಲಾಗಿದೆ! (ಯಾವುದೇ ಡೇಟಾ ಸರ್ವರ್‌ಗೆ ಕಳುಹಿಸಲಾಗಿಲ್ಲ)' : '✓ Copied for WhatsApp! (No data was sent to any server.)';
        }
      });
    }
  }
})();
