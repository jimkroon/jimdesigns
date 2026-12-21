(() => {
  const narrow = matchMedia('(max-width:590px)');
  const toggles = document.querySelectorAll('.plan-toggle');
  for (const toggle of toggles) {
    const body = document.getElementById(toggle.getAttribute('aria-controls'));
    function update(open) {
      body.hidden = !open;
      toggle.setAttribute('aria-expanded', String(open));
    }
    function layout() {
      toggle.hidden = !narrow.matches;
      update(!narrow.matches || body.contains(document.activeElement));
    }
    toggle.addEventListener('click', () => update(body.hidden));
    narrow.addEventListener('change', layout);
    layout();
  }
})();
