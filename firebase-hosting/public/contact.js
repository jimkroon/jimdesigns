(() => {
  const form = document.querySelector('#contact-form');
  if (!form) return;

  // Keep the browser from posting personal details while the module loads,
  // or if the visitor's connection prevents it from loading at all.
  form.addEventListener('submit', event => event.preventDefault());
  const load = () => import('/firebase/contact.js?v=c8e50ffd73ca').catch(() => {
    const status = form.querySelector('.form-status');
    status.textContent = 'Het formulier kon niet laden. Vernieuw de pagina of mail info@jimdesigns.nl.';
    status.classList.add('is-error');
  });

  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        observer.disconnect();
        load();
      }
    }, {rootMargin: '200px'});
    observer.observe(form);
  } else {
    load();
  }
})();
