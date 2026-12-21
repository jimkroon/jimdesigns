const bouquet = document.querySelector('#boeket');
const note = bouquet.querySelector('#brief');
const card = document.querySelector('dialog');
function count() {
  const available = note.maxLength - note.value.length;
  document.querySelector('#left').textContent = available + (available === 1 ? ' teken over' : ' tekens over');
}
note.addEventListener('input', count);
window.addEventListener('pageshow', count);
bouquet.addEventListener('submit', () => {
  document.querySelector('#chosen').src = bouquet.querySelector('.selected').src;
  card.style.setProperty('--stock', getComputedStyle(document.querySelector('.letter')).getPropertyValue('--stock'));
});

bouquet.addEventListener('submit', () => {
  const values = new FormData(bouquet);
  const summary = document.querySelector('#overzicht');
  summary.replaceChildren();
  const lines = [
    ['bouquet', values.get('Boeket')],
    ['words', note.value.trim()],
    ['stock-name', values.get('Papier') + ' papier']
  ];
  for (const [style, content] of lines) {
    if (!content) continue;
    const line = document.createElement('span');
    line.className = style;
    line.textContent = content;
    summary.append(line);
  }
  summary.scrollTop = 0;
  card.scrollTop = 0;
});
