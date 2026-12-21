import test from 'node:test';
import assert from 'node:assert/strict';
import {contactInput} from '../src/contact.mjs';

const valid = {name: 'Jan', email: 'jan@example.nl', message: 'Dit is een test.'};

test('contact details are trimmed, optional website stays empty, unrelated fields are dropped', () => {
  const {data, errors} = contactInput({...valid, name: ' Jan ', message: ' Dit is een test. ', status: 'read'});
  assert.deepEqual(errors, {});
  assert.deepEqual(data, {...valid, website: ''});
});

test('rejects whitespace and incomplete email domains before a request is stored', () => {
  const {errors} = contactInput({name: '  ', email: 'jan@example', message: '   klein   '});
  assert.deepEqual(Object.keys(errors), ['name', 'email', 'message']);
});

test('accepts web addresses with or without a protocol and rejects other schemes', () => {
  for (const [website, expected] of [['bedrijf.nl', 'https://bedrijf.nl'], ['HTTP://bedrijf.nl/a', 'http://bedrijf.nl/a']]) {
    const {data, errors} = contactInput({...valid, website});
    assert.deepEqual(errors, {});
    assert.equal(data.website, expected);
  }
  for (const website of ['ftp://example.nl', 'javascript:alert(1)', 'fout adres', 'https://', 'https://user:pass@example.nl']) {
    assert.ok(contactInput({...valid, website}).errors.website);
  }
});

test('contact limits agree with Firestore field limits', () => {
  const max = {name: 'A'.repeat(100), email: 'a'.repeat(249) + '@b.nl', website: 'https://site.nl/' + 'a'.repeat(484), message: 'a'.repeat(5000)};
  assert.deepEqual(contactInput(max).errors, {});
  for (const name of Object.keys(max)) assert.ok(contactInput({...max, [name]: max[name] + 'a'}).errors[name]);
});
