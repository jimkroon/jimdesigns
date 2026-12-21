const motion = matchMedia('(prefers-reduced-motion: no-preference)');
const dialog = document.querySelector('dialog');
const summary = dialog.querySelector('p');

document.querySelectorAll('form[data-demo]').forEach(form => {
  const note = form.querySelector('textarea[required]');
  note?.addEventListener('input', () => note.setCustomValidity(''));
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (note && !note.value.trim()) {
      note.setCustomValidity('Typ eerst een korte beschrijving.');
      note.reportValidity();
      return;
    }
    const choices = [];
    for (const [label, value] of new FormData(form)) {
      const field = form.elements.namedItem(label);
      if (!value.trim() || (field.readOnly && value === '0')) continue;
      choices.push(label + ' · ' + value.trim());
    }
    if (!choices.length) return;
    summary.textContent = choices.join('\n');
    dialog.showModal();
    dialog.scrollTop = 0;
    summary.scrollTop = 0;
  });
});

dialog.addEventListener('click', event => {
  if (event.target !== dialog) return;
  const rect = dialog.getBoundingClientRect();
  if (event.clientX < rect.left || event.clientX > rect.right ||
      event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
});

const basket = document.getElementById('basket');
if (basket) {
  const fields = [...document.querySelectorAll('.quantity input')];
  const submit = fields[0].form.querySelector('button[type=submit]');
  function updateBasket() {
    let count = 0;
    fields.forEach(field => {
      const row = field.parentElement;
      const amount = Math.max(0, Math.min(20, Number(field.value) || 0));
      field.value = amount;
      row.querySelector('[data-step="-1"]').disabled = amount === 0;
      row.querySelector('[data-step="1"]').disabled = amount === 20;
      count += amount;
    });
    basket.textContent = String(count);
    submit.disabled = count === 0;
  }
  document.querySelectorAll('[data-step]').forEach(btn => {
    btn.addEventListener('click', () => {
      const field = btn.parentElement.querySelector('input');
      field.value = Number(field.value) + Number(btn.dataset.step);
      updateBasket();
      if (motion.matches) field.animate(
        [{transform:'translateY(3px)',opacity:.55},{transform:'translateY(0)',opacity:1}],
        {duration:160, easing:'ease-out'}
      );
    });
  });
  updateBasket();
  window.addEventListener('pageshow', updateBasket);
}

document.querySelectorAll('[data-select]').forEach(group => {
  const buttons = [...group.querySelectorAll('button[data-item]')];
  const frames = [...group.querySelectorAll('[data-frame]')];
  const input = group.querySelector('input[type=hidden]');
  function update(index) {
    frames.forEach((frame, i) => {
      frame.classList.toggle('selected', index === i);
      frame.setAttribute('aria-hidden', String(index !== i));
    });
    buttons.forEach((button, i) => {
      button.setAttribute('aria-pressed', String(index === i));
    });
    if (input) input.value = buttons[index].textContent.trim();
  }
  buttons.forEach((button, index) => {
    frames[index].id = 'keuze-' + index;
    button.setAttribute('aria-controls', frames[index].id);
    button.addEventListener('click', () => update(index));
    button.addEventListener('keydown', event => {
      const next = {
        ArrowRight: (index + 1) % buttons.length,
        ArrowLeft: (index + buttons.length - 1) % buttons.length,
        Home: 0,
        End: buttons.length - 1
      }[event.key];
      if (next === undefined) return;
      event.preventDefault();
      buttons[next].focus();
      update(next);
    });
  });
  update(0);
});

document.querySelectorAll('[data-choose]').forEach(link => {
  link.addEventListener('click', () => {
    const group = document.querySelector(link.hash);
    group.querySelectorAll('[data-item]')[Number(link.dataset.choose)].click();
  });
});
