const tour = [...document.querySelectorAll('[data-item]')];
const inspiration = document.querySelector('#idee select');
for (const event of ['click', 'keydown']) {
  document.querySelector('.tour').addEventListener(event, () => {
    inspiration.selectedIndex = tour.findIndex(btn => btn.matches('[aria-pressed=true]'));
  });
}
inspiration.addEventListener('change', () => tour[inspiration.selectedIndex].click());

const arch = document.querySelector('.arch');
let start;
arch.addEventListener('touchstart', event => {start = event.touches[0].clientX}, {passive:true});
arch.addEventListener('touchend', event => {
  const dx = event.changedTouches[0].clientX - start;
  if (Math.abs(dx) < 40) return;
  tour[(inspiration.selectedIndex + (dx < 0 ? 1 : -1) + tour.length) % tour.length].click();
});

const examples = document.querySelectorAll('#aanpak figure img');
document.querySelectorAll('#aanpak details').forEach((detail, index) => {
  detail.addEventListener('toggle', () => {
    if (!detail.open) return;
    examples.forEach((image, i) => {
      image.classList.toggle('current', i === index);
      image.setAttribute('aria-hidden', String(i !== index));
    });
  });
});
