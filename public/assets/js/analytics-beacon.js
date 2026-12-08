/* Cookie-free privacy-friendly page view beacon for Jnanavahini D1 Analytics */
(function () {
  'use strict';
  if (typeof navigator === 'undefined' || navigator.doNotTrack === '1') return;
  var path = (window.location && window.location.pathname) || '/en/';
  if (path.indexOf('/admin') === 0) return;
  var lang = path.indexOf('/kn') === 0 ? 'kn' : 'en';
  var clean = path.replace(/^\/(en|kn)\/?/, '').replace(/\/$/, '') || 'home';
  var wingMatch = clean.match(/^wings\/([a-z0-9_-]+)/);
  var payload = JSON.stringify({
    page: clean.split('/')[0] || 'home',
    wing: wingMatch ? wingMatch[1] : '',
    lang: lang,
    device: window.innerWidth < 768 ? 'mobile' : 'desktop',
  });
  try {
    if (navigator.sendBeacon) {
      navigator.sendBeacon('/api/analytics/hit', new Blob([payload], { type: 'application/json' }));
    } else {
      fetch('/api/analytics/hit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payload,
        keepalive: true,
      }).catch(function () {});
    }
  } catch (_) {}
})();
