(() => {
  const get = selector => document.querySelector(selector);
  const dialog = get('#tas');
  const subtotal = new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR' });
  const price = num => subtotal.format(num * 12.5);
  const max = 99;
  let quantity = 1;
  const resumeBag = new URLSearchParams(location.search).get('mandje') === 'espresso';
  let inBag = resumeBag ? 1 : 0;

  function render() {
    get('#quantity').value = quantity;
    get('.buy .minus').disabled = quantity <= 1;
    get('.buy .plus').disabled = quantity + inBag >= max;
    get('.add').disabled = inBag >= max;
    get('.limit').hidden = quantity + inBag < max;
    get('#cost').textContent = price(quantity);
    get('#count').textContent = inBag;
    get('#inbag').value = inBag;
    get('.item .plus').disabled = inBag >= max;
    get('.items').hidden = !inBag;
    get('.empty').hidden = !!inBag;
    get('#subtotal').textContent = price(inBag);
  }

  function showBag() {
    dialog.showModal();
    dialog.scrollTop = 0;
  }
  function changeBag(delta) {
    inBag = Math.min(max, Math.max(0, inBag + delta));
    quantity = Math.min(quantity, Math.max(1, max - inBag));
    render();
    if (!inBag) get('.back').focus();
  }

  get('.open').addEventListener('click', showBag);
  get('.buy .minus').addEventListener('click', () => { quantity--; render(); });
  get('.buy .plus').addEventListener('click', () => { quantity++; render(); });
  get('.add').addEventListener('click', () => {
    inBag += quantity;
    quantity = 1;
    render();
    showBag();
  });
  get('.item .minus').addEventListener('click', () => changeBag(-1));
  get('.item .plus').addEventListener('click', () => changeBag(1));
  get('.remove').addEventListener('click', () => changeBag(-inBag));
  get('.close').addEventListener('click', () => dialog.close());
  get('.back').addEventListener('click', () => {
    dialog.close();
    get('#koffie').scrollIntoView({block:'nearest'});
  });
  dialog.addEventListener('click', event => {
    if (event.target === dialog && event.clientX < dialog.getBoundingClientRect().left) dialog.close();
  });
  render();
  if (resumeBag) showBag();
})();

const dose = document.querySelector('#dose');
function recipe() {
  const grams = dose.valueAsNumber;
  dose.setAttribute('aria-valuetext', grams + ' gram');
  document.querySelector('#grams').value = grams + ' g';
  document.querySelector('#drink').textContent = 2 * grams + ' g';
  document.querySelector('#cups').textContent = Math.floor(250 / grams) + ' dubbele espresso’s.';
}
dose.addEventListener('input', recipe);
window.addEventListener('pageshow', recipe);
