// The preview stays keyboard-accessible when opened from a local file.
if (window.parent !== window) {
  document.addEventListener('keydown', event => {
    if (['Escape', 'ArrowLeft', 'ArrowRight'].includes(event.key)) {
      event.preventDefault();
      window.parent.postMessage({type:'jd:read',key:event.key}, '*');
    }
  });
}
