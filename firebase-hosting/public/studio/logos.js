(() => {
  const gallery = document.getElementById('logos');
  if (!gallery) return;

  const tools = gallery.querySelector('.logo-tools');
  const examples = gallery.querySelectorAll('.logo-case');
  const brands = [...tools.querySelectorAll('[name="merk"]')];
  const fallback = brands.find(input => input.defaultChecked);
  if (window.frameElement?.id === 'motion-frame') {
    document.documentElement.classList.add('in-portfolio');
  }

  function update() {
    const active = brands.find(input => input.checked).value;
    for (const example of examples) example.hidden = example.dataset.brand !== active;
    gallery.dataset.ink = tools.querySelector('[name="inkt"]:checked').value;
    tools.dataset.brand = active;
  }

  function brandURL(name) {
    const url = new URL(location.href);
    url.searchParams.set('merk', name);
    url.hash = gallery.id;
    return url;
  }

  function restore() {
    const name = new URLSearchParams(location.search).get('merk');
    const radio = brands.find(input => input.value === name) || fallback;
    radio.checked = true;
    update();
  }

  function choose(name) {
    const url = brandURL(name);
    if (url.href !== location.href) history.pushState(null, '', url);
    restore();
  }

  // With scripts off the three examples stay visible in the document.
  restore();
  tools.hidden = false;
  gallery.querySelector('[data-logo-hint]').hidden = false;
  tools.addEventListener('change', event => {
    if (event.target.name === 'merk') choose(event.target.value);
    else update();
  });
  for (const sticker of document.querySelectorAll('[data-sticker]')) {
    sticker.href = brandURL(sticker.dataset.sticker);
    sticker.addEventListener('click', event => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
      event.preventDefault();
      choose(sticker.dataset.sticker);
      tools.querySelector('[name="merk"]:checked').focus({preventScroll:true});
      gallery.scrollIntoView();
    });
  }
  window.addEventListener('popstate', restore);
  window.addEventListener('pageshow', restore);
})();
