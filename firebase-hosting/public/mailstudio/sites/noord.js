// Keep the description with its component when someone compares repairs.
const note = document.querySelector('#werkplaats textarea');
const drafts = new Map();
const labels = ['Mijn voorband is elke ochtend plat.', 'Mijn achterrem piept bij regen.', 'De ketting slaat over als ik optrek.'];
const parts = [...document.querySelectorAll('[data-item]')];
let current = 0;
function selectPart() {
  drafts.set(current, note.value);
  current = parts.findIndex(btn => btn.matches('[aria-pressed=true]'));
  note.value = drafts.get(current) || '';
  note.placeholder = labels[current];
  note.setCustomValidity('');
}
document.querySelector('.bar').addEventListener('click', selectPart);
document.querySelector('.bar').addEventListener('keydown', event => {
  if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) selectPart();
});
selectPart();
