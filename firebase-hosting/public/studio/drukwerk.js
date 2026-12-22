(() => {
  const dialog = document.querySelector('#drukproef');
  if (!dialog?.showModal) return;

  const title = dialog.querySelector('#proof-brand');
  const stage = dialog.querySelector('.proof-stage');
  const canvas = dialog.querySelector('.proof-image');
  const options = dialog.querySelector('.proof-options');
  const zoom = dialog.querySelector('.proof-zoom');
  const contact = dialog.querySelector('.pill');
  const status = dialog.querySelector('[role="status"]');
  let active;
  let previous;

  function setZoom(expanded, point) {
    // Account for the margins around a portrait print in a landscape viewer.
    const picture = canvas.querySelector('img');
    let x = .5, y = .5;
    if (expanded && point?.detail && picture?.naturalWidth) {
      const rect = picture.getBoundingClientRect();
      const scale = Math.min(rect.width / picture.naturalWidth, rect.height / picture.naturalHeight);
      x += (point.clientX - rect.left - rect.width / 2) / (picture.naturalWidth * scale);
      y += (point.clientY - rect.top - rect.height / 2) / (picture.naturalHeight * scale);
    }
    const label = expanded ? 'Uitzoomen' : 'Inzoomen';
    canvas.setAttribute('aria-pressed', String(expanded));
    canvas.setAttribute('aria-label', label);
    zoom.querySelector('span').textContent = label;
    zoom.querySelector('use').setAttribute('href', expanded ? '#min' : '#loep');
    stage.scrollLeft = expanded ? x * stage.scrollWidth - stage.clientWidth / 2 : 0;
    stage.scrollTop = expanded ? y * stage.scrollHeight - stage.clientHeight / 2 : 0;
  }
  function toggleZoom(event) {
    setZoom(canvas.getAttribute('aria-pressed') !== 'true', event.currentTarget === canvas ? event : null);
  }

  function show(art, tab) {
    if (active === art) return;
    active = art;
    setZoom(false);
    const photo = new Image();
    photo.className = art.className;
    photo.alt = art.alt;
    photo.addEventListener('error', () => {
      if (active !== art) return;
      if (photo.src !== art.src) photo.src = art.src;
      else {
        status.textContent = 'Voorbeeld niet geladen. Probeer het opnieuw.';
        photo.alt = status.textContent;
      }
    });
    photo.src = art.dataset.full;
    canvas.replaceChildren(photo);
    status.textContent = art.dataset.label + '. ' + art.alt;
    for (const button of options.children) button.setAttribute('aria-pressed', String(button === tab));
  }

  for (const link of document.querySelectorAll('a[data-open]')) {
    const work = document.getElementById('werk-' + link.dataset.open);
    const works = [...work.querySelectorAll('img[data-full]')];
    link.setAttribute('aria-haspopup', 'dialog');
    link.addEventListener('click', event => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      previous = link;
      title.textContent = work.dataset.title;
      contact.dataset.plan = work.querySelector('[data-plan]').dataset.plan;
      options.replaceChildren();
      if (works.length > 1) {
        for (const art of works) {
          const tab = document.createElement('button');
          tab.type = 'button';
          tab.textContent = art.dataset.label;
          tab.addEventListener('click', () => show(art, tab));
          options.append(tab);
        }
      }
      const index = Number(link.classList.contains('print-logo') && works.length > 1);
      active = null;
      dialog.showModal();
      show(works[index], options.children[index]);
    });
  }
  canvas.addEventListener('click', toggleZoom);
  zoom.addEventListener('click', toggleZoom);
  dialog.querySelector('.proof-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const bounds = dialog.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right ||
        event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
  });
  dialog.addEventListener('close', () => {
    // A previous close event can arrive after the next preview has opened.
    if (dialog.open) return;
    active = null;
    canvas.replaceChildren();
    if (previous && document.activeElement === document.body) previous.focus({preventScroll: true});
    previous = null;
  });
  contact.addEventListener('click', () => {
    previous = null;
    dialog.close();
  });
})();
