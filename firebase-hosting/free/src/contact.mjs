import {signInAnonymously} from 'firebase/auth';
import {doc, runTransaction, serverTimestamp} from 'firebase/firestore';
import {requestKey, errorMessage} from './core.mjs';

// Match the limits in firestore.rules after trimming the visitor's input.
export function contactInput(input, emailMismatch = false) {
  const name = String(input.name || '').trim();
  const email = String(input.email || '').trim();
  let website = String(input.website || '').trim();
  const message = String(input.message || '').trim();
  const errors = {};

  if (name.length < 2 || name.length > 100) {
    errors.name = 'Vul je naam in met 2 tot 100 tekens.';
  }
  if (emailMismatch || email.length > 254 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    errors.email = 'Vul een geldig e-mailadres in, zoals naam@bedrijf.nl.';
  }
  if (website) {
    // Allow a bare domain when the visitor omits the protocol.
    if (!/^[a-z][a-z\d+.-]*:/i.test(website)) website = 'https://' + website;
    website = website.replace(/^https?:/i, scheme => scheme.toLowerCase());
    let url;
    try {
      url = new URL(website);
    } catch {
      // Malformed input gets the same inline error as other invalid addresses.
    }
    if (website.length > 500 || !/^https?:\/\/[^/\s]+/i.test(website) ||
        !url?.hostname.includes('.') || url.username || url.password) {
      errors.website = 'Vul een webadres in, zoals jouwbedrijf.nl, of laat dit veld leeg.';
    }
  }
  if (message.length < 10 || message.length > 5000) {
    errors.message = 'Schrijf een bericht van 10 tot 5.000 tekens.';
  }
  return {data: {name, email, website, message}, errors};
}

const form = globalThis.document?.querySelector('#contact-form');
if (form) {
  const status = form.querySelector('.form-status');
  const button = form.querySelector('.form-submit');
  let busy = false, ready = false, key = requestKey();

  function message(value, error = false) {
    status.textContent = value;
    status.classList.toggle('is-error', error);
  }

  function fieldError(field, value) {
    const hint = form.querySelector('#error-' + field.name);
    if (hint) hint.textContent = value;
    if (value) field.setAttribute('aria-invalid', 'true');
    else field.removeAttribute('aria-invalid');
  }

  form.addEventListener('input', ({target}) => {
    if (target.hasAttribute('aria-invalid')) {
      fieldError(target, '');
      if (!form.querySelector('[aria-invalid]')) message('');
    }
  });

  async function initialize() {
    busy = true;
    button.disabled = true;
    try {
      await auth.authStateReady();
      if (!auth.currentUser) await signInAnonymously(auth);
      ready = true;
      button.type = 'submit';
      button.textContent = 'Bericht versturen';
      message('Je aanvraag komt beveiligd bij Jim binnen.');
    } catch (error) {
      console.warn('Contactformulier kon niet initialiseren.', error?.code);
      button.type = 'button';
      button.textContent = 'Opnieuw proberen';
      message(errorMessage(error) + ' Je kunt ook mailen naar info@jimdesigns.nl.', true);
    } finally {
      busy = false;
      button.disabled = false;
    }
  }

  button.addEventListener('click', event => {
    if (!ready) {
      event.preventDefault();
      if (!busy) initialize();
    }
  });

  form.noValidate = true;
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (busy || !ready) return;
    const input = Object.fromEntries(new FormData(form));
    if (input.company_url) {
      message('Versturen is niet gelukt. Mail info@jimdesigns.nl.', true);
      return;
    }

    const {data, errors} = contactInput(input, form.elements.email.validity.typeMismatch);
    for (const name of Object.keys(data)) fieldError(form.elements[name], errors[name] || '');
    const invalid = form.querySelector('[aria-invalid]');
    if (invalid) {
      message('Controleer de gemarkeerde velden.', true);
      invalid.focus();
      return;
    }

    busy = true;
    button.disabled = true;
    button.textContent = 'Bericht versturen…';
    form.setAttribute('aria-busy', 'true');
    message('Je aanvraag wordt opgeslagen…');
    try {
      if (!auth.currentUser) await signInAnonymously(auth);
      const uid = auth.currentUser.uid;
      await runTransaction(db, async tx => {
        const limitRef = doc(db, 'contact_limits', uid);
        const previous = await tx.get(limitRef);
        if (previous.exists() && previous.data().request_id === key) return;
        if (previous.exists() && Date.now() - previous.data().last_seen.toMillis() < 60000) {
          throw new Error('Je hebt net een bericht verstuurd. Wacht een minuut en probeer opnieuw.');
        }
        tx.set(doc(db, 'contact_requests', key), {...data, uid, created_at: serverTimestamp(), status: 'new'});
        tx.set(limitRef, {last_seen: serverTimestamp(), request_id: key});
      });
    } catch (error) {
      message(errorMessage(error) + ' Je kunt ook mailen naar info@jimdesigns.nl.', true);
      return;
    } finally {
      busy = false;
      button.disabled = false;
      button.textContent = 'Bericht versturen';
      form.removeAttribute('aria-busy');
    }

    // Only a committed request may lead to the confirmation page.
    form.reset();
    key = requestKey();
    message('Je bericht is ontvangen.');
    window.location.assign('/bedankt');
  });

  const {connect, foreground} = await import('./firebase.mjs');
  await foreground();
  const {auth, db} = connect('contact');
  await initialize();
}
