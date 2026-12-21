const get = selector => document.querySelector(selector);
const all = selector => [...document.querySelectorAll(selector)];
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
// The same product in three contexts. Without JavaScript each is still a link.
const storyButtons = all('[data-view]');
function showStory(view) {
  storyButtons.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.view === view)));
  all('[data-show]').forEach(stage => {
    stage.hidden = stage.dataset.show !== view;
    stage.classList.toggle('show', !stage.hidden);
  });
}
storyButtons.forEach(b => b.addEventListener('click', () => showStory(b.dataset.view)));
showStory('pak');

const categories = all('[data-category]');
const previous = get('.prev');
const next = get('.next');
let strip;
function bounds() {
  previous.disabled = strip.scrollLeft < 2;
  next.disabled = strip.scrollWidth - strip.clientWidth - strip.scrollLeft < 2;
}
function selectCategory(id) {
  if (strip?.id === id) return;
  strip = document.getElementById(id);
  categories.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.category === id)));
  all('.series').forEach(section => {
    section.hidden = section !== strip;
    section.classList.toggle('show', section === strip);
  });
  const targets = {
    web: ['/portfolio.html', 'Naar mijn portfolio'],
    inbox: ['/emailmarketing', 'Alle e-mails'],
    'grafisch-werk': ['/grafisch-ontwerp.html', 'Grafisch ontwerp']
  };
  get('#more').href = targets[id][0];
  get('#more').firstChild.textContent = targets[id][1] + ' ';
  requestAnimationFrame(bounds);
}
function advance(direction) {
  const [first, second] = strip.children;
  const step = second.offsetLeft - first.offsetLeft;
  strip.scrollBy({left:step * direction, behavior:reduced.matches ? 'instant' : 'smooth'});
}
categories.forEach(b => b.addEventListener('click', () => selectCategory(b.dataset.category)));
previous.addEventListener('click', () => advance(-1));
next.addEventListener('click', () => advance(1));
all('.series').forEach(section => section.addEventListener('scroll', bounds, {passive:true}));
window.addEventListener('resize', bounds);
function revealProject() {
  const link = document.getElementById(location.hash.slice(1));
  const section = link?.closest('.series');
  if (section) {
    selectCategory(section.id);
    requestAnimationFrame(() => link.scrollIntoView({block:'start', inline:'nearest', behavior:'instant'}));
  } else if (!strip) selectCategory('web');
}
revealProject();
// Keep a sliver of the next design visible without showing a clipped caption.
if ('IntersectionObserver' in window) {
  all('.series').forEach(section => {
    const captions = new IntersectionObserver(entries => {
      entries.forEach(entry => entry.target.classList.toggle('partial', entry.intersectionRatio < .68));
    }, {root:section, threshold:.68});
    for (const project of section.children) captions.observe(project);
  });
}
window.addEventListener('hashchange', revealProject);

// Keep navigation and browser history intact while viewing an individual design.
const reader = get('#reader');
const art = get('#piece');
all('[data-reader]').forEach(link => {
  link.setAttribute('aria-haspopup', 'dialog');
  link.addEventListener('click', event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || !reader.showModal) return;
    event.preventDefault();
    const label = link.dataset.reader;
    get('#caption').textContent = label;
    const asset = document.createElement(link.pathname.endsWith('.html') ? 'iframe' : 'img');
    asset.title = label;
    if (asset.tagName === 'IMG') asset.alt = link.querySelector('img').alt;
    asset.src = link.href;
    art.replaceChildren(asset);
    reader.showModal();
  });
});
get('#reader button').addEventListener('click', () => reader.close());
reader.addEventListener('click', e => { if (e.target === reader) reader.close(); });
reader.addEventListener('close', () => art.replaceChildren());
window.addEventListener('message', e => {
  if (e.source === art.firstElementChild?.contentWindow && e.data?.type === 'jd:read' && e.data.key === 'Escape') reader.close();
});

if ('IntersectionObserver' in window && !reduced.matches) {
  const once = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    entry.target.classList.add('reveal');
    once.disconnect();
  }, {threshold:.2});
  once.observe(get('.feature'));
}
