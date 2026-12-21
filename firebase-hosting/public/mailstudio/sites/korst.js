const film = document.querySelector('#ovenfilm');
const toggle = document.querySelector('.film');
const photo = document.querySelector('.movie img');
function update(playing) {
  photo.hidden = playing;
  film.hidden = !playing;
  toggle.textContent = playing ? 'Stop de film' : 'Bekijk het bakken';
}
toggle.addEventListener('click', () => {
  if (!film.paused) {
    film.pause();
    update(false);
    return;
  }
  update(true);
  film.play().catch(() => {
    update(false);
    toggle.textContent = 'Probeer de film opnieuw';
  });
});
