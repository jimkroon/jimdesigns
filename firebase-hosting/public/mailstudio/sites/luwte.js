(() => {
  const split = document.querySelector('#split');
  const area = split.parentElement;
  const [outside,inside] = area.querySelectorAll('label');
  function compare() {
    const width = area.clientWidth;
    const boundary = width * split.value / 100;
    outside.hidden = boundary < 116;
    inside.hidden = width - boundary < 116;
    area.style.setProperty('--split', split.value + '%');
    split.setAttribute('aria-valuetext', split.value + '% buiten en ' + (100 - split.value) + '% binnen');
  }
  split.addEventListener('input', compare);
  new ResizeObserver(compare).observe(area);
  window.addEventListener('pageshow', compare);
  compare();

  const surface = document.querySelector('header');
  const stops = [...surface.querySelectorAll('[data-item]')];
  let origin = null;
  surface.addEventListener('pointerdown', e => {
    if (e.pointerType === 'touch' && !e.target.closest('button,a')) origin = e.clientX;
  });
  surface.addEventListener('pointercancel', () => origin = null);
  surface.addEventListener('pointerup', e => {
    const start = origin;
    origin = null;
    if (start === null || Math.abs(e.clientX - start) < 45) return;
    const active = stops.findIndex(b => b.getAttribute('aria-pressed') === 'true');
    stops[(active + (e.clientX < start ? 1 : -1) + stops.length) % stops.length].click();
  });
})();
