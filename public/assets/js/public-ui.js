/* Jnanavahini Public Site Interactive UI (Slideshow, Ctrl+K Search Modal, Wing Explorer, Video Lightbox, Stream Finder) — CSP-safe */
(function () {
  'use strict';

  var lang = (document.documentElement && document.documentElement.lang) === 'kn' ? 'kn' : 'en';

  // -------------------------------------------------------------------------
  // 1. Campus & Silver Jubilee Showcase Slideshow
  // -------------------------------------------------------------------------
  document.querySelectorAll('[data-slideshow]').forEach(function (root) {
    var slides = Array.from(root.querySelectorAll('[data-slide]'));
    var dots = Array.from(root.querySelectorAll('[data-slide-dot]'));
    var counter = root.querySelector('[data-slide-counter]');
    var prevBtn = root.querySelector('[data-slide-prev]');
    var nextBtn = root.querySelector('[data-slide-next]');
    var toggleBtn = root.querySelector('[data-slide-toggle]');
    if (slides.length <= 1) return;

    var idx = 0;
    var timer = null;
    var touchStartX = 0;
    var reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var userPaused = reducedMotion;

    function show(n) {
      idx = (n + slides.length) % slides.length;
      slides.forEach(function (s, i) {
        if (i === idx) {
          s.classList.remove('hidden');
        } else {
          s.classList.add('hidden');
        }
      });
      dots.forEach(function (d, i) {
        d.setAttribute('aria-selected', i === idx ? 'true' : 'false');
        if (i === idx) {
          d.classList.add('bg-saffron-400', 'w-7');
          d.classList.remove('bg-white/50', 'w-2.5');
        } else {
          d.classList.remove('bg-saffron-400', 'w-7');
          d.classList.add('bg-white/50', 'w-2.5');
        }
      });
      if (counter) counter.textContent = (idx + 1) + ' / ' + slides.length;
    }

    function syncToggleBtn() {
      if (!toggleBtn) return;
      toggleBtn.setAttribute('aria-pressed', userPaused ? 'true' : 'false');
      toggleBtn.textContent = userPaused
        ? (lang === 'kn' ? '▶ ಪ್ಲೇ' : '▶ Play')
        : (lang === 'kn' ? '❚❚ ವಿರಾಮ' : '❚❚ Pause');
    }
    function startAuto() {
      stopAuto();
      if (userPaused) return;
      timer = setInterval(function () { show(idx + 1); }, 5200);
    }
    function stopAuto() {
      if (timer) { clearInterval(timer); timer = null; }
    }

    if (prevBtn) prevBtn.addEventListener('click', function () { show(idx - 1); startAuto(); });
    if (nextBtn) nextBtn.addEventListener('click', function () { show(idx + 1); startAuto(); });
    if (toggleBtn) {
      toggleBtn.addEventListener('click', function () {
        userPaused = !userPaused;
        syncToggleBtn();
        if (userPaused) stopAuto(); else startAuto();
      });
      syncToggleBtn();
    }
    dots.forEach(function (d, i) {
      d.addEventListener('click', function () { show(i); startAuto(); });
    });

    root.addEventListener('mouseenter', stopAuto);
    root.addEventListener('mouseleave', startAuto);
    root.addEventListener('touchstart', function (e) {
      if (e.touches && e.touches[0]) touchStartX = e.touches[0].clientX;
    }, { passive: true });
    root.addEventListener('touchend', function (e) {
      if (!e.changedTouches || !e.changedTouches[0]) return;
      var dx = e.changedTouches[0].clientX - touchStartX;
      if (Math.abs(dx) > 40) {
        show(dx < 0 ? idx + 1 : idx - 1);
        startAuto();
      }
    }, { passive: true });

    show(0);
    startAuto();
  });

  // -------------------------------------------------------------------------
  // 2. YouTube / Video Lightbox Modal
  // -------------------------------------------------------------------------
  var vidModal = document.getElementById('video-lightbox-modal');
  var vidFrame = document.getElementById('video-lightbox-frame');
  var vidTitle = document.getElementById('video-lightbox-title');
  var vidClose = document.getElementById('video-lightbox-close');

  function closeVideoModal() {
    if (!vidModal) return;
    vidModal.classList.add('hidden');
    if (vidFrame) vidFrame.src = '';
  }

  document.addEventListener('click', function (e) {
    var trigger = e.target.closest('[data-video-modal-yt]');
    if (!trigger || !vidModal || !vidFrame) return;
    e.preventDefault();
    var ytId = trigger.getAttribute('data-video-modal-yt') || '';
    var title = trigger.getAttribute('data-video-title') || 'Campus Video';
    if (!ytId) return;
    if (vidTitle) vidTitle.textContent = title;
    vidFrame.src = 'https://www.youtube-nocookie.com/embed/' + encodeURIComponent(ytId) + '?autoplay=1&rel=0';
    vidModal.classList.remove('hidden');
  });

  if (vidClose) vidClose.addEventListener('click', closeVideoModal);
  if (vidModal) {
    vidModal.addEventListener('click', function (e) {
      if (e.target === vidModal) closeVideoModal();
    });
  }

  // -------------------------------------------------------------------------
  // 3. Interactive 5-Wing Explorer Tabs (/wings)
  // -------------------------------------------------------------------------
  var wingTabs = Array.from(document.querySelectorAll('[data-wing-tab]'));
  var wingPanels = Array.from(document.querySelectorAll('[data-wing-panel]'));
  if (wingTabs.length && wingPanels.length) {
    function selectWing(slug) {
      wingTabs.forEach(function (t) {
        var active = t.getAttribute('data-wing-tab') === slug;
        t.setAttribute('aria-selected', active ? 'true' : 'false');
        if (active) {
          t.classList.add('bg-saffron-500', 'text-forest-950', 'shadow-sm');
          t.classList.remove('bg-forest-800', 'text-forest-100', 'hover:bg-forest-700');
        } else {
          t.classList.remove('bg-saffron-500', 'text-forest-950', 'shadow-sm');
          t.classList.add('bg-forest-800', 'text-forest-100', 'hover:bg-forest-700');
        }
      });
      wingPanels.forEach(function (p) {
        if (p.getAttribute('data-wing-panel') === slug) {
          p.classList.remove('hidden');
        } else {
          p.classList.add('hidden');
        }
      });
    }
    wingTabs.forEach(function (t) {
      t.addEventListener('click', function () {
        selectWing(t.getAttribute('data-wing-tab'));
      });
    });
  }

  // -------------------------------------------------------------------------
  // 4. Faculty & Gallery Category Filter Pills
  // -------------------------------------------------------------------------
  function wireFilter(btnAttr, itemAttr) {
    var btns = Array.from(document.querySelectorAll('[' + btnAttr + ']'));
    var items = Array.from(document.querySelectorAll('[' + itemAttr + ']'));
    if (!btns.length || !items.length) return;
    btns.forEach(function (b) {
      b.addEventListener('click', function () {
        var val = b.getAttribute(btnAttr) || 'all';
        btns.forEach(function (x) {
          var on = x === b;
          x.classList.toggle('bg-forest-900', on);
          x.classList.toggle('text-white', on);
          x.classList.toggle('bg-white', !on);
          x.classList.toggle('text-slate-700', !on);
        });
        items.forEach(function (it) {
          var cat = it.getAttribute(itemAttr) || '';
          it.classList.toggle('hidden', val !== 'all' && cat !== val);
        });
      });
    });
  }
  wireFilter('data-faculty-filter', 'data-faculty-cat');
  wireFilter('data-gallery-filter', 'data-gallery-kind');

  // -------------------------------------------------------------------------
  // 5. Smart PU Stream & Fee Concession Finder (/admissions)
  // -------------------------------------------------------------------------
  var finder = document.getElementById('stream-finder');
  if (finder) {
    var goalEl = document.getElementById('sf-goal');
    var scoreEl = document.getElementById('sf-score');
    var resultEl = document.getElementById('sf-result');
    var prefillBtn = document.getElementById('sf-prefill-btn');
    var lastWing = 'puc';

    function updateFinder() {
      var goal = goalEl ? goalEl.value : 'neet';
      var score = scoreEl ? scoreEl.value : '95plus';
      var recEn = '';
      var recKn = '';
      if (goal === 'neet') {
        lastWing = 'puc-science';
        recEn = 'Recommended: PUC Science — PCMB with integrated Day-1 NEET & KCET coaching.';
        recKn = 'ಶಿಫಾರಸು: ಪಿಯುಸಿ ವಿಜ್ಞಾನ — PCMB ಮತ್ತು ಮೊದಲ ದಿನದಿಂದಲೇ NEET ಹಾಗೂ KCET ತರಬೇತಿ.';
      } else if (goal === 'jee') {
        lastWing = 'puc-science';
        recEn = 'Recommended: PUC Science — PCMC with integrated JEE, KCET & 30-Computer Lab access.';
        recKn = 'ಶಿಫಾರಸು: ಪಿಯುಸಿ ವಿಜ್ಞಾನ — PCMC ಮತ್ತು JEE, KCET ಹಾಗೂ 30-ಕಂಪ್ಯೂಟರ್ ಲ್ಯಾಬ್ ಸೌಲಭ್ಯ.';
      } else if (goal === 'commerce') {
        lastWing = 'puc-commerce';
        recEn = 'Recommended: PUC Commerce — EBCA with integrated CA/CS Foundation & Banking Exam coaching.';
        recKn = 'ಶಿಫಾರಸು: ಪಿಯುಸಿ ವಾಣಿಜ್ಯ — EBCA ಮತ್ತು CA/CS ಫೌಂಡೇಶನ್ ಹಾಗೂ ಬ್ಯಾಂಕಿಂಗ್ ತರಬೇತಿ.';
      } else if (goal === 'school') {
        lastWing = 'highschool';
        recEn = 'Recommended: Nachiketha School (Pre-KG to 10th) — 12-year 100% SSLC streak & free Sharada Prasada mid-day meals.';
        recKn = 'ಶಿಫಾರಸು: ನಚಿಕೇತ ಶಾಲೆ (ಶಿಶು ಮಂದಿರದಿಂದ 10ನೇ ತರಗತಿ) — 12 ವರ್ಷ 100% SSLC ಫಲಿತಾಂಶ ಮತ್ತು ಉಚಿತ ಶಾರದಾ ಪ್ರಸಾದ.';
      } else {
        lastWing = 'navachetana';
        recEn = 'Recommended: Navachetana Special Education Centre — 100% FREE IEP, speech therapy & physiotherapy.';
        recKn = 'ಶಿಫಾರಸು: ನವಚೇತನ ವಿಶೇಷ ಶಿಕ್ಷಣ ಕೇಂದ್ರ — 100% ಉಚಿತ IEP, ವಾಕ್ ಚಿಕಿತ್ಸೆ ಮತ್ತು ಫಿಸಿಯೋಥೆರಪಿ.';
      }

      if ((lastWing === 'puc' || lastWing === 'puc-science' || lastWing === 'puc-commerce') && score === '95plus') {
        recEn += ' Eligible for 95%+ SSLC Merit Fee Concession! Separate PU Boys & Girls Hostels available.';
        recKn += ' 95%+ SSLC ಮೆರಿಟ್ ಶುಲ್ಕ ರಿಯಾಯಿತಿಗೆ ಅರ್ಹರು! ಪ್ರತ್ಯೇಕ ಪಿಯು ಹಾಸ್ಟೆಲ್ ಲಭ್ಯವಿದೆ.';
      }
      if (resultEl) resultEl.textContent = lang === 'kn' ? recKn : recEn;
    }

    if (goalEl) goalEl.addEventListener('change', updateFinder);
    if (scoreEl) scoreEl.addEventListener('change', updateFinder);
    if (prefillBtn) {
      prefillBtn.addEventListener('click', function () {
        var wingSelect = document.querySelector('select[name="wing_slug"]');
        if (wingSelect) wingSelect.value = lastWing;
        var formEl = document.getElementById('admissions-form');
        if (formEl) formEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }
    updateFinder();
  }

  // -------------------------------------------------------------------------
  // 6. Contextual "Ask JnanaMitra" Triggers
  // -------------------------------------------------------------------------
  document.addEventListener('click', function (e) {
    var btn = e.target.closest('[data-ask-jnanamitra]');
    if (!btn) return;
    e.preventDefault();
    var q = btn.getAttribute('data-ask-jnanamitra') || '';
    if (q) {
      window.dispatchEvent(new CustomEvent('jnanamitra:ask', { detail: { question: q } }));
    }
  });

  // -------------------------------------------------------------------------
  // 7. Global Ctrl+K Quick-Search Modal
  // -------------------------------------------------------------------------
  var searchModal = document.getElementById('quick-search-modal');
  var searchInput = document.getElementById('quick-search-input');
  var searchResults = document.getElementById('quick-search-results');
  var searchClose = document.getElementById('quick-search-close');
  var searchTimer = null;

  var staticPages = [
    { title: lang === 'kn' ? 'ಮುಖಪುಟ — ಸಾಧನೆಗಳು ಮತ್ತು ಸೂಚನೆಗಳು' : 'Home — Impact Metrics & Live Notices', desc: '742+ students, 12 yrs 100% SSLC, Silver Jubilee updates', url: '/' + lang + '/' },
    { title: lang === 'kn' ? 'ನಮ್ಮ ಬಗ್ಗೆ — 25 ವರ್ಷಗಳ ಪಯಣ (2002–2026)' : 'About & 25-Year Journey (2002–2026)', desc: 'Vidya Bharati, Panchamukhi philosophy, Seva Vahini Trust & Trustees', url: '/' + lang + '/about' },
    { title: lang === 'kn' ? 'ಶೈಕ್ಷಣಿಕ ವಿಭಾಗಗಳು (ಶಿಶು ಮಂದಿರದಿಂದ ಪಿಯುಸಿ)' : 'Institutions & Five Educational Wings', desc: 'Shishu Mandira, Primary, High School, PU College (PCMB/PCMC/EBCA), Navachetana', url: '/' + lang + '/wings' },
    { title: lang === 'kn' ? 'ಪ್ರವೇಶಾತಿ 2026–27 ಮತ್ತು ಅರ್ಜಿ' : 'Admissions 2026–27 & Online Inquiry Form', desc: 'Pre-KG to PUC, NEET/JEE/CA coaching, rural bus & hostel inquiry', url: '/' + lang + '/admissions' },
    { title: lang === 'kn' ? 'ದೇಣಿಗೆ — 80G / 12A / CSR ಮತ್ತು ಬ್ಯಾಂಕ್ ವಿವರ' : 'Donate — 80G / 12A / CSR & Bank Details', desc: 'Karnataka Bank & Indian Bank accounts, ₹5 Cr Silver Jubilee Vision', url: '/' + lang + '/donate' },
    { title: lang === 'kn' ? 'ಹಳೆಯ ವಿದ್ಯಾರ್ಥಿಗಳು (ಪೂರ್ವಛಾತ್ರ ಪರಿಷತ್)' : 'Poorvachatra Parishat (Alumni Network)', desc: 'Alumni spotlights & Silver Jubilee registration form', url: '/' + lang + '/alumni' },
    { title: lang === 'kn' ? 'ಕ್ಯಾಂಪಸ್ ಜೀವನ, ಫೋಟೋ ಮತ್ತು ವೀಡಿಯೊ ಗ್ಯಾಲರಿ' : 'Campus Life, Events & Photo/Video Gallery', desc: 'Sharada Prasada, sports, yoga, upcoming & past highlights', url: '/' + lang + '/campus-life' },
    { title: lang === 'kn' ? 'ಸಂಪರ್ಕಿಸಿ, ಇಮೇಲ್ ಮತ್ತು ಗೂಗಲ್ ಮ್ಯಾಪ್' : 'Contact, Emails & Interactive Koppa Campus Map', desc: 'Kalidasa Road, Koppa – 577126 · PU & School Office contacts', url: '/' + lang + '/contact' },
  ];

  function renderSearchList(items) {
    if (!searchResults) return;
    searchResults.innerHTML = '';
    if (!items.length) {
      var empty = document.createElement('div');
      empty.className = 'p-6 text-center text-xs text-slate-500';
      empty.textContent = lang === 'kn' ? 'ಯಾವುದೇ ಫಲಿತಾಂಶ ಕಂಡುಬಂದಿಲ್ಲ.' : 'No matching pages or notices found.';
      searchResults.appendChild(empty);
      return;
    }
    items.forEach(function (it) {
      var a = document.createElement('a');
      a.href = it.url;
      a.className = 'flex items-center justify-between gap-3 px-4 py-3 rounded-xl hover:bg-emerald-50/80 transition-colors border border-transparent hover:border-emerald-100';
      var left = document.createElement('div');
      left.className = 'min-w-0';
      var t = document.createElement('div');
      t.className = 'text-sm font-semibold text-forest-900 truncate';
      t.textContent = it.title;
      var d = document.createElement('div');
      d.className = 'text-xs text-slate-500 truncate mt-0.5';
      d.textContent = it.desc || '';
      left.appendChild(t);
      left.appendChild(d);
      var arr = document.createElement('span');
      arr.className = 'text-xs text-slate-400 shrink-0';
      arr.textContent = '↵';
      a.appendChild(left);
      a.appendChild(arr);
      searchResults.appendChild(a);
    });
  }

  function openSearchModal() {
    if (!searchModal) return;
    searchModal.classList.remove('hidden');
    renderSearchList(staticPages);
    if (searchInput) {
      searchInput.value = '';
      setTimeout(function () { searchInput.focus(); }, 20);
    }
  }

  function closeSearchModal() {
    if (!searchModal) return;
    searchModal.classList.add('hidden');
  }

  function runSearch(q) {
    var clean = (q || '').trim().toLowerCase();
    if (!clean) {
      renderSearchList(staticPages);
      return;
    }
    var local = staticPages.filter(function (p) {
      return p.title.toLowerCase().indexOf(clean) !== -1 || p.desc.toLowerCase().indexOf(clean) !== -1;
    });
    renderSearchList(local);

    clearTimeout(searchTimer);
    searchTimer = setTimeout(function () {
      fetch('/api/search?lang=' + lang + '&q=' + encodeURIComponent(clean))
        .then(function (r) { return r.json(); })
        .then(function (data) {
          var apiHits = (data && data.results ? data.results : []).map(function (r) {
            return { title: r.title, desc: r.snippet || r.entityType || '', url: r.url };
          });
          var merged = local.concat(apiHits.filter(function (h) {
            return !local.some(function (l) { return l.url === h.url; });
          }));
          renderSearchList(merged.slice(0, 10));
        })
        .catch(function () {});
    }, 180);
  }

  document.addEventListener('click', function (e) {
    var openBtn = e.target.closest('[data-open-search]');
    if (openBtn && searchModal) {
      e.preventDefault();
      openSearchModal();
      return;
    }
    var chip = e.target.closest('[data-search-chip]');
    if (chip && searchInput) {
      var term = chip.getAttribute('data-search-chip') || '';
      searchInput.value = term;
      runSearch(term);
      searchInput.focus();
    }
  });

  if (searchInput) {
    searchInput.addEventListener('input', function () { runSearch(searchInput.value); });
  }
  if (searchClose) searchClose.addEventListener('click', closeSearchModal);
  if (searchModal) {
    searchModal.addEventListener('click', function (e) {
      if (e.target === searchModal) closeSearchModal();
    });
  }

  document.addEventListener('keydown', function (e) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      if (searchModal) {
        e.preventDefault();
        openSearchModal();
      }
    } else if (e.key === 'Escape') {
      closeSearchModal();
      closeVideoModal();
      if (typeof closeMobileDrawer === 'function') closeMobileDrawer();
      if (typeof closePhotoModal === 'function') closePhotoModal();
    }
  });

  // -------------------------------------------------------------------------
  // 8. v1 Scrolled Sticky Top Bar Reveal (Brand + Search + Lang pill on scroll)
  // -------------------------------------------------------------------------
  var masthead = document.getElementById('site-masthead');
  var stickyNav = document.getElementById('sticky-nav');
  var scrollRevealEls = Array.from(document.querySelectorAll('[data-scroll-show]'));
  if (masthead && scrollRevealEls.length) {
    function setScrolled(isScrolled) {
      scrollRevealEls.forEach(function (el) {
        if (isScrolled) {
          el.classList.remove('hidden');
          el.classList.add('hidden', 'lg:inline-flex');
        } else {
          el.classList.add('hidden');
          el.classList.remove('lg:inline-flex');
        }
      });
      if (stickyNav) {
        stickyNav.classList.toggle('shadow-md', isScrolled);
      }
    }
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(
        function (entries) {
          entries.forEach(function (entry) {
            setScrolled(!entry.isIntersecting);
          });
        },
        { threshold: 0 }
      );
      io.observe(masthead);
    } else {
      window.addEventListener('scroll', function () {
        setScrolled(window.scrollY > 120);
      }, { passive: true });
    }
  }

  // -------------------------------------------------------------------------
  // 9. Mobile Slide-Over Navigation Drawer (with Focus Trap & Overlay Signal)
  // -------------------------------------------------------------------------
  var mobileDrawer = document.getElementById('mobile-nav-drawer');
  var mobileOpenBtn = document.getElementById('mobile-menu-open');
  var mobileCloseBtn = document.getElementById('mobile-menu-close');
  var drawerOpenState = false;

  function notifyOverlay(isOpen) {
    window.dispatchEvent(new CustomEvent('ui:overlay', { detail: { open: isOpen } }));
  }

  function openMobileDrawer() {
    if (!mobileDrawer || drawerOpenState) return;
    drawerOpenState = true;
    mobileDrawer.classList.remove('hidden');
    if (mobileOpenBtn) mobileOpenBtn.setAttribute('aria-expanded', 'true');
    notifyOverlay(true);
    if (mobileCloseBtn) setTimeout(function () { mobileCloseBtn.focus(); }, 20);
  }

  function closeMobileDrawer() {
    if (!mobileDrawer || !drawerOpenState) return;
    drawerOpenState = false;
    mobileDrawer.classList.add('hidden');
    if (mobileOpenBtn) {
      mobileOpenBtn.setAttribute('aria-expanded', 'false');
      mobileOpenBtn.focus();
    }
    notifyOverlay(false);
  }

  if (mobileOpenBtn) mobileOpenBtn.addEventListener('click', openMobileDrawer);
  if (mobileCloseBtn) mobileCloseBtn.addEventListener('click', closeMobileDrawer);
  if (mobileDrawer) {
    mobileDrawer.addEventListener('click', function (e) {
      if (e.target === mobileDrawer) closeMobileDrawer();
      var searchTrigger = e.target.closest('[data-open-search]');
      if (searchTrigger) closeMobileDrawer();
    });
    mobileDrawer.addEventListener('keydown', function (e) {
      if (e.key !== 'Tab' || !drawerOpenState) return;
      var focusables = Array.from(
        mobileDrawer.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])')
      );
      if (!focusables.length) return;
      var first = focusables[0];
      var last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    });
  }

  // -------------------------------------------------------------------------
  // 10. 1-Click Copy Buttons (Donate Account / IFSC)
  // -------------------------------------------------------------------------
  document.addEventListener('click', function (e) {
    var btn = e.target.closest('[data-copy-text]');
    if (!btn) return;
    var text = btn.getAttribute('data-copy-text') || '';
    if (!text) return;
    var orig = btn.getAttribute('data-orig-label') || btn.textContent || 'Copy';
    btn.setAttribute('data-orig-label', orig);
    var doneLabel = lang === 'kn' ? 'ನಕಲಿಸಲಾಗಿದೆ ✓' : 'Copied ✓';

    function showDone() {
      btn.textContent = doneLabel;
      setTimeout(function () { btn.textContent = orig; }, 1800);
    }

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(showDone).catch(function () {
        var ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.className = 'sr-only';
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand('copy'); } catch (_) {}
        document.body.removeChild(ta);
        showDone();
      });
    } else {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.className = 'sr-only';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); } catch (_) {}
      document.body.removeChild(ta);
      showDone();
    }
  });

  // -------------------------------------------------------------------------
  // 11. Swipeable Campus Photo Lightbox Modal (Prev/Next, 1/N, Touch Swipe, Share)
  // -------------------------------------------------------------------------
  var photoModal = document.getElementById('photo-lightbox-modal');
  var photoImg = document.getElementById('photo-lightbox-img');
  var photoCap = document.getElementById('photo-lightbox-caption');
  var photoCounter = document.getElementById('photo-lightbox-counter');
  var photoPrev = document.getElementById('photo-lightbox-prev');
  var photoNext = document.getElementById('photo-lightbox-next');
  var photoShare = document.getElementById('photo-lightbox-share');
  var photoStage = document.getElementById('photo-lightbox-stage');
  var photoClose = document.getElementById('photo-lightbox-close');
  var photoList = [];
  var photoIdx = 0;
  var photoOpenState = false;
  var photoLastTrigger = null;
  var photoTouchX = 0;

  function renderPhotoAt(index) {
    if (!photoList.length || !photoImg) return;
    photoIdx = (index + photoList.length) % photoList.length;
    var item = photoList[photoIdx];
    photoImg.src = item.src;
    photoImg.alt = item.cap;
    if (photoCap) photoCap.textContent = item.cap;
    if (photoCounter) {
      photoCounter.textContent = photoList.length > 1 ? (photoIdx + 1) + ' / ' + photoList.length : '';
    }
    var multi = photoList.length > 1;
    if (photoPrev) photoPrev.classList.toggle('hidden', !multi);
    if (photoNext) photoNext.classList.toggle('hidden', !multi);
  }

  function closePhotoModal() {
    if (!photoModal || !photoOpenState) return;
    photoOpenState = false;
    photoModal.classList.add('hidden');
    if (photoImg) photoImg.src = '';
    notifyOverlay(false);
    if (photoLastTrigger && typeof photoLastTrigger.focus === 'function') {
      photoLastTrigger.focus();
    }
  }

  document.addEventListener('click', function (e) {
    var trigger = e.target.closest('[data-photo-lightbox]');
    if (!trigger || !photoModal || !photoImg) return;
    e.preventDefault();
    var allTriggers = Array.from(document.querySelectorAll('[data-photo-lightbox]')).filter(function (el) {
      return !el.closest('.hidden');
    });
    photoList = allTriggers.map(function (el) {
      return {
        src: el.getAttribute('data-photo-lightbox') || '',
        cap: el.getAttribute('data-photo-caption') || 'Jnanavahini Campus',
      };
    }).filter(function (it) { return Boolean(it.src); });
    if (!photoList.length) return;
    var clickedSrc = trigger.getAttribute('data-photo-lightbox') || '';
    var foundIdx = photoList.findIndex(function (it) { return it.src === clickedSrc; });
    photoLastTrigger = trigger;
    photoOpenState = true;
    renderPhotoAt(foundIdx >= 0 ? foundIdx : 0);
    photoModal.classList.remove('hidden');
    notifyOverlay(true);
    if (photoClose) setTimeout(function () { photoClose.focus(); }, 20);
  });

  if (photoPrev) photoPrev.addEventListener('click', function () { renderPhotoAt(photoIdx - 1); });
  if (photoNext) photoNext.addEventListener('click', function () { renderPhotoAt(photoIdx + 1); });
  if (photoClose) photoClose.addEventListener('click', closePhotoModal);
  if (photoModal) {
    photoModal.addEventListener('click', function (e) {
      if (e.target === photoModal) closePhotoModal();
    });
  }
  if (photoStage) {
    photoStage.addEventListener('touchstart', function (e) {
      if (e.touches && e.touches[0]) photoTouchX = e.touches[0].clientX;
    }, { passive: true });
    photoStage.addEventListener('touchend', function (e) {
      if (!e.changedTouches || !e.changedTouches[0] || photoList.length <= 1) return;
      var dx = e.changedTouches[0].clientX - photoTouchX;
      if (Math.abs(dx) > 40) renderPhotoAt(dx < 0 ? photoIdx + 1 : photoIdx - 1);
    }, { passive: true });
  }
  if (photoShare) {
    photoShare.addEventListener('click', function () {
      var item = photoList[photoIdx];
      if (!item) return;
      var shareUrl = window.location.origin + item.src;
      if (navigator.share) {
        navigator.share({ title: item.cap, text: item.cap + ' — Jnanavahini Koppa', url: shareUrl }).catch(function () {});
      } else if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(shareUrl).then(function () {
          var prev = photoShare.textContent;
          photoShare.textContent = lang === 'kn' ? 'ಲಿಂಕ್ ನಕಲಿಸಲಾಗಿದೆ ✓' : 'Link Copied ✓';
          setTimeout(function () { photoShare.textContent = prev; }, 1600);
        }).catch(function () {});
      }
    });
  }
  document.addEventListener('keydown', function (e) {
    if (!photoOpenState || photoList.length <= 1) return;
    if (e.key === 'ArrowLeft') renderPhotoAt(photoIdx - 1);
    else if (e.key === 'ArrowRight') renderPhotoAt(photoIdx + 1);
  });

  // -------------------------------------------------------------------------
  // 11b. Auto-scroll to #contact-form when ?topic= is present in URL
  // -------------------------------------------------------------------------
  (function initContactTopicScroll() {
    var params = new URLSearchParams(window.location.search);
    if (!params.get('topic')) return;
    var cf = document.getElementById('contact-form');
    if (cf) setTimeout(function () { cf.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 120);
  })();

  // =========================================================================
  // 10. Legacy v1 Hash-URL Redirector (#/about -> /en/about, etc.)
  // =========================================================================
  (function initLegacyHashRedirect() {
    var h = window.location.hash || '';
    if (!h.startsWith('#/')) return;
    var slug = h.slice(2).replace(/^\/+|\/+$/g, '').toLowerCase();
    var map = {
      '': '/',
      home: '/',
      about: '/about',
      institutions: '/wings',
      wings: '/wings',
      academics: '/wings',
      'campus-life': '/campus-life',
      gallery: '/campus-life',
      admissions: '/admissions',
      alumni: '/alumni',
      donate: '/donate',
      contact: '/contact',
      notices: '/notices',
      events: '/events',
      results: '/results',
      faculty: '/faculty',
      downloads: '/downloads',
    };
    if (Object.prototype.hasOwnProperty.call(map, slug)) {
      var langPrefix = window.location.pathname.startsWith('/kn') ? '/kn' : '/en';
      var dest = langPrefix + map[slug];
      if (window.location.pathname !== dest) {
        window.location.replace(dest);
      }
    }
  })();

  // =========================================================================
  // 11. Conditional PU Hostel Field on Admissions Form
  // =========================================================================
  (function initConditionalHostel() {
    var wingEl = document.getElementById('wing_slug');
    var wrapEl = document.getElementById('hostel-field-wrap');
    var hostelEl = document.getElementById('hostel_needed');
    if (!wingEl || !wrapEl) return;
    function syncHostel() {
      var val = (wingEl.value || '').toLowerCase();
      var isPuc = val === 'puc' || val.indexOf('puc-') === 0;
      wrapEl.classList.toggle('hidden', !isPuc);
      if (!isPuc && hostelEl) hostelEl.value = 'No';
    }
    wingEl.addEventListener('change', syncHostel);
    syncHostel();
    // Re-sync after Stream Finder prefill click
    var sfBtn = document.getElementById('sf-prefill-btn');
    if (sfBtn) {
      sfBtn.addEventListener('click', function () {
        setTimeout(syncHostel, 20);
      });
    }
  })();

  // =========================================================================
  // 12. Privacy-First Click-to-Load Google Maps Facade
  // =========================================================================
  document.addEventListener('click', function (e) {
    var btn = e.target.closest('[data-load-map]');
    if (!btn) return;
    var embedUrl = btn.getAttribute('data-load-map');
    var box = document.getElementById('campus-map-container');
    if (!embedUrl || !box) return;
    var iframe = document.createElement('iframe');
    iframe.title = 'Jnanavahini / Nachiketha Campus Map — Koppa';
    iframe.src = embedUrl;
    iframe.className = 'w-full h-full border-0';
    iframe.loading = 'lazy';
    iframe.referrerPolicy = 'no-referrer-when-downgrade';
    box.innerHTML = '';
    box.className = 'lg:col-span-7 bg-white rounded-2xl overflow-hidden border border-slate-200 shadow-sm h-[360px]';
    box.appendChild(iframe);
  });

})();
