const test = require('node:test');
const assert = require('node:assert/strict');
const { detect, redact, resolveOverlaps } = require('../demo-engine.js');

test('edited text gets fresh offsets instead of curated spans', () => {
  const text = 'Now contact other@example.com, not the previous patient.';
  assert.equal(redact(text, detect(text)), 'Now contact [EMAIL], not the previous patient.');
  assert.deepEqual(detect('Nothing sensitive here.'), []);
  assert.equal(redact('', detect('')), '');
});

test('structured preview keeps separators and distinguishes identifiers', () => {
  const text = 'SSN 123-45-6789, host 192.0.2.1, card 4111 1111 1111 1111; call +49 170 1234567.';
  assert.equal(redact(text, detect(text)), 'SSN [SSN], host [IP_ADDRESS], card [CREDIT_CARD]; call [PHONE].');
});

test('IBAN stops at its country length and rejects a bad checksum', () => {
  const text = 'Pay DE89 3704 0044 0532 0130 00 then email anna@example.com.';
  assert.equal(redact(text, detect(text)), 'Pay [IBAN] then email [EMAIL].');
  assert.ok(!detect('DE89 3704 0044 0532 0130 01').some(span => span.label === 'IBAN'));
});

test('overlap resolution compares against last accepted span', () => {
  const spans = [
    { start: 0, end: 15, label: 'IBAN' },
    { start: 4, end: 8, label: 'PHONE' },
    { start: 9, end: 12, label: 'SSN' },
    { start: 20, end: 25, label: 'EMAIL' }
  ];
  assert.deepEqual(resolveOverlaps(spans).map(span => span.label), ['IBAN', 'EMAIL']);
});

test('disabling a label reveals only that label and does not invent name detection', () => {
  const text = 'John Smith at alice@example.com; call +49 170 1234567.';
  const spans = detect(text);
  assert.equal(redact(text, spans, new Set(['EMAIL'])), 'John Smith at alice@example.com; call [PHONE].');
  assert.ok(!spans.some(span => span.label === 'PER'));
});
