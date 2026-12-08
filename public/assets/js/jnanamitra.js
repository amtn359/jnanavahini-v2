(function () {
  const root = document.getElementById('jnanamitra-root');
  if (!root) return;
  const lang = document.documentElement.lang === 'kn' ? 'kn' : 'en';
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'fixed bottom-5 right-5 bg-forest-900 text-white border-2 border-saffron-500 px-4 py-2.5 rounded-full shadow-lg font-semibold text-sm z-50';
  btn.textContent = lang === 'kn' ? 'ಜ್ಞಾನಮಿತ್ರ ಕೇಳಿ' : 'Ask JnanaMitra';
  root.appendChild(btn);

  let panel = null;
  btn.addEventListener('click', () => {
    if (panel) {
      panel.classList.toggle('hidden');
      return;
    }
    panel = document.createElement('section');
    panel.setAttribute('aria-label', 'JnanaMitra AI Assistant');
    panel.className = 'fixed bottom-20 right-5 w-80 max-w-[92vw] bg-white border border-forest-800 rounded-2xl shadow-2xl p-4 z-50 flex flex-col gap-3';
    panel.innerHTML =
      '<div class="flex justify-between items-center border-b pb-2"><strong class="text-forest-900">JnanaMitra AI</strong><a href="https://wa.me/918762564754" rel="noopener noreferrer" class="text-xs underline text-forest-700">WhatsApp</a></div>' +
      '<div id="jm-log" class="h-56 overflow-y-auto text-sm space-y-2"></div>' +
      '<form id="jm-form" class="flex gap-1"><input id="jm-in" class="flex-1 border rounded px-2 py-1.5 text-sm" placeholder="' +
      (lang === 'kn' ? 'ಪ್ರಶ್ನೆ ಕೇಳಿ...' : 'Ask about admissions, PU, hostels...') +
      '" required />' +
      (SpeechRec ? '<button type="button" id="jm-mic" title="Voice Input" class="border px-2 rounded text-sm">🎙</button>' : '') +
      '<button type="submit" class="bg-forest-900 text-white px-3 py-1.5 rounded text-sm">Send</button></form>';
    root.appendChild(panel);

    const log = panel.querySelector('#jm-log');
    const form = panel.querySelector('#jm-form');
    const input = panel.querySelector('#jm-in');
    const mic = panel.querySelector('#jm-mic');

    if (mic && SpeechRec) {
      mic.addEventListener('click', () => {
        const rec = new SpeechRec();
        rec.lang = lang === 'kn' ? 'kn-IN' : 'en-IN';
        rec.onresult = (e) => {
          input.value = e.results[0][0].transcript;
        };
        rec.start();
      });
    }

    form.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const q = input.value.trim();
      if (!q) return;
      input.value = '';
      const u = document.createElement('p');
      u.className = 'bg-forest-50 p-2 rounded text-right';
      u.textContent = q;
      log.appendChild(u);

      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: q, lang }),
      });
      const data = await res.json();
      const a = document.createElement('p');
      a.className = 'bg-cream p-2 rounded border';
      a.textContent = data.answer || 'No response';
      log.appendChild(a);
      log.scrollTop = log.scrollHeight;
    });
  });
})();
