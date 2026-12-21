(() => {
  const work = document.querySelector('.web-work');
  const projects = [...work.querySelectorAll('[data-brand]')];
  const laptop = work.querySelector('.laptop');
  const phones = [...work.querySelectorAll('.web-phone')];
  const link = work.querySelector('.web-caption a');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let current = projects.findIndex(project => project.hasAttribute('aria-current'));
  const at = index => projects[(index + projects.length) % projects.length];
  function display(index) {
    const chosen = at(index);
    current = projects.indexOf(chosen);
    for (const project of projects) {
      if (project === chosen) project.setAttribute('aria-current', 'true');
      else project.removeAttribute('aria-current');
    }
    const name = chosen.textContent;
    link.textContent = 'Open ' + name;
    laptop.href = link.href = chosen.href;
    laptop.setAttribute('aria-label', 'Open de voorbeeldsite van ' + name);
    laptop.querySelector('.laptop-art').src = '/mailstudio/beeld/' + chosen.dataset.brand + '-1440.jpg';
    phones.forEach((phone, i) => {
      const project = at(index + (i ? 1 : -1));
      phone.href = project.href;
      phone.querySelector('img').src = '/mailstudio/beeld/' + project.dataset.brand + '-390.jpg';
      phone.setAttribute('aria-label', 'Toon ' + project.textContent + ' op de laptop');
    });
    if (!reduced.matches) {
      work.querySelectorAll('.laptop-art,.web-phone img').forEach(image => {
        image.getAnimations().forEach(motion => motion.cancel());
        image.animate([{opacity:.42, transform:'translateY(3%)'}, {opacity:1,transform:'none'}],
          {duration:310, easing:'cubic-bezier(.16,1,.3,1)'});
      });
    }
  }
  function select(event, index) {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    display(index);
  }
  projects.forEach((project,i) => project.addEventListener('click', event => select(event,i)));
  phones.forEach((phone,i) => phone.addEventListener('click', event => select(event,current+(i?1:-1))));
})();
