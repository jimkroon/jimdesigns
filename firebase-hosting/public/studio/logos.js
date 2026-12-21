(() => {
  const gallery = document.getElementById('logos');
  if (!gallery) return;

  const tools = gallery.querySelector('.logo-tools');
  const examples = gallery.querySelectorAll('.logo-case');
  const brands = [...tools.querySelectorAll('[name="merk"]')];
  if (window.frameElement?.id === 'motion-frame') {
    document.documentElement.classList.add('in-portfolio');
  }

  function update() {
    const active = brands.find(input => input.checked).value;
    for (const example of examples) example.hidden = example.dataset.brand !== active;
    gallery.dataset.ink = tools.querySelector('[name="inkt"]:checked').value;
    tools.dataset.brand = active;
  }

  function select(name) {
    const radio = brands.find(input => input.value === name);
    if (radio) radio.checked = true;
    update();
  }

  // With scripts off the three examples stay visible in the document.
  select(new URLSearchParams(location.search).get('merk'));
  tools.hidden = false;
  gallery.querySelector('[data-logo-hint]').hidden = false;
  tools.addEventListener('change', update);
  for (const sticker of document.querySelectorAll('[data-sticker]')) {
    sticker.addEventListener('click', () => select(sticker.dataset.sticker));
  }
  window.addEventListener('pageshow', update);
})();
