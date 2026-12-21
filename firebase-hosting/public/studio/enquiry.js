(() => {
  const message = document.querySelector('#contact-message');
  if (!message) return;
  let previous = '';
  function suggest(topic) {
    if (!topic || (message.value.trim() && message.value !== previous)) return;
    previous = 'Hoi Jim, ik wil graag meer weten over ' + topic.slice(0, 160) + '.\n\n';
    message.value = previous;
    message.dispatchEvent(new Event('input', {bubbles: true}));
  }
  suggest(new URLSearchParams(location.search).get('project'));
  document.querySelectorAll('a[href="#contact"][data-plan]').forEach(link => {
    link.addEventListener('click', () => suggest(link.dataset.plan));
  });
})();
