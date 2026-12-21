(() => {
  const section = document.querySelector('.etalage');
  if (!section) return;

  // Without JavaScript each bag is a direct link to the corresponding shop.
  const ticket = section.querySelector('.etalage-slip');
  const open = ticket.querySelector('.pill');
  const counter = ticket.querySelector('output');
  const minus = ticket.querySelector('[data-step="-1"]');
  const plus = ticket.querySelector('[data-step="1"]');
  const bags = section.querySelectorAll('a.etalage-choice');
  if (!bags.length) return;
  const shops = Array.from(bags, link => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = link.className;
    button.setAttribute('aria-controls', ticket.id);
    button.append(...link.childNodes);
    link.replaceWith(button);
    const shop = {
      button,
      url: link.href,
      name: button.querySelector('.etalage-name').textContent,
      tag: button.querySelector('.etalage-tag'),
      ...link.dataset,
      quantity: 0
    };
    button.addEventListener('click', () => select(shop));
    return shop;
  });

  let active;
  function showQuantity() {
    const { quantity, tag, product } = active;
    tag.hidden = quantity === 0;
    tag.textContent = counter.value = String(quantity);
    counter.setAttribute('aria-label', product + ' in je tas');
    active.button.setAttribute('aria-label', active.name + (quantity ? ', ' + quantity + ' in je tas' : ''));
    minus.disabled = quantity === 0;
    plus.disabled = quantity === 99;
  }
  function select(shop) {
    if (active === shop) return;
    active = shop;
    for (const option of shops) option.button.setAttribute('aria-pressed', String(option === shop));
    ticket.querySelector('h3').textContent = shop.name;
    ticket.querySelector('p').textContent = shop.caption;
    ticket.querySelector('.etalage-product').textContent = shop.product;
    minus.setAttribute('aria-label', shop.product + ' uit de tas halen');
    plus.setAttribute('aria-label', shop.product + ' in de tas doen');
    open.href = shop.url;
    open.textContent = 'Open ' + shop.name;
    showQuantity();
  }
  [minus, plus].forEach(button => button.addEventListener('click', () => {
    const focused = document.activeElement === button;
    active.quantity += Number(button.dataset.step);
    showQuantity();
    if (focused && button.disabled) (button === minus ? plus : minus).focus({preventScroll: true});
  }));
  select(shops[1] || shops[0]);
  section.querySelector('.etalage-lead span').textContent = 'Vul een tas via de bon of open de winkel om zelf rond te kijken.';
  ticket.hidden = false;
})();
