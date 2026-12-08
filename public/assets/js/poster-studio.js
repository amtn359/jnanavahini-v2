(function () {
  const canvas = document.getElementById('ps-canvas');
  const sizeEl = document.getElementById('ps-size');
  const titleEl = document.getElementById('ps-title');
  const bodyEl = document.getElementById('ps-body');
  const renderBtn = document.getElementById('ps-render');
  const dlBtn = document.getElementById('ps-download');
  if (!canvas || !sizeEl || !titleEl || !bodyEl) return;

  function draw() {
    const [w, h] = sizeEl.value.split('x').map(Number);
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#0d3121';
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(0, 0, w, 24);
    ctx.fillRect(0, h - 24, w, 24);

    ctx.fillStyle = '#faf8f4';
    ctx.font = 'bold 42px Inter, sans-serif';
    ctx.fillText('Jnanavahini Institutions, Koppa', 64, 110);

    ctx.fillStyle = '#f59e0b';
    ctx.font = 'bold 58px Merriweather, serif';
    ctx.fillText(titleEl.value.slice(0, 40), 64, 240);

    ctx.fillStyle = '#eef7f2';
    ctx.font = '32px Inter, sans-serif';
    const words = bodyEl.value.split(/\s+/);
    let line = '';
    let y = 330;
    for (const word of words) {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width > w - 128) {
        ctx.fillText(line, 64, y);
        line = word;
        y += 48;
      } else {
        line = test;
      }
    }
    if (line) ctx.fillText(line, 64, y);
  }

  renderBtn?.addEventListener('click', draw);
  sizeEl.addEventListener('change', draw);
  dlBtn?.addEventListener('click', () => {
    draw();
    const a = document.createElement('a');
    a.download = `jnanavahini-poster-${sizeEl.value}.png`;
    a.href = canvas.toDataURL('image/png');
    a.click();
  });
  draw();
})();
