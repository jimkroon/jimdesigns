(() => {
  const links = [...document.querySelectorAll('[data-project]')];
  const options = [...document.querySelectorAll('[data-size]')];
  const image = document.querySelector('#sample img');
  const sample = image.parentElement;
  const caption = document.querySelector('.description p');
  const active = () => links.find(link => link.hasAttribute('aria-current'));
  const dimensions = () => options.find(button => button.getAttribute('aria-pressed') === 'true');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  let lastRequest = 0;
  async function show(link, size) {
    const id = ++lastRequest;
    const mobile = size.dataset.size === '390';
    const src = '/mailstudio/beeld/' + link.dataset.project + '-' + size.dataset.size + '.jpg';
    const next = new Image();
    next.src = src;
    try { await next.decode(); } catch { location.assign(link.href); return; }
    if (id !== lastRequest) return;
    for (const item of links) item.removeAttribute('aria-current');
    link.setAttribute('aria-current','true');
    for (const button of options) button.setAttribute('aria-pressed',String(button===size));
    for (const anchor of document.querySelectorAll('.example-link,.description a')) anchor.href=link.href;
    caption.textContent = link.dataset.note;
    sample.classList.toggle('small',mobile);
    image.alt='Open het ontwerp van ' + link.textContent;
    image.src=src;
    if (!reduce.matches) sample.animate([
      {transform:'translateY(8px) scale(.978)',opacity:.5},
      {transform:'none',opacity:1}
    ], {duration:280,easing:'cubic-bezier(.16,1,.3,1)'});
  }
  for(const link of links) link.addEventListener('click', event => {
    if (event.ctrlKey || event.shiftKey || event.altKey || event.metaKey) return;
    event.preventDefault();
    show(link,dimensions());
  });
  for (const button of options) button.addEventListener('click',()=>show(active(),button));
  const computer = document.getElementById('switch-site');
  if (computer) {
    const display = document.getElementById('desktop-art');
    const order = ['coupe','noord','luwte','atelier-faye','mos','korst','slowday'];
    let turn = 0;
    computer.addEventListener('click', async () => {
      const current = ++turn;
      const name = order[current % order.length];
      const next = new Image();
      next.src = '/studio/screens/' + name + '.jpg';
      await next.decode();
      if (turn !== current) return;
      display.setAttribute('href',next.src);
      if (!reduce.matches) display.animate([{opacity:.1},{opacity:1}], {duration:230,easing:'ease-out'});
      const chosen = links.find(link=>link.dataset.project===name);
      computer.setAttribute('aria-label',chosen.textContent + ' op het scherm. Toon een ander ontwerp');
      show(chosen, dimensions());
    });
  }
})();
