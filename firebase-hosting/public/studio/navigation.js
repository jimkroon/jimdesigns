(() => {
const get = selector => document.querySelector(selector);
const compact = matchMedia('(max-width: 900px)');
const menu = get('#motion-navigation');
const toggle = get('.toggle');

function setMenu(open = false) {
  toggle.hidden = !compact.matches;
  toggle.setAttribute('aria-expanded', String(open));
  menu.hidden = compact.matches && !open;
}
setMenu();
compact.addEventListener('change', () => setMenu());
toggle.addEventListener('click', () => setMenu(menu.hidden));
document.addEventListener('click', event => {
  if (!event.target.closest('.toggle')) setMenu();
});
document.addEventListener('keydown', event => {
  document.documentElement.classList.add('keyboard');
  if (event.key === 'Escape' && compact.matches && !menu.hidden) {
    setMenu();
    toggle.focus();
  }
});
document.addEventListener('pointerdown', () => document.documentElement.classList.remove('keyboard'));

})();
