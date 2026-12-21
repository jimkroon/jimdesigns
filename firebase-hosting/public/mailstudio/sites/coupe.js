(() => {
  const tones = document.querySelector('#keuze fieldset');
  const choices = document.querySelectorAll('#keuze [data-item]');
  tones.disabled = true;
  choices.forEach((choice,index) => choice.addEventListener('click', () => {
    tones.disabled = index !== 1;
  }));
  // The keyboard selection in the shared demo may change the choice without a click.
  new MutationObserver(() => {
    tones.disabled = choices[1].getAttribute('aria-pressed') !== 'true';
  }).observe(choices[1], { attributeFilter:['aria-pressed'] });
})();
